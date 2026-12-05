// Service tests for the post-MVP features (decision replies, re-anchor, revert, bulk reject, hourly maintenance,
// admin overview, split highlights end to end). Offline, with fakes: not live evidence.
import { beforeEach, describe, expect, it } from 'vitest';
import { caller, uuid, world } from '../fakes/confluence';
import { createSuggestion } from '../../src/service/create';
import { listQueue } from '../../src/service/queue';
import { accept, preview } from '../../src/service/review';
import { reject, rejectMany, withdraw } from '../../src/service/decide';
import { proposeRevert, reanchor, revertRequestId, showHighlight } from '../../src/service/anchor-tools';
import { resolvedInlineCommentIds } from '../../src/confluence/comments';
import { runMaintenance } from '../../src/service/maintenance';
import { getOverview, totalsOf } from '../../src/service/overview';
import { decisionReplyBody } from '../../src/confluence/comments';
import type { Deps } from '../../src/service/deps';

const BODY =
  '<h2>Refunds</h2><p>Returns: the refund window is 14 days for stores.</p>' +
  '<p>Online orders: the refund window is 14 days unless noted.</p><p>The gateway timeout is 30 seconds.</p>';
const visible = (body: string) => body.replace(/<ac:inline-comment-marker[^>]*>|<\/ac:inline-comment-marker>/g, '');

let w: ReturnType<typeof world>;
let pageId: string;
const AUTHOR = caller('author');
const REVIEWER = caller('reviewer');
const VIEWER = caller('viewer');

beforeEach(() => {
  w = world();
  w.confluence.viewers.add('author').add('viewer');
  w.confluence.editors.add('reviewer').add('owner');
  pageId = w.confluence.addPage({ body: BODY, ownerId: 'owner' }).id;
});

async function propose(quote: string, replacement: string, occurrence?: number, who = AUTHOR) {
  const r = await createSuggestion(w.deps(who.accountId), who, {
    pageId,
    quote,
    occurrence,
    pageVersion: w.confluence.current(pageId).number,
    replacement,
    reason: 'Policy update',
    clientRequestId: uuid(),
  });
  if (!r.ok) throw new Error(JSON.stringify(r));
  return r.suggestionId;
}

async function acceptAll(ids: string[]) {
  const p = await preview(w.deps('reviewer'), REVIEWER, pageId, ids);
  if (!p.ok || !p.token) throw new Error(JSON.stringify(p));
  const a = await accept(w.deps('reviewer'), REVIEWER, pageId, p.token, uuid());
  if (!a.ok) throw new Error(JSON.stringify(a));
  return a;
}

/** Maintenance runs as the app (index.ts binds asUser to asApp). */
const appDeps = (): Deps => {
  const d = w.deps('app');
  return { ...d, platform: { ...d.platform, asUser: d.platform.asApp } };
};

