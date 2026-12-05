// Preview and accept (plan §G.7–§G.9). The only route to a page-body write.
// Order of guards on accept: idempotent replay → authorization → single-use preview token → page lease →
// conditional claim → fresh read → re-plan with hash check → attempt row → PUT (asUser, version + 1) → record.

import type { PreviewToken, Suggestion, TrustedCaller, Verdict } from '../shared/types';
import { plan, storageHash, type PlanInput, type PlanItem, type PlanResult } from '../engine';
import { readPage, readVersion, type PageSnapshot } from '../confluence/read';
import { putPageBody, type PutResult } from '../confluence/write';
import { decisionReplyBody, replyToInlineComment, resolveInlineComment } from '../confluence/comments';
import { randomToken } from '../shared/hash';
import { isUuid, ulid } from '../shared/ids';
import { LIMITS } from '../shared/validate';
import { ERROR_COPY, NOT_OWNER, VERDICT_COPY } from '../shared/copy';
import { FLAGS } from '../shared/flags';
import { VERSION_MESSAGE_PREFIX } from '../shared/brand';
import { canReview } from './authz';
import { issueWriteCapability } from './capability';
import { audit, fail, nowIso, type Deps, type Fail } from './deps';
import { toView, type SuggestionView } from './view';

export const toPlanInput = (s: Suggestion): PlanInput => ({ id: s.id, anchor: s.anchor, replacement: s.replacement });

/** Plan each suggestion on its own (queue verdicts), so one overlap doesn't hide another's status. */
export function planEach(body: string, version: number, suggestions: readonly Suggestion[]): Map<string, PlanItem> {
  const out = new Map<string, PlanItem>();
  if (suggestions.length === 0) return out;
  const all = plan(body, version, suggestions.map(toPlanInput));
  for (const item of all.items) {
    if (item.verdict === 'CONFLICT' && item.conflict === 'OVERLAP') {
      const s = suggestions.find((x) => x.id === item.suggestionId)!;
      out.set(item.suggestionId, plan(body, version, [toPlanInput(s)]).items[0]!);
    } else {
      out.set(item.suggestionId, item);
    }
  }
  return out;
}

type AuthzFail = Fail<'FORBIDDEN'>;
async function requireReviewer(d: Deps, caller: TrustedCaller, page: PageSnapshot): Promise<AuthzFail | null> {
  const r = await canReview(d, caller, page);
  if (r.ok) return null;
  return fail('FORBIDDEN', r.why === 'NOT_OWNER' ? NOT_OWNER : VERDICT_COPY.FORBIDDEN!);
}

async function readForReview(d: Deps, pageId: string): Promise<{ ok: true; page: PageSnapshot } | Fail<'PAGE_GONE' | 'RATE_LIMITED' | 'UPSTREAM_ERROR'>> {
  const r = await readPage(d.platform.asUser, pageId);
  if (r.ok) return r;
  if (r.error === 'NOT_FOUND' || r.error === 'FORBIDDEN') return fail('PAGE_GONE', VERDICT_COPY.PAGE_GONE!);
  if (r.error === 'RATE_LIMITED') return fail('RATE_LIMITED', ERROR_COPY.RATE_LIMITED);
  return fail('UPSTREAM_ERROR', ERROR_COPY.UPSTREAM_ERROR);
}

// ───────────────────────────── preview ─────────────────────────────

export interface PreviewOk {
  ok: true;
  pageVersion: number;
  items: SuggestionView[];
  token?: string;
  expiresAt?: string;
  applyCount: number;
}

