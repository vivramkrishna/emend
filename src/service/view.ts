// What the UI and agents see of a suggestion. Built from stored rows plus a live verdict.

import type { PlanItem } from '../engine';
import type { Suggestion, Verdict } from '../shared/types';
import { CONFLICT_COPY, UNSUPPORTED_COPY, VERDICT_COPY, VERDICT_LABEL, ambiguousCopy } from '../shared/copy';

export interface SuggestionView {
  id: string;
  state: Suggestion['state'];
  verdict?: Verdict;
  verdictLabel?: string;
  verdictMessage?: string;
  authorAccountId: string;
  channel: Suggestion['author']['channel'];
  agentLabel?: string;
  isMine: boolean;
  quote: string;
  replacement: string;
  reason: string;
  evidenceUrl?: string;
  evidenceHost?: string;
  createdAt: string;
  anchorState: Suggestion['anchor']['anchorState'];
  anchorError?: string;
  decidedBy?: string;
  decidedAt?: string;
  appliedVersion?: number;
  commentResolveState: Suggestion['commentResolveState'];
  isDemo: boolean;
  /** Set when the quote occurred more than once on the page when it was suggested (1-based), so reviewers know which copy. */
  copy?: { n: number; of: number };
  preview?: {
    before: string;
    after: string;
    removed: string;
    inserted: string;
    contextBefore: string;
    contextAfter: string;
    formattingWarning?: string;
    warnings: string[];
  };
  currentText?: string;
  /** The quote is still on the page but its place can't be confirmed: the author or a reviewer can choose it again. */
  canReanchor?: boolean;
  /** PENDING, but its highlight comment was resolved in Confluence, so nothing shows on the page. */
  highlightHidden?: boolean;
  /** APPLIED and its text is still stored: anyone can propose undoing it as a new suggestion. */
  canRevert?: boolean;
  decisionNote?: string;
}

export function evidenceHost(url: string | undefined): string | undefined {
  if (!url) return undefined;
  try {
    return new URL(url).host;
  } catch {
    return undefined;
  }
}

export function verdictMessage(item: Pick<PlanItem, 'verdict' | 'reason' | 'conflict' | 'count'> | { verdict: Verdict }): string | undefined {
  const i = item as PlanItem;
  switch (i.verdict) {
    case 'APPLY':
      return undefined;
    case 'UNSUPPORTED':
      return i.reason ? UNSUPPORTED_COPY[i.reason] : undefined;
    case 'CONFLICT':
      return i.conflict ? CONFLICT_COPY[i.conflict] : CONFLICT_COPY.TEXT_CHANGED;
    case 'AMBIGUOUS':
      return ambiguousCopy(i.count);
    default:
      return VERDICT_COPY[i.verdict as Verdict];
  }
}

export function toView(s: Suggestion, viewerAccountId: string, live?: PlanItem): SuggestionView {
  const v: SuggestionView = {
    id: s.id,
    state: s.state,
    authorAccountId: s.author.accountId,
    channel: s.author.channel,
    isMine: s.author.accountId === viewerAccountId,
    quote: s.anchor.quote,
    replacement: s.replacement,
    reason: s.reason,
    createdAt: s.createdAt,
    anchorState: s.anchor.anchorState,
    commentResolveState: s.commentResolveState,
    isDemo: s.isDemo,
    ...(s.anchor.occurrenceCount > 1 ? { copy: { n: s.anchor.occurrenceIndex + 1, of: s.anchor.occurrenceCount } } : {}),
  };
  if (s.author.agentLabel) v.agentLabel = s.author.agentLabel;
  if (s.evidence.url) {
    v.evidenceUrl = s.evidence.url;
    v.evidenceHost = evidenceHost(s.evidence.url);
  }
  if (s.anchor.anchorError) v.anchorError = s.anchor.anchorError;
  if (s.decidedBy) v.decidedBy = s.decidedBy;
  if (s.decidedAt) v.decidedAt = s.decidedAt;
  if (s.appliedVersion !== undefined) v.appliedVersion = s.appliedVersion;
  const verdict = live?.verdict ?? s.lastVerdict;
  if (verdict) {
    v.verdict = verdict;
    v.verdictLabel = VERDICT_LABEL[verdict];
    v.verdictMessage = live ? verdictMessage(live) : VERDICT_COPY[verdict];
  }
  if (live?.verdict === 'APPLY' && live.before !== undefined) {
    v.preview = {
      before: live.before,
      after: live.after ?? '',
      removed: live.removed ?? '',
      inserted: live.inserted ?? '',
      contextBefore: live.contextBefore ?? '',
      contextAfter: live.contextAfter ?? '',
      warnings: live.warnings,
      ...(live.formattingWarning ? { formattingWarning: live.formattingWarning } : {}),
    };
  }
  if (live?.currentText !== undefined) v.currentText = live.currentText;
  if (s.state === 'PENDING' && live && (live.verdict === 'AMBIGUOUS' || (live.verdict === 'CONFLICT' && (live.conflict === 'COUNT_CHANGED' || live.conflict === 'CONTEXT_CHANGED')))) {
    v.canReanchor = true;
  }
  if (s.state === 'APPLIED' && s.replacement.trim() !== '' && s.anchor.quote !== '') v.canRevert = true;
  if (s.decisionNote) v.decisionNote = s.decisionNote;
  return v;
}
