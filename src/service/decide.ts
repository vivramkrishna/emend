// Reject (reviewer) and withdraw (author). Neither ever touches the page body (REQ-013/014).

import type { Suggestion, TrustedCaller } from '../shared/types';
import { decisionReplyBody, replyToInlineComment, resolveInlineComment } from '../confluence/comments';
import { FLAGS } from '../shared/flags';
import { readPage } from '../confluence/read';
import { LIMITS, validateNote } from '../shared/validate';
import { ERROR_COPY, NOT_OWNER, VERDICT_COPY } from '../shared/copy';
import { canReview } from './authz';
import { audit, fail, nowIso, type Deps, type Fail } from './deps';

export type DecideOk = { ok: true; state: Suggestion['state']; commentResolveState: Suggestion['commentResolveState'] };
export type DecideError = 'VALIDATION' | 'NOT_FOUND' | 'FORBIDDEN' | 'IN_PROGRESS' | 'ALREADY_DECIDED' | 'UPSTREAM_ERROR';

async function finishDecision(d: Deps, caller: TrustedCaller, s: Suggestion, target: 'REJECTED' | 'WITHDRAWN', note?: string): Promise<DecideOk | Fail<DecideError>> {
  const changed = await d.store.transition([s.id], s.pageId, 'PENDING', {
    state: target,
    decidedBy: caller.accountId,
    decidedAt: nowIso(d),
    ...(note ? { decisionNote: note } : {}),
    commentResolveState: s.anchor.commentId ? 'PENDING' : 'NONE',
  });
  if (changed === 0) {
    const now = await d.store.getSuggestion(s.id);
    if (now?.state === target) return { ok: true, state: target, commentResolveState: now.commentResolveState };
    if (now?.state === 'APPLYING') return fail('IN_PROGRESS', ERROR_COPY.IN_PROGRESS);
    return fail('ALREADY_DECIDED', 'This suggestion was already decided.');
  }
  await audit(d, caller, target === 'REJECTED' ? 'REJECT' : 'WITHDRAW', { suggestionId: s.id, pageId: s.pageId, detail: { note: !!note } });
  let commentResolveState: Suggestion['commentResolveState'] = 'NONE';
  if (s.anchor.commentId) {
    if (FLAGS.decisionReplies) {
      const body = decisionReplyBody(target === 'REJECTED' ? { kind: 'REJECTED', reviewerAccountId: caller.accountId, note } : { kind: 'WITHDRAWN' });
      const replied = await replyToInlineComment(d.platform.asUser, s.anchor.commentId, body);
      await audit(d, caller, 'COMMENT_REPLY', { suggestionId: s.id, pageId: s.pageId, detail: { ok: replied } });
    }
    commentResolveState = await resolveInlineComment(d.platform.asUser, d.platform.asApp, s.anchor.commentId).catch(() => 'FAILED' as const);
    await d.store.patch(s.id, { commentResolveState }).catch(() => undefined);
    await audit(d, caller, 'COMMENT_RESOLVE', { suggestionId: s.id, pageId: s.pageId, detail: { result: commentResolveState } });
  }
  return { ok: true, state: target, commentResolveState };
}

export async function reject(d: Deps, caller: TrustedCaller, pageId: string, suggestionId: unknown, rawNote: unknown): Promise<DecideOk | Fail<DecideError>> {
  if (typeof suggestionId !== 'string') return fail('VALIDATION', 'Missing suggestion id.');
  const note = validateNote(rawNote);
  if (note.error) return fail('VALIDATION', note.error, { note: note.error });
  const s = await d.store.getSuggestion(suggestionId);
  if (!s || s.pageId !== pageId) return fail('NOT_FOUND', ERROR_COPY.NOT_FOUND);
  const page = await readPage(d.platform.asUser, pageId);
  if (!page.ok) return page.error === 'UPSTREAM_ERROR' || page.error === 'RATE_LIMITED' ? fail('UPSTREAM_ERROR', ERROR_COPY.UPSTREAM_ERROR) : fail('NOT_FOUND', ERROR_COPY.NOT_FOUND);
  const r = await canReview(d, caller, page.page);
  if (!r.ok) return fail('FORBIDDEN', r.why === 'NOT_OWNER' ? NOT_OWNER : VERDICT_COPY.FORBIDDEN!);
  return finishDecision(d, caller, s, 'REJECTED', note.value);
}

export async function withdraw(d: Deps, caller: TrustedCaller, pageId: string, suggestionId: unknown): Promise<DecideOk | Fail<DecideError>> {
  if (typeof suggestionId !== 'string') return fail('VALIDATION', 'Missing suggestion id.');
  const s = await d.store.getSuggestion(suggestionId);
  if (!s || s.pageId !== pageId) return fail('NOT_FOUND', ERROR_COPY.NOT_FOUND);
  if (s.author.accountId !== caller.accountId || caller.channel !== 'human-ui') return fail('FORBIDDEN', 'Only the person who made a suggestion can withdraw it.');
  const page = await readPage(d.platform.asUser, pageId);
  if (!page.ok) return fail('NOT_FOUND', ERROR_COPY.NOT_FOUND);
  return finishDecision(d, caller, s, 'WITHDRAWN');
}

export interface RejectManyOk {
  ok: true;
  rejected: string[];
  skipped: { id: string; message: string }[];
}

/** Reject several suggestions on one page with one note (e.g. everything that can no longer be applied). */
export async function rejectMany(d: Deps, caller: TrustedCaller, pageId: string, suggestionIds: unknown, rawNote: unknown): Promise<RejectManyOk | Fail<DecideError>> {
  if (!Array.isArray(suggestionIds) || suggestionIds.length === 0 || suggestionIds.length > LIMITS.batchMax || !suggestionIds.every((x) => typeof x === 'string')) {
    return fail('VALIDATION', `Choose between 1 and ${LIMITS.batchMax} suggestions.`);
  }
  const note = validateNote(rawNote);
  if (note.error) return fail('VALIDATION', note.error, { note: note.error });
  const page = await readPage(d.platform.asUser, pageId);
  if (!page.ok) return page.error === 'UPSTREAM_ERROR' || page.error === 'RATE_LIMITED' ? fail('UPSTREAM_ERROR', ERROR_COPY.UPSTREAM_ERROR) : fail('NOT_FOUND', ERROR_COPY.NOT_FOUND);
  const r = await canReview(d, caller, page.page);
  if (!r.ok) return fail('FORBIDDEN', r.why === 'NOT_OWNER' ? NOT_OWNER : VERDICT_COPY.FORBIDDEN!);
  const rows = await d.store.getSuggestions([...new Set(suggestionIds as string[])], pageId);
  const rejected: string[] = [];
  const skipped: { id: string; message: string }[] = [];
  for (const id of new Set(suggestionIds as string[])) {
    const s = rows.find((x) => x.id === id);
    if (!s) {
      skipped.push({ id, message: ERROR_COPY.NOT_FOUND });
      continue;
    }
    const out = await finishDecision(d, caller, s, 'REJECTED', note.value);
    if (out.ok) rejected.push(id);
    else skipped.push({ id, message: out.message });
  }
  return { ok: true, rejected, skipped };
}
