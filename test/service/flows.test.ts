// Service tests with fakes (plan §L.1: journeys, C-1…C-9, A-1…A-6, R-1, X-2…X-4, AU-1). Not live evidence.
import { beforeEach, describe, expect, it } from 'vitest';
import { caller, uuid, world } from '../fakes/confluence';
import { composerInit, createSuggestion } from '../../src/service/create';
import { listQueue, bylineTitle } from '../../src/service/queue';
import { accept, preview } from '../../src/service/review';
import { reject, withdraw } from '../../src/service/decide';
import { seedDemo, removeDemo, DEMO_SEEDS, DEMO_TITLE } from '../../src/service/demo';

const BODY =
  '<h2>Refunds</h2><p>Returns: the refund window is 14 days for stores.</p>' +
  '<p>Online orders: the refund window is 14 days unless noted.</p><p>The gateway timeout is 30 seconds.</p>';

let w: ReturnType<typeof world>;
/** Page body without Confluence's inline-comment markers (they stay in storage after resolution). */
const visible = (body: string) => body.replace(/<ac:inline-comment-marker[^>]*>|<\/ac:inline-comment-marker>/g, '');
let pageId: string;
const AUTHOR = caller('author');
const REVIEWER = caller('reviewer');
const REVIEWER2 = caller('reviewer2');
const VIEWER = caller('viewer');

beforeEach(() => {
  w = world();
  w.confluence.viewers.add('author').add('viewer');
  w.confluence.editors.add('reviewer').add('reviewer2').add('owner');
  pageId = w.confluence.addPage({ body: BODY, ownerId: 'owner' }).id;
});

async function propose(quote = 'timeout is 30 seconds', replacement = 'timeout is 45 seconds', occurrence?: number) {
  const r = await createSuggestion(w.deps('author'), AUTHOR, {
    pageId,
    quote,
    occurrence,
    pageVersion: w.confluence.current(pageId).number,
    replacement,
    reason: 'Raised in the payments release',
    evidenceUrl: 'https://github.com/acme/payments/pull/482',
    clientRequestId: uuid(),
  });
  if (!r.ok) throw new Error(JSON.stringify(r));
  return r.suggestionId;
}

async function previewAs(who = REVIEWER, ids: string[]) {
  const p = await preview(w.deps(who.accountId), who, pageId, ids);
  if (!p.ok) throw new Error(JSON.stringify(p));
  return p;
}

