// Fixing where a suggestion points, and undoing an accepted one through review (plan §H.3 P2, §G.10).
// Neither writes the page body: re-anchoring only moves the highlight; a revert is a new PENDING suggestion.

import type { Suggestion, TrustedCaller } from '../shared/types';
import { buildAnchor, findForComposer, plan, type OccurrenceView } from '../engine';
import { normalizeText } from '../engine/normalize';
import { reopenInlineComment, resolveInlineComment } from '../confluence/comments';
import { readPage } from '../confluence/read';
import { sha256Hex } from '../shared/hash';
import { ERROR_COPY, UNSUPPORTED_COPY } from '../shared/copy';
import { LIMITS } from '../shared/validate';
import { canReview } from './authz';
import { createSuggestion, highlight, loadEditablePage, type CreateResult } from './create';
import { audit, fail, type Deps, type Fail } from './deps';
import { toPlanInput } from './review';

export type ShowHighlightError = 'VALIDATION' | 'NOT_FOUND' | 'FORBIDDEN' | 'ALREADY_DECIDED' | 'NO_HIGHLIGHT' | 'HIGHLIGHT_GONE' | 'UPSTREAM_ERROR';

/**
 * Show a pending suggestion's highlight again after someone resolved its comment in Confluence (which hides it).
 * Reopens the comment; never touches the page body. Allowed for the author and reviewers.
 */
export async function showHighlight(d: Deps, caller: TrustedCaller, pageId: string, suggestionId: unknown): Promise<{ ok: true; suggestionId: string } | Fail<ShowHighlightError>> {
  if (typeof suggestionId !== 'string') return fail('VALIDATION', 'Missing suggestion id.');
  const s = await d.store.getSuggestion(suggestionId);
  if (!s || s.pageId !== pageId) return fail('NOT_FOUND', ERROR_COPY.NOT_FOUND);
  if (s.state !== 'PENDING') return fail('ALREADY_DECIDED', 'This suggestion was already decided.');
  if (caller.channel !== 'human-ui') return fail('FORBIDDEN', 'Only people can restore a highlight.');
  if (!s.anchor.commentId) return fail('NO_HIGHLIGHT', 'This suggestion has no highlight on the page.');
  const read = await readPage(d.platform.asUser, pageId);
  if (!read.ok) return read.error === 'UPSTREAM_ERROR' || read.error === 'RATE_LIMITED' ? fail('UPSTREAM_ERROR', ERROR_COPY.UPSTREAM_ERROR) : fail('NOT_FOUND', ERROR_COPY.NOT_FOUND);
  if (s.author.accountId !== caller.accountId) {
    const r = await canReview(d, caller, read.page);
    if (!r.ok) return fail('FORBIDDEN', 'Only the person who suggested it, or someone who can review it, can restore its highlight.');
  }
  const result = await reopenInlineComment(d.platform.asUser, d.platform.asApp, s.anchor.commentId);
  await audit(d, caller, 'COMMENT_REOPEN', { suggestionId: s.id, pageId, detail: { result } });
  if (result === 'GONE') return fail('HIGHLIGHT_GONE', 'The highlight comment was deleted in Confluence, so it can’t be shown again. The suggestion can still be reviewed here.');
  if (result === 'FAILED') return fail('UPSTREAM_ERROR', ERROR_COPY.UPSTREAM_ERROR);
  return { ok: true, suggestionId: s.id };
}

export interface PlacesOk {
  ok: true;
  /** The candidates to choose from, at `pageVersion`. */
  pageVersion: number;
  quote: string;
  occurrences: OccurrenceView[];
}

export interface ReanchorOk {
  ok: true;
  suggestionId: string;
  anchorState: Suggestion['anchor']['anchorState'];
  anchorError?: string;
}

export type ReanchorError = 'VALIDATION' | 'NOT_FOUND' | 'FORBIDDEN' | 'NOT_NEEDED' | 'ALREADY_DECIDED' | 'CONFLICT' | 'UNSUPPORTED' | 'RATE_LIMITED' | 'UPSTREAM_ERROR';

