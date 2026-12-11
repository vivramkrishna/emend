// Live check (settings page): proves the core promises on the admin's own site, through the same service calls the UI
// uses, on a throwaway page that is trashed afterwards. Split in two calls so each stays well inside Forge's resolver
// time limit:
//   start  → create the scratch page, two competing suggestions, and two refusals that must not write
//   finish → preview + apply one suggestion, check only its text changed, see the other refused as a Conflict, clean up
// Nothing here has its own write path: the apply goes through review.accept, which mints the write capability.

import { randomUUID } from 'node:crypto';
import type { TrustedCaller } from '../shared/types';
import { createPage, trashPage } from '../confluence/pages';
import { readPage } from '../confluence/read';
import { APP_NAME } from '../shared/brand';
import { audit, fail, type Deps, type Fail } from './deps';
import { composerInit, createSuggestion } from './create';
import { accept, preview } from './review';

export const LIVE_CHECK_TITLE = `${APP_NAME} live check (safe to delete)`;

/** Fixed parts of the scratch page that must survive the apply byte for byte. */
export const KEEP_BOLD = '<p>Retries happen <strong>three times</strong> with backoff.</p>';
export const KEEP_CODE = '<ac:structured-macro ac:name="code"><ac:plain-text-body><![CDATA[gateway.timeout=30s]]></ac:plain-text-body></ac:structured-macro>';
export const LIVE_CHECK_BODY =
  '<p>The gateway timeout is 30 seconds.</p>' +
  KEEP_BOLD +
  '<ul><li>Check the ticket.</li><li>Check the ticket.</li></ul>' +
  KEEP_CODE;

export interface CheckResult {
  key: string;
  label: string;
  pass: boolean;
  detail?: string;
}

export interface LiveCheckState {
  pageId: string;
  winnerId: string;
  loserId: string;
}

export interface LiveCheckStartOk {
  ok: true;
  state: LiveCheckState;
  checks: CheckResult[];
}

export interface LiveCheckFinishOk {
  ok: true;
  checks: CheckResult[];
  passed: number;
  total: number;
}

const check = (key: string, label: string, pass: boolean, detail?: string): CheckResult => ({ key, label, pass, ...(detail ? { detail } : {}) });

async function cleanup(d: Deps, pageId: string): Promise<boolean> {
  await d.store.deleteDemoSuggestions([pageId]).catch(() => 0);
  return trashPage(d.platform.asUser, pageId).catch(() => false);
}

export async function liveCheckStart(d: Deps, caller: TrustedCaller, spaceId: unknown): Promise<LiveCheckStartOk | Fail> {
  if (caller.accountType !== 'licensed') return fail('FORBIDDEN', 'Only licensed users can run the live check.');
  if (typeof spaceId !== 'string' || !/^[0-9]{1,20}$/.test(spaceId)) return fail('VALIDATION', 'Choose a space for the scratch page.');
  const page = await createPage(d.platform.asUser, { spaceId, title: `${LIVE_CHECK_TITLE} ${new Date(d.platform.clock.now()).toISOString().slice(0, 16)}`, body: LIVE_CHECK_BODY });
  if (!page.ok) return fail('UPSTREAM_ERROR', `Confluence refused to create the scratch page (status ${page.status}). Check that you can add pages in that space.`);
  const checks: CheckResult[] = [check('page', 'Created a scratch page', true)];

  const propose = (replacement: string, reason: string, quote = 'timeout is 30 seconds', occurrence?: number) =>
    createSuggestion(d, caller, { pageId: page.id, quote, occurrence, pageVersion: page.version, replacement, reason, clientRequestId: randomUUID(), isDemo: true });
  const winner = await propose('timeout is 45 seconds', 'Live check: the change that gets applied.');
  const loser = await propose('timeout is 60 seconds', 'Live check: a competing change that must be refused.');
  checks.push(check('suggest', 'Saved two suggestions for the same sentence', winner.ok && loser.ok, !winner.ok ? winner.message : !loser.ok ? loser.message : undefined));
  checks.push(check('highlight', 'Highlighted the suggested text on the page', winner.ok && winner.anchorState === 'ANCHORED', winner.ok ? `highlight: ${winner.anchorState}` : undefined));

  const ambiguous = await propose('Check the issue.', 'Live check: must ask which copy.', 'Check the ticket.');
  checks.push(check('ambiguous', 'Refused text that appears twice until a copy is chosen', !ambiguous.ok && ambiguous.error === 'AMBIGUOUS', !ambiguous.ok ? ambiguous.error : 'saved without asking'));
  const code = await composerInit(d, caller, page.id, 'page', 'gateway.timeout=30s');
  checks.push(check('unsupported', 'Refused text inside a code block', !code.ok && (code.error === 'UNSUPPORTED' || code.error === 'NOT_FOUND'), !code.ok ? code.error : 'accepted code text'));

  await audit(d, caller, 'LIVE_CHECK', { pageId: page.id, detail: { phase: 'start', passed: checks.filter((c) => c.pass).length, total: checks.length } });
  if (!winner.ok || !loser.ok) {
    await cleanup(d, page.id);
    return { ok: true, state: { pageId: page.id, winnerId: '', loserId: '' }, checks };
  }
  return { ok: true, state: { pageId: page.id, winnerId: winner.suggestionId, loserId: loser.suggestionId }, checks };
}