describe('J-1 propose → preview → accept', () => {
  it('applies exactly the change as the reviewer, resolves the highlight and audits every step', async () => {
    const init = await composerInit(w.deps('author'), AUTHOR, pageId, 'page', 'refund window is 14 days');
    expect(init.ok && init.occurrences.length).toBe(2);

    const id = await propose('refund window is 14 days', 'refund window is 30 days', 1);
    const s = (await w.store.getSuggestion(id))!;
    expect(s.anchor.anchorState).toBe('ANCHORED');
    expect(s.anchor.markerRef).toBeDefined();
    // REQ-004 / LT-02 analogue: only the highlight marker was added.
    const withMarker = w.confluence.current(pageId).body;
    expect(visible(withMarker)).toBe(BODY);
    expect(w.confluence.current(pageId).number).toBe(1);
    expect(await bylineTitle(w.deps('author'), pageId, 'Emend')).toBe('Emend · 1');

    const q = await listQueue(w.deps('reviewer'), REVIEWER, pageId);
    expect(q.ok && q.canReview).toBe(true);
    expect(q.ok && q.items[0]!.verdict).toBe('APPLY');

    const p = await previewAs(REVIEWER, [id]);
    expect(p.token).toBeDefined();
    expect(p.items[0]!.preview).toMatchObject({ removed: '14', inserted: '30' });

    const a = await accept(w.deps('reviewer'), REVIEWER, pageId, p.token, uuid());
    expect(a).toMatchObject({ ok: true, outcome: 'APPLIED', appliedVersion: 2 });
    const v2 = w.confluence.current(pageId);
    expect(v2.authorId).toBe('reviewer');
    expect(visible(v2.body)).toContain('Online orders: the refund window is 30 days unless noted.');
    expect(visible(v2.body)).toContain('Returns: the refund window is 14 days for stores.');
    const after = (await w.store.getSuggestion(id))!;
    expect(after).toMatchObject({ state: 'APPLIED', appliedVersion: 2, decidedBy: 'reviewer', commentResolveState: 'DONE' });
    expect(w.confluence.comments.get(after.anchor.commentId!)!.resolved).toBe(true);
    expect(await bylineTitle(w.deps('author'), pageId, 'Emend')).toBe('Emend');
    const types = (await w.store.listAudit({ suggestionId: id })).map((e) => e.type);
    expect(types).toEqual(['CREATE', 'ANCHOR', 'ACCEPT', 'APPLY_OK', 'COMMENT_REPLY', 'COMMENT_RESOLVE']);
    expect((await w.store.listAudit({ pageId })).some((e) => e.type === 'PREVIEW')).toBe(true);
  });

  it('a duplicate create (same clientRequestId) returns the first suggestion and makes one highlight', async () => {
    const input = { pageId, quote: 'timeout is 30 seconds', replacement: 'timeout is 45 seconds', reason: 'r', clientRequestId: uuid() };
    const a = await createSuggestion(w.deps('author'), AUTHOR, input);
    const b = await createSuggestion(w.deps('author'), AUTHOR, input);
    expect(a.ok && b.ok && a.suggestionId === b.suggestionId).toBe(true);
    expect(b.ok && b.existing).toBe(true);
    expect(w.confluence.comments.size).toBe(1);
  });

  it('a repeated quote without an occurrence asks which one, with candidates', async () => {
    const r = await createSuggestion(w.deps('author'), AUTHOR, { pageId, quote: 'refund window', replacement: 'return window', reason: 'r', clientRequestId: uuid() });
    expect(r).toMatchObject({ ok: false, error: 'AMBIGUOUS', count: 2 });
    expect(!r.ok && r.candidates?.length).toBe(2);
  });

  it('C-8a: a failed highlight keeps the suggestion as UNANCHORED and still reviewable', async () => {
    w.confluence.nextCommentFailure = 400;
    const id = await propose();
    expect((await w.store.getSuggestion(id))!.anchor).toMatchObject({ anchorState: 'UNANCHORED', anchorError: 'COMMENT_CREATE_400' });
    const p = await previewAs(REVIEWER, [id]);
    const a = await accept(w.deps('reviewer'), REVIEWER, pageId, p.token, uuid());
    expect(a).toMatchObject({ ok: true, outcome: 'APPLIED' });
  });

  it('S4 guard: a highlight placed on the wrong occurrence is closed and the suggestion is UNANCHORED', async () => {
    w.confluence.misplaceHighlight = true;
    const id = await propose('refund window is 14 days', 'refund window is 30 days', 0);
    const s = (await w.store.getSuggestion(id))!;
    expect(s.anchor).toMatchObject({ anchorState: 'UNANCHORED', anchorError: 'WRONG_OCCURRENCE' });
    expect([...w.confluence.comments.values()][0]!.resolved).toBe(true);
    // It still applies to the occurrence the author chose.
    const p = await previewAs(REVIEWER, [id]);
    await accept(w.deps('reviewer'), REVIEWER, pageId, p.token, uuid());
    expect(visible(w.confluence.current(pageId).body)).toContain('Returns: the refund window is 30 days for stores.');
  });
});

