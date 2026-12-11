// Live check: the same service calls as the UI, on a scratch page that is trashed afterwards. Fakes, not live evidence.
import { beforeEach, describe, expect, it } from 'vitest';
import { caller, world } from '../fakes/confluence';
import { liveCheckFinish, liveCheckStart, LIVE_CHECK_TITLE } from '../../src/service/livecheck';
import { seedDemo } from '../../src/service/demo';

let w: ReturnType<typeof world>;
const ADMIN = caller('reviewer');

beforeEach(() => {
  w = world();
  w.confluence.editors.add('reviewer');
});

describe('live check', () => {
  it('passes every check and leaves nothing behind', async () => {
    const start = await liveCheckStart(w.deps('reviewer'), ADMIN, '42');
    if (!start.ok) throw new Error(JSON.stringify(start));
    expect(start.checks.filter((c) => !c.pass)).toEqual([]);
    const page = w.confluence.pages.get(start.state.pageId)!;
    expect(page.title.startsWith(LIVE_CHECK_TITLE)).toBe(true);

    const finish = await liveCheckFinish(w.deps('reviewer'), ADMIN, start.state);
    if (!finish.ok) throw new Error(JSON.stringify(finish));
    expect(finish.checks.filter((c) => !c.pass)).toEqual([]);
    expect(finish.passed).toBe(finish.total);
    expect(w.confluence.pages.get(start.state.pageId)!.trashed).toBe(true);
    expect(await w.store.countByPage(start.state.pageId, 'PENDING')).toBe(0);
    expect(await w.store.countByPage(start.state.pageId, 'APPLIED')).toBe(0);
    const audit = await w.store.listAudit({ pageId: start.state.pageId });
    expect(audit.filter((e) => e.type === 'LIVE_CHECK')).toHaveLength(2);
  });

  it('refuses to finish once its own suggestions are gone', async () => {
    const start = await liveCheckStart(w.deps('reviewer'), ADMIN, '42');
    if (!start.ok) throw new Error(JSON.stringify(start));
    await w.store.deleteDemoSuggestions([start.state.pageId]);
    const finish = await liveCheckFinish(w.deps('reviewer'), ADMIN, start.state);
    expect(finish.ok).toBe(false);
  });

  it('refuses to finish or trash a page that it did not create', async () => {
    const other = w.confluence.addPage({ body: '<p>The gateway timeout is 30 seconds.</p>', ownerId: 'reviewer' }).id;
    const r = await liveCheckFinish(w.deps('reviewer'), ADMIN, { pageId: other, winnerId: 'x', loserId: 'y' });
    expect(r.ok).toBe(false);
    expect(w.confluence.pages.get(other)!.trashed).toBeUndefined();
  });

  it('never finishes on the demo page, even though its seeded suggestions are throwaway too', async () => {
    const seed = await seedDemo(w.deps('reviewer'), ADMIN, '42');
    if (!seed.ok) throw new Error(JSON.stringify(seed));
    const rows = await w.store.listByPage(seed.pageId, ['PENDING'], 10);
    const before = w.confluence.current(seed.pageId).number;
    const r = await liveCheckFinish(w.deps('reviewer'), ADMIN, { pageId: seed.pageId, winnerId: rows[0]!.id, loserId: rows[1]!.id });
    expect(r.ok).toBe(false);
    expect(w.confluence.pages.get(seed.pageId)!.trashed).toBeUndefined();
    expect(w.confluence.current(seed.pageId).number).toBe(before);
  });

  it('needs a licensed user and a space', async () => {
    expect((await liveCheckStart(w.deps('reviewer'), { ...ADMIN, accountType: 'anonymous' }, '42')).ok).toBe(false);
    expect((await liveCheckStart(w.deps('reviewer'), ADMIN, 'not-a-space')).ok).toBe(false);
  });
});
