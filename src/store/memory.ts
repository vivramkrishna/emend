// In-memory Store with the same semantics as SqlStore (uniqueness, conditional updates, affected counts).
// Used by service tests and the offline bench. Not a substitute for live evidence.

import type { ApplyAttempt, AttemptStatus, AuditEvent, PreviewToken, ReviewerPolicy, Suggestion, SuggestionState } from '../shared/types';
import type { Cursor, PagePending, Settings, StateCount, Store, SuggestionPatch } from './store';

const clone = <T>(x: T): T => structuredClone(x);

export class MemoryStore implements Store {
  suggestions = new Map<string, Suggestion>();
  attempts = new Map<string, ApplyAttempt>();
  leases = new Map<string, { attemptId: string; expiresAt: number }>();
  previews = new Map<string, PreviewToken>();
  events: AuditEvent[] = [];
  settings: Settings = { policy: 'EDITORS', demoPageIds: [] };
  rate = new Map<string, number>();
  /** Test hook: throw on the next call of the named method. */
  failNext = new Set<keyof Store>();
  /** Test hook: throw whenever this returns true for a call. */
  failWhen?: (method: keyof Store, args: unknown[]) => boolean;

  private maybeFail(name: keyof Store, ...args: unknown[]) {
    if (this.failNext.delete(name)) throw new Error(`injected failure: ${String(name)}`);
    if (this.failWhen?.(name, args)) throw new Error(`injected failure: ${String(name)}`);
  }

  async migrate() {}

  async insertSuggestion(s: Suggestion) {
    this.maybeFail('insertSuggestion');
    for (const row of this.suggestions.values()) {
      if (row.author.accountId === s.author.accountId && row.clientRequestId === s.clientRequestId) return { inserted: false, row: clone(row) };
    }
    this.suggestions.set(s.id, clone(s));
    return { inserted: true, row: clone(s) };
  }

  async getSuggestion(id: string) {
    const s = this.suggestions.get(id);
    return s ? clone(s) : null;
  }

  async getSuggestions(ids: readonly string[], pageId: string) {
    return ids.map((id) => this.suggestions.get(id)).filter((s): s is Suggestion => !!s && s.pageId === pageId).map(clone);
  }

