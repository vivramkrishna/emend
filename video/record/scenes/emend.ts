// Emend scenes, recorded on the development install on one-atlas-xqoh (space SAT). Run them in the order listed in
// ORDER: each one leaves the demo page in the state the next one expects (seed → review → apply → conflict → …).
import type { Locator, Page } from 'playwright';
import { SITE } from '../browser';
import type { Rec } from '../kit';
import { askRovo, dismissNoise, openPage, openRovo, rovoPanelBox } from './common';

type Scene = { url?: string; run: (rec: Rec) => Promise<string | void> };

export const SETTINGS = `${SITE}/wiki/admin/forge/apps/1f3d684d-4616-4adb-a9f4-2ef170ae1c52/75f47c47-4b38-4f10-9463-091d4010e2e5/emend-settings`;
const SPACE = 'Search AI tests (SAT)';
const DEMO_TITLE = 'Emend demo – Refund policy';

/** The newest demo page in SAT (its id changes every time the demo is seeded). */
async function demoId(page: Page): Promise<string> {
  return page.evaluate(async (title) => {
    const s = await fetch('/wiki/api/v2/spaces?keys=SAT').then((r) => r.json());
    const p = await fetch(`/wiki/api/v2/spaces/${s.results[0].id}/pages?sort=-created-date&limit=25`).then((r) => r.json());
    const hit = p.results.find((x: { title: string }) => x.title === title);
    if (!hit) throw new Error('no demo page');
    return hit.id as string;
  }, DEMO_TITLE);
}

async function openDemo(rec: Rec): Promise<void> {
  const page = rec.page;
  if (!page.url().includes('/wiki/')) await page.goto(`${SITE}/wiki/home`, { waitUntil: 'domcontentloaded' });
  const id = await demoId(page);
  await openPage(page, `${SITE}/wiki/spaces/SAT/pages/${id}`, 5000);
}

async function settingsReady(page: Page): Promise<void> {
  // The guide may be collapsed ("Show the 3-minute guide") once it was used; the reviewer policy is always there.
  await page.getByText('Who can accept suggestions?').first().waitFor({ timeout: 90000 });
  await page.waitForTimeout(2000);
  await dismissNoise(page);
}

const byline = (page: Page) => page.getByTestId('byline-forge-app-button').filter({ hasText: 'Emend' }).first();

/** Open the review queue from the byline and wait for its cards. */
async function openQueue(rec: Rec): Promise<void> {
  const page = rec.page;
  await byline(page).waitFor({ timeout: 45000 });
  await page.waitForFunction(() => /Emend · \d/.test(document.body.innerText), undefined, { timeout: 45000 }).catch(() => undefined);
  rec.mark('byline', await rec.focus(byline(page), 'byline', true));
  await rec.hold(1500);
  await rec.click(byline(page), 'Emend', { hold: 1000 });
  await page.getByText('Pending (', { exact: false }).first().waitFor({ timeout: 60000 });
  await page.waitForTimeout(1800);
}

/** A card in the queue: the smallest box that holds this change text and a verdict lozenge. */
function card(page: Page, text: string | RegExp): Locator {
  return page.locator('div').filter({ hasText: text }).filter({ has: page.getByText(/^(Ready|Conflict|Ambiguous|Not supported)$/) }).last();
}

/** Select text on the published page with a real mouse drag (nth match, 0-based). */
async function selectText(rec: Rec, needle: string, nth = 0): Promise<void> {
  const page = rec.page;
  const r = await page.evaluate(([n, k]) => {
    const root = document.querySelector('.ak-renderer-document') ?? document.body;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node: Node | null;
    let seen = 0;
    while ((node = w.nextNode())) {
      const i = node.textContent!.indexOf(n as string);
      if (i >= 0 && seen++ === k) {
        const rg = document.createRange();
        rg.setStart(node, i);
        rg.setEnd(node, i + (n as string).length);
        (node.parentElement as HTMLElement).scrollIntoView({ block: 'center' });
        const b = rg.getBoundingClientRect();
        return { x: b.x, y: b.y, width: b.width, height: b.height };
      }
    }
    return null;
  }, [needle, nth] as const);
  if (!r) throw new Error(`text not found: ${needle}`);
  await page.waitForTimeout(600);
  const b = await page.evaluate(([n, k]) => {
    const root = document.querySelector('.ak-renderer-document') ?? document.body;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node: Node | null;
    let seen = 0;
    while ((node = w.nextNode())) {
      const i = node.textContent!.indexOf(n as string);
      if (i >= 0 && seen++ === k) {
        const rg = document.createRange();
        rg.setStart(node, i);
        rg.setEnd(node, i + (n as string).length);
        const x = rg.getBoundingClientRect();
        return { x: x.x, y: x.y, width: x.width, height: x.height };
      }
    }
    return null;
  }, [needle, nth] as const);
  const box = b ?? r;
  rec.mark('selection', { x: box.x - 40, y: box.y - 80, width: box.width + 80, height: box.height + 140 });
  await rec.move(box.x + 1, box.y + box.height / 2, 700);
  await page.mouse.down();
  const steps = 18;
  for (let i = 1; i <= steps; i++) {
    const x = box.x + 1 + ((box.width - 2) * i) / steps;
    await page.mouse.move(x, box.y + box.height / 2);
    await rec.move(x, box.y + box.height / 2, 30);
  }
  await page.mouse.up();
  await page.waitForTimeout(1500);
}

