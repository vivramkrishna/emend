// Repository contract. Two implementations: SqlStore (Forge SQL, production) and MemoryStore (tests).
// Every state change is a conditional update that reports how many rows it changed, so callers can claim
// work atomically (decision D-03).

import type {
  ApplyAttempt,
  AttemptStatus,
  AuditEvent,
  PreviewToken,
  Channel,
  ReviewerPolicy,
  Suggestion,
  SuggestionState,
  UnsupportedReason,
  Verdict,
} from '../shared/types';

export interface Cursor {
  createdAt: string;
  id: string;
}

export interface SuggestionPatch {
  state?: SuggestionState;
  lastVerdict?: Verdict | null;
  lastUnsupported?: UnsupportedReason | null;
  decidedBy?: string | null;
  decidedAt?: string | null;
  decisionNote?: string | null;
  appliedVersion?: number | null;
  attemptId?: string | null;
  applyingSince?: string | null;
  commentResolveState?: Suggestion['commentResolveState'];
  anchoredVersion?: number | null;
  markerRef?: string | null;
  commentId?: string | null;
  anchorState?: Suggestion['anchor']['anchorState'];
  anchorError?: string | null;
  /** Re-anchoring (author picks the occurrence again): the quote stays, its place changes. */
  prefix?: string;
  suffix?: string;
  occurrenceIndex?: number;
  occurrenceCount?: number;
  baseVersion?: number;
}

export interface PagePending {
  pageId: string;
  spaceId: string;
  pending: number;
  oldestAt: string;
}

export interface StateCount {
  state: SuggestionState;
  channel: Channel;
  n: number;
}

export interface Settings {
  policy: ReviewerPolicy;
  demoPageIds: string[];
}

export interface Store {
  migrate(): Promise<void>;

  /** Inserts unless (author, clientRequestId) exists; then returns the existing row. */
  insertSuggestion(s: Suggestion): Promise<{ inserted: boolean; row: Suggestion }>;
  getSuggestion(id: string): Promise<Suggestion | null>;
  getSuggestions(ids: readonly string[], pageId: string): Promise<Suggestion[]>;
  listByPage(pageId: string, states: readonly SuggestionState[], limit: number, after?: Cursor): Promise<Suggestion[]>;
  countByPage(pageId: string, state: SuggestionState): Promise<number>;
  /**
   * Conditional update: only rows in `ids` on `pageId` whose state is `from` change. Returns the number changed.
   * With `attemptId`, rows must also carry that attempt id.
   */
  transition(ids: readonly string[], pageId: string, from: SuggestionState, patch: SuggestionPatch, attemptId?: string): Promise<number>;
  /** Unconditional patch of non-state fields (verdict cache, anchor, comment state). */
  patch(id: string, patch: Omit<SuggestionPatch, 'state'>): Promise<void>;
  listApplying(pageId: string): Promise<Suggestion[]>;
  listCommentRetries(pageId: string): Promise<Suggestion[]>;

  insertAttempt(a: ApplyAttempt): Promise<boolean>;
  getAttempt(id: string): Promise<ApplyAttempt | null>;
  getAttemptByKey(reviewerAccountId: string, idempotencyKey: string): Promise<ApplyAttempt | null>;
  finishAttempt(id: string, from: readonly AttemptStatus[], status: AttemptStatus, errorCode: string | undefined, finishedAt: string): Promise<number>;
  listOpenAttempts(pageId: string): Promise<ApplyAttempt[]>;

  /** True if the lease was taken (no live lease held by another attempt). */
  acquireLease(pageId: string, attemptId: string, nowMs: number, ttlMs: number): Promise<boolean>;
  releaseLease(pageId: string, attemptId: string): Promise<void>;

  insertPreview(t: PreviewToken): Promise<void>;
  /** Marks the token used and returns it, only if it is unused, unexpired and belongs to the account. */
  consumePreview(token: string, accountId: string, nowIso: string): Promise<PreviewToken | null>;

  audit(e: AuditEvent): Promise<void>;
  listAudit(filter: { suggestionId?: string; pageId?: string }): Promise<AuditEvent[]>;

  getSettings(): Promise<Settings>;
  setPolicy(policy: ReviewerPolicy, nowIso: string): Promise<void>;
  setDemoPageIds(ids: string[], nowIso: string): Promise<void>;

  /** Counts one hit in the fixed window; returns false once the limit is exceeded. */
  rateHit(bucket: string, limit: number, nowMs: number, windowMs: number): Promise<boolean>;

  /** Pages with PENDING suggestions, oldest waiting first (admin overview). */
  pendingSummary(limit: number): Promise<PagePending[]>;
  /** Suggestion counts by state and channel (admin overview). */
  stateCounts(): Promise<StateCount[]>;
  /** Pages with work for the maintenance trigger: open attempts, APPLYING rows, or highlight resolutions to retry. */
  maintenancePages(limit: number): Promise<string[]>;

  deleteDemoSuggestions(pageIds: readonly string[]): Promise<number>;
  /** NFR-06: null content of suggestions decided before `decidedBefore`; drop old audit rows and expired tokens. */
  purge(decidedBeforeIso: string, auditBeforeIso: string, nowIso: string): Promise<void>;
}
