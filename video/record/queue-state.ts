// Open the demo page in the recording Chrome, open the Emend queue and print its text (no recording).
import { ensureChrome, SITE } from './browser';
const b = await ensureChrome(`${SITE}/wiki/home`);
const ctx = b.contexts()[0]!;
const page = await ctx.newPage();
await page.goto(`${SITE}/wiki/home`);
const r = await page.evaluate(async () => {
  const q = await fetch('/wiki/api/v2/pages?title=' + encodeURIComponent('Emend demo – Refund policy') + '&limit=5&sort=-created-date');
  return (await q.json()) as { results: { id: string; version: { number: number } }[] };
});
const id = r.results[0]?.id;
console.log('demo pages', r.results.map((p) => `${p.id} v${p.version.number}`).join(', '));
await page.goto(`${SITE}/wiki/pages/viewpage.action?pageId=${id}`);
const by = page.getByTestId('byline-forge-app-button').filter({ hasText: 'Emend' });
await by.waitFor({ timeout: 60000 });
await page.waitForTimeout(4000);
console.log('byline:', await by.innerText());
await by.click();
await page.waitForTimeout(12000);
for (const f of page.frames()) {
  const tab = f.getByRole('tab', { name: /Recent decisions/ });
  if (!(await tab.count().catch(() => 0))) continue;
  
  await tab.click();
  await page.waitForTimeout(3000);
  const all = await f.locator('body').innerText(); console.log('--- RECENT ---\n' + all.slice(all.indexOf('Recent decisions ('), all.indexOf('Recent decisions (') + 3000));
}
await page.close();
process.exit(0);
