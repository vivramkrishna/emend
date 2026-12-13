// Demo seed (judge path): the seeded page must show every review outcome without a second user.
import { beforeEach, describe, expect, it } from 'vitest';
import { caller, uuid, world } from '../fakes/confluence';
import { listQueue } from '../../src/service/queue';
import { accept, preview } from '../../src/service/review';
import { seedDemo, DEMO_SEEDS, getSettingsView } from '../../src/service/demo';

let w: ReturnType<typeof world>;
const ADMIN = caller('reviewer');

beforeEach(() => {
  w = world();
  w.confluence.editors.add('reviewer');
});

async function seeded() {
  const r = await seedDemo(w.deps('reviewer'), ADMIN, '42');
  if (!r.ok) throw new Error(JSON.stringify(r));
  return r.pageId;
}

async function queue(pageId: string) {
  const q = await listQueue(w.deps('reviewer'), ADMIN, pageId);
  if (!q.ok) throw new Error(JSON.stringify(q));
  return q;
}

describe('demo seed', () => {
  it('creates every seeded suggestion, from both people and an agent, all ready to apply', async () => {
    const pageId = await seeded();
    const q = await queue(pageId);
    expect(q.items).toHaveLength(DEMO_SEEDS.length);
    expect(q.items.every((i) => i.verdict === 'APPLY')).toBe(true);
    expect(q.items.some((i) => i.channel === 'agent-action')).toBe(true);
    expect(q.items.some((i) => i.channel === 'human-ui')).toBe(true);
    // The place picker story: one suggestion targets the 2nd of 3 identical phrases.
    expect(q.items.some((i) => i.copy?.n === 2 && i.copy.of === 3)).toBe(true);
  });

  it('two people disagree on one sentence: accepting one turns the other into a Conflict, and nothing is overwritten', async () => {
    const pageId = await seeded();
    const q = await queue(pageId);
    const rivals = q.items.filter((i) => i.quote === 'timeout is 30 seconds');
    expect(rivals).toHaveLength(2);
    const [first, second] = rivals as [typeof rivals[0], typeof rivals[0]];

    const p = await preview(w.deps('reviewer'), ADMIN, pageId, [first.id]);
    if (!p.ok) throw new Error(JSON.stringify(p));
    const a = await accept(w.deps('reviewer'), ADMIN, pageId, p.token, uuid());
    if (!a.ok) throw new Error(JSON.stringify(a));
    expect(a.outcome, JSON.stringify(a)).toBe('APPLIED');

    const after = await queue(pageId);
    const other = after.items.find((i) => i.id === second.id)!;
    expect(other.verdict).toBe('CONFLICT');
    expect(other.verdictMessage).toBeTruthy();
    const refused = await preview(w.deps('reviewer'), ADMIN, pageId, [second.id]);
    // A preview may be returned, but nothing in it can be applied and no apply token is issued.
    expect(refused.ok && refused.applyCount).toBe(0);
    expect(refused.ok && refused.token).toBeFalsy();
    expect(w.confluence.current(pageId).body).toContain(first.replacement);
    expect(w.confluence.current(pageId).body).not.toContain(second.replacement);
  });

  it('settings name the demo page by title, so "Remove demo data" says what it will trash', async () => {
    const pageId = await seeded();
    const v = await getSettingsView(w.deps('reviewer'));
    expect(v.demoPages).toEqual([{ id: pageId, title: expect.stringContaining('demo – Refund policy') }]);
  });

  it('the queue header gets the real pending total, not just the first page of results', async () => {
    const pageId = await seeded();
    const q = await queue(pageId);
    expect(q.pendingTotal).toBe(DEMO_SEEDS.length);
  });
});