/**
 * Re-anchor a PENDING suggestion whose place can no longer be confirmed (AMBIGUOUS, or the context around it
 * changed). Without `occurrence`, returns the current places to choose from. Allowed for the author and reviewers.
 */
export async function reanchor(
  d: Deps,
  caller: TrustedCaller,
  pageId: string,
  suggestionId: unknown,
  rawOccurrence: unknown,
  rawVersion: unknown,
): Promise<PlacesOk | ReanchorOk | Fail<ReanchorError>> {
  if (typeof suggestionId !== 'string') return fail('VALIDATION', 'Missing suggestion id.');
  const s = await d.store.getSuggestion(suggestionId);
  if (!s || s.pageId !== pageId) return fail('NOT_FOUND', ERROR_COPY.NOT_FOUND);
  if (s.state !== 'PENDING') return fail('ALREADY_DECIDED', 'This suggestion was already decided.');
  if (caller.channel !== 'human-ui') return fail('FORBIDDEN', 'Only people can choose where a suggestion applies.');
  const loaded = await loadEditablePage(d, pageId);
  if (!loaded.ok) return loaded.error === 'UNSUPPORTED' ? fail('UNSUPPORTED', loaded.message) : fail(loaded.error === 'FORBIDDEN' ? 'NOT_FOUND' : loaded.error, loaded.message);
  const page = loaded.page;
  if (s.author.accountId !== caller.accountId) {
    const r = await canReview(d, caller, page);
    if (!r.ok) return fail('FORBIDDEN', 'Only the person who suggested it, or someone who can review it, can choose where it applies.');
  }

  const live = plan(page.body, page.version, [toPlanInput(s)]).items[0]!;
  if (live.verdict === 'APPLY') return fail('NOT_NEEDED', 'This suggestion already points at one place. Nothing to fix.');
  const found = findForComposer(page.body, s.anchor.quote);
  if (!found.ok) return fail('CONFLICT', 'The suggested text is no longer on the page. Reject it instead.');

  const occurrence = rawOccurrence;
  if (occurrence === undefined || occurrence === null) return { ok: true, pageVersion: page.version, quote: found.quote, occurrences: found.occurrences };
  if (!Number.isInteger(occurrence) || (occurrence as number) < 0) return fail('VALIDATION', 'Choose one of the places.');
  if (typeof rawVersion === 'number' && rawVersion !== page.version) return fail('CONFLICT', 'The page changed while you were choosing. Choose the place again.');

  const anchored = buildAnchor(page.body, page.version, s.anchor.quote, occurrence as number);
  if (!anchored.ok) {
    if (anchored.error === 'UNSUPPORTED') return fail('UNSUPPORTED', UNSUPPORTED_COPY[anchored.reason]);
    return fail('VALIDATION', 'Choose one of the places.');
  }
  const a = anchored.anchor;
  const moved: Suggestion = { ...s, anchor: { ...s.anchor, ...a, anchorState: 'PENDING' } };
  delete moved.anchor.markerRef;
  delete moved.anchor.commentId;
  delete moved.anchor.anchoredVersion;
  const dry = plan(page.body, page.version, [toPlanInput(moved)]).items[0]!;
  if (dry.verdict !== 'APPLY') return fail('UNSUPPORTED', dry.reason ? UNSUPPORTED_COPY[dry.reason] : 'The change can’t be applied at that place.');

  const allowed = await d.store.rateHit(`reanchor:${caller.accountId}`, LIMITS.createsPerWindow, d.platform.clock.now(), LIMITS.rateWindowMs);
  if (!allowed) return fail('RATE_LIMITED', ERROR_COPY.RATE_LIMITED);

  // Close the old highlight (it marks the wrong place, or none), then anchor afresh.
  if (s.anchor.commentId) await resolveInlineComment(d.platform.asUser, d.platform.asApp, s.anchor.commentId).catch(() => 'FAILED');
  await d.store.patch(s.id, {
    prefix: a.prefix,
    suffix: a.suffix,
    occurrenceIndex: a.occurrenceIndex,
    occurrenceCount: a.occurrenceCount,
    baseVersion: a.baseVersion,
    anchoredVersion: null,
    markerRef: null,
    commentId: null,
    anchorState: 'PENDING',
    anchorError: null,
    lastVerdict: 'APPLY',
  });
  const h = await highlight(d, moved, page, s.anchor.quote);
  await d.store.patch(s.id, h);
  await audit(d, caller, 'REANCHOR', {
    suggestionId: s.id,
    pageId,
    versionBefore: page.version,
    detail: { occurrence: a.occurrenceIndex, count: a.occurrenceCount, state: h.anchorState },
  });
  return { ok: true, suggestionId: s.id, anchorState: h.anchorState, ...(h.anchorError ? { anchorError: h.anchorError } : {}) };
}

