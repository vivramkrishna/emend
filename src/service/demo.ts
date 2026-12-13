// Settings and demo data (REQ-019). Demo removal touches only what the seed recorded (D-17: harmless if reached by a
// non-admin, because every Confluence call runs as the caller and Confluence enforces their permissions).

import { randomUUID } from 'node:crypto';
import type { ReviewerPolicy, TrustedCaller } from '../shared/types';
import { createPage, trashPage } from '../confluence/pages';
import { listSpaces, readPage, type SpaceSummary } from '../confluence/read';
import { APP_NAME } from '../shared/brand';
import { audit, fail, nowIso, type Deps, type Fail } from './deps';
import { createSuggestion } from './create';
import { getGuide, type GuideView } from './guide';

export const DEMO_TITLE = `${APP_NAME} demo – Refund policy`;

export const DEMO_BODY = [
  '<h2>Refund policy</h2>',
  '<p>Returns: the refund window is 14 days for all purchases made in a store.</p>',
  '<p>Online orders: the refund window is 14 days unless the product page says otherwise.</p>',
  '<p>Gift cards: the refund window is 14 days from activation.</p>',
  '<h2>Payments runbook</h2>',
  '<p>The payment gateway timeout is 30 seconds. Retries happen <strong>three times</strong> with backoff.</p>',
  '<ac:structured-macro ac:name="info"><ac:rich-text-body><p>Escalate refund disputes to the finance on-call within one business day.</p></ac:rich-text-body></ac:structured-macro>',
  '<p>See the <a href="https://example.com/policy">refund policy archive</a> for older rules.</p>',
  '<ac:structured-macro ac:name="code"><ac:parameter ac:name="language">ini</ac:parameter><ac:plain-text-body><![CDATA[gateway.timeout=30s\ngateway.retries=3]]></ac:plain-text-body></ac:structured-macro>',
].join('');

export interface DemoSeed {
  quote: string;
  /** 0-based copy of the quote, for text that appears more than once. */
  occurrence?: number;
  replacement: string;
  reason: string;
  evidenceUrl?: string;
  /** Set for suggestions that arrive through the agent channel. */
  agent?: string;
}

/**
 * The seeded suggestions, chosen so one demo page shows every review outcome on its own:
 * - a human suggestion on the 2nd of 3 identical phrases (the place picker);
 * - an agent suggestion with a pull-request link;
 * - a second person proposing a different value for the same sentence, so accepting either one turns the other into a
 *   Conflict (Emend refuses instead of overwriting) without needing a second user or an outside edit;
 * - a change inside an info panel, and a change next to bold text (formatting kept).
 */
export const DEMO_SEEDS: readonly DemoSeed[] = [
  { quote: 'refund window is 14 days', occurrence: 1, replacement: 'refund window is 30 days', reason: 'Online refund window extended on 1 Dec (Legal approval).', evidenceUrl: 'https://example.com/browse/LEGAL-42' },
  { quote: 'timeout is 30 seconds', replacement: 'timeout is 45 seconds', reason: 'The gateway timeout was raised in the payments release.', evidenceUrl: 'https://example.com/payments/pull/482', agent: 'Demo agent (seeded example)' },
  { quote: 'timeout is 30 seconds', replacement: 'timeout is 60 seconds', reason: 'Load tests at peak still time out at 45 seconds.' },
  { quote: 'within one business day', replacement: 'within four business hours', reason: 'New finance on-call SLA.' },
  { quote: 'three times', replacement: 'five times', reason: 'Retry count changed with the timeout.' },
];

export interface SettingsView {
  ok: true;
  policy: ReviewerPolicy;
  demoPageIds: string[];
  /** The same pages with their current titles (title absent if the page is gone or unreadable). */
  demoPages: { id: string; title?: string }[];
  spaces: SpaceSummary[];
  /** "Try Emend in 3 minutes" steps, ticked from the demo page's suggestions. */
  guide: GuideView;
}