describe('concurrency and recovery (C-*)', () => {
  it('C-1: page changed between preview and accept → PREVIEW_STALE, no PUT', async () => {
    const id = await propose();
    const p = await previewAs(REVIEWER, [id]);
    w.confluence.edit(pageId, w.confluence.current(pageId).body.replace('Refunds', 'Refund rules'));
    const a = await accept(w.deps('reviewer'), REVIEWER, pageId, p.token, uuid());
    expect(a).toMatchObject({ ok: false, error: 'PREVIEW_STALE' });
    expect(w.confluence.putCount).toBe(0);
    expect((await w.store.getSuggestion(id))!.state).toBe('PENDING');
  });

  it('C-2: two reviewers accept the same suggestion → one write', async () => {
    const id = await propose();
    const p1 = await previewAs(REVIEWER, [id]);
    const p2 = await previewAs(REVIEWER2, [id]);
    const [a, b] = await Promise.all([
      accept(w.deps('reviewer'), REVIEWER, pageId, p1.token, uuid()),
      accept(w.deps('reviewer2'), REVIEWER2, pageId, p2.token, uuid()),
    ]);
    const outcomes = [a, b].map((x) => (x.ok ? x.outcome : x.error)).sort();
    expect(outcomes).toContain('APPLIED');
    expect(outcomes.filter((o) => o === 'APPLIED')).toHaveLength(1);
    expect(w.confluence.putCount).toBe(1);
    expect(w.confluence.current(pageId).number).toBe(2);
    // Sequential second attempt after the first finished.
    const late = await accept(w.deps('reviewer2'), REVIEWER2, pageId, (await preview(w.deps('reviewer2'), REVIEWER2, pageId, [id]) as { token?: string }).token, uuid());
    expect(late.ok).toBe(false);
  });

  it('C-3: double click (same key) and a retry with a new key → one write', async () => {
    const id = await propose();
    const p = await previewAs(REVIEWER, [id]);
    const key = uuid();
    const first = await accept(w.deps('reviewer'), REVIEWER, pageId, p.token, key);
    const second = await accept(w.deps('reviewer'), REVIEWER, pageId, p.token, key);
    expect(first).toMatchObject({ ok: true, outcome: 'APPLIED' });
    expect(second).toMatchObject({ ok: true, outcome: 'APPLIED', replayed: true });
    const retry = await accept(w.deps('reviewer'), REVIEWER, pageId, p.token, uuid());
    expect(retry).toMatchObject({ ok: false, error: 'PREVIEW_REQUIRED' });
    expect(w.confluence.putCount).toBe(1);
  });

  it('C-3b: concurrent double click with the same key → one write', async () => {
    const id = await propose();
    const p = await previewAs(REVIEWER, [id]);
    const key = uuid();
    await Promise.all([accept(w.deps('reviewer'), REVIEWER, pageId, p.token, key), accept(w.deps('reviewer'), REVIEWER, pageId, p.token, key)]);
    expect(w.confluence.putCount).toBe(1);
  });

  it('C-4: concurrent write between read and PUT (prevent mode) → refused, nothing overwritten', async () => {
    const id = await propose();
    const p = await previewAs(REVIEWER, [id]);
    w.confluence.beforePut = () => w.confluence.edit(pageId, w.confluence.current(pageId).body.replace('Refunds', 'Refund rules'));
    const a = await accept(w.deps('reviewer'), REVIEWER, pageId, p.token, uuid());
    expect(a).toMatchObject({ ok: false, error: 'PREVIEW_STALE' });
    expect(w.confluence.current(pageId).body).toContain('Refund rules');
    expect(w.confluence.current(pageId).body).toContain('timeout is 30 seconds');
    expect((await w.store.getSuggestion(id))!.state).toBe('PENDING');
  });

  it('C-5: last-writer-wins mode → write recorded with CONFLICT_AFTER_WRITE (detects, not prevents)', async () => {
    w.confluence.putMode = 'lww';
    const id = await propose();
    const p = await previewAs(REVIEWER, [id]);
    w.confluence.beforePut = () => w.confluence.edit(pageId, w.confluence.current(pageId).body.replace('Refunds', 'Refund rules'));
    const a = await accept(w.deps('reviewer'), REVIEWER, pageId, p.token, uuid());
    expect(a).toMatchObject({ ok: true, outcome: 'APPLIED', appliedVersion: 3 });
    expect(a.ok && a.message).toMatch(/another edit/i);
    expect((await w.store.getSuggestion(id))!.lastVerdict).toBe('CONFLICT_AFTER_WRITE');
  });

  it('C-6: lost response after a successful write → reconciled to APPLIED, never applied twice', async () => {
    const id = await propose();
    const p = await previewAs(REVIEWER, [id]);
    w.confluence.nextPutFailure = 'timeout-after-apply';
    const a = await accept(w.deps('reviewer'), REVIEWER, pageId, p.token, uuid());
    expect(a).toMatchObject({ ok: true, outcome: 'APPLIED', appliedVersion: 2 });
    expect((await w.store.getSuggestion(id))!.state).toBe('APPLIED');
    const again = await preview(w.deps('reviewer'), REVIEWER, pageId, [id]);
    expect(again.ok).toBe(false);
    expect(w.confluence.current(pageId).number).toBe(2);
  });

  it('C-6b: write never happened (timeout before apply) → NOT_APPLIED, back to PENDING', async () => {
    const id = await propose();
    const p = await previewAs(REVIEWER, [id]);
    w.confluence.nextPutFailure = 'timeout-before-apply';
    const a = await accept(w.deps('reviewer'), REVIEWER, pageId, p.token, uuid());
    expect(a).toMatchObject({ ok: false, error: 'UPSTREAM_ERROR' });
    expect((await w.store.getSuggestion(id))!.state).toBe('PENDING');
    expect(w.confluence.current(pageId).number).toBe(1);
  });

  it('C-7: storage failure after a successful PUT → next queue load reconciles to APPLIED', async () => {
    const id = await propose();
    const p = await previewAs(REVIEWER, [id]);
    w.store.failWhen = (m, args) => m === 'transition' && (args[3] as { state?: string })?.state === 'APPLIED';
    const a = await accept(w.deps('reviewer'), REVIEWER, pageId, p.token, uuid());
    expect(a).toMatchObject({ ok: true, outcome: 'APPLIED' });
    expect((await w.store.getSuggestion(id))!.state).toBe('APPLYING');
    w.store.failWhen = undefined;
    w.clock.advance(3 * 60 * 1000);
    await listQueue(w.deps('reviewer'), REVIEWER, pageId);
    expect((await w.store.getSuggestion(id))!).toMatchObject({ state: 'APPLIED', appliedVersion: 2 });
    expect(w.confluence.putCount).toBe(1);
  });

  it('C-8b: highlight resolve fails → APPLIED with FAILED, retried on queue load', async () => {
    const id = await propose();
    const p = await previewAs(REVIEWER, [id]);
    w.confluence.failResolve = true;
    const a = await accept(w.deps('reviewer'), REVIEWER, pageId, p.token, uuid());
    expect(a.ok && a.message).toMatch(/highlight couldn’t be closed/);
    expect((await w.store.getSuggestion(id))!.commentResolveState).toBe('FAILED');
    w.confluence.failResolve = false;
    await listQueue(w.deps('reviewer'), REVIEWER, pageId);
    expect((await w.store.getSuggestion(id))!.commentResolveState).toBe('DONE');
  });

  it('C-9: content approval (409) → NEEDS_APPROVAL, PENDING, no new version', async () => {
    const id = await propose();
    w.confluence.pages.get(pageId)!.approvalRequired = true;
    const p = await previewAs(REVIEWER, [id]);
    const a = await accept(w.deps('reviewer'), REVIEWER, pageId, p.token, uuid());
    expect(a).toMatchObject({ ok: false, error: 'NEEDS_APPROVAL' });
    expect((await w.store.getSuggestion(id))!).toMatchObject({ state: 'PENDING', lastVerdict: 'NEEDS_APPROVAL' });
    expect(w.confluence.current(pageId).number).toBe(1);
  });

  it('a stale lease from a crashed accept expires; suggestions stuck in APPLYING are freed', async () => {
    const id = await propose();
    await w.store.transition([id], pageId, 'PENDING', { state: 'APPLYING', attemptId: '01JDZ5W2K8Q3M7R9T1V4X6Y8ZA', applyingSince: new Date(w.clock.now()).toISOString() });
    await w.store.acquireLease(pageId, '01JDZ5W2K8Q3M7R9T1V4X6Y8ZA', w.clock.now(), 60_000);
    w.clock.advance(3 * 60 * 1000);
    await listQueue(w.deps('reviewer'), REVIEWER, pageId);
    expect((await w.store.getSuggestion(id))!.state).toBe('PENDING');
    const p = await previewAs(REVIEWER, [id]);
    expect(await accept(w.deps('reviewer'), REVIEWER, pageId, p.token, uuid())).toMatchObject({ ok: true, outcome: 'APPLIED' });
  });
});

