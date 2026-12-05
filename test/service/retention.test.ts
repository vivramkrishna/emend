// Data retention (PRIVACY.md): decided text cleared after 180 days, audit rows after 365. Offline only.
import { describe, expect, it } from 'vitest';
import { caller, uuid, world } from '../fakes/confluence';
import { createSuggestion } from '../../src/service/create';
import { reject } from '../../src/service/decide';
import { runRetention } from '../../src/service/maintenance';

const DAY = 24 * 60 * 60 * 1000;

describe('retention', () => {
  it('clears decided suggestion text after 180 days and audit rows after 365; pending text stays', async () => {
    const w = world();
    w.confluence.viewers.add('author');
    w.confluence.editors.add('reviewer');
    const pageId = w.confluence.addPage({ body: '<p>The gateway timeout is 30 seconds.</p><p>Retries happen twice.</p>' }).id;
    const make = async (quote: string, replacement: string) => {
      const r = await createSuggestion(w.deps('author'), caller('author'), {
        pageId, quote, pageVersion: w.confluence.current(pageId).number, replacement, reason: 'private reason', clientRequestId: uuid(),
      });
      if (!r.ok) throw new Error(JSON.stringify(r));
      return r.suggestionId;
    };
    const decided = await make('30 seconds', '45 seconds');
    const pending = await make('Retries happen twice', 'Retries happen three times');
    expect(await reject(w.deps('reviewer'), caller('reviewer'), pageId, decided, 'no')).toMatchObject({ ok: true });

    w.clock.advance(179 * DAY);
    await runRetention(w.deps('reviewer'));
    expect((await w.store.getSuggestion(decided))!).toMatchObject({ reason: 'private reason', decisionNote: 'no' });

    w.clock.advance(2 * DAY);
    await runRetention(w.deps('reviewer'));
    const d = (await w.store.getSuggestion(decided))!;
    expect(d).toMatchObject({ state: 'REJECTED', replacement: '', reason: '' });
    expect(d.anchor.quote).toBe('');
    expect(d.decisionNote).toBeUndefined();
    expect((await w.store.getSuggestion(pending))!.reason).toBe('private reason');
    expect((await w.store.listAudit({ pageId })).length).toBeGreaterThan(0);

    w.clock.advance(185 * DAY);
    await runRetention(w.deps('reviewer'));
    expect(await w.store.listAudit({ pageId })).toEqual([]);
  });
});