export async function getSettingsView(d: Deps): Promise<SettingsView> {
  const s = await d.store.getSettings();
  const spaces = await listSpaces(d.platform.asUser).catch(() => []);
  const guide = await getGuide(d);
  const demoPages = await Promise.all(s.demoPageIds.map(async (id) => {
    const r = await readPage(d.platform.asUser, id).catch(() => undefined);
    return r?.ok ? { id, title: r.page.title } : { id };
  }));
  return { ok: true, policy: s.policy, demoPageIds: s.demoPageIds, demoPages, spaces, guide };
}

export async function setPolicy(d: Deps, caller: TrustedCaller, policy: unknown): Promise<{ ok: true; policy: ReviewerPolicy } | Fail> {
  if (caller.accountType !== 'licensed') return fail('FORBIDDEN', 'Only licensed users can change settings.');
  if (policy !== 'EDITORS' && policy !== 'OWNER_ONLY') return fail('VALIDATION', 'Choose a reviewer policy.');
  await d.store.setPolicy(policy, nowIso(d));
  await audit(d, caller, 'SETTINGS', { detail: { policy } });
  return { ok: true, policy };
}

export interface SeedOk {
  ok: true;
  pageId: string;
  created: boolean;
  suggestions: number;
}

export async function seedDemo(d: Deps, caller: TrustedCaller, spaceId: unknown): Promise<SeedOk | Fail> {
  if (caller.accountType !== 'licensed') return fail('FORBIDDEN', 'Only licensed users can create demo data.');
  if (typeof spaceId !== 'string' || !/^[0-9]{1,20}$/.test(spaceId)) return fail('VALIDATION', 'Choose a space.');
  const settings = await d.store.getSettings();
  if (settings.demoPageIds.length > 0) return { ok: true, pageId: settings.demoPageIds[0]!, created: false, suggestions: 0 };

  const page = await createPage(d.platform.asUser, { spaceId, title: DEMO_TITLE, body: DEMO_BODY });
  if (!page.ok) return fail('UPSTREAM_ERROR', `Confluence refused to create the demo page (status ${page.status}). Check that you can add pages in that space.`);
  await d.store.setDemoPageIds([page.id], nowIso(d));
  await audit(d, caller, 'DEMO', { pageId: page.id, detail: { action: 'seed' } });

  let n = 0;
  for (const s of DEMO_SEEDS) {
    const who: TrustedCaller = s.agent ? { ...caller, channel: 'agent-action' } : caller;
    const r = await createSuggestion(d, who, {
      pageId: page.id,
      quote: s.quote,
      occurrence: s.occurrence,
      pageVersion: undefined,
      replacement: s.replacement,
      reason: s.reason,
      evidenceUrl: s.evidenceUrl,
      agentLabel: s.agent,
      clientRequestId: randomUUID(),
      isDemo: true,
    });
    if (r.ok) n++;
  }
  return { ok: true, pageId: page.id, created: true, suggestions: n };
}

export async function removeDemo(d: Deps, caller: TrustedCaller): Promise<{ ok: true; removedPages: number; removedSuggestions: number } | Fail> {
  if (caller.accountType !== 'licensed') return fail('FORBIDDEN', 'Only licensed users can remove demo data.');
  const settings = await d.store.getSettings();
  const ids = settings.demoPageIds;
  const removedSuggestions = await d.store.deleteDemoSuggestions(ids);
  let removedPages = 0;
  const kept: string[] = [];
  for (const id of ids) {
    if (await trashPage(d.platform.asUser, id).catch(() => false)) removedPages++;
    else kept.push(id);
  }
  await d.store.setDemoPageIds(kept, nowIso(d));
  await audit(d, caller, 'DEMO', { detail: { action: 'remove', pages: removedPages, suggestions: removedSuggestions } });
  return { ok: true, removedPages, removedSuggestions };
}