export async function preview(d: Deps, caller: TrustedCaller, pageId: string, suggestionIds: unknown): Promise<PreviewOk | Fail> {
  if (!Array.isArray(suggestionIds) || suggestionIds.length === 0 || suggestionIds.length > LIMITS.batchMax || !suggestionIds.every((x) => typeof x === 'string')) {
    return fail('VALIDATION', `Choose between 1 and ${LIMITS.batchMax} suggestions.`);
  }
  if (suggestionIds.length > 1 && !FLAGS.batchAccept) return fail('VALIDATION', 'Accept one suggestion at a time.');
  const ids = [...new Set(suggestionIds as string[])];
  const read = await readForReview(d, pageId);
  if (!read.ok) return read;
  const page = read.page;
  const denied = await requireReviewer(d, caller, page);
  if (denied) return denied;

  const rows = (await d.store.getSuggestions(ids, pageId)).filter((s) => s.state === 'PENDING');
  if (rows.length === 0) return fail('NOT_FOUND', 'These suggestions are no longer pending.');
  const result = plan(page.body, page.version, rows.map(toPlanInput));
  await cacheVerdicts(d, result.items);
  const applyIds = result.items.filter((i) => i.verdict === 'APPLY').map((i) => i.suggestionId);

  let token: string | undefined;
  let expiresAt: string | undefined;
  if (applyIds.length > 0 && result.newBodySha256) {
    token = randomToken();
    expiresAt = new Date(d.platform.clock.now() + LIMITS.previewTtlMs).toISOString();
    const t: PreviewToken = {
      token,
      accountId: caller.accountId,
      pageId,
      suggestionIds: applyIds,
      pageVersion: page.version,
      plannedSha256: result.newBodySha256,
      expiresAt,
      used: false,
    };
    await d.store.insertPreview(t);
  }
  await audit(d, caller, 'PREVIEW', { pageId, versionBefore: page.version, detail: { items: rows.length, apply: applyIds.length, token: !!token } });
  const byId = new Map(result.items.map((i) => [i.suggestionId, i]));
  return {
    ok: true,
    pageVersion: page.version,
    items: rows.map((s) => toView(s, caller.accountId, byId.get(s.id))),
    applyCount: applyIds.length,
    ...(token ? { token, expiresAt } : {}),
  };
}

async function cacheVerdicts(d: Deps, items: readonly PlanItem[]) {
  for (const i of items) {
    await d.store.patch(i.suggestionId, { lastVerdict: i.verdict, lastUnsupported: i.reason ?? null }).catch(() => undefined);
  }
}

// ───────────────────────────── accept ─────────────────────────────

export type AcceptOutcome = 'APPLIED' | 'REFUSED' | 'UNKNOWN';

export interface AcceptItem {
  id: string;
  verdict?: Verdict;
  state: Suggestion['state'];
  commentResolveState?: Suggestion['commentResolveState'];
  message?: string;
}

export interface AcceptOk {
  ok: true;
  outcome: AcceptOutcome;
  appliedVersion?: number;
  items: AcceptItem[];
  message: string;
  replayed?: boolean;
}

export type AcceptError = 'VALIDATION' | 'FORBIDDEN' | 'PREVIEW_REQUIRED' | 'PREVIEW_STALE' | 'IN_PROGRESS' | 'PAGE_GONE' | 'RATE_LIMITED' | 'UPSTREAM_ERROR' | 'NEEDS_APPROVAL' | 'DRAFT_IN_PROGRESS' | 'ALREADY_DECIDED';

export async function accept(d: Deps, caller: TrustedCaller, pageId: string, token: unknown, idempotencyKey: unknown): Promise<AcceptOk | Fail<AcceptError>> {
  if (typeof token !== 'string' || token.length < 20 || token.length > 64) return fail('PREVIEW_REQUIRED', ERROR_COPY.PREVIEW_REQUIRED);
  if (!isUuid(idempotencyKey)) return fail('VALIDATION', 'Missing request id; reload and try again.');

  // 1. Idempotent replay: the same click (or a retry of it) gets the stored outcome.
  const prior = await d.store.getAttemptByKey(caller.accountId, idempotencyKey);
  if (prior) return replay(d, caller, prior.id);

  // 2. Authorization on the trusted page, evaluated now (I-3).
  const first = await readForReview(d, pageId);
  if (!first.ok) return first;
  const denied = await requireReviewer(d, caller, first.page);
  if (denied) return denied;

  // 3. Single-use preview token bound to this account and page.
  const t = await d.store.consumePreview(token, caller.accountId, nowIso(d));
  if (!t || t.pageId !== pageId) {
    // A double click whose first request already consumed the token: answer with that request's outcome.
    const sibling = await d.store.getAttemptByKey(caller.accountId, idempotencyKey);
    if (sibling) return replay(d, caller, sibling.id);
    return fail('PREVIEW_REQUIRED', ERROR_COPY.PREVIEW_REQUIRED);
  }

  // 4. Serialize Redline's own writers on this page.
  const attemptId = ulid(d.platform.clock.now());
  if (!(await d.store.acquireLease(pageId, attemptId, d.platform.clock.now(), LIMITS.leaseTtlMs))) {
    return fail('IN_PROGRESS', ERROR_COPY.IN_PROGRESS);
  }
  try {
    return await acceptLocked(d, caller, pageId, t, attemptId, idempotencyKey);
  } finally {
    await d.store.releaseLease(pageId, attemptId).catch(() => undefined);
  }
}

