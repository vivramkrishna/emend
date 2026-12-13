// The review queue: pending suggestions with live verdicts, plus recent decisions. Read-only except lazy repair.

import type { Cursor } from '../store/store';
import type { Suggestion, TrustedCaller } from '../shared/types';
import { readPage } from '../confluence/read';
import { resolvedInlineCommentIds } from '../confluence/comments';
import { ERROR_COPY, NOT_OWNER, NOT_REVIEWER } from '../shared/copy';
import { canReview } from './authz';
import { fail, type Deps, type Fail } from './deps';
import { planEach, repairPage } from './review';
import { toView, type SuggestionView } from './view';

export const PAGE_SIZE = 25;

export interface QueueOk {
  ok: true;
  pageId: string;
  pageTitle: string;
  pageVersion: number;
  items: SuggestionView[];
  /** Every pending suggestion on the page, including those past `nextCursor`. */
  pendingTotal: number;
  recent: SuggestionView[];
  nextCursor?: string;
  canReview: boolean;
  reviewNote?: string;
  policy: 'EDITORS' | 'OWNER_ONLY';
}

export function encodeCursor(c: Cursor): string {
  return Buffer.from(JSON.stringify([c.createdAt, c.id]), 'utf8').toString('base64url');
}

export function decodeCursor(raw: unknown): Cursor | undefined {
  if (typeof raw !== 'string' || raw.length > 200) return undefined;
  try {
    const [createdAt, id] = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as unknown[];
    return typeof createdAt === 'string' && typeof id === 'string' ? { createdAt, id } : undefined;
  } catch {
    return undefined;
  }
}

export async function listQueue(d: Deps, caller: TrustedCaller, pageId: string, rawCursor?: unknown): Promise<QueueOk | Fail> {
  const read = await readPage(d.platform.asUser, pageId);
  if (!read.ok) {
    if (read.error === 'RATE_LIMITED') return fail('RATE_LIMITED', ERROR_COPY.RATE_LIMITED);
    if (read.error === 'UPSTREAM_ERROR') return fail('UPSTREAM_ERROR', ERROR_COPY.UPSTREAM_ERROR);
    return fail('NOT_FOUND', ERROR_COPY.NOT_FOUND);
  }
  const page = read.page;
  await repairPage(d, pageId).catch((e) => console.warn(`repair failed page=${pageId} err=${(e as Error).name}`));

  const cursor = decodeCursor(rawCursor);
  const rows = await d.store.listByPage(pageId, ['PENDING', 'APPLYING'], PAGE_SIZE + 1, cursor);
  const pageRows = rows.slice(0, PAGE_SIZE);
  const live = planEach(page.body, page.version, pageRows.filter((s) => s.state === 'PENDING'));
  const items = pageRows.map((s) => toView(s, caller.accountId, live.get(s.id)));
  await markHiddenHighlights(d, pageId, pageRows, items);

  const decided = await d.store.listByPage(pageId, ['APPLIED', 'REJECTED', 'WITHDRAWN'], 100);
  const recent = decided
    .sort((a, b) => (b.decidedAt ?? '').localeCompare(a.decidedAt ?? ''))
    .slice(0, 10)
    .map((s) => toView(s, caller.accountId));

  const review = await canReview(d, caller, page);
  const settings = await d.store.getSettings();
  const last = pageRows[pageRows.length - 1];
  // Count only when there is a next page; otherwise the rows already are the total.
  const pendingTotal = rows.length > PAGE_SIZE
    ? (await d.store.countByPage(pageId, 'PENDING')) + (await d.store.countByPage(pageId, 'APPLYING'))
    : pageRows.length;
  return {
    ok: true,
    pageId,
    pageTitle: page.title,
    pageVersion: page.version,
    items,
    pendingTotal,
    recent,
    ...(rows.length > PAGE_SIZE && last ? { nextCursor: encodeCursor({ createdAt: last.createdAt, id: last.id }) } : {}),
    canReview: review.ok,
    ...(review.ok ? {} : { reviewNote: review.why === 'NOT_OWNER' ? NOT_OWNER : NOT_REVIEWER }),
    policy: settings.policy,
  };
}

/** Flag pending suggestions whose highlight comment was resolved in Confluence (one list call; best effort). */
async function markHiddenHighlights(d: Deps, pageId: string, rows: readonly Suggestion[], items: SuggestionView[]): Promise<void> {
  const withComment = rows.filter((s) => s.state === 'PENDING' && s.anchor.commentId);
  if (withComment.length === 0) return;
  const resolved = await resolvedInlineCommentIds(d.platform.asUser, pageId);
  if (!resolved) return;
  for (const s of withComment) {
    if (!resolved.has(s.anchor.commentId!)) continue;
    const v = items.find((i) => i.id === s.id);
    if (v) v.highlightHidden = true;
  }
}

/** Byline title (REQ-006). Never throws. */
export async function bylineTitle(d: Deps, pageId: string | undefined, appName: string): Promise<string> {
  if (!pageId) return appName;
  try {
    const n = await d.store.countByPage(pageId, 'PENDING');
    return n > 0 ? `${appName} · ${n}` : appName;
  } catch {
    return appName;
  }
}
