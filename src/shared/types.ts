// Shared contracts (plan §F.2). Plain data only: no Forge imports.

export type SuggestionState = 'PENDING' | 'APPLYING' | 'APPLIED' | 'REJECTED' | 'WITHDRAWN' | 'ORPHANED';

export type Verdict =
  | 'APPLY'
  | 'CONFLICT'
  | 'AMBIGUOUS'
  | 'UNSUPPORTED'
  | 'NEEDS_APPROVAL'
  | 'DRAFT_IN_PROGRESS'
  | 'FORBIDDEN'
  | 'PAGE_GONE'
  | 'CONFLICT_AFTER_WRITE';

export type UnsupportedReason =
  | 'CROSSES_BLOCK'
  | 'CROSSES_LINK_BOUNDARY'
  | 'CROSSES_COMMENT_MARKER'
  | 'INSIDE_MACRO'
  | 'INSIDE_CODE'
  | 'CONTAINS_INLINE_OBJECT'
  | 'PAGE_TOO_LARGE'
  | 'LIVE_DOC'
  | 'NOT_A_PAGE'
  | 'MALFORMED_STORAGE';

export type ConflictReason = 'TEXT_CHANGED' | 'NOT_FOUND' | 'COUNT_CHANGED' | 'CONTEXT_CHANGED' | 'OVERLAP';

export type OpError =
  | 'UNKNOWN_OUTCOME'
  | 'RATE_LIMITED'
  | 'UPSTREAM_ERROR'
  | 'VALIDATION'
  | 'PREVIEW_REQUIRED'
  | 'PREVIEW_STALE'
  | 'IN_PROGRESS'
  | 'NOT_FOUND'
  | 'NEEDS_CONSENT';

export type Channel = 'human-ui' | 'agent-action';

/** Built ONLY from resolver/action context, never from a payload. */
export interface TrustedCaller {
  accountId: string;
  accountType: 'licensed' | 'unlicensed' | 'customer' | 'anonymous' | 'unknown';
  channel: Channel;
  moduleKey?: string;
}

export interface Author {
  accountId: string;
  channel: Channel;
  /** Agent-declared, untrusted, shown as "declared by agent". */
  agentLabel?: string;
}

export type AnchorState = 'ANCHORED' | 'UNANCHORED' | 'PENDING';

export interface Anchor {
  quote: string;
  quoteHash: string;
  prefix: string;
  suffix: string;
  occurrenceIndex: number;
  occurrenceCount: number;
  baseVersion: number;
  anchoredVersion?: number;
  markerRef?: string;
  commentId?: string;
  anchorState: AnchorState;
  anchorError?: string;
}

export interface Evidence {
  url?: string;
}

export interface Suggestion {
  id: string;
  pageId: string;
  spaceId: string;
  state: SuggestionState;
  lastVerdict?: Verdict;
  lastUnsupported?: UnsupportedReason;
  author: Author;
  anchor: Anchor;
  replacement: string;
  reason: string;
  evidence: Evidence;
  clientRequestId: string;
  createdAt: string;
  updatedAt: string;
  decidedBy?: string;
  decidedAt?: string;
  decisionNote?: string;
  appliedVersion?: number;
  attemptId?: string;
  applyingSince?: string;
  commentResolveState: 'NONE' | 'PENDING' | 'DONE' | 'FAILED';
  isDemo: boolean;
  rowVersion: number;
}

export type AttemptStatus = 'STARTED' | 'APPLIED' | 'NOT_APPLIED' | 'UNKNOWN';

export interface ApplyAttempt {
  id: string;
  pageId: string;
  reviewerAccountId: string;
  suggestionIds: string[];
  baseVersion: number;
  expectedVersion: number;
  plannedSha256: string;
  idempotencyKey: string;
  status: AttemptStatus;
  errorCode?: string;
  createdAt: string;
  finishedAt?: string;
}

export type AuditType =
  | 'CREATE'
  | 'ANCHOR'
  | 'PREVIEW'
  | 'ACCEPT'
  | 'APPLY_OK'
  | 'APPLY_REFUSED'
  | 'APPLY_UNKNOWN'
  | 'RECONCILE'
  | 'REJECT'
  | 'WITHDRAW'
  | 'COMMENT_RESOLVE'
  | 'COMMENT_REPLY'
  | 'COMMENT_REOPEN'
  | 'LIVE_CHECK'
  | 'REANCHOR'
  | 'REVERT_PROPOSED'
  | 'SETTINGS'
  | 'DEMO'
  | 'ORPHAN';

export interface AuditEvent {
  id: string;
  at: string;
  actorAccountId: string;
  channel: Channel | 'system';
  type: AuditType;
  suggestionId?: string;
  pageId?: string;
  versionBefore?: number;
  versionAfter?: number;
  verdict?: Verdict;
  /** Ids, counts, hashes and codes only. Never page content. */
  detail?: Record<string, string | number | boolean>;
}

export type ReviewerPolicy = 'EDITORS' | 'OWNER_ONLY';

export interface PreviewToken {
  token: string;
  accountId: string;
  pageId: string;
  suggestionIds: string[];
  pageVersion: number;
  plannedSha256: string;
  expiresAt: string;
  used: boolean;
}