async function acceptLocked(
  d: Deps,
  caller: TrustedCaller,
  pageId: string,
  t: PreviewToken,
  attemptId: string,
  idempotencyKey: string,
): Promise<AcceptOk | Fail<AcceptError>> {
  const ids = t.suggestionIds;
  const now = nowIso(d);

  // 5. Claim: PENDING → APPLYING for exactly the previewed ids.
  const claimed = await d.store.transition(ids, pageId, 'PENDING', { state: 'APPLYING', attemptId, applyingSince: now });
  if (claimed !== ids.length) {
    await revert(d, ids, pageId, attemptId);
    const rows = await d.store.getSuggestions(ids, pageId);
    if (rows.length > 0 && rows.every((s) => s.state !== 'PENDING' && s.state !== 'APPLYING')) {
      return fail('ALREADY_DECIDED', rows.every((s) => s.state === 'APPLIED') ? 'Already applied.' : 'These suggestions were already decided.');
    }
    return fail('IN_PROGRESS', ERROR_COPY.IN_PROGRESS);
  }

  // 6. Fresh read; the page must still be at the previewed version.
  const read = await readForReview(d, pageId);
  if (!read.ok) {
    await revert(d, ids, pageId, attemptId);
    return read;
  }
  const page = read.page;
  if (page.version !== t.pageVersion) {
    await revert(d, ids, pageId, attemptId);
    return fail('PREVIEW_STALE', ERROR_COPY.PREVIEW_STALE);
  }
  if (FLAGS.draftCheck && (await draftDiverges(d, page))) {
    await revert(d, ids, pageId, attemptId, 'DRAFT_IN_PROGRESS');
    return fail('DRAFT_IN_PROGRESS', VERDICT_COPY.DRAFT_IN_PROGRESS!);
  }

  // 7. Re-plan and require the exact previewed result.
  const rows = await d.store.getSuggestions(ids, pageId);
  const planned: PlanResult = plan(page.body, page.version, rows.map(toPlanInput));
  if (!planned.newBody || planned.newBodySha256 !== t.plannedSha256 || planned.items.some((i) => i.verdict !== 'APPLY')) {
    await revert(d, ids, pageId, attemptId);
    return fail('PREVIEW_STALE', ERROR_COPY.PREVIEW_STALE);
  }

  // 8. Record the attempt before writing, so an unknown outcome can be reconciled.
  const inserted = await d.store.insertAttempt({
    id: attemptId,
    pageId,
    reviewerAccountId: caller.accountId,
    suggestionIds: ids,
    baseVersion: page.version,
    expectedVersion: page.version + 1,
    plannedSha256: planned.newBodySha256,
    idempotencyKey,
    status: 'STARTED',
    createdAt: now,
  });
  if (!inserted) {
    await revert(d, ids, pageId, attemptId);
    return fail('IN_PROGRESS', ERROR_COPY.IN_PROGRESS);
  }
  for (const id of ids) await audit(d, caller, 'ACCEPT', { suggestionId: id, pageId, versionBefore: page.version, detail: { attempt: attemptId } });

  // 9. The write: as the reviewer, version + 1, never retried.
  const cap = issueWriteCapability(caller, 'review.accept');
  const t0 = Date.now();
  const put: PutResult = await putPageBody(cap, d.platform.asUser, {
    pageId,
    title: page.title,
    version: page.version + 1,
    body: planned.newBody,
    message: `${VERSION_MESSAGE_PREFIX} ${ids.length} suggestion(s)`,
  });
  console.log(`apply cid=${attemptId} page=${pageId} n=${ids.length} put=${put.kind} ms_put=${Date.now() - t0}`);

  switch (put.kind) {
    case 'OK':
      // A 200 is a confirmed write. A version other than n + 1 means another write landed in between: our full-body
      // write may have replaced it (detect-after-write, D-07b), so record it as applied with a concurrent-edit flag.
      return recordApplied(d, caller, attemptId, pageId, ids, put.version, page.version, put.version !== page.version + 1);
    case 'UNKNOWN':
      return unknownOutcome(d, caller, attemptId, put.detail);
    case 'APPROVAL':
      return refuse(d, caller, attemptId, pageId, ids, 'NEEDS_APPROVAL', 'NEEDS_APPROVAL', VERDICT_COPY.NEEDS_APPROVAL!, 'NEEDS_APPROVAL');
    case 'VERSION_CONFLICT':
      return refuse(d, caller, attemptId, pageId, ids, 'VERSION_CONFLICT', undefined, ERROR_COPY.PREVIEW_STALE, 'PREVIEW_STALE');
    case 'FORBIDDEN':
      return refuse(d, caller, attemptId, pageId, ids, 'FORBIDDEN', undefined, VERDICT_COPY.FORBIDDEN!, 'FORBIDDEN');
    case 'GONE':
      return refuse(d, caller, attemptId, pageId, ids, 'PAGE_GONE', undefined, VERDICT_COPY.PAGE_GONE!, 'PAGE_GONE');
    case 'RATE_LIMITED':
      return refuse(d, caller, attemptId, pageId, ids, 'RATE_LIMITED', undefined, ERROR_COPY.RATE_LIMITED, 'RATE_LIMITED');
    case 'BAD_REQUEST':
      return refuse(d, caller, attemptId, pageId, ids, `BAD_REQUEST_${put.status}`, undefined, ERROR_COPY.UPSTREAM_ERROR, 'UPSTREAM_ERROR');
  }
}

