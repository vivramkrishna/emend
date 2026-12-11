// Inline comments: the highlight on the suggested text (plan §I.2). ⚠ VERIFY S4: matchCount/matchIndex semantics and
// the resolve body shape are documented but not yet observed live.

import type { Requester } from '../platform/ports';
import { escapeText } from '../engine/entities';
import { APP_NAME, COMMENT_HEADING } from '../shared/brand';
import { enc, errorText, getWithRetry, jsonInit, sleep } from './http';

export interface CommentText {
  replacement: string;
  reason: string;
  authorAccountId: string;
  agentLabel?: string;
}

/** Storage body of the highlight comment. All user text is escaped. */
export function commentBody(c: CommentText): string {
  const replacement = c.replacement === '' ? '(delete the highlighted text)' : c.replacement;
  const by = c.agentLabel
    ? `Proposed via ${escapeText(c.agentLabel)} (declared by agent) for <ac:link><ri:user ri:account-id="${escapeText(c.authorAccountId).replace(/"/g, '&quot;')}" /></ac:link>`
    : `Proposed by <ac:link><ri:user ri:account-id="${escapeText(c.authorAccountId).replace(/"/g, '&quot;')}" /></ac:link>`;
  return (
    `<p><strong>${escapeText(COMMENT_HEADING)}</strong></p>` +
    `<p>Replace with: <code>${escapeText(replacement)}</code></p>` +
    `<p>Reason: ${escapeText(c.reason)}</p>` +
    `<p>${by}</p>` +
    `<p>Review it from the ${escapeText(APP_NAME)} item at the top of this page.</p>`
  );
}

export type CreateCommentResult =
  | { ok: true; id: string; version: number; markerRef?: string }
  | { ok: false; code: string };

export async function createInlineComment(
  req: Requester,
  p: { pageId: string; body: string; textSelection: string; matchCount: number; matchIndex: number },
): Promise<CreateCommentResult> {
  const payload = {
    pageId: p.pageId,
    body: { representation: 'storage', value: p.body },
    inlineCommentProperties: { textSelection: p.textSelection, textSelectionMatchCount: p.matchCount, textSelectionMatchIndex: p.matchIndex },
  };
  let res = await req('/wiki/api/v2/inline-comments', jsonInit('POST', payload));
  if (res.status >= 500) {
    // One retry after 1 s, only on 5xx (plan §I.2).
    await sleep(1000);
    res = await req('/wiki/api/v2/inline-comments', jsonInit('POST', payload));
  }
  if (!res.ok) {
    await errorText(res); // drain; the text may echo page content, so it is not stored
    return { ok: false, code: `COMMENT_CREATE_${res.status}` };
  }
  const j = (await res.json()) as { id?: unknown; version?: { number?: unknown }; properties?: { inlineMarkerRef?: unknown; 'inline-marker-ref'?: unknown } };
  const markerRef = j.properties?.inlineMarkerRef ?? j.properties?.['inline-marker-ref'];
  return {
    ok: true,
    id: String(j.id),
    version: Number(j.version?.number ?? 1),
    markerRef: typeof markerRef === 'string' ? markerRef : undefined,
  };
}

const userLink = (accountId: string) => `<ac:link><ri:user ri:account-id="${escapeText(accountId).replace(/"/g, '&quot;')}" /></ac:link>`;

export type DecisionText =
  | { kind: 'APPLIED'; reviewerAccountId: string; version: number }
  | { kind: 'REJECTED'; reviewerAccountId: string; note?: string }
  | { kind: 'WITHDRAWN' };

/** Storage body of the reply Redline posts on the highlight thread when a suggestion is decided. User text is escaped. */
export function decisionReplyBody(t: DecisionText): string {
  switch (t.kind) {
    case 'APPLIED':
      return `<p>✔ Accepted by ${userLink(t.reviewerAccountId)} and applied in page version ${Math.floor(t.version)}.</p>`;
    case 'REJECTED':
      return `<p>✖ Rejected by ${userLink(t.reviewerAccountId)}.</p>` + (t.note ? `<p>Note: ${escapeText(t.note)}</p>` : '');
    case 'WITHDRAWN':
      return '<p>Withdrawn by the person who suggested it.</p>';
  }
}

