// Select text, open Suggest edit, type into every field fast, report the values, close without saving.
import { ensureChrome, SITE } from './browser';
const delay = Number(process.argv[2] ?? 20);
const b = await ensureChrome(`${SITE}/wiki/home`);
const page = await b.contexts()[0]!.newPage();
await page.setViewportSize({ width: 1536, height: 864 });
await page.goto(`${SITE}/wiki/pages/viewpage.action?pageId=18022401`);
await page.getByTestId('byline-forge-app-button').filter({ hasText: 'Emend' }).waitFor({ timeout: 60000 });
await page.waitForTimeout(2000);
const r = await page.evaluate(() => {
  const root = document.querySelector('.ak-renderer-document') ?? document.body;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n: Node | null;
  while ((n = w.nextNode())) { const i = n.textContent!.indexOf('for older rules'); if (i >= 0) {
    (n.parentElement as HTMLElement).scrollIntoView({ block: 'center' });
    const rg = document.createRange(); rg.setStart(n, i); rg.setEnd(n, i + 15); const b = rg.getBoundingClientRect();
    return { x: b.x, y: b.y + b.height / 2, w: b.width }; } }
  return null;
});
if (!r) throw new Error('text not found');
await page.waitForTimeout(800);
const r2 = await page.evaluate(() => {
  const root = document.querySelector('.ak-renderer-document') ?? document.body;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n: Node | null;
  while ((n = w.nextNode())) { const i = n.textContent!.indexOf('for older rules'); if (i >= 0) {
    const rg = document.createRange(); rg.setStart(n, i); rg.setEnd(n, i + 15); const b = rg.getBoundingClientRect();
    return { x: b.x, y: b.y + b.height / 2, w: b.width }; } }
  return null;
});
await page.mouse.move(r2!.x + 1, r2!.y); await page.mouse.down(); await page.mouse.move(r2!.x + r2!.w - 1, r2!.y, { steps: 12 }); await page.mouse.up();
await page.waitForTimeout(1500);
await page.getByTestId('context-menu-other-apps').click();
await page.getByRole('menuitem', { name: /Suggest edit/ }).click();
await page.getByText('Suggest an edit', { exact: true }).first().waitFor({ timeout: 60000 });
await page.waitForTimeout(2500);
const want = { replacement: 'for archived rules', reason: 'The archive page was renamed in the 1 Dec cleanup.', evidence: 'https://example.com/legal/LEGAL-42' };
for (const [id, text] of Object.entries(want)) {
  const el = page.locator(`[id$="${id}"]`).first();
  if (!(await el.count())) { if (id === 'evidence') { await page.getByRole('button', { name: /evidence/i }).first().click().catch(() => undefined); } }
  await el.click(); await el.press('Control+a'); await el.pressSequentially(text, { delay });
}
await page.waitForTimeout(3000);
for (const [id, text] of Object.entries(want)) {
  const got = await page.locator(`[id$="${id}"]`).first().inputValue().catch(() => '(missing)');
  console.log(`${id} @${delay}ms: ${got === text ? 'OK' : 'LOST'} -> "${got}"`);
}
await page.keyboard.press('Escape'); await page.waitForTimeout(1000);
await page.close(); process.exit(0);