async function revert(d: Deps, ids: readonly string[], pageId: string, attemptId: string, verdict?: Verdict) {
  await d.store.transition(ids, pageId, 'APPLYING', { state: 'PENDING', attemptId: null, applyingSince: null, ...(verdict ? { lastVerdict: verdict } : {}) }, attemptId);
}

async function refuse(
  d: Deps,
  caller: TrustedCaller,
  attemptId: string,
  pageId: string,
  ids: readonly string[],
  code: string,
  verdict: Verdict | undefined,
  message: string,
  error: AcceptError,
): Promise<Fail<AcceptError>> {
  await d.store.finishAttempt(attemptId, ['STARTED'], 'NOT_APPLIED', code, nowIso(d));
  await revert(d, ids, pageId, attemptId, verdict);
  for (const id of ids) await audit(d, caller, 'APPLY_REFUSED', { suggestionId: id, pageId, ...(verdict ? { verdict } : {}), detail: { attempt: attemptId, code } });
  return fail(error, message);
}

/** I-4: APPLIED only after a confirmed write. */
async function recordApplied(
  d: Deps,
  caller: TrustedCaller | 'system',
  attemptId: string,
  pageId: string,
  ids: readonly string[],
  appliedVersion: number,
  versionBefore: number,
  knownConcurrent = false,
): Promise<AcceptOk> {
  const now = nowIso(d);
  const rows = await d.store.getSuggestions(ids, pageId);
  const reviewer = caller === 'system' ? (await d.store.getAttempt(attemptId))?.reviewerAccountId ?? 'system' : caller.accountId;
  let concurrent = knownConcurrent;
  try {
    if (!concurrent && FLAGS.postWriteVerify && caller !== 'system') concurrent = await concurrentWriteDetected(d, pageId, appliedVersion, attemptId);
    for (const s of rows) {
      await d.store.transition(
        [s.id],
        pageId,
        'APPLYING',
        {
          state: 'APPLIED',
          appliedVersion,
          decidedBy: reviewer,
          decidedAt: now,
          lastVerdict: concurrent ? 'CONFLICT_AFTER_WRITE' : 'APPLY',
          commentResolveState: s.anchor.commentId ? 'PENDING' : 'NONE',
          applyingSince: null,
        },
        attemptId,
      );
    }
    await d.store.finishAttempt(attemptId, ['STARTED', 'UNKNOWN'], 'APPLIED', concurrent ? `CONCURRENT_V${appliedVersion}` : undefined, now);
  } catch (err) {
    // C-7: the page changed but our bookkeeping failed. The attempt stays STARTED; the next queue load reconciles it.
    console.error(`record-applied failed attempt=${attemptId} err=${(err as Error).name}`);
    return { ok: true, outcome: 'APPLIED', appliedVersion, items: ids.map((id) => ({ id, state: 'APPLYING' })), message: `Applied to version ${appliedVersion}. Status will update shortly.` };
  }
  for (const s of rows) {
    await audit(d, caller, caller === 'system' ? 'RECONCILE' : 'APPLY_OK', {
      suggestionId: s.id,
      pageId,
      versionBefore,
      versionAfter: appliedVersion,
      verdict: concurrent ? 'CONFLICT_AFTER_WRITE' : 'APPLY',
      detail: { attempt: attemptId },
    });
  }
  if (FLAGS.decisionReplies) await replyApplied(d, caller, pageId, rows, reviewer, appliedVersion);
  const items = await resolveComments(d, caller, pageId, ids);
  const resolveFailed = items.some((i) => i.commentResolveState === 'FAILED');
  const message = concurrent
    ? VERDICT_COPY.CONFLICT_AFTER_WRITE!
    : resolveFailed
      ? `Applied to version ${appliedVersion}. The highlight couldn’t be closed and will be retried.`
      : `Applied to version ${appliedVersion}.`;
  return { ok: true, outcome: 'APPLIED', appliedVersion, items, message };
}