/**
 * Reply on the highlight thread so the author is notified through Confluence's own notifications.
 * Best effort: a failure never changes the decision.
 */
export async function replyToInlineComment(req: Requester, parentCommentId: string, body: string): Promise<boolean> {
  try {
    const res = await req('/wiki/api/v2/inline-comments', jsonInit('POST', { parentCommentId, body: { representation: 'storage', value: body } }));
    if (!res.ok) await errorText(res);
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Ids of the page's highlight comments that are resolved in Confluence (for example by hand in the comment panel),
 * which hides their highlight. Null when the list can't be read; callers then show nothing rather than guess.
 */
export async function resolvedInlineCommentIds(req: Requester, pageId: string, maxPages = 4): Promise<Set<string> | null> {
  const ids = new Set<string>();
  let path: string | undefined = `/wiki/api/v2/pages/${enc(pageId)}/inline-comments?resolution-status=resolved&limit=250`;
  try {
    for (let i = 0; path && i < maxPages; i++) {
      const res = await getWithRetry(req, path);
      if (!res.ok) return null;
      const j = (await res.json()) as { results?: { id?: unknown }[]; _links?: { next?: unknown } };
      for (const c of j.results ?? []) if (typeof c.id === 'string' || typeof c.id === 'number') ids.add(String(c.id));
      const next = j._links?.next;
      path = typeof next !== 'string' ? undefined : next.startsWith('/wiki/') ? next : next.startsWith('/api/') ? `/wiki${next}` : undefined;
    }
    return ids;
  } catch {
    return null;
  }
}

export type ReopenResult = 'DONE' | 'GONE' | 'FAILED';

/** Reopen a resolved highlight comment so the highlight shows again. Tries as the user, then as the app. */
export async function reopenInlineComment(asUser: Requester, asApp: Requester, commentId: string): Promise<ReopenResult> {
  for (const req of [asUser, asApp]) {
    try {
      const get = await getWithRetry(req, `/wiki/api/v2/inline-comments/${enc(commentId)}?body-format=storage`);
      if (get.status === 404) return 'GONE';
      if (!get.ok) continue;
      const j = (await get.json()) as { version?: { number?: unknown }; body?: { storage?: { value?: unknown } }; resolutionStatus?: unknown };
      if (j.resolutionStatus === 'dangling') return 'GONE';
      if (j.resolutionStatus !== 'resolved') return 'DONE';
      const version = Number(j.version?.number);
      const body = typeof j.body?.storage?.value === 'string' ? j.body.storage.value : '';
      const put = await req(
        `/wiki/api/v2/inline-comments/${enc(commentId)}`,
        jsonInit('PUT', { version: { number: version + 1 }, body: { representation: 'storage', value: body }, resolved: false }),
      );
      if (put.ok) return 'DONE';
      if ((await errorText(put)).toLowerCase().includes('dangling')) return 'GONE';
    } catch {
      // try the next requester
    }
  }
  return 'FAILED';
}

export type ResolveResult = 'DONE' | 'FAILED';

/** Resolve the highlight comment. Tries as the user, then as the app. A dangling or deleted comment counts as done. */
export async function resolveInlineComment(asUser: Requester, asApp: Requester, commentId: string): Promise<ResolveResult> {
  for (const req of [asUser, asApp]) {
    try {
      const get = await getWithRetry(req, `/wiki/api/v2/inline-comments/${enc(commentId)}?body-format=storage`);
      if (get.status === 404) return 'DONE';
      if (!get.ok) continue;
      const j = (await get.json()) as { version?: { number?: unknown }; body?: { storage?: { value?: unknown } }; resolutionStatus?: unknown };
      if (j.resolutionStatus === 'resolved') return 'DONE';
      const version = Number(j.version?.number);
      const body = typeof j.body?.storage?.value === 'string' ? j.body.storage.value : '';
      const put = await req(
        `/wiki/api/v2/inline-comments/${enc(commentId)}`,
        jsonInit('PUT', { version: { number: version + 1 }, body: { representation: 'storage', value: body }, resolved: true }),
      );
      if (put.ok) return 'DONE';
      const text = (await errorText(put)).toLowerCase();
      if (text.includes('dangling')) return 'DONE';
    } catch {
      // try the next requester
    }
  }
  return 'FAILED';
}