describe('batch (REQ-021)', () => {
  it('accepts several suggestions in one page version', async () => {
    const a = await propose('timeout is 30 seconds', 'timeout is 45 seconds');
    const b = await propose('refund window is 14 days', 'refund window is 30 days', 0);
    const p = await previewAs(REVIEWER, [a, b]);
    expect(p.applyCount).toBe(2);
    const r = await accept(w.deps('reviewer'), REVIEWER, pageId, p.token, uuid());
    expect(r).toMatchObject({ ok: true, outcome: 'APPLIED', appliedVersion: 2 });
    expect(w.confluence.current(pageId).body).toContain('timeout is 45 seconds');
    expect(visible(w.confluence.current(pageId).body)).toContain('Returns: the refund window is 30 days');
    expect(await preview(w.deps('reviewer'), REVIEWER, pageId, Array.from({ length: 26 }, () => a))).toMatchObject({ ok: false, error: 'VALIDATION' });
  });
});

describe('authorization (A-*)', () => {
  it('A-1: a viewer can list but not preview or accept', async () => {
    const id = await propose();
    const q = await listQueue(w.deps('viewer'), VIEWER, pageId);
    expect(q.ok && q.canReview).toBe(false);
    expect(await preview(w.deps('viewer'), VIEWER, pageId, [id])).toMatchObject({ ok: false, error: 'FORBIDDEN' });
    const p = await previewAs(REVIEWER, [id]);
    expect(await accept(w.deps('viewer'), VIEWER, pageId, p.token, uuid())).toMatchObject({ ok: false, error: 'FORBIDDEN' });
    expect(w.confluence.putCount).toBe(0);
  });

  it('A-1b: unlicensed callers can neither propose nor review', async () => {
    w.confluence.editors.add('guest');
    const guest = caller('guest', 'unlicensed');
    expect(await createSuggestion(w.deps('guest'), guest, { pageId, quote: 'gateway', replacement: 'proxy', reason: 'r', clientRequestId: uuid() })).toMatchObject({ ok: false, error: 'FORBIDDEN' });
    const id = await propose();
    expect(await preview(w.deps('guest'), guest, pageId, [id])).toMatchObject({ ok: false, error: 'FORBIDDEN' });
  });

  it('A-4: a token is single-use and bound to the account that previewed', async () => {
    const id = await propose();
    const p = await previewAs(REVIEWER, [id]);
    expect(await accept(w.deps('reviewer2'), REVIEWER2, pageId, p.token, uuid())).toMatchObject({ ok: false, error: 'PREVIEW_REQUIRED' });
    expect(await accept(w.deps('reviewer'), REVIEWER, pageId, 'x'.repeat(43), uuid())).toMatchObject({ ok: false, error: 'PREVIEW_REQUIRED' });
    w.clock.advance(6 * 60 * 1000);
    expect(await accept(w.deps('reviewer'), REVIEWER, pageId, p.token, uuid())).toMatchObject({ ok: false, error: 'PREVIEW_REQUIRED' });
  });

  it('A-4b: a token for page X cannot apply on page Y', async () => {
    const id = await propose();
    const p = await previewAs(REVIEWER, [id]);
    const other = w.confluence.addPage({ body: BODY }).id;
    expect(await accept(w.deps('reviewer'), REVIEWER, other, p.token, uuid())).toMatchObject({ ok: false, error: 'PREVIEW_REQUIRED' });
  });

  it('A-5: the queue for page Y never shows page X rows; non-viewers get NOT_FOUND', async () => {
    await propose();
    const other = w.confluence.addPage({ body: '<p>Other page</p>' }).id;
    const q = await listQueue(w.deps('reviewer'), REVIEWER, other);
    expect(q.ok && q.items).toEqual([]);
    expect(await listQueue(w.deps('stranger'), caller('stranger'), pageId)).toMatchObject({ ok: false, error: 'NOT_FOUND' });
  });

  it('A-6: edit permission revoked after preview → FORBIDDEN, no write', async () => {
    const id = await propose();
    const p = await previewAs(REVIEWER, [id]);
    w.confluence.editors.delete('reviewer');
    w.confluence.viewers.add('reviewer');
    expect(await accept(w.deps('reviewer'), REVIEWER, pageId, p.token, uuid())).toMatchObject({ ok: false, error: 'FORBIDDEN' });
    expect(w.confluence.putCount).toBe(0);
  });

  it('OWNER_ONLY: an editor who is not the owner cannot accept; the owner can', async () => {
    const id = await propose();
    await w.store.setPolicy('OWNER_ONLY', new Date().toISOString());
    expect(await preview(w.deps('reviewer'), REVIEWER, pageId, [id])).toMatchObject({ ok: false, error: 'FORBIDDEN' });
    const owner = caller('owner');
    const p = await preview(w.deps('owner'), owner, pageId, [id]);
    expect(p.ok).toBe(true);
  });
});