describe('decision replies on the highlight thread', () => {
  it('accept replies with the reviewer and version, then resolves', async () => {
    const id = await propose('timeout is 30 seconds', 'timeout is 45 seconds');
    await acceptAll([id]);
    const s = (await w.store.getSuggestion(id))!;
    const replies = w.confluence.replies.filter((r) => r.parentId === s.anchor.commentId);
    expect(replies).toHaveLength(1);
    expect(replies[0]!.user).toBe('reviewer');
    expect(replies[0]!.body).toContain('Accepted by');
    expect(replies[0]!.body).toContain('ri:account-id="reviewer"');
    expect(replies[0]!.body).toContain('page version 2');
    expect(w.confluence.comments.get(s.anchor.commentId!)!.resolved).toBe(true);
  });

  it('reject replies with the (escaped) note; withdraw replies too', async () => {
    const a = await propose('timeout is 30 seconds', 'timeout is 45 seconds');
    const b = await propose('Returns', 'Store returns');
    expect(await reject(w.deps('reviewer'), REVIEWER, pageId, a, 'Wait for <legal> & finance')).toMatchObject({ ok: true, state: 'REJECTED' });
    expect(await withdraw(w.deps('author'), AUTHOR, pageId, b)).toMatchObject({ ok: true, state: 'WITHDRAWN' });
    const [ra, rb] = [(await w.store.getSuggestion(a))!, (await w.store.getSuggestion(b))!];
    const replyA = w.confluence.replies.find((r) => r.parentId === ra.anchor.commentId)!;
    expect(replyA.body).toContain('Rejected by');
    expect(replyA.body).toContain('Note: Wait for &lt;legal&gt; &amp; finance');
    expect(w.confluence.replies.find((r) => r.parentId === rb.anchor.commentId)!.body).toContain('Withdrawn');
  });

  it('a failed reply never changes the decision', async () => {
    const id = await propose('timeout is 30 seconds', 'timeout is 45 seconds');
    w.confluence.failReply = true;
    const a = await acceptAll([id]);
    expect(a.outcome).toBe('APPLIED');
    expect((await w.store.getSuggestion(id))!.state).toBe('APPLIED');
    const audit = await w.store.listAudit({ suggestionId: id });
    expect(audit.find((e) => e.type === 'COMMENT_REPLY')!.detail).toEqual({ ok: false });
  });

  it('reply bodies escape user text', () => {
    expect(decisionReplyBody({ kind: 'REJECTED', reviewerAccountId: 'a"b', note: '<script>' })).not.toMatch(/<script>|a"b/);
  });
});

describe('re-anchor (author or reviewer picks the place again)', () => {
  async function ambiguous() {
    const id = await propose('timeout is 30 seconds', 'timeout is 45 seconds');
    // Someone pastes the paragraph again: the quote now appears twice with the same context, so nothing pins one.
    const body = w.confluence.current(pageId).body;
    w.confluence.edit(pageId, visible(body) + '<p>The gateway timeout is 30 seconds.</p>');
    return id;
  }

  it('lists places, then re-anchors and the suggestion becomes Ready again', async () => {
    const id = await ambiguous();
    const q = await listQueue(w.deps('author'), AUTHOR, pageId);
    expect(q.ok && q.items[0]).toMatchObject({ verdict: 'AMBIGUOUS', canReanchor: true });

    const places = await reanchor(w.deps('author'), AUTHOR, pageId, id, undefined, undefined);
    if (!places.ok || !('occurrences' in places)) throw new Error(JSON.stringify(places));
    expect(places.occurrences).toHaveLength(2);
    const second = places.occurrences[1]!;

    const r = await reanchor(w.deps('author'), AUTHOR, pageId, id, second.index, places.pageVersion);
    expect(r).toMatchObject({ ok: true, anchorState: 'ANCHORED' });
    const s = (await w.store.getSuggestion(id))!;
    expect(s.anchor).toMatchObject({ occurrenceIndex: second.index, occurrenceCount: 2, baseVersion: 2 });
    expect((await w.store.listAudit({ suggestionId: id })).some((e) => e.type === 'REANCHOR')).toBe(true);

    const q2 = await listQueue(w.deps('reviewer'), REVIEWER, pageId);
    expect(q2.ok && q2.items[0]!.verdict).toBe('APPLY');
    await acceptAll([id]);
    expect(visible(w.confluence.current(pageId).body)).toBe(BODY + '<p>The gateway timeout is 45 seconds.</p>');
  });

  it('refuses strangers, stale page versions, and suggestions that are already Ready', async () => {
    const ready = await propose('Returns', 'Store returns');
    expect(await reanchor(w.deps('author'), AUTHOR, pageId, ready, undefined, undefined)).toMatchObject({ ok: false, error: 'NOT_NEEDED' });
    const id = await ambiguous();
    expect(await reanchor(w.deps('viewer'), VIEWER, pageId, id, 0, undefined)).toMatchObject({ ok: false, error: 'FORBIDDEN' });
    expect(await reanchor(w.deps('author'), AUTHOR, pageId, id, 0, 1)).toMatchObject({ ok: false, error: 'CONFLICT' });
    // A reviewer may fix it too.
    expect(await reanchor(w.deps('reviewer'), REVIEWER, pageId, id, 0, 2)).toMatchObject({ ok: true });
    // Agents can't.
    expect(await reanchor(w.deps('author'), { ...AUTHOR, channel: 'agent-action' }, pageId, id, 0, 2)).toMatchObject({ ok: false, error: 'FORBIDDEN' });
  });

  it('a TEXT_CHANGED conflict cannot be re-anchored', async () => {
    const id = await propose('timeout is 30 seconds', 'timeout is 45 seconds');
    w.confluence.edit(pageId, w.confluence.current(pageId).body.replace('30 seconds', '60 seconds'));
    const q = await listQueue(w.deps('author'), AUTHOR, pageId);
    expect(q.ok && q.items[0]!.canReanchor).toBeUndefined();
    expect(await reanchor(w.deps('author'), AUTHOR, pageId, id, undefined, undefined)).toMatchObject({ ok: false });
  });
});

describe('propose a revert (plan §G.10)', () => {
  it('creates a reverse suggestion that goes through review and restores the text', async () => {
    const id = await propose('timeout is 30 seconds', 'timeout is 45 seconds');
    await acceptAll([id]);
    const q = await listQueue(w.deps('viewer'), VIEWER, pageId);
    expect(q.ok && q.recent[0]).toMatchObject({ id, state: 'APPLIED', canRevert: true });

    const r = await proposeRevert(w.deps('viewer'), VIEWER, pageId, id, undefined, undefined);
    if (!r.ok || !('suggestionId' in r)) throw new Error(JSON.stringify(r));
    const rev = (await w.store.getSuggestion(r.suggestionId))!;
    expect(rev).toMatchObject({ state: 'PENDING', replacement: 'timeout is 30 seconds', author: { accountId: 'viewer' } });
    expect(rev.anchor.quote).toBe('timeout is 45 seconds');
    expect(rev.reason).toContain('Revert of an accepted suggestion');
    expect(w.confluence.current(pageId).number).toBe(2); // proposing never writes

    // Clicking twice proposes one revert.
    const again = await proposeRevert(w.deps('viewer'), VIEWER, pageId, id, undefined, undefined);
    expect(again).toMatchObject({ ok: true, suggestionId: r.suggestionId, existing: true });

    await acceptAll([r.suggestionId]);
    expect(visible(w.confluence.current(pageId).body)).toBe(BODY);
  });

  it('picks the applied place when the new text appears more than once, else asks', async () => {
    const id = await propose('refund window is 14 days', 'refund window is 30 days', 1);
    await acceptAll([id]);
    // Make the accepted text appear twice.
    w.confluence.edit(pageId, w.confluence.current(pageId).body.replace('Returns: the refund window is 14 days', 'Returns: the refund window is 30 days'));
    const r = await proposeRevert(w.deps('viewer'), VIEWER, pageId, id, undefined, undefined);
    if (!r.ok || !('suggestionId' in r)) throw new Error(JSON.stringify(r));
    expect((await w.store.getSuggestion(r.suggestionId))!.anchor.occurrenceIndex).toBe(1);
  });

  it('refuses pending suggestions, deletions and text that is gone', async () => {
    const pending = await propose('Returns', 'Store returns');
    expect(await proposeRevert(w.deps('viewer'), VIEWER, pageId, pending, undefined, undefined)).toMatchObject({ ok: false, error: 'VALIDATION' });
    const del = await propose('for stores', '');
    await acceptAll([del]);
    expect(await proposeRevert(w.deps('viewer'), VIEWER, pageId, del, undefined, undefined)).toMatchObject({ ok: false, error: 'UNSUPPORTED' });
    const gone = await propose('timeout is 30 seconds', 'timeout is 45 seconds');
    await acceptAll([gone]);
    w.confluence.edit(pageId, w.confluence.current(pageId).body.replace('45 seconds', '50 seconds'));
    expect(await proposeRevert(w.deps('viewer'), VIEWER, pageId, gone, undefined, undefined)).toMatchObject({ ok: false, error: 'NOT_FOUND' });
  });

  it('revert request ids are stable UUIDs per person and suggestion', () => {
    const a = revertRequestId('x', 'S1');
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(revertRequestId('x', 'S1')).toBe(a);
    expect(revertRequestId('y', 'S1')).not.toBe(a);
  });
});

describe('highlights resolved by hand in Confluence', () => {
  async function hidden() {
    const id = await propose('timeout is 30 seconds', 'timeout is 45 seconds');
    const s = (await w.store.getSuggestion(id))!;
    w.confluence.comments.get(s.anchor.commentId!)!.resolved = true;
    return { id, commentId: s.anchor.commentId! };
  }

  it('the queue flags the suggestion, and the author can show the highlight again', async () => {
    const other = await propose('Returns', 'Store returns');
    const { id, commentId } = await hidden();
    const q = await listQueue(w.deps('author'), AUTHOR, pageId);
    if (!q.ok) throw new Error(JSON.stringify(q));
    expect(q.items.find((i) => i.id === id)!.highlightHidden).toBe(true);
    expect(q.items.find((i) => i.id === other)!.highlightHidden).toBeUndefined();

    expect(await showHighlight(w.deps('author'), AUTHOR, pageId, id)).toEqual({ ok: true, suggestionId: id });
    expect(w.confluence.comments.get(commentId)!.resolved).toBe(false);
    expect((await w.store.listAudit({ suggestionId: id })).some((e) => e.type === 'COMMENT_REOPEN')).toBe(true);
    const q2 = await listQueue(w.deps('author'), AUTHOR, pageId);
    expect(q2.ok && q2.items.find((i) => i.id === id)!.highlightHidden).toBeUndefined();
    // Restoring the highlight never touches the page body.
    expect(w.confluence.current(pageId).number).toBe(1);
  });

  it('reviewers may restore it; viewers, agents and decided suggestions may not', async () => {
    const { id } = await hidden();
    expect(await showHighlight(w.deps('viewer'), VIEWER, pageId, id)).toMatchObject({ ok: false, error: 'FORBIDDEN' });
    expect(await showHighlight(w.deps('author'), { ...AUTHOR, channel: 'agent-action' }, pageId, id)).toMatchObject({ ok: false, error: 'FORBIDDEN' });
    expect(await showHighlight(w.deps('reviewer'), REVIEWER, pageId, id)).toMatchObject({ ok: true });
    expect(await showHighlight(w.deps('author'), AUTHOR, 'other-page', id)).toMatchObject({ ok: false, error: 'NOT_FOUND' });
    await withdraw(w.deps('author'), AUTHOR, pageId, id);
    expect(await showHighlight(w.deps('author'), AUTHOR, pageId, id)).toMatchObject({ ok: false, error: 'ALREADY_DECIDED' });
  });

  it('a deleted comment is reported, and a failed list hides nothing', async () => {
    const { id, commentId } = await hidden();
    w.confluence.failCommentList = true;
    const q = await listQueue(w.deps('author'), AUTHOR, pageId);
    expect(q.ok && q.items[0]!.highlightHidden).toBeUndefined();
    w.confluence.failCommentList = false;
    w.confluence.comments.delete(commentId);
    expect(await showHighlight(w.deps('author'), AUTHOR, pageId, id)).toMatchObject({ ok: false, error: 'HIGHLIGHT_GONE' });
  });

  it('follows the cursor across pages of resolved comments', async () => {
    const ids: string[] = [];
    for (const [q, r] of [['Returns', 'Store returns'], ['Online orders', 'Web orders'], ['gateway', 'proxy'], ['Refunds', 'Money back']] as const) ids.push(await propose(q, r));
    for (const id of ids) w.confluence.comments.get((await w.store.getSuggestion(id))!.anchor.commentId!)!.resolved = true;
    const got = await resolvedInlineCommentIds(w.deps('author').platform.asUser, pageId);
    expect(got?.size).toBe(4);
  });
});

describe('bulk reject', () => {
  it('rejects several with one note, skips decided ones, and refuses non-reviewers', async () => {
    const a = await propose('Returns', 'Store returns');
    const b = await propose('timeout is 30 seconds', 'timeout is 45 seconds');
    const c = await propose('unless noted', 'unless stated');
    await acceptAll([c]);
    expect(await rejectMany(w.deps('viewer'), VIEWER, pageId, [a, b], 'no')).toMatchObject({ ok: false, error: 'FORBIDDEN' });
    const r = await rejectMany(w.deps('reviewer'), REVIEWER, pageId, [a, b, c, 'missing'], 'Superseded by the new policy');
    expect(r).toMatchObject({ ok: true, rejected: [a, b] });
    expect(r.ok && r.skipped.map((s) => s.id)).toEqual([c, 'missing']);
    expect((await w.store.getSuggestion(a))!.decisionNote).toBe('Superseded by the new policy');
    expect(await rejectMany(w.deps('reviewer'), REVIEWER, pageId, [], undefined)).toMatchObject({ ok: false, error: 'VALIDATION' });
  });
});

describe('hourly maintenance (REQ-042)', () => {
  it('reconciles an unknown write outcome and retries failed highlight resolutions, as the app', async () => {
    const id = await propose('timeout is 30 seconds', 'timeout is 45 seconds');
    const p = await preview(w.deps('reviewer'), REVIEWER, pageId, [id]);
    if (!p.ok || !p.token) throw new Error('no token');
    // The write lands but the response is lost, and reading the version also fails right then.
    w.confluence.nextPutFailure = 'timeout-after-apply';
    w.confluence.failResolve = true;
    const d = w.deps('reviewer');
    let afterPut = false;
    const flaky: Deps = {
      ...d,
      platform: {
        ...d.platform,
        asUser: async (path, init) => {
          if (init?.method === 'PUT') afterPut = true;
          else if (afterPut && path.includes('/pages/')) throw new Error('down');
          return d.platform.asUser(path, init);
        },
      },
    };
    const a = await accept(flaky, REVIEWER, pageId, p.token, uuid());
    expect(a).toMatchObject({ ok: true, outcome: 'UNKNOWN' });
    expect((await w.store.getSuggestion(id))!.state).toBe('APPLYING');
    expect(await w.store.maintenancePages(10)).toEqual([pageId]);

    w.confluence.failResolve = false;
    w.clock.advance(3 * 60 * 1000);
    expect(await runMaintenance(appDeps())).toEqual({ pages: 1, failed: 0 });
    const s = (await w.store.getSuggestion(id))!;
    expect(s).toMatchObject({ state: 'APPLIED', appliedVersion: 2, decidedBy: 'reviewer', commentResolveState: 'DONE' });
    expect(w.confluence.current(pageId).number).toBe(2); // never re-applied
    expect(await w.store.maintenancePages(10)).toEqual([]);
  });

  it('retries a highlight that could not be closed at reject time', async () => {
    const id = await propose('Returns', 'Store returns');
    w.confluence.failResolve = true;
    expect(await reject(w.deps('reviewer'), REVIEWER, pageId, id, undefined)).toMatchObject({ commentResolveState: 'FAILED' });
    w.confluence.failResolve = false;
    await runMaintenance(appDeps());
    expect((await w.store.getSuggestion(id))!.commentResolveState).toBe('DONE');
  });

  it('does nothing when there is no open work', async () => {
    await propose('Returns', 'Store returns');
    expect(await runMaintenance(appDeps())).toEqual({ pages: 0, failed: 0 });
  });
});

describe('admin overview', () => {
  it('lists pages with pending suggestions, oldest first, and totals by state and channel', async () => {
    const other = w.confluence.addPage({ title: 'Runbook', body: '<p>Restart the worker.</p>' }).id;
    const a = await propose('Returns', 'Store returns');
    w.clock.advance(1000);
    await propose('timeout is 30 seconds', 'timeout is 45 seconds');
    await createSuggestion(w.deps('author'), { ...AUTHOR, channel: 'agent-action' }, {
      pageId: other,
      quote: 'Restart',
      replacement: 'Drain and restart',
      reason: 'Safer',
      agentLabel: 'Claude Code',
      clientRequestId: uuid(),
    });
    await acceptAll([a]);
    const o = await getOverview(w.deps('reviewer'));
    expect(o.pages.map((p) => [p.pageId, p.pending, p.title])).toEqual([
      [pageId, 1, 'Test page'],
      [other, 1, 'Runbook'],
    ]);
    expect(o.totals).toEqual({ pending: 2, applied: 1, rejected: 0, withdrawn: 0, fromAgents: 1, fromPeople: 2, acceptRate: 100 });
  });

  it('hides titles of pages the admin cannot view', async () => {
    await propose('Returns', 'Store returns');
    const o = await getOverview(w.deps('stranger'));
    expect(o.pages[0]).toMatchObject({ pageId, pending: 1 });
    expect(o.pages[0]!.title).toBeUndefined();
  });

  it('accept rate is undefined before any decision', () => {
    expect(totalsOf([]).acceptRate).toBeUndefined();
    expect(totalsOf([{ state: 'APPLIED', channel: 'human-ui', n: 3 }, { state: 'REJECTED', channel: 'agent-action', n: 1 }]).acceptRate).toBe(75);
  });
});

describe('D-34 end to end: Confluence splits a highlight that overlaps another', () => {
  it('a suggestion whose quote spans an existing highlight is highlighted in pieces and still accepted', async () => {
    const first = await propose('refund window is 14 days', 'refund window is 30 days', 1);
    // The agent-style whole-sentence quote spans the first highlight; the change ("Online" → "Web") is outside it.
    const second = await propose('Online orders: the refund window is 14 days unless noted.', 'Web orders: the refund window is 14 days unless noted.');
    const s2 = (await w.store.getSuggestion(second))!;
    const body = w.confluence.current(pageId).body;
    expect(body.split(`ac:ref="${s2.anchor.markerRef}"`).length - 1).toBeGreaterThan(1); // split into pieces
    expect(s2.anchor.anchorState).toBe('ANCHORED');
    expect(s2.anchor.anchorError).toBeUndefined();

    await acceptAll([second]);
    expect(visible(w.confluence.current(pageId).body)).toContain('Web orders: the refund window is 14 days unless noted.');
    // The first suggestion still applies on top.
    await acceptAll([first]);
    expect(visible(w.confluence.current(pageId).body)).toContain('Web orders: the refund window is 30 days unless noted.');
  });
});
