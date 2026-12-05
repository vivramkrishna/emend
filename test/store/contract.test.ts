// The same Store contract runs on both implementations. SQLite is offline evidence only.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryStore } from '../../src/store/memory';
import { SqlStore } from '../../src/store/sql';
import type { Store } from '../../src/store/store';
import type { ApplyAttempt, AuditEvent, PreviewToken, Suggestion } from '../../src/shared/types';
import { SqlitePort } from './sqlite-port';

const NOW = Date.parse('2026-12-04T12:00:00.000Z');
const time = (offset = 0) => new Date(NOW + offset).toISOString();
const ids = (rows: { id: string }[]) => rows.map((r) => r.id).sort();
function suggestion(id: string, overrides: Partial<Suggestion> = {}): Suggestion {
  return {
    id, pageId: 'page', spaceId: 'space', state: 'PENDING',
    author: { accountId: 'author', channel: 'human-ui' },
    anchor: { quote: 'old text', quoteHash: 'a'.repeat(64), prefix: 'before ', suffix: ' after',
      occurrenceIndex: 0, occurrenceCount: 1, baseVersion: 3, anchorState: 'PENDING' },
    replacement: 'new text', reason: 'private reason', evidence: { url: 'https://example.com/evidence' },
    clientRequestId: `request-${id}`, createdAt: time(), updatedAt: time(),
    commentResolveState: 'NONE', isDemo: false, rowVersion: 1, ...overrides,
  };
}
function attempt(id: string, overrides: Partial<ApplyAttempt> = {}): ApplyAttempt {
  return { id, pageId: 'page', reviewerAccountId: 'reviewer', suggestionIds: ['a', 'b'], baseVersion: 3,
    expectedVersion: 4, plannedSha256: 'b'.repeat(64), idempotencyKey: `key-${id}`, status: 'STARTED',
    createdAt: time(), ...overrides };
}
function preview(token: string, overrides: Partial<PreviewToken> = {}): PreviewToken {
  return { token, accountId: 'reviewer', pageId: 'page', suggestionIds: ['a', 'b'], pageVersion: 3,
    plannedSha256: 'c'.repeat(64), expiresAt: time(1000), used: false, ...overrides };
}
function event(id: string, overrides: Partial<AuditEvent> = {}): AuditEvent {
  return { id, at: time(), actorAccountId: 'reviewer', channel: 'human-ui', type: 'CREATE',
    pageId: 'page', suggestionId: 'a', ...overrides };
}