describe('reject and withdraw', () => {
  it('reject closes the suggestion and highlight, and never writes the page', async () => {
    const id = await propose();
    expect(await reject(w.deps('viewer'), VIEWER, pageId, id, 'no')).toMatchObject({ ok: false, error: 'FORBIDDEN' });
    const r = await reject(w.deps('reviewer'), REVIEWER, pageId, id, 'Not approved by finance');
    expect(r).toMatchObject({ ok: true, state: 'REJECTED', commentResolveState: 'DONE' });
    expect(await reject(w.deps('reviewer'), REVIEWER, pageId, id, undefined)).toMatchObject({ ok: true, state: 'REJECTED' });
    expect(w.confluence.current(pageId).number).toBe(1);
    expect(w.confluence.putCount).toBe(0);
  });

  it('only the author can withdraw', async () => {
    const id = await propose();
    expect(await withdraw(w.deps('reviewer'), REVIEWER, pageId, id)).toMatchObject({ ok: false, error: 'FORBIDDEN' });
    expect(await withdraw(w.deps('author'), AUTHOR, pageId, id)).toMatchObject({ ok: true, state: 'WITHDRAWN' });
    const p = await preview(w.deps('reviewer'), REVIEWER, pageId, [id]);
    expect(p.ok).toBe(false);
  });

  it('a conflict stays PENDING and shows the current text; reviewers can reject it', async () => {
    const id = await propose();
    w.confluence.edit(pageId, w.confluence.current(pageId).body.replace('30 seconds', '60 seconds'));
    const q = await listQueue(w.deps('reviewer'), REVIEWER, pageId);
    const item = q.ok ? q.items[0]! : undefined;
    expect(item).toMatchObject({ verdict: 'CONFLICT', verdictLabel: 'Conflict', currentText: 'timeout is 60 seconds' });
    expect(await reject(w.deps('reviewer'), REVIEWER, pageId, id, undefined)).toMatchObject({ ok: true });
  });
});

