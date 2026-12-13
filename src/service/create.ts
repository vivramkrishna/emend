// Proposing edits: composer lookup and suggestion creation. Shared by the human UI and agent intake.
// Never writes the page body (REQ-004); the only page change is the highlight Confluence adds for the comment.

import type { Suggestion, TrustedCaller, UnsupportedReason } from '../shared/types';
import { buildAnchor, findForComposer, occurrenceInMarker, plan, type OccurrenceView } from '../engine';
import { readPage, type PageSnapshot } from '../confluence/read';
import { commentBody, createInlineComment, resolveInlineComment } from '../confluence/comments';
import { ulid, isUuid } from '../shared/ids';
import { LIMITS, validateAgentLabel, validateEvidenceUrl, validateQuote, validateReason, validateReplacement, type FieldErrors } from '../shared/validate';
import { ERROR_COPY, NOT_IN_PAGE, UNSUPPORTED_COPY, ambiguousCopy } from '../shared/copy';
import { normalizeText } from '../engine/normalize';
import { canPropose } from './authz';
import { audit, fail, nowIso, type Deps, type Fail } from './deps';

export type PageError = 'NOT_FOUND' | 'FORBIDDEN' | 'UNSUPPORTED' | 'UPSTREAM_ERROR' | 'RATE_LIMITED';

/** Read the published page as the caller and refuse what Emend can't edit. */
export async function loadEditablePage(d: Deps, pageId: string): Promise<{ ok: true; page: PageSnapshot } | (Fail<PageError> & { reason?: UnsupportedReason })> {
  const r = await readPage(d.platform.asUser, pageId);
  if (!r.ok) {
    if (r.error === 'NOT_FOUND' || r.error === 'FORBIDDEN') return fail('NOT_FOUND', ERROR_COPY.NOT_FOUND);
    if (r.error === 'RATE_LIMITED') return fail('RATE_LIMITED', ERROR_COPY.RATE_LIMITED);
    return fail('UPSTREAM_ERROR', ERROR_COPY.UPSTREAM_ERROR);
  }
  if (r.page.subtype === 'live') return { ...fail('UNSUPPORTED', UNSUPPORTED_COPY.LIVE_DOC), reason: 'LIVE_DOC' };
  return { ok: true, page: r.page };
}

export interface ComposerView {
  ok: true;
  pageVersion: number;
  title: string;
  quote: string;
  occurrences: OccurrenceView[];
}

export async function composerInit(
  d: Deps,
  caller: TrustedCaller,
  pageId: string,
  contentType: string | undefined,
  selectedText: unknown,
): Promise<ComposerView | (Fail & { reason?: UnsupportedReason })> {
  if (!canPropose(caller)) return fail('FORBIDDEN', 'Only licensed Confluence users can suggest edits.');
  if (contentType !== undefined && contentType !== 'page') return { ...fail('UNSUPPORTED', UNSUPPORTED_COPY.NOT_A_PAGE), reason: 'NOT_A_PAGE' };
  const q = validateQuote(selectedText);
  if (!q.value) return fail('VALIDATION', q.error!);
  const loaded = await loadEditablePage(d, pageId);
  if (!loaded.ok) return loaded;
  const found = findForComposer(loaded.page.body, q.value);
  if (!found.ok) {
    if (found.error === 'UNSUPPORTED') return { ...fail('UNSUPPORTED', UNSUPPORTED_COPY[found.reason]), reason: found.reason };
    if (found.error === 'NOT_FOUND' && found.reason) return { ...fail('UNSUPPORTED', UNSUPPORTED_COPY[found.reason]), reason: found.reason };
    return fail('NOT_FOUND', NOT_IN_PAGE);
  }
  return { ok: true, pageVersion: loaded.page.version, title: loaded.page.title, quote: found.quote, occurrences: found.occurrences };
}

export interface CreateInput {
  pageId: string;
  quote: unknown;
  occurrence?: unknown;
  pageVersion?: unknown;
  replacement: unknown;
  reason: unknown;
  evidenceUrl?: unknown;
  agentLabel?: unknown;
  clientRequestId: unknown;
  isDemo?: boolean;
}

export interface Candidate {
  occurrence: number;
  before: string;
  after: string;
}