type Harness = { store: Store; close: () => void };
describe.each<[string, () => Harness]>([
  ['memory', () => ({ store: new MemoryStore(), close: () => {} })],
  ['sql (sqlite shim)', () => {
    const db = new SqlitePort();
    return { store: new SqlStore(db, db, () => Date.now()), close: () => db.close() };
  }],
])('Store contract: %s', (_name, create) => {
  let store: Store;
  let close: () => void;
  beforeEach(async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    ({ store, close } = create());
    await store.migrate();
  });
  afterEach(() => {
    close?.();
    vi.useRealTimers();
  });

  it('migrates repeatedly without losing rows; round-trips suggestions and scopes reads by page', async () => {
    const a = suggestion('a');
    expect(await store.insertSuggestion(a)).toEqual({ inserted: true, row: a });
    await store.migrate();
    expect(await store.getSuggestion('a')).toEqual(a);
    expect(await store.getSuggestion('missing')).toBeNull();
    await store.insertSuggestion(suggestion('other', { pageId: 'other' }));
    expect(await store.getSuggestions(['missing', 'a', 'other'], 'page')).toEqual([a]);
    expect(await store.getSuggestions([], 'page')).toEqual([]);
    expect(await store.countByPage('page', 'PENDING')).toBe(1);
    expect(await store.countByPage('page', 'APPLIED')).toBe(0);
    expect(await store.countByPage('missing', 'PENDING')).toBe(0);
  });

  it('deduplicates by author and client request, preserving the original payload', async () => {
    const a = suggestion('a');
    await store.insertSuggestion(a);
    expect(await store.insertSuggestion(suggestion('b', { clientRequestId: a.clientRequestId, replacement: 'different', pageId: 'other' })))
      .toEqual({ inserted: false, row: a });
    expect(await store.getSuggestion('b')).toBeNull();
    expect((await store.insertSuggestion(suggestion('c', { clientRequestId: a.clientRequestId,
      author: { accountId: 'another', channel: 'agent-action', agentLabel: 'helper' } }))).inserted).toBe(true);
    expect(await store.countByPage('page', 'PENDING')).toBe(2);
  });

  it('orders the queue by time then id and paginates without repeating ties', async () => {
    for (const s of [suggestion('c', { createdAt: time(1) }), suggestion('b'), suggestion('a'),
      suggestion('done', { state: 'REJECTED' }), suggestion('elsewhere', { pageId: 'other' })]) await store.insertSuggestion(s);
    expect((await store.listByPage('page', ['PENDING'], 2)).map((s) => s.id)).toEqual(['a', 'b']);
    expect((await store.listByPage('page', ['PENDING'], 2, { createdAt: time(), id: 'b' })).map((s) => s.id)).toEqual(['c']);
    expect(await store.listByPage('page', ['PENDING'], 2, { createdAt: time(1), id: 'c' })).toEqual([]);
    expect(ids(await store.listByPage('page', ['PENDING', 'REJECTED'], 100))).toEqual(['a', 'b', 'c', 'done']);
    expect(await store.listByPage('page', [], 10)).toEqual([]);
  });

  it('claims only matching state/page rows, stores the attempt, and guards completion by attempt', async () => {
    for (const s of [suggestion('a'), suggestion('b'), suggestion('other', { pageId: 'other' })]) await store.insertSuggestion(s);
    vi.setSystemTime(NOW + 100);
    expect(await store.transition(['a', 'b', 'other', 'missing'], 'page', 'PENDING',
      { state: 'APPLYING', attemptId: 'attempt', applyingSince: time(100) })).toBe(2);
    const claimed = await store.getSuggestion('a');
    expect(claimed).toMatchObject({ state: 'APPLYING', attemptId: 'attempt', applyingSince: time(100), rowVersion: 2, updatedAt: time(100) });
    expect(await store.transition(['a'], 'page', 'PENDING', { state: 'REJECTED' })).toBe(0);
    expect(await store.transition(['a'], 'other', 'APPLYING', { state: 'APPLIED' })).toBe(0);
    expect(await store.transition(['a'], 'page', 'APPLYING', { state: 'APPLIED' }, 'wrong')).toBe(0);
    expect(await store.getSuggestion('a')).toEqual(claimed);
    expect(await store.transition([], 'page', 'APPLYING', { state: 'APPLIED' })).toBe(0);
    expect(await store.transition(['a'], 'page', 'APPLYING', { state: 'APPLIED', decidedBy: 'reviewer',
      decidedAt: time(100), decisionNote: 'accepted', appliedVersion: 4 }, 'attempt')).toBe(1);
    expect(await store.getSuggestion('a')).toMatchObject({ state: 'APPLIED', decidedBy: 'reviewer', decidedAt: time(100),
      decisionNote: 'accepted', appliedVersion: 4, rowVersion: 3 });
    expect((await store.getSuggestion('other'))?.state).toBe('PENDING');
  });

  it('patches optional fields, clears nulls, ignores undefined, and advances version/time', async () => {
    const a = suggestion('a');
    await store.insertSuggestion(a);
    vi.setSystemTime(NOW + 200);
    await store.patch('a', { lastVerdict: 'UNSUPPORTED', lastUnsupported: 'INSIDE_CODE', decidedBy: 'reviewer',
      decidedAt: time(100), decisionNote: 'note', appliedVersion: 4, attemptId: 'attempt', applyingSince: time(50),
      commentResolveState: 'FAILED', anchoredVersion: 3, markerRef: 'marker', commentId: 'comment',
      anchorState: 'UNANCHORED', anchorError: 'error' });
    expect(await store.getSuggestion('a')).toEqual({ ...a, updatedAt: time(200), rowVersion: 2,
      lastVerdict: 'UNSUPPORTED', lastUnsupported: 'INSIDE_CODE', decidedBy: 'reviewer', decidedAt: time(100),
      decisionNote: 'note', appliedVersion: 4, attemptId: 'attempt', applyingSince: time(50), commentResolveState: 'FAILED',
      anchor: { ...a.anchor, anchoredVersion: 3, markerRef: 'marker', commentId: 'comment', anchorState: 'UNANCHORED', anchorError: 'error' } });
    await store.patch('a', { lastVerdict: undefined, lastUnsupported: null, decidedBy: null, decidedAt: null,
      decisionNote: null, appliedVersion: null, attemptId: null, applyingSince: null, anchoredVersion: null,
      markerRef: null, commentId: null, anchorError: null, anchorState: 'PENDING', commentResolveState: 'NONE' });
    expect(await store.getSuggestion('a')).toEqual({ ...a, updatedAt: time(200), rowVersion: 3, lastVerdict: 'UNSUPPORTED' });
    await store.patch('a', { lastVerdict: null });
    expect(await store.getSuggestion('a')).toEqual({ ...a, updatedAt: time(200), rowVersion: 4 });
    await store.patch('missing', { decisionNote: 'ignored' });
    expect(await store.getSuggestion('missing')).toBeNull();
  });

  it('selects applying work and only decided comments needing a retry on the requested page', async () => {
    for (const s of [suggestion('pending', { commentResolveState: 'FAILED' }),
      suggestion('applying', { state: 'APPLYING', commentResolveState: 'PENDING' }),
      suggestion('failed', { state: 'APPLIED', commentResolveState: 'FAILED' }),
      suggestion('retry', { state: 'REJECTED', commentResolveState: 'PENDING' }),
      suggestion('done', { state: 'WITHDRAWN', commentResolveState: 'DONE' }),
      suggestion('none', { state: 'ORPHANED' }),
      suggestion('other', { pageId: 'other', state: 'APPLIED', commentResolveState: 'FAILED' }),
      suggestion('other-applying', { pageId: 'other', state: 'APPLYING' })]) await store.insertSuggestion(s);
    expect(ids(await store.listApplying('page'))).toEqual(['applying']);
    expect(ids(await store.listCommentRetries('page'))).toEqual(['failed', 'retry']);
  });

  it('enforces attempt idempotency per reviewer and preserves primary-key uniqueness', async () => {
    const a = attempt('a');
    expect(await store.insertAttempt(a)).toBe(true);
    expect(await store.getAttempt('a')).toEqual(a);
    expect(await store.getAttemptByKey('reviewer', 'key-a')).toEqual(a);
    expect(await store.getAttempt('missing')).toBeNull();
    expect(await store.getAttemptByKey('other', 'key-a')).toBeNull();
    expect(await store.insertAttempt(attempt('b', { idempotencyKey: 'key-a' }))).toBe(false);
    expect(await store.insertAttempt(attempt('a', { idempotencyKey: 'different' }))).toBe(false);
    expect(await store.getAttempt('a')).toEqual(a);
    expect(await store.getAttempt('b')).toBeNull();
    expect(await store.insertAttempt(attempt('c', { reviewerAccountId: 'other', idempotencyKey: 'key-a' }))).toBe(true);
  });

  it('finishes attempts conditionally and lists only STARTED/UNKNOWN attempts on the page', async () => {
    for (const a of [attempt('a'), attempt('unknown', { status: 'UNKNOWN' }), attempt('done', { status: 'APPLIED' }),
      attempt('no', { status: 'NOT_APPLIED' }), attempt('other', { pageId: 'other' })]) await store.insertAttempt(a);
    expect(ids(await store.listOpenAttempts('page'))).toEqual(['a', 'unknown']);
    expect(await store.finishAttempt('a', ['UNKNOWN'], 'NOT_APPLIED', 'error', time(10))).toBe(0);
    expect(await store.getAttempt('a')).toEqual(attempt('a'));
    expect(await store.finishAttempt('missing', ['STARTED'], 'APPLIED', undefined, time(10))).toBe(0);
    expect(await store.finishAttempt('a', [], 'APPLIED', undefined, time(10))).toBe(0);
    expect(await store.finishAttempt('a', ['STARTED', 'UNKNOWN'], 'UNKNOWN', 'TIMEOUT', time(10))).toBe(1);
    expect(await store.getAttempt('a')).toEqual(attempt('a', { status: 'UNKNOWN', errorCode: 'TIMEOUT', finishedAt: time(10) }));
    expect(await store.finishAttempt('a', ['UNKNOWN'], 'APPLIED', undefined, time(20))).toBe(1);
    expect(await store.getAttempt('a')).toEqual(attempt('a', { status: 'APPLIED', finishedAt: time(20) }));
    expect(ids(await store.listOpenAttempts('page'))).toEqual(['unknown']);
  });

  it('leases are exclusive, renewable by their owner, expire at TTL, and release only for their owner', async () => {
    expect(await store.acquireLease('page', 'a', NOW, 100)).toBe(true);
    expect(await store.acquireLease('page', 'b', NOW + 1, 100)).toBe(false);
    expect(await store.acquireLease('other', 'b', NOW + 1, 100)).toBe(true);
    expect(await store.acquireLease('page', 'a', NOW + 50, 100)).toBe(true);
    await store.releaseLease('page', 'b');
    expect(await store.acquireLease('page', 'b', NOW + 100, 100)).toBe(false);
    expect(await store.acquireLease('page', 'b', NOW + 149, 100)).toBe(false);
    expect(await store.acquireLease('page', 'b', NOW + 150, 100)).toBe(true);
    await store.releaseLease('page', 'a');
    expect(await store.acquireLease('page', 'a', NOW + 151, 100)).toBe(false);
    await store.releaseLease('page', 'b');
    expect(await store.acquireLease('page', 'a', NOW + 151, 100)).toBe(true);
  });

  it('consumes previews exactly once for the right account, strictly before expiry', async () => {
    const p = preview('token');
    await store.insertPreview(p);
    expect(await store.consumePreview('missing', 'reviewer', time())).toBeNull();
    expect(await store.consumePreview('token', 'other', time())).toBeNull();
    expect(await store.consumePreview('token', 'reviewer', time(999))).toEqual({ ...p, used: true });
    expect(await store.consumePreview('token', 'reviewer', time(999))).toBeNull();
    await store.insertPreview(preview('boundary'));
    await store.insertPreview(preview('expired'));
    expect(await store.consumePreview('boundary', 'reviewer', time(1000))).toBeNull();
    expect(await store.consumePreview('expired', 'reviewer', time(1001))).toBeNull();
  });

  it('round-trips audit metadata and intersects optional filters', async () => {
    const a = event('a', { versionBefore: 0, versionAfter: 4, verdict: 'APPLY', detail: { count: 2, code: 'OK', recovered: false } });
    const b = event('b', { suggestionId: 'b' });
    const c = event('c', { pageId: 'other' });
    const d: AuditEvent = { id: 'd', at: time(), actorAccountId: 'system', channel: 'system', type: 'SETTINGS' };
    for (const e of [a, b, c, d]) await store.audit(e);
    expect(await store.listAudit({})).toEqual([a, b, c, d]);
    expect(await store.listAudit({ pageId: 'page' })).toEqual([a, b]);
    expect(await store.listAudit({ suggestionId: 'a' })).toEqual([a, c]);
    expect(await store.listAudit({ pageId: 'page', suggestionId: 'a' })).toEqual([a]);
    expect(await store.listAudit({ pageId: 'missing' })).toEqual([]);
  });

  it('defaults settings and independently replaces policy and demo pages on repeated writes', async () => {
    expect(await store.getSettings()).toEqual({ policy: 'EDITORS', demoPageIds: [] });
    await store.setPolicy('OWNER_ONLY', time());
    await store.setDemoPageIds(['page', 'other'], time());
    expect(await store.getSettings()).toEqual({ policy: 'OWNER_ONLY', demoPageIds: ['page', 'other'] });
    await store.setPolicy('EDITORS', time(1));
    expect(await store.getSettings()).toEqual({ policy: 'EDITORS', demoPageIds: ['page', 'other'] });
    await store.setDemoPageIds(['replacement'], time(2));
    expect(await store.getSettings()).toEqual({ policy: 'EDITORS', demoPageIds: ['replacement'] });
    await store.setDemoPageIds([], time(3));
    expect(await store.getSettings()).toEqual({ policy: 'EDITORS', demoPageIds: [] });
  });

  it('counts hits independently by bucket in fixed windows with an inclusive limit', async () => {
    expect(await store.rateHit('a', 2, 1000, 1000)).toBe(true);
    expect(await store.rateHit('a', 2, 1500, 1000)).toBe(true);
    expect(await store.rateHit('a', 2, 1999, 1000)).toBe(false);
    expect(await store.rateHit('a', 2, 1999, 1000)).toBe(false);
    expect(await store.rateHit('b', 2, 1999, 1000)).toBe(true);
    expect(await store.rateHit('a', 2, 2000, 1000)).toBe(true);
    expect(await store.rateHit('zero', 0, 2000, 1000)).toBe(false);
  });

  it('deletes only demo suggestions on the selected pages and returns the deleted count', async () => {
    for (const s of [suggestion('demo', { isDemo: true }), suggestion('real'),
      suggestion('other', { pageId: 'other', isDemo: true })]) await store.insertSuggestion(s);
    expect(await store.deleteDemoSuggestions([])).toBe(0);
    expect(await store.deleteDemoSuggestions(['page'])).toBe(1);
    expect(await store.deleteDemoSuggestions(['page'])).toBe(0);
    expect(await store.getSuggestion('demo')).toBeNull();
    expect(await store.getSuggestion('real')).toEqual(suggestion('real'));
    expect(await store.getSuggestion('other')).not.toBeNull();
  });

  it('purges old decided text including notes, retains cutoff/pending text, and drops old audit/expired previews', async () => {
    for (const id of ['old', 'empty-quote', 'boundary', 'recent', 'pending']) {
      const s = suggestion(id);
      if (id === 'empty-quote') s.anchor.quote = '';
      await store.insertSuggestion(s);
      if (id !== 'pending') await store.transition([id], 'page', 'PENDING', { state: 'REJECTED',
        decidedAt: time(id === 'boundary' ? -100 : id === 'recent' ? -99 : -101), decisionNote: 'private note' });
    }
    await store.audit(event('old', { at: time(-201) }));
    const boundaryAudit = event('boundary', { at: time(-200) });
    await store.audit(boundaryAudit);
    await store.audit(event('recent', { at: time(-199) }));
    await store.insertPreview(preview('expired', { expiresAt: time(-1) }));
    await store.insertPreview(preview('boundary', { expiresAt: time() }));
    await store.insertPreview(preview('live', { expiresAt: time(1) }));
    await store.purge(time(-100), time(-200), time());
    for (const id of ['old', 'empty-quote']) {
      const s = (await store.getSuggestion(id))!;
      expect(s).toMatchObject({ state: 'REJECTED', replacement: '', reason: '', evidence: {},
        anchor: { quote: '', prefix: '', suffix: '', quoteHash: 'a'.repeat(64) } });
      expect(s.evidence.url).toBeUndefined();
      expect(s.decisionNote).toBeUndefined();
      expect(s.decidedAt).toBe(time(-101));
    }
    for (const id of ['boundary', 'recent']) expect(await store.getSuggestion(id)).toMatchObject({ replacement: 'new text', decisionNote: 'private note' });
    expect(await store.getSuggestion('pending')).toEqual(suggestion('pending'));
    expect(await store.listAudit({})).toEqual([boundaryAudit, event('recent', { at: time(-199) })]);
    // An earlier consume time proves physical deletion, rather than just expiry rejection.
    expect(await store.consumePreview('expired', 'reviewer', time(-10))).toBeNull();
    expect(await store.consumePreview('boundary', 'reviewer', time(-10))).toBeNull();
    expect(await store.consumePreview('live', 'reviewer', time())).toEqual({ ...preview('live', { expiresAt: time(1) }), used: true });
    await store.purge(time(-100), time(-200), time());
    expect(await store.getSuggestion('pending')).toEqual(suggestion('pending'));
  });
  it('re-anchor patches move the place of a suggestion and keep the quote', async () => {
    await store.insertSuggestion(suggestion('a', { anchor: { ...suggestion('a').anchor, markerRef: 'm', commentId: '9', anchoredVersion: 3 } }));
    await store.patch('a', { prefix: 'new before ', suffix: ' new after', occurrenceIndex: 1, occurrenceCount: 2, baseVersion: 5, markerRef: null, commentId: null, anchoredVersion: null });
    const s = (await store.getSuggestion('a'))!;
    expect(s.anchor).toEqual({ quote: 'old text', quoteHash: 'a'.repeat(64), prefix: 'new before ', suffix: ' new after', occurrenceIndex: 1, occurrenceCount: 2, baseVersion: 5, anchorState: 'PENDING' });
  });

  it('summarises pending work by page (oldest first) and counts by state and channel', async () => {
    await store.insertSuggestion(suggestion('p1', { pageId: 'late', createdAt: time(50) }));
    await store.insertSuggestion(suggestion('p2', { pageId: 'early', createdAt: time(10) }));
    await store.insertSuggestion(suggestion('p3', { pageId: 'early', createdAt: time(5), author: { accountId: 'bot', channel: 'agent-action', agentLabel: 'X' } }));
    await store.insertSuggestion(suggestion('d1', { pageId: 'early', state: 'APPLIED' }));
    expect(await store.pendingSummary(10)).toEqual([
      { pageId: 'early', spaceId: 'space', pending: 2, oldestAt: time(5) },
      { pageId: 'late', spaceId: 'space', pending: 1, oldestAt: time(50) },
    ]);
    expect(await store.pendingSummary(1)).toHaveLength(1);
    expect(await store.stateCounts()).toEqual([
      { state: 'APPLIED', channel: 'human-ui', n: 1 },
      { state: 'PENDING', channel: 'agent-action', n: 1 },
      { state: 'PENDING', channel: 'human-ui', n: 2 },
    ]);
  });

  it('lists pages with maintenance work: open attempts, APPLYING rows and decided highlight retries', async () => {
    await store.insertAttempt(attempt('open', { pageId: 'p-attempt' }));
    await store.insertAttempt(attempt('closed', { pageId: 'p-closed', status: 'APPLIED' }));
    await store.insertSuggestion(suggestion('a', { pageId: 'p-applying', state: 'APPLYING' }));
    await store.insertSuggestion(suggestion('b', { pageId: 'p-retry', state: 'REJECTED', commentResolveState: 'FAILED' }));
    await store.insertSuggestion(suggestion('c', { pageId: 'p-pending', commentResolveState: 'PENDING' }));
    await store.insertSuggestion(suggestion('d', { pageId: 'p-attempt', state: 'APPLYING' }));
    expect(await store.maintenancePages(10)).toEqual(['p-applying', 'p-attempt', 'p-retry']);
    expect(await store.maintenancePages(2)).toEqual(['p-applying', 'p-attempt']);
  });
});