describe('validation, limits and privacy', () => {
  const base = () => ({ pageId, quote: 'gateway timeout', replacement: 'gateway limit', reason: 'r', clientRequestId: uuid() });

  it('X-2/X-3: bidi controls and non-http links are refused', async () => {
    expect(await createSuggestion(w.deps('author'), AUTHOR, { ...base(), replacement: 'evil‮txt' })).toMatchObject({ ok: false, error: 'VALIDATION' });
    expect(await createSuggestion(w.deps('author'), AUTHOR, { ...base(), evidenceUrl: 'javascript:alert(1)' })).toMatchObject({ ok: false, error: 'VALIDATION' });
    expect(await createSuggestion(w.deps('author'), AUTHOR, { ...base(), evidenceUrl: 'https://user:pw@x.test/' })).toMatchObject({ ok: false, error: 'VALIDATION' });
    expect(await createSuggestion(w.deps('author'), AUTHOR, { ...base(), replacement: 'two\nlines' })).toMatchObject({ ok: false, error: 'VALIDATION' });
    expect(await createSuggestion(w.deps('author'), AUTHOR, { ...base(), replacement: 'gateway timeout' })).toMatchObject({ ok: false, error: 'VALIDATION' });
  });

  it('X-4: markup in the reason is escaped in the highlight comment', async () => {
    await createSuggestion(w.deps('author'), AUTHOR, { ...base(), reason: '</p><ac:structured-macro ac:name="x"/>' });
    const c = [...w.confluence.comments.values()][0]!;
    expect(c.body).toContain('&lt;/p&gt;&lt;ac:structured-macro ac:name="x"/&gt;');
    expect(c.body).not.toContain('<ac:structured-macro');
  });

  it('R-1: the 31st creation in 10 minutes is rate limited', async () => {
    for (let i = 0; i < 30; i++) {
      const r = await createSuggestion(w.deps('author'), AUTHOR, { ...base(), clientRequestId: uuid() });
      expect(r.ok).toBe(true);
    }
    expect(await createSuggestion(w.deps('author'), AUTHOR, base())).toMatchObject({ ok: false, error: 'RATE_LIMITED' });
    w.clock.advance(11 * 60 * 1000);
    expect((await createSuggestion(w.deps('author'), AUTHOR, base())).ok).toBe(true);
  });

  it('AU-1: audit rows hold ids, counts and codes — never page text, quotes or replacements', async () => {
    const id = await propose('timeout is 30 seconds', 'timeout is 45 seconds');
    const p = await previewAs(REVIEWER, [id]);
    await accept(w.deps('reviewer'), REVIEWER, pageId, p.token, uuid());
    const dump = JSON.stringify(await w.store.listAudit({}));
    for (const secret of ['timeout', '45 seconds', 'payments release', 'Refunds', 'github.com']) expect(dump).not.toContain(secret);
  });

  it('refuses live docs and non-page content', async () => {
    const live = w.confluence.addPage({ body: '<p>Live text</p>', subtype: 'live' }).id;
    expect(await composerInit(w.deps('author'), AUTHOR, live, 'page', 'Live text')).toMatchObject({ ok: false, reason: 'LIVE_DOC' });
    expect(await composerInit(w.deps('author'), AUTHOR, pageId, 'blogpost', 'Refunds')).toMatchObject({ ok: false, reason: 'NOT_A_PAGE' });
  });

  it('composer explains text inside a code block', async () => {
    const code = w.confluence.addPage({
      body: '<p>Config:</p><ac:structured-macro ac:name="code"><ac:plain-text-body><![CDATA[retries=3]]></ac:plain-text-body></ac:structured-macro>',
    }).id;
    expect(await composerInit(w.deps('author'), AUTHOR, code, 'page', 'retries=3')).toMatchObject({ ok: false, reason: 'INSIDE_CODE' });
  });
});