export type CreateResult =
  | { ok: true; suggestionId: string; anchorState: Suggestion['anchor']['anchorState']; anchorError?: string; existing: boolean }
  | (Fail<'VALIDATION' | 'FORBIDDEN' | 'RATE_LIMITED' | 'LIMIT' | 'AMBIGUOUS' | 'CONFLICT' | PageError> & {
      reason?: UnsupportedReason;
      count?: number;
      candidates?: Candidate[];
      /** The page version `candidates` were read at; pass it back with the chosen occurrence. */
      pageVersion?: number;
    });

function candidatesOf(body: string, quote: string): Candidate[] {
  const f = findForComposer(body, quote);
  return f.ok ? f.occurrences.map((o) => ({ occurrence: o.index, before: o.before.slice(-40), after: o.after.slice(0, 40) })) : [];
}

export async function createSuggestion(d: Deps, caller: TrustedCaller, input: CreateInput): Promise<CreateResult> {
  if (!canPropose(caller)) return fail('FORBIDDEN', 'Only licensed Confluence users can suggest edits.');

  const errors: FieldErrors = {};
  const q = validateQuote(input.quote);
  const r = validateReplacement(input.replacement);
  const why = validateReason(input.reason);
  const ev = validateEvidenceUrl(input.evidenceUrl);
  const label = caller.channel === 'agent-action' ? validateAgentLabel(input.agentLabel) : {};
  if (q.error) errors.quote = q.error;
  if (r.error) errors.replacement = r.error;
  if (why.error) errors.reason = why.error;
  if (ev.error) errors.evidenceUrl = ev.error;
  if (label.error) errors.agentLabel = label.error;
  if (q.value !== undefined && r.value !== undefined && normalizeText(r.value) === q.value) {
    errors.replacement = 'The replacement is the same as the selected text.';
  }
  const occurrence = input.occurrence;
  if (occurrence !== undefined && occurrence !== null && !(Number.isInteger(occurrence) && (occurrence as number) >= 0)) {
    errors.occurrence = 'Choose which occurrence to change.';
  }
  if (!isUuid(input.clientRequestId)) return fail('VALIDATION', 'Missing request id; reload and try again.');
  if (Object.keys(errors).length > 0) return fail('VALIDATION', ERROR_COPY.VALIDATION, errors as Record<string, string>);
  const quote = q.value!;
  const occ = occurrence === undefined || occurrence === null ? undefined : (occurrence as number);

  const loaded = await loadEditablePage(d, input.pageId);
  if (!loaded.ok) return loaded;
  const page = loaded.page;

  // The composer showed occurrences at `pageVersion`. If the page moved on, only a unique quote can be re-anchored.
  const shownVersion = typeof input.pageVersion === 'number' ? input.pageVersion : undefined;
  const pageMoved = shownVersion !== undefined && shownVersion !== page.version;
  const anchored = buildAnchor(page.body, page.version, quote, pageMoved ? undefined : occ);
  if (!anchored.ok) {
    if (anchored.error === 'UNSUPPORTED') return { ...fail('UNSUPPORTED', UNSUPPORTED_COPY[anchored.reason!]), reason: anchored.reason };
    if (anchored.error === 'NOT_FOUND') return fail('NOT_FOUND', NOT_IN_PAGE);
    const candidates = candidatesOf(page.body, quote);
    if (pageMoved) return { ...fail('CONFLICT', 'The page changed while you were writing. Choose the occurrence again.'), count: anchored.count, candidates, pageVersion: page.version };
    return {
      ...fail('AMBIGUOUS', `${ambiguousCopy(anchored.count)} Call again with occurrence = 0…${(anchored.count ?? 1) - 1}.`),
      count: anchored.count,
      candidates,
      pageVersion: page.version,
    };
  }

  // Refuse now, not at review time, if the change itself could never be applied (e.g. it straddles a highlight edge).
  const dryRun = plan(page.body, page.version, [{ id: 'dry-run', anchor: anchored.anchor, replacement: r.value! }]).items[0];
  if (dryRun?.verdict === 'UNSUPPORTED' && dryRun.reason) {
    return { ...fail('UNSUPPORTED', UNSUPPORTED_COPY[dryRun.reason]), reason: dryRun.reason };
  }

  const pending = await d.store.countByPage(page.id, 'PENDING');
  if (pending >= LIMITS.pendingPerPage) return fail('LIMIT', `This page already has ${LIMITS.pendingPerPage} pending suggestions. Review some first.`);
  const allowed = await d.store.rateHit(`create:${caller.accountId}`, LIMITS.createsPerWindow, d.platform.clock.now(), LIMITS.rateWindowMs);
  if (!allowed) return fail('RATE_LIMITED', ERROR_COPY.RATE_LIMITED);

  const now = nowIso(d);
  const a = anchored.anchor;
  const s: Suggestion = {
    id: ulid(d.platform.clock.now()),
    pageId: page.id,
    spaceId: page.spaceId,
    state: 'PENDING',
    author: { accountId: caller.accountId, channel: caller.channel, ...(label.value ? { agentLabel: label.value } : {}) },
    anchor: { ...a, anchorState: 'PENDING' },
    replacement: r.value!,
    reason: why.value!,
    evidence: ev.value ? { url: ev.value } : {},
    clientRequestId: String(input.clientRequestId),
    createdAt: now,
    updatedAt: now,
    commentResolveState: 'NONE',
    isDemo: input.isDemo === true,
    rowVersion: 1,
  };
  const ins = await d.store.insertSuggestion(s);
  if (!ins.inserted) {
    return { ok: true, suggestionId: ins.row.id, anchorState: ins.row.anchor.anchorState, anchorError: ins.row.anchor.anchorError, existing: true };
  }
  await audit(d, caller, 'CREATE', {
    suggestionId: s.id,
    pageId: page.id,
    versionBefore: page.version,
    detail: { quoteLen: a.quote.length, replacementLen: s.replacement.length, evidence: !!s.evidence.url, agent: caller.channel === 'agent-action' },
  });

  const anchor = await highlight(d, s, page, typeof input.quote === 'string' ? input.quote.trim() : quote);
  await d.store.patch(s.id, anchor);
  await audit(d, caller, 'ANCHOR', {
    suggestionId: s.id,
    pageId: page.id,
    detail: { state: anchor.anchorState, ...(anchor.anchorError ? { error: anchor.anchorError } : {}) },
  });
  return { ok: true, suggestionId: s.id, anchorState: anchor.anchorState, ...(anchor.anchorError ? { anchorError: anchor.anchorError } : {}), existing: false };
}