async function replyApplied(d: Deps, caller: TrustedCaller | 'system', pageId: string, rows: readonly Suggestion[], reviewer: string, version: number) {
  const req = caller === 'system' ? d.platform.asApp : d.platform.asUser;
  for (const s of rows) {
    if (!s.anchor.commentId) continue;
    const ok = await replyToInlineComment(req, s.anchor.commentId, decisionReplyBody({ kind: 'APPLIED', reviewerAccountId: reviewer, version }));
    await audit(d, caller, 'COMMENT_REPLY', { suggestionId: s.id, pageId, detail: { ok } });
  }
}

/** D-07b detect-after-write: does the stored version we created hold exactly our planned body? */
async function concurrentWriteDetected(d: Deps, pageId: string, version: number, attemptId: string): Promise<boolean> {
  const a = await d.store.getAttempt(attemptId);
  const r = await readPage(d.platform.asUser, pageId, { version });
  if (!a || !r.ok) return false;
  // Canonical hash: Confluence reorders macro attributes on save (S1), so raw bytes never match.
  return safeStorageHash(r.page.body) !== a.plannedSha256;
}

function safeStorageHash(body: string): string | null {
  try {
    return storageHash(body);
  } catch {
    return null;
  }
}

async function resolveComments(d: Deps, caller: TrustedCaller | 'system', pageId: string, ids: readonly string[]): Promise<AcceptItem[]> {
  const rows = await d.store.getSuggestions(ids, pageId);
  const items: AcceptItem[] = [];
  for (const s of rows) {
    let state = s.commentResolveState;
    if (s.anchor.commentId && (state === 'PENDING' || state === 'FAILED')) {
      state = await resolveInlineComment(d.platform.asUser, d.platform.asApp, s.anchor.commentId).catch(() => 'FAILED' as const);
      await d.store.patch(s.id, { commentResolveState: state }).catch(() => undefined);
      await audit(d, caller, 'COMMENT_RESOLVE', { suggestionId: s.id, pageId, detail: { result: state } });
    }
    items.push({ id: s.id, state: s.state, verdict: s.lastVerdict, commentResolveState: state });
  }
  return items;
}

async function unknownOutcome(d: Deps, caller: TrustedCaller, attemptId: string, detail: string): Promise<AcceptOk | Fail<AcceptError>> {
  await d.store.finishAttempt(attemptId, ['STARTED'], 'UNKNOWN', 'UNKNOWN_OUTCOME', nowIso(d));
  const a = await d.store.getAttempt(attemptId);
  for (const id of a?.suggestionIds ?? []) await audit(d, caller, 'APPLY_UNKNOWN', { suggestionId: id, pageId: a?.pageId, detail: { attempt: attemptId, why: detail.slice(0, 40) } });
  const r = await reconcile(d, attemptId);
  if (r === 'APPLIED') return replay(d, caller, attemptId);
  if (r === 'NOT_APPLIED') return fail('UPSTREAM_ERROR', ERROR_COPY.UPSTREAM_ERROR);
  return { ok: true, outcome: 'UNKNOWN', items: (a?.suggestionIds ?? []).map((id) => ({ id, state: 'APPLYING' })), message: ERROR_COPY.UNKNOWN_OUTCOME };
}

/** The stored outcome of an earlier attempt (idempotent replay). */
async function replay(d: Deps, caller: TrustedCaller, attemptId: string): Promise<AcceptOk | Fail<AcceptError>> {
  let a = await d.store.getAttempt(attemptId);
  if (!a) return fail('IN_PROGRESS', ERROR_COPY.IN_PROGRESS);
  if (a.status === 'STARTED' || a.status === 'UNKNOWN') {
    const ageMs = d.platform.clock.now() - Date.parse(a.createdAt);
    if (a.status === 'UNKNOWN' || ageMs > STUCK_AFTER_MS) await reconcile(d, a.id);
    a = (await d.store.getAttempt(attemptId))!;
  }
  const rows = await d.store.getSuggestions(a.suggestionIds, a.pageId);
  const items = rows.map((s) => ({ id: s.id, state: s.state, verdict: s.lastVerdict, commentResolveState: s.commentResolveState }));
  switch (a.status) {
    case 'APPLIED':
      return { ok: true, outcome: 'APPLIED', appliedVersion: a.expectedVersion, items, message: `Already applied (version ${a.expectedVersion}).`, replayed: true };
    case 'NOT_APPLIED':
      return { ok: true, outcome: 'REFUSED', items, message: 'This request was not applied. Preview again.', replayed: true };
    default:
      return { ok: true, outcome: 'UNKNOWN', items, message: ERROR_COPY.UNKNOWN_OUTCOME, replayed: true };
  }
}