  async listByPage(pageId: string, states: readonly SuggestionState[], limit: number, after?: Cursor) {
    return [...this.suggestions.values()]
      .filter((s) => s.pageId === pageId && states.includes(s.state))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))
      .filter((s) => !after || s.createdAt > after.createdAt || (s.createdAt === after.createdAt && s.id > after.id))
      .slice(0, limit)
      .map(clone);
  }

  async countByPage(pageId: string, state: SuggestionState) {
    return [...this.suggestions.values()].filter((s) => s.pageId === pageId && s.state === state).length;
  }

  async transition(ids: readonly string[], pageId: string, from: SuggestionState, patch: SuggestionPatch, attemptId?: string) {
    this.maybeFail('transition', ids, pageId, from, patch, attemptId);
    let n = 0;
    for (const id of ids) {
      const s = this.suggestions.get(id);
      if (!s || s.pageId !== pageId || s.state !== from) continue;
      if (attemptId !== undefined && s.attemptId !== attemptId) continue;
      applyPatch(s, patch);
      n++;
    }
    return n;
  }

  async patch(id: string, patch: Omit<SuggestionPatch, 'state'>) {
    this.maybeFail('patch');
    const s = this.suggestions.get(id);
    if (s) applyPatch(s, patch);
  }

  async listApplying(pageId: string) {
    return [...this.suggestions.values()].filter((s) => s.pageId === pageId && s.state === 'APPLYING').map(clone);
  }

  async listCommentRetries(pageId: string) {
    return [...this.suggestions.values()]
      .filter((s) => s.pageId === pageId && (s.commentResolveState === 'FAILED' || s.commentResolveState === 'PENDING') && s.state !== 'PENDING' && s.state !== 'APPLYING')
      .map(clone);
  }

  async insertAttempt(a: ApplyAttempt) {
    this.maybeFail('insertAttempt');
    if (this.attempts.has(a.id)) return false;
    for (const x of this.attempts.values()) {
      if (x.reviewerAccountId === a.reviewerAccountId && x.idempotencyKey === a.idempotencyKey) return false;
    }
    this.attempts.set(a.id, clone(a));
    return true;
  }

  async getAttempt(id: string) {
    const a = this.attempts.get(id);
    return a ? clone(a) : null;
  }

  async getAttemptByKey(reviewerAccountId: string, idempotencyKey: string) {
    for (const a of this.attempts.values()) {
      if (a.reviewerAccountId === reviewerAccountId && a.idempotencyKey === idempotencyKey) return clone(a);
    }
    return null;
  }

  async finishAttempt(id: string, from: readonly AttemptStatus[], status: AttemptStatus, errorCode: string | undefined, finishedAt: string) {
    this.maybeFail('finishAttempt');
    const a = this.attempts.get(id);
    if (!a || !from.includes(a.status)) return 0;
    a.status = status;
    a.errorCode = errorCode;
    a.finishedAt = finishedAt;
    return 1;
  }

  async listOpenAttempts(pageId: string) {
    return [...this.attempts.values()].filter((a) => a.pageId === pageId && (a.status === 'STARTED' || a.status === 'UNKNOWN')).map(clone);
  }

  async acquireLease(pageId: string, attemptId: string, nowMs: number, ttlMs: number) {
    const l = this.leases.get(pageId);
    if (l && l.expiresAt > nowMs && l.attemptId !== attemptId) return false;
    this.leases.set(pageId, { attemptId, expiresAt: nowMs + ttlMs });
    return true;
  }

  async releaseLease(pageId: string, attemptId: string) {
    if (this.leases.get(pageId)?.attemptId === attemptId) this.leases.delete(pageId);
  }

  async insertPreview(t: PreviewToken) {
    this.previews.set(t.token, clone(t));
  }

  async consumePreview(token: string, accountId: string, nowIso: string) {
    const t = this.previews.get(token);
    if (!t || t.used || t.accountId !== accountId || t.expiresAt <= nowIso) return null;
    t.used = true;
    return clone(t);
  }

  async audit(e: AuditEvent) {
    this.maybeFail('audit');
    this.events.push(clone(e));
  }

  async listAudit(filter: { suggestionId?: string; pageId?: string }) {
    return this.events.filter((e) => (!filter.suggestionId || e.suggestionId === filter.suggestionId) && (!filter.pageId || e.pageId === filter.pageId)).map(clone);
  }

  async getSettings() {
    return clone(this.settings);
  }

  async setPolicy(policy: ReviewerPolicy, _nowIso?: string) {
    this.settings.policy = policy;
  }

  async setDemoPageIds(ids: string[]) {
    this.settings.demoPageIds = [...ids];
  }

  async rateHit(bucket: string, limit: number, nowMs: number, windowMs: number) {
    const key = `${bucket}:${Math.floor(nowMs / windowMs)}`;
    const n = (this.rate.get(key) ?? 0) + 1;
    this.rate.set(key, n);
    return n <= limit;
  }

  async pendingSummary(limit: number): Promise<PagePending[]> {
    const by = new Map<string, PagePending>();
    for (const s of this.suggestions.values()) {
      if (s.state !== 'PENDING') continue;
      const k = `${s.pageId}|${s.spaceId}`;
      const cur = by.get(k);
      if (!cur) by.set(k, { pageId: s.pageId, spaceId: s.spaceId, pending: 1, oldestAt: s.createdAt });
      else {
        cur.pending++;
        if (s.createdAt < cur.oldestAt) cur.oldestAt = s.createdAt;
      }
    }
    return [...by.values()].sort((a, b) => a.oldestAt.localeCompare(b.oldestAt) || a.pageId.localeCompare(b.pageId)).slice(0, Math.max(1, Math.floor(limit)));
  }

  async stateCounts(): Promise<StateCount[]> {
    const by = new Map<string, StateCount>();
    for (const s of this.suggestions.values()) {
      const k = `${s.state}|${s.author.channel}`;
      const cur = by.get(k);
      if (cur) cur.n++;
      else by.set(k, { state: s.state, channel: s.author.channel, n: 1 });
    }
    return [...by.values()].sort((a, b) => a.state.localeCompare(b.state) || a.channel.localeCompare(b.channel));
  }

  async maintenancePages(limit: number): Promise<string[]> {
    const ids = new Set<string>();
    for (const a of this.attempts.values()) if (a.status === 'STARTED' || a.status === 'UNKNOWN') ids.add(a.pageId);
    for (const s of this.suggestions.values()) {
      const retry = (s.commentResolveState === 'FAILED' || s.commentResolveState === 'PENDING') && s.state !== 'PENDING' && s.state !== 'APPLYING';
      if (s.state === 'APPLYING' || retry) ids.add(s.pageId);
    }
    return [...ids].sort().slice(0, Math.max(1, Math.floor(limit)));
  }

  async deleteDemoSuggestions(pageIds: readonly string[]) {
    let n = 0;
    for (const [id, s] of this.suggestions) {
      if (s.isDemo && pageIds.includes(s.pageId)) {
        this.suggestions.delete(id);
        n++;
      }
    }
    return n;
  }

  async purge(decidedBeforeIso: string, auditBeforeIso: string, nowIso: string) {
    for (const s of this.suggestions.values()) {
      if (s.decidedAt && s.decidedAt < decidedBeforeIso) {
        s.anchor.quote = '';
        s.anchor.prefix = '';
        s.anchor.suffix = '';
        s.replacement = '';
        s.reason = '';
        s.evidence = {};
        delete s.decisionNote;
      }
    }
    this.events = this.events.filter((e) => e.at >= auditBeforeIso);
    for (const [k, t] of this.previews) if (t.expiresAt <= nowIso) this.previews.delete(k);
  }
}