/** A stable request id per (person, suggestion), so repeated clicks propose one revert. */
export function revertRequestId(accountId: string, suggestionId: string): string {
  const h = sha256Hex(`revert:${accountId}:${suggestionId}`);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/**
 * Propose undoing an APPLIED suggestion (plan §G.10): a new PENDING suggestion that swaps the text back, reviewed
 * like any other. Never a page-version rollback, which would discard later edits.
 */
export async function proposeRevert(
  d: Deps,
  caller: TrustedCaller,
  pageId: string,
  suggestionId: unknown,
  rawOccurrence: unknown,
  rawVersion: unknown,
): Promise<CreateResult | PlacesOk> {
  if (typeof suggestionId !== 'string') return fail('VALIDATION', 'Missing suggestion id.');
  const s = await d.store.getSuggestion(suggestionId);
  if (!s || s.pageId !== pageId) return fail('NOT_FOUND', ERROR_COPY.NOT_FOUND);
  if (s.state !== 'APPLIED') return fail('VALIDATION', 'Only accepted suggestions can be reverted.');
  if (s.anchor.quote === '' && s.replacement === '') return fail('NOT_FOUND', 'This suggestion’s text was removed by the retention policy, so it can’t be reverted here. Use the page history.');
  if (normalizeText(s.replacement) === '') return fail('UNSUPPORTED', 'This suggestion deleted text, so there is nothing to select for a revert. Use the page history.');
  const loaded = await loadEditablePage(d, pageId);
  if (!loaded.ok) return loaded;
  const page = loaded.page;
  const found = findForComposer(page.body, s.replacement);
  if (!found.ok) return fail('NOT_FOUND', 'The accepted text is no longer on the page, so there is nothing to revert. Use the page history.');

  let occurrence: number | undefined;
  if (rawOccurrence !== undefined && rawOccurrence !== null) {
    if (!Number.isInteger(rawOccurrence)) return fail('VALIDATION', 'Choose one of the places.');
    occurrence = rawOccurrence as number;
  } else if (found.occurrences.length === 1) {
    occurrence = 0;
  } else {
    // Prefer the place the suggestion was applied: the same text around it as when it was suggested.
    const loose = (x: string) => x.replace(/\s+/g, ' ');
    const tail = loose(s.anchor.prefix).slice(-20);
    const head = loose(s.anchor.suffix).slice(0, 20);
    const same = found.occurrences.filter((o) => loose(o.before).endsWith(tail) && loose(o.after).startsWith(head));
    if (same.length === 1) occurrence = same[0]!.index;
    else return { ok: true, pageVersion: page.version, quote: found.quote, occurrences: found.occurrences };
  }

  const full = `Revert of an accepted suggestion: put back “${s.anchor.quote}”.`;
  const r = await createSuggestion(d, caller, {
    pageId,
    quote: s.replacement,
    occurrence,
    pageVersion: typeof rawVersion === 'number' ? rawVersion : page.version,
    replacement: s.anchor.quote,
    reason: full.length <= LIMITS.reasonMax ? full : 'Revert of an accepted suggestion.',
    clientRequestId: revertRequestId(caller.accountId, s.id),
  });
  if (r.ok && !r.existing) await audit(d, caller, 'REVERT_PROPOSED', { suggestionId: r.suggestionId, pageId, detail: { of: s.id } });
  return r;
}