// ───────────────────────────── reconcile ─────────────────────────────

export const STUCK_AFTER_MS = 2 * 60 * 1000;

/**
 * Decide an attempt whose write outcome is unknown, without re-applying (plan §G.9).
 * Applied iff the page reached the expected version and that version's body hashes to the planned body.
 */
export async function reconcile(d: Deps, attemptId: string): Promise<'APPLIED' | 'NOT_APPLIED' | 'STILL_UNKNOWN'> {
  const a = await d.store.getAttempt(attemptId);
  if (!a) return 'STILL_UNKNOWN';
  if (a.status === 'APPLIED') return 'APPLIED';
  if (a.status === 'NOT_APPLIED') return 'NOT_APPLIED';
  // A read that throws (network down right after a lost write response) leaves the outcome unknown, never an error.
  const v = await readVersion(d.platform.asUser, a.pageId).catch(() => ({ ok: false as const }));
  if (!v.ok) return 'STILL_UNKNOWN';
  if (v.version < a.expectedVersion) return markNotApplied(d, a.id, a.pageId, a.suggestionIds, 'NOT_ADVANCED');
  const r = await readPage(d.platform.asUser, a.pageId, { version: a.expectedVersion }).catch(() => ({ ok: false as const }));
  if (!r.ok) return 'STILL_UNKNOWN';
  const stored = safeStorageHash(r.page.body);
  if (stored === null) return 'STILL_UNKNOWN';
  if (stored === a.plannedSha256) {
    await recordApplied(d, 'system', a.id, a.pageId, a.suggestionIds, a.expectedVersion, a.baseVersion);
    return 'APPLIED';
  }
  return markNotApplied(d, a.id, a.pageId, a.suggestionIds, 'OTHER_WRITER');
}

async function markNotApplied(d: Deps, attemptId: string, pageId: string, ids: readonly string[], code: string): Promise<'NOT_APPLIED'> {
  await d.store.finishAttempt(attemptId, ['STARTED', 'UNKNOWN'], 'NOT_APPLIED', code, nowIso(d));
  await revert(d, ids, pageId, attemptId);
  for (const id of ids) await audit(d, 'system', 'RECONCILE', { suggestionId: id, pageId, detail: { attempt: attemptId, result: 'NOT_APPLIED', code } });
  return 'NOT_APPLIED';
}

/**
 * Lazy repair on queue load (REQ-016/042): reconcile stale attempts, free suggestions stuck in APPLYING without an
 * attempt row, and retry failed highlight resolutions.
 */
export async function repairPage(d: Deps, pageId: string): Promise<void> {
  const now = d.platform.clock.now();
  for (const a of await d.store.listOpenAttempts(pageId)) {
    if (a.status === 'UNKNOWN' || now - Date.parse(a.createdAt) > STUCK_AFTER_MS) await reconcile(d, a.id).catch(() => undefined);
  }
  for (const s of await d.store.listApplying(pageId)) {
    const stuck = s.applyingSince && now - Date.parse(s.applyingSince) > STUCK_AFTER_MS;
    if (!stuck || !s.attemptId) continue;
    if (!(await d.store.getAttempt(s.attemptId))) await revert(d, [s.id], pageId, s.attemptId);
  }
  const retries = await d.store.listCommentRetries(pageId);
  if (retries.length > 0) await resolveComments(d, 'system', pageId, retries.map((s) => s.id)).catch(() => undefined);
}

/** ⚠ S3: is there an unpublished draft that differs from the published body? Off by default (FLAGS.draftCheck). */
async function draftDiverges(d: Deps, page: PageSnapshot): Promise<boolean> {
  const r = await readPage(d.platform.asUser, page.id, { draft: true });
  return r.ok && r.page.status === 'draft' && r.page.body !== page.body;
}