function applyPatch(s: Suggestion, p: SuggestionPatch) {
  const set = <K extends keyof Suggestion>(k: K, v: Suggestion[K] | null | undefined) => {
    if (v === undefined) return;
    if (v === null) delete s[k];
    else s[k] = v;
  };
  if (p.state !== undefined) s.state = p.state;
  set('lastVerdict', p.lastVerdict);
  set('lastUnsupported', p.lastUnsupported);
  set('decidedBy', p.decidedBy);
  set('decidedAt', p.decidedAt);
  set('decisionNote', p.decisionNote);
  set('appliedVersion', p.appliedVersion);
  set('attemptId', p.attemptId);
  set('applyingSince', p.applyingSince);
  if (p.commentResolveState !== undefined) s.commentResolveState = p.commentResolveState;
  const a = s.anchor;
  if (p.anchoredVersion !== undefined) {
    if (p.anchoredVersion === null) delete a.anchoredVersion;
    else a.anchoredVersion = p.anchoredVersion;
  }
  if (p.markerRef !== undefined) {
    if (p.markerRef === null) delete a.markerRef;
    else a.markerRef = p.markerRef;
  }
  if (p.commentId !== undefined) {
    if (p.commentId === null) delete a.commentId;
    else a.commentId = p.commentId;
  }
  if (p.anchorState !== undefined) a.anchorState = p.anchorState;
  if (p.prefix !== undefined) a.prefix = p.prefix;
  if (p.suffix !== undefined) a.suffix = p.suffix;
  if (p.occurrenceIndex !== undefined) a.occurrenceIndex = p.occurrenceIndex;
  if (p.occurrenceCount !== undefined) a.occurrenceCount = p.occurrenceCount;
  if (p.baseVersion !== undefined) a.baseVersion = p.baseVersion;
  if (p.anchorError !== undefined) {
    if (p.anchorError === null) delete a.anchorError;
    else a.anchorError = p.anchorError;
  }
  s.rowVersion += 1;
  s.updatedAt = new Date(Date.now()).toISOString();
}