describe('demo data (REQ-019)', () => {
  it('seeds a demo page with suggestions and removes only what it created', async () => {
    const admin = caller('reviewer');
    const r = await seedDemo(w.deps('reviewer'), admin, '42');
    expect(r).toMatchObject({ ok: true, created: true, suggestions: DEMO_SEEDS.length });
    const demoId = r.ok ? (r as { pageId: string }).pageId : '';
    expect(w.confluence.pages.get(demoId)!.title).toBe(DEMO_TITLE);
    expect(await seedDemo(w.deps('reviewer'), admin, '42')).toMatchObject({ ok: true, created: false });
    await propose(); // a real suggestion on another page must survive removal
    const removed = await removeDemo(w.deps('reviewer'), admin);
    expect(removed).toMatchObject({ ok: true, removedPages: 1, removedSuggestions: DEMO_SEEDS.length });
    expect(w.confluence.pages.get(demoId)!.trashed).toBe(true);
    expect(w.confluence.pages.get(pageId)!.trashed).toBeUndefined();
    expect(await w.store.countByPage(pageId, 'PENDING')).toBe(1);
  });
});

describe('S1 live finding: Confluence reorders macro attributes on save', () => {
  const MACRO_BODY =
    '<p>The gateway timeout is 30 seconds.</p>' +
    '<ac:structured-macro ac:macro-id="m-1" ac:name="info" ac:schema-version="1"><ac:rich-text-body><p>Call finance.</p></ac:rich-text-body></ac:structured-macro>';

  async function setup() {
    const page = w.confluence.addPage({ body: MACRO_BODY, ownerId: 'owner' }).id;
    const r = await createSuggestion(w.deps('author'), AUTHOR, {
      pageId: page, quote: 'timeout is 30 seconds', pageVersion: 1, replacement: 'timeout is 45 seconds', reason: 'r', clientRequestId: uuid(),
    });
    if (!r.ok) throw new Error(JSON.stringify(r));
    const p = await preview(w.deps('reviewer'), REVIEWER, page, [r.suggestionId]);
    if (!p.ok || !p.token) throw new Error(JSON.stringify(p));
    return { page, id: r.suggestionId, token: p.token };
  }

  it('a clean write is not reported as a concurrent edit', async () => {
    const { page, id, token } = await setup();
    const a = await accept(w.deps('reviewer'), REVIEWER, page, token, uuid());
    expect(a).toMatchObject({ ok: true, outcome: 'APPLIED' });
    expect(w.confluence.current(page).body).toContain('ac:schema-version="1" ac:name="info" ac:macro-id="m-1"');
    expect((await w.store.getSuggestion(id))!.lastVerdict).toBe('APPLY');
  });

  it('a lost response is still reconciled to APPLIED', async () => {
    const { page, id, token } = await setup();
    w.confluence.nextPutFailure = 'timeout-after-apply';
    const a = await accept(w.deps('reviewer'), REVIEWER, page, token, uuid());
    expect(a).toMatchObject({ ok: true, outcome: 'APPLIED', appliedVersion: 2 });
    expect((await w.store.getSuggestion(id))!.state).toBe('APPLIED');
  });
});