export interface AnchorPatch {
  anchorState: 'ANCHORED' | 'UNANCHORED';
  anchorError?: string;
  commentId?: string;
  markerRef?: string;
  anchoredVersion?: number;
}

/** Create the inline-comment highlight, then confirm it landed on the chosen occurrence. Failure never loses the suggestion. */
export async function highlight(d: Deps, s: Suggestion, page: PageSnapshot, rawSelection: string): Promise<AnchorPatch> {
  let created;
  try {
    created = await createInlineComment(d.platform.asUser, {
      pageId: page.id,
      body: commentBody({ replacement: s.replacement, reason: s.reason, authorAccountId: s.author.accountId, agentLabel: s.author.agentLabel }),
      textSelection: rawSelection,
      matchCount: s.anchor.occurrenceCount,
      matchIndex: s.anchor.occurrenceIndex,
    });
  } catch {
    return { anchorState: 'UNANCHORED', anchorError: 'COMMENT_CREATE_ERROR' };
  }
  if (!created.ok) return { anchorState: 'UNANCHORED', anchorError: created.code };
  if (!created.markerRef) return { anchorState: 'ANCHORED', commentId: created.id, anchorError: 'NO_MARKER_REF' };

  const after = await readPage(d.platform.asUser, page.id);
  if (!after.ok) return { anchorState: 'ANCHORED', commentId: created.id, markerRef: created.markerRef, anchorError: 'UNVERIFIED' };
  const found = occurrenceInMarker(after.page.body, s.anchor.quote, created.markerRef);
  if (!found) return { anchorState: 'ANCHORED', commentId: created.id, markerRef: created.markerRef, anchorError: 'UNVERIFIED' };
  if (found.index !== s.anchor.occurrenceIndex || found.count !== s.anchor.occurrenceCount) {
    // The highlight is on a different occurrence than the author chose. Close it rather than mislead reviewers.
    await resolveInlineComment(d.platform.asUser, d.platform.asApp, created.id);
    return { anchorState: 'UNANCHORED', anchorError: 'WRONG_OCCURRENCE' };
  }
  const sameContext = found.prefix === s.anchor.prefix && found.suffix === s.anchor.suffix;
  return {
    anchorState: 'ANCHORED',
    commentId: created.id,
    markerRef: created.markerRef,
    ...(sameContext ? { anchoredVersion: after.page.version } : {}),
  };
}
