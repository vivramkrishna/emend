// Admin overview (settings page): which pages have suggestions waiting, and what happened to suggestions so far.
// Titles are read as the admin, so pages they can't view show no title. Counts only; no suggestion text.

import type { Channel, SuggestionState } from '../shared/types';
import { readMeta } from '../confluence/read';
import type { Deps } from './deps';

export const OVERVIEW_PAGES = 20;

export interface OverviewPage {
  pageId: string;
  spaceId: string;
  /** Undefined when the admin can't view the page. */
  title?: string;
  pending: number;
  oldestAt: string;
}

export interface OverviewTotals {
  pending: number;
  applied: number;
  rejected: number;
  withdrawn: number;
  fromAgents: number;
  fromPeople: number;
  /** Applied ÷ (applied + rejected), as a whole percentage; undefined before any decision. */
  acceptRate?: number;
}

export interface OverviewOk {
  ok: true;
  pages: OverviewPage[];
  totals: OverviewTotals;
}

export function totalsOf(counts: readonly { state: SuggestionState; channel: Channel; n: number }[]): OverviewTotals {
  const sum = (f: (c: { state: SuggestionState; channel: Channel }) => boolean) => counts.filter(f).reduce((a, c) => a + c.n, 0);
  const applied = sum((c) => c.state === 'APPLIED');
  const rejected = sum((c) => c.state === 'REJECTED');
  return {
    pending: sum((c) => c.state === 'PENDING' || c.state === 'APPLYING'),
    applied,
    rejected,
    withdrawn: sum((c) => c.state === 'WITHDRAWN'),
    fromAgents: sum((c) => c.channel === 'agent-action'),
    fromPeople: sum((c) => c.channel === 'human-ui'),
    ...(applied + rejected > 0 ? { acceptRate: Math.round((100 * applied) / (applied + rejected)) } : {}),
  };
}

export async function getOverview(d: Deps): Promise<OverviewOk> {
  const [summary, counts] = await Promise.all([d.store.pendingSummary(OVERVIEW_PAGES), d.store.stateCounts()]);
  const pages: OverviewPage[] = [];
  for (const p of summary) {
    const meta = await readMeta(d.platform.asUser, p.pageId).catch(() => ({ ok: false as const }));
    pages.push({ ...p, ...(meta.ok ? { title: meta.title } : {}) });
  }
  return { ok: true, pages, totals: totalsOf(counts) };
}