describe('D-33 live finding: agent quotes that span another highlight', () => {
  it('accepts a whole-sentence quote whose change is outside the existing highlight', async () => {
    await propose('timeout is 30 seconds', 'timeout is 45 seconds');
    const id = await propose('The gateway timeout is 30 seconds.', 'The Gateway timeout is 30 seconds.');
    const p = await previewAs(REVIEWER, [id]);
    const r = await accept(w.deps('reviewer'), REVIEWER, pageId, p.token, uuid());
    expect(r.ok).toBe(true);
    expect(visible(w.confluence.current(pageId).body)).toContain('<p>The Gateway timeout is 30 seconds.</p>');
  });

  it('refuses at create time when the change straddles the existing highlight edge', async () => {
    await propose('timeout is 30 seconds', 'timeout is 45 seconds');
    const before = await w.store.countByPage(pageId, 'PENDING');
    const r = await createSuggestion(w.deps('author'), AUTHOR, {
      pageId,
      quote: 'The gateway timeout',
      replacement: 'A proxy wait',
      reason: 'r',
      clientRequestId: uuid(),
    });
    expect(r).toMatchObject({ ok: false, error: 'UNSUPPORTED', reason: 'CROSSES_COMMENT_MARKER' });
    expect(await w.store.countByPage(pageId, 'PENDING')).toBe(before);
  });
});