/** Selection menu → ⋯ → Suggest edit, then wait for the composer modal. */
async function openComposer(rec: Rec): Promise<void> {
  const page = rec.page;
  await rec.click(page.getByTestId('context-menu-other-apps'), 'More', { hold: 1200 });
  rec.mark('menu', await rec.box(page.getByRole('menuitem', { name: /Suggest edit/ })));
  await rec.hold(800);
  await rec.click(page.getByRole('menuitem', { name: /Suggest edit/ }), 'Suggest edit', { hold: 1500 });
  await page.getByText('Suggest an edit', { exact: true }).first().waitFor({ timeout: 60000 });
  await page.waitForTimeout(2500);
}

const modal = (page: Page) => page.getByRole('dialog').filter({ hasText: 'Suggest an edit' }).last();

async function settingsSpace(rec: Rec, label: string): Promise<void> {
  const page = rec.page;
  await rec.click(page.getByRole('combobox', { name: label }), 'space', { hold: 1000 });
  await rec.click(page.getByRole('option', { name: SPACE }), SPACE, { hold: 800 });
}

export const emend: Record<string, Scene> = {
  /** Settings before seeding: the guide card, step 1 marked Next. */
  'settings-guide': {
    url: SETTINGS,
    async run(rec) {
      const page = rec.page;
      await settingsReady(page);
      const guide = page.getByText('Try Emend in 3 minutes').first();
      rec.mark('guide', await rec.box(guide.locator('xpath=../..')));
      await rec.hold(2500);
      for (const step of ['Create the demo page', 'Preview and apply a suggestion', 'Watch Emend refuse instead of guessing', 'Suggest your own edit', 'Ask the agent (optional, needs Rovo)']) {
        await rec.focus(page.getByText(step, { exact: true }).first(), step, true);
        await rec.hold(1300);
      }
    },
  },

  /** Pick a space and create the demo page; step 1 ticks to Done. */
  seed: {
    url: SETTINGS,
    async run(rec) {
      const page = rec.page;
      await settingsReady(page);
      await settingsSpace(rec, 'Space for the demo page');
      await rec.click(page.getByRole('button', { name: 'Create demo page' }), 'Create demo page', { hold: 500 });
      await page.getByText('Demo page created with', { exact: false }).first().waitFor({ timeout: 90000 });
      await page.waitForTimeout(1200);
      rec.mark('done', await rec.box(page.getByText('Done', { exact: true }).first().locator('xpath=../..')));
      await rec.hold(3000);
    },
  },

  /** The demo page: three copies of the refund phrase, the highlights, the byline count. */
  'demo-page': {
    async run(rec) {
      const page = rec.page;
      await openDemo(rec);
      await rec.hold(500);
      const h1 = await rec.box(page.locator('h1').first());
      rec.mark('page', { x: h1.x - 30, y: h1.y - 20, width: 860, height: 520 });
      await rec.hold(2500);
      rec.mark('phrase', await rec.focus(page.getByText('Returns: the refund window is 14 days', { exact: false }).first(), 'phrase', true));
      await rec.hold(2200);
      const p2 = await rec.box(page.getByText('Online orders:', { exact: false }).first());
      rec.mark('phrases', { x: p2.x - 20, y: p2.y - 60, width: 720, height: 160 });
      await rec.focus(page.getByText('Gift cards:', { exact: false }).first(), 'copies', true);
      await rec.hold(2500);
      rec.mark('highlights', await rec.focus(page.getByText('Payments runbook').first().locator('xpath=..'), 'runbook', true).catch(() => undefined));
      await rec.hold(2000);
      await byline(page).waitFor({ timeout: 45000 });
      await page.waitForFunction(() => /Emend · \d/.test(document.body.innerText), undefined, { timeout: 45000 }).catch(() => undefined);
      rec.mark('byline', await rec.focus(byline(page), 'byline', true));
      await rec.hold(2500);
    },
  },

  /** The queue: every card, then the agent's card. */
  queue: {
    async run(rec) {
      const page = rec.page;
      await openDemo(rec);
      await openQueue(rec);
      rec.mark('queue', await rec.box(page.getByText('Suggested edits', { exact: true }).first().locator('xpath=../../..')).catch(() => undefined));
      await rec.hold(2500);
      const first = card(page, 'refund window is 14');
      rec.mark('card', await rec.focus(first, 'first card', true));
      await rec.hold(3000);
      const agent = card(page, 'declared by agent');
      rec.mark('agent', await rec.focus(agent, 'agent card', true));
      await rec.hold(4500);
      await rec.focus(card(page, '30 → 60'), 'rival', true);
      await rec.hold(2500);
    },
  },

  /** Preview & accept on the agent's 45-second change: the paragraph before and after. */
  preview: {
    async run(rec) {
      const page = rec.page;
      await openDemo(rec);
      await openQueue(rec);
      const agent = card(page, 'declared by agent');
      await rec.click(agent.getByRole('button', { name: 'Preview & accept', exact: true }), 'Preview & accept', { hold: 500 });
      await page.getByText('Paragraph after applying').first().waitFor({ timeout: 60000 });
      await page.waitForTimeout(1000);
      rec.mark('diff', await rec.box(page.getByText('Paragraph now').first().locator('xpath=../..')));
      await rec.focus(page.getByText('Paragraph now').first(), 'before', true);
      await rec.hold(2500);
      await rec.focus(page.getByText('Paragraph after applying').first(), 'after', true);
      await rec.hold(3000);
    },
  },

  /** Apply, reload, the new wording on the page. Leaves the 60-second rival in Conflict. */
  'apply-and-reload': {
    async run(rec) {
      const page = rec.page;
      await openDemo(rec);
      await openQueue(rec);
      await rec.click(card(page, 'declared by agent').getByRole('button', { name: 'Preview & accept', exact: true }), 'Preview & accept', { hold: 500 });
      await page.getByText('Paragraph after applying').first().waitFor({ timeout: 60000 });
      await page.waitForTimeout(1500);
      await rec.click(page.getByRole('button', { name: /^Apply / }), 'Apply', { hold: 500 });
      await page.getByText(/Applied to version \d+/).first().waitFor({ timeout: 60000 });
      await page.waitForTimeout(600);
      rec.mark('applied', await rec.box(page.getByText(/Applied to version \d+/).first()));
      await rec.hold(2200);
      await rec.click(page.getByRole('button', { name: 'Reload page to see the change' }), 'Reload', { hold: 500 });
      await page.locator('h1').first().waitFor({ timeout: 45000 });
      await page.waitForTimeout(5000);
      await dismissNoise(page);
      rec.mark('result', await rec.focus(page.getByText('timeout is 45 seconds', { exact: false }).first(), 'new wording', true));
      await rec.hold(3500);
    },
  },

  /** The rival 60-second suggestion is now a Conflict; Emend shows what's on the page instead. */
  'queue-conflict': {
    async run(rec) {
      const page = rec.page;
      await openDemo(rec);
      await openQueue(rec);
      const c = card(page, '30 → 60');
      rec.mark('conflict', await rec.focus(c, 'conflict', true));
      await rec.hold(4500);
      rec.mark('banner', await rec.focus(page.getByText(/can.t be applied any more/).first(), 'banner', true));
      await rec.hold(2500);
    },
  },

  /** Reject the conflicting suggestion with a note. */
  'reject-note': {
    async run(rec) {
      const page = rec.page;
      await openDemo(rec);
      await openQueue(rec);
      const c = card(page, 'Gift cards');
      rec.mark('card', await rec.focus(c, 'gift cards card', true));
      await rec.hold(1500);
      await rec.click(c.getByRole('button', { name: 'Reject', exact: true }), 'Reject', { hold: 1000 });
      const note = page.locator('textarea[id$="reject-note"]');
      await rec.type(note, 'Gift cards stay at 14 days: Legal approved the change for online orders only.', 45);
      rec.mark('note');
      await rec.hold(800);
      await rec.click(page.getByRole('button', { name: 'Confirm rejection', exact: true }), 'Confirm', { hold: 500 });
      await page.getByText(/Gift cards: the refund window is 14/).first().waitFor({ state: 'detached', timeout: 60000 }).catch(() => undefined);
      await rec.hold(1500);
      await rec.click(page.getByRole('tab', { name: /Recent decisions/ }), 'Recent decisions', { hold: 1000 });
      rec.mark('rejected');
      await rec.hold(3500);
    },
  },

  /** Recent decisions, then Suggest a revert on the applied change. */
  recent: {
    async run(rec) {
      const page = rec.page;
      await openDemo(rec);
      await openQueue(rec);
      await rec.click(page.getByRole('tab', { name: /Recent decisions/ }), 'Recent decisions', { hold: 2500 });
      rec.mark('recent', await rec.focus(page.getByText(/Accepted|Applied/).first().locator('xpath=../..'), 'accepted', true).catch(() => undefined));
      await rec.hold(3000);
      const revert = page.getByRole('button', { name: 'Suggest a revert' }).first();
      await rec.click(revert, 'Suggest a revert', { hold: 4000 });
      rec.mark('reverted');
      await rec.hold(2000);
    },
  },

  /** Withdraw your own (revert) suggestion. */
  withdraw: {
    async run(rec) {
      const page = rec.page;
      await openDemo(rec);
      await openQueue(rec);
      const c = card(page, '45 → 30');
      rec.mark('card', await rec.focus(c, 'revert card', true));
      await rec.hold(2500);
      await rec.click(c.getByRole('button', { name: 'Withdraw', exact: true }), 'Withdraw', { hold: 1200 });
      const confirm = page.getByRole('button', { name: /^Withdraw/ }).last();
      if (await confirm.isVisible().catch(() => false)) await rec.click(confirm, 'Withdraw', { hold: 2500 });
      await rec.hold(2000);
    },
  },

  /** Select the third copy of the refund phrase → Suggest edit → choose the copy → fill → saved. */
  composer: {
    async run(rec) {
      const page = rec.page;
      await openDemo(rec);
      await selectText(rec, 'refund window is 14 days', 2);
      rec.mark('toolbar', await rec.box(page.getByTestId('context-menu-other-apps').locator('xpath=../..')).catch(() => undefined));
      await rec.hold(1200);
      await openComposer(rec);
      const m = modal(page);
      rec.mark('form', await rec.box(m));
      await rec.hold(2000);
      const radios = m.getByRole('radio');
      if ((await radios.count()) > 1) {
        rec.mark('which', await rec.box(radios.first().locator('xpath=../../..')).catch(() => undefined));
        await rec.hold(1500);
        await rec.click(radios.nth(2), 'copy 3', { hold: 1000 });
      }
      const replace = m.getByLabel(/Replace with/);
      await replace.click();
      await replace.fill('');
      await rec.type(replace, 'refund window is 30 days', 45);
      await rec.type(m.getByLabel(/Reason/), 'Gift card refunds follow the new 30-day policy (Legal, 1 Dec).', 28);
      const add = m.getByRole('button', { name: 'Add evidence link' });
      if (await add.isVisible().catch(() => false)) await rec.click(add, 'Add evidence link', { hold: 600 });
      const link = m.getByLabel(/Evidence link/);
      await rec.type(link, 'javascript:alert(1)', 35);
      await page.keyboard.press('Tab');
      await page.waitForTimeout(900);
      rec.mark('badlink', await rec.box(link.locator('xpath=../..')).catch(() => undefined));
      await rec.hold(2500);
      await link.fill('');
      await rec.type(link, 'https://example.com/legal/LEGAL-42', 30);
      await rec.hold(800);
      await rec.click(m.getByRole('button', { name: 'Suggest edit' }), 'Suggest edit', { hold: 500 });
      await page.getByText('Suggestion saved', { exact: false }).first().waitFor({ timeout: 60000 });
      await page.waitForTimeout(800);
      rec.mark('saved', await rec.box(page.getByText('Suggestion saved', { exact: false }).first()));
      await rec.hold(3000);
      await rec.click(page.getByRole('button', { name: 'Done' }), 'Done', { hold: 500 });
      await page.locator('h1').first().waitFor({ timeout: 45000 });
      await page.waitForTimeout(5000);
      rec.mark('highlighted', await rec.focus(page.getByText('Gift cards:', { exact: false }).first(), 'highlight', true));
      await rec.hold(3000);
    },
  },

  /** Text inside the code block is refused, with the reason. */
  'composer-code-refusal': {
    async run(rec) {
      const page = rec.page;
      await openDemo(rec);
      await selectText(rec, 'gateway.timeout=30s', 0);
      await rec.hold(800);
      await openComposer(rec);
      const msg = page.getByText(/code block/).first();
      await msg.waitFor({ timeout: 60000 });
      rec.mark('refusal', await rec.box(modal(page)).catch(() => undefined));
      await rec.focus(msg, 'refusal', true);
      await rec.hold(4000);
      await rec.click(page.getByRole('button', { name: 'Close' }).last(), 'Close', { hold: 1500 });
    },
  },

  /** Preview, then someone edits the page elsewhere; Apply says preview again; preview again still applies. */
  'stale-preview': {
    async run(rec) {
      const page = rec.page;
      await openDemo(rec);
      const id = await demoId(page);
      await openQueue(rec);
      await rec.click(card(page, 'four business hours').getByRole('button', { name: 'Preview & accept', exact: true }), 'Preview & accept', { hold: 500 });
      await page.getByText('Paragraph after applying').first().waitFor({ timeout: 60000 });
      await rec.hold(1500);
      // A colleague's edit elsewhere on the page, made through Confluence's own REST API (not through Emend).
      await page.evaluate(async (pid) => {
        const p = await fetch(`/wiki/api/v2/pages/${pid}?body-format=storage`).then((r) => r.json());
        const body = (p.body.storage.value as string).replace('for older rules.', 'for older rules and exceptions.');
        await fetch(`/wiki/api/v2/pages/${pid}`, {
          method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-Atlassian-Token': 'no-check' },
          body: JSON.stringify({ id: pid, status: 'current', title: p.title, body: { representation: 'storage', value: body }, version: { number: p.version.number + 1, message: 'Colleague edit (recording)' } }),
        });
      }, id);
      rec.mark('outside-edit');
      await rec.hold(1200);
      await rec.click(page.getByRole('button', { name: /^Apply / }), 'Apply', { hold: 500 });
      await page.getByText(/changed since your preview/).first().waitFor({ timeout: 60000 });
      rec.mark('stale', await rec.focus(page.getByText(/changed since your preview/).first(), 'stale', true));
      await rec.hold(3500);
      await rec.click(page.getByRole('button', { name: 'Preview again' }), 'Preview again', { hold: 500 });
      await page.getByText('Paragraph after applying').first().waitFor({ timeout: 60000 });
      await rec.hold(2500);
      await rec.click(page.getByRole('button', { name: /^Apply / }), 'Apply', { hold: 500 });
      await page.getByText(/Applied to version \d+/).first().waitFor({ timeout: 60000 });
      rec.mark('applied', await rec.box(page.getByText(/Applied to version \d+/).first()));
      await rec.hold(2500);
    },
  },

  /** Select all ready → Preview & accept selected → one version for several changes. */
  'batch-preview': {
    async run(rec) {
      const page = rec.page;
      await openDemo(rec);
      await openQueue(rec);
      await rec.click(page.getByRole('button', { name: /Select all ready/ }), 'Select all ready', { hold: 1200 });
      await rec.click(page.getByRole('button', { name: /Preview & accept selected/ }), 'Preview & accept selected', { hold: 500 });
      await page.getByText('Paragraph after applying').first().waitFor({ timeout: 60000 });
      await page.waitForTimeout(1500);
      rec.mark('diffs');
      await rec.hold(3000);
      await rec.click(page.getByRole('button', { name: /^Apply / }), 'Apply', { hold: 500 });
      await page.getByText(/Applied to version \d+/).first().waitFor({ timeout: 60000 });
      rec.mark('applied', await rec.box(page.getByText(/Applied to version \d+/).first()));
      await rec.hold(3000);
    },
  },

  /** Rovo: Emend Copy Editor proposes a wording change; it can't apply. */
  rovo: {
    async run(rec) {
      const page = rec.page;
      await openDemo(rec);
      await openRovo(rec, 'Emend Copy Editor');
      // A specific change with evidence (the agent passes the link as evidenceUrl), not an open-ended rewrite.
      let answer = await askRovo(rec, 'Payments raised the gateway timeout to 60 seconds in https://example.com/payments/pull/512. Suggest that fix on this page.', 180000);
      await rec.hold(2000);
      // The agent asks before it calls suggest-page-edit (and again if it retries); confirm up to twice and wait for it to finish.
      for (let round = 0; round < 2; round++) {
        const confirm = page.getByRole('button', { name: /^(Confirm|Allow|Yes)/ }).last();
        if (!(await confirm.isVisible().catch(() => false)) || !(await confirm.isEnabled().catch(() => false))) break;
        await rec.click(confirm, 'Confirm', { hold: 800 });
        const deadline = Date.now() + 120000;
        await page.waitForTimeout(3000);
        while (Date.now() < deadline && (await page.getByText('Stop generating').first().isVisible().catch(() => false))) await page.waitForTimeout(500);
        await page.waitForTimeout(2000);
      }
      rec.mark('done', rovoPanelBox(page));
      answer = await page.evaluate(() => document.body.innerText.slice(-3000));
      await rec.hold(3500);
      return answer;
    },
  },

  /** The agent's suggestion in the queue, labelled with the agent and the person who asked. */
  'queue-agent-card': {
    async run(rec) {
      const page = rec.page;
      await openDemo(rec);
      await openQueue(rec);
      const c = card(page, 'Emend Copy Editor');
      rec.mark('agent', await rec.focus(c, 'agent card', true));
      await rec.hold(4500);
    },
  },

  /** Settings: Run live check on a scratch page; N of N passed. */
  'live-check': {
    url: SETTINGS,
    async run(rec) {
      const page = rec.page;
      await settingsReady(page);
      const run = page.getByRole('button', { name: /Run live check|Run it again/ });
      await run.scrollIntoViewIfNeeded();
      await settingsSpace(rec, 'Space for the scratch page');
      await rec.click(run, 'Run live check', { hold: 500 });
      await page.getByText(/checks passed on this site/).first().waitFor({ timeout: 120000 });
      await page.waitForTimeout(1000);
      const res = page.getByText(/checks passed on this site/).first();
      rec.mark('result', await rec.focus(res, 'result', true));
      await rec.hold(2000);
      await page.mouse.wheel(0, 500);
      await rec.hold(3500);
      return (await res.innerText()).trim();
    },
  },

  /** Settings after the walkthrough: every guide step done, then policy and the site overview. */
  'guide-complete': {
    url: SETTINGS,
    async run(rec) {
      const page = rec.page;
      await settingsReady(page);
      const show = page.getByRole('button', { name: /Show the 3-minute guide/ });
      if (await show.isVisible().catch(() => false)) await rec.click(show, 'Show guide', { hold: 1500 });
      await page.getByText('Try Emend in 3 minutes').first().waitFor({ timeout: 30000 });
      rec.mark('guide', await rec.box(page.getByText('Try Emend in 3 minutes').first().locator('xpath=../..')));
      await rec.hold(3500);
      const policy = page.getByText('Who can accept suggestions?').first();
      rec.mark('policy', await rec.focus(policy, 'policy', true));
      await rec.hold(3000);
      rec.mark('overview', await rec.focus(page.getByText('Across this site').first(), 'overview', true));
      await rec.hold(3500);
    },
  },

  /** Today, without Emend: a viewer leaves an inline comment and that's all they can do. */
  'native-comment': {
    async run(rec) {
      const page = rec.page;
      await openDemo(rec);
      await selectText(rec, 'from activation', 0);
      await rec.click(page.getByTestId('createInlineCommentButton'), 'Comment', { hold: 1500 });
      await page.keyboard.type('This should be 30 days now, per Legal.', { delay: 40 });
      rec.mark('typed');
      await rec.hold(2500);
      await page.keyboard.press('Escape');
      await rec.hold(800);
      const discard = page.getByRole('button', { name: /Discard|Delete/ }).last();
      if (await discard.isVisible().catch(() => false)) await discard.click().catch(() => undefined);
      await rec.hold(800);
    },
  },
};

export const ORDER = ['settings-guide', 'seed', 'demo-page', 'queue', 'preview', 'apply-and-reload', 'queue-conflict', 'reject-note', 'recent', 'withdraw', 'composer', 'composer-code-refusal', 'stale-preview', 'rovo', 'queue-agent-card', 'batch-preview', 'live-check', 'guide-complete', 'native-comment'];