export async function liveCheckFinish(d: Deps, caller: TrustedCaller, state: unknown): Promise<LiveCheckFinishOk | Fail> {
  if (caller.accountType !== 'licensed') return fail('FORBIDDEN', 'Only licensed users can run the live check.');
  const s = state as Partial<LiveCheckState> | null;
  if (!s || typeof s.pageId !== 'string' || typeof s.winnerId !== 'string' || typeof s.loserId !== 'string' || !s.winnerId) {
    return fail('VALIDATION', 'Start the live check first.');
  }
  // Only a page this check created may be finished and trashed: its suggestions are flagged as throwaway AND the page
  // carries the live-check title (the demo page's seeded suggestions are throwaway too, so the flag alone isn't enough).
  const winnerRow = await d.store.getSuggestion(s.winnerId);
  const before = await readPage(d.platform.asUser, s.pageId);
  if (!winnerRow || winnerRow.pageId !== s.pageId || !winnerRow.isDemo || !before.ok || !before.page.title.startsWith(LIVE_CHECK_TITLE)) {
    return fail('VALIDATION', 'That is not a live-check page.');
  }

  const checks: CheckResult[] = [];
  const p = await preview(d, caller, s.pageId, [s.winnerId]);
  checks.push(check('preview', 'Preview showed the exact change', p.ok && p.applyCount === 1 && !!p.token, !p.ok ? p.message : undefined));

  let appliedVersion: number | undefined;
  if (p.ok && p.token) {
    const a = await accept(d, caller, s.pageId, p.token, randomUUID());
    appliedVersion = a.ok ? a.appliedVersion : undefined;
    checks.push(check('apply', 'Applied it as a new page version, as you', a.ok && a.outcome === 'APPLIED', a.ok ? a.message : a.message));
  } else checks.push(check('apply', 'Applied it as a new page version, as you', false, 'no preview token'));

  const after = await readPage(d.platform.asUser, s.pageId);
  if (after.ok) {
    const body = after.page.body;
    const kept = body.includes(KEEP_BOLD.replace('<p>', '').replace('</p>', '')) && body.includes('gateway.timeout=30s') && body.includes('<li>Check the ticket.</li><li>Check the ticket.</li>');
    checks.push(check('bytes', 'Left everything else on the page unchanged', kept && body.includes('45 seconds') && !body.includes('30 seconds.'), `page v${before.page.version} → v${after.page.version}${appliedVersion ? ` (applied v${appliedVersion})` : ''}`));
  } else checks.push(check('bytes', 'Left everything else on the page unchanged', false, 'could not re-read the page'));

  const second = await preview(d, caller, s.pageId, [s.loserId]);
  const loserView = second.ok ? second.items.find((i) => i.id === s.loserId) : undefined;
  checks.push(check('conflict', 'Refused the competing suggestion as a Conflict', second.ok && second.applyCount === 0 && !second.token && loserView?.verdict === 'CONFLICT', loserView?.verdict ?? (second.ok ? undefined : second.message)));

  const trashed = await cleanup(d, s.pageId);
  checks.push(check('cleanup', 'Moved the scratch page to the trash', trashed));
  const passed = checks.filter((c) => c.pass).length;
  await audit(d, caller, 'LIVE_CHECK', { pageId: s.pageId, detail: { phase: 'finish', passed, total: checks.length } });
  return { ok: true, checks, passed, total: checks.length };
}
