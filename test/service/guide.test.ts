// "Try Emend in 3 minutes" guide: steps are derived from stored suggestions, never from UI state.
import { describe, expect, it, beforeEach } from 'vitest';
import { caller, uuid, world } from '../fakes/confluence';
import { judgeGuide, getGuide, type GuideFacts } from '../../src/service/guide';
import { seedDemo } from '../../src/service/demo';
import { createSuggestion } from '../../src/service/create';
import { accept, preview } from '../../src/service/review';
import { listQueue } from '../../src/service/queue';

type Row = GuideFacts['suggestions'][number];
const row = (over: Partial<Row> & { quote?: string; channel?: Row['author']['channel'] }): Row => ({
  state: over.state ?? 'PENDING',
  isDemo: over.isDemo ?? true,
  author: { accountId: 'a', channel: over.channel ?? 'human-ui' } as Row['author'],
  anchor: { quote: over.quote ?? 'three times' } as Row['anchor'],
  replacement: 'x',
});

describe('judgeGuide (pure)', () => {
  it('starts at "create the demo page" with nothing done', () => {
    const g = judgeGuide({ suggestions: [] });
    expect(g.next).toBe('seed');
    expect(g.complete).toBe(false);
    expect(g.steps.every((s) => !s.done)).toBe(true);
  });

  it('after seeding, the next step is to apply one', () => {
    const g = judgeGuide({ demoPageId: '1', suggestions: [row({})] });
    expect(g.steps.find((s) => s.key === 'seed')!.done).toBe(true);
    expect(g.next).toBe('apply');
  });

  it('applying a non-timeout suggestion does not count as seeing the conflict', () => {
    const g = judgeGuide({ demoPageId: '1', suggestions: [row({ state: 'APPLIED' })] });
    expect(g.steps.find((s) => s.key === 'apply')!.done).toBe(true);
    expect(g.next).toBe('conflict');
  });

  it('own suggestions count only when they are not seeded, and the agent step is optional', () => {
    const g = judgeGuide({
      demoPageId: '1',
      suggestions: [row({ state: 'APPLIED', quote: 'timeout is 30 seconds' }), row({ isDemo: false })],
    });
    expect(g.steps.find((s) => s.key === 'suggest')!.done).toBe(true);
    expect(g.steps.find((s) => s.key === 'agent')!.done).toBe(false);
    expect(g.complete).toBe(true);
    expect(g.next).toBe('agent');
  });

  it('a seeded agent suggestion does not tick the agent step; a real one does', () => {
    const seeded = judgeGuide({ demoPageId: '1', suggestions: [row({ channel: 'agent-action' })] });
    expect(seeded.steps.find((s) => s.key === 'agent')!.done).toBe(false);
    const real = judgeGuide({ demoPageId: '1', suggestions: [row({ channel: 'agent-action', isDemo: false })] });
    expect(real.steps.find((s) => s.key === 'agent')!.done).toBe(true);
  });
});

describe('getGuide (store-backed)', () => {
  let w: ReturnType<typeof world>;
  const ADMIN = caller('reviewer');
  beforeEach(() => {
    w = world();
    w.confluence.editors.add('reviewer');
  });

  it('follows the real judge path: seed → apply the agent timeout change → own suggestion', async () => {
    expect((await getGuide(w.deps('reviewer'))).next).toBe('seed');
    const seed = await seedDemo(w.deps('reviewer'), ADMIN, '42');
    if (!seed.ok) throw new Error(JSON.stringify(seed));
    expect((await getGuide(w.deps('reviewer'))).next).toBe('apply');

    const q = await listQueue(w.deps('reviewer'), ADMIN, seed.pageId);
    if (!q.ok) throw new Error(JSON.stringify(q));
    const timeout = q.items.find((i) => i.quote === 'timeout is 30 seconds' && i.channel === 'agent-action')!;
    const p = await preview(w.deps('reviewer'), ADMIN, seed.pageId, [timeout.id]);
    if (!p.ok) throw new Error(JSON.stringify(p));
    const a = await accept(w.deps('reviewer'), ADMIN, seed.pageId, p.token, uuid());
    expect(a.ok && a.outcome).toBe('APPLIED');
    expect((await getGuide(w.deps('reviewer'))).next).toBe('suggest');

    const own = await createSuggestion(w.deps('reviewer'), ADMIN, {
      pageId: seed.pageId, quote: 'three times', pageVersion: undefined, replacement: 'four times', reason: 'Trying it out', clientRequestId: uuid(),
    });
    expect(own.ok).toBe(true);
    const g = await getGuide(w.deps('reviewer'));
    expect(g.complete).toBe(true);
    expect(g.demoPageId).toBe(seed.pageId);
  });
});
