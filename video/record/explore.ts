// Exploration helper (not a recording): select text on the demo page and dump what the selection menu offers.
import { emulate, launch, SITE } from './browser';
const ctx = await launch();
const page = await ctx.newPage();
await emulate(page);
await page.goto(`${SITE}/wiki/spaces/SAT/pages/17694721`, { waitUntil: 'domcontentloaded' });
await page.locator('h1').first().waitFor({ timeout: 30000 });
await page.waitForTimeout(6000);
const r = await page.evaluate((needle) => {
  const walker = document.createTreeWalker(document.querySelector('#content-body, .ak-renderer-document, main') ?? document.body, NodeFilter.SHOW_TEXT);
  let n: Node | null;
  while ((n = walker.nextNode())) {
    const i = n.textContent!.indexOf(needle);
    if (i >= 0) { const rg = document.createRange(); rg.setStart(n, i); rg.setEnd(n, i + needle.length); const b = rg.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; }
  }
  return null;
}, process.argv[2] ?? 'three times');
console.log('rect', r);
if (r) {
  await page.mouse.move(r.x + 1, r.y + r.h / 2);
  await page.mouse.down();
  await page.mouse.move(r.x + r.w - 1, r.y + r.h / 2, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(2500);
  console.log('selection:', await page.evaluate(() => String(window.getSelection())));
  console.log('popups:', await page.evaluate(() => [...document.querySelectorAll('[data-testid*=toolbar],[class*=Toolbar],[role=toolbar]')].map((e) => (e.getAttribute('data-testid') ?? e.className) + ':' + (e as HTMLElement).innerText.slice(0, 60)).join(' || ')));
  const btns = await page.evaluate(() => [...document.querySelectorAll('button,[role=button],[role=menuitem]')].filter((b) => { const x = b.getBoundingClientRect(); return x.width > 0 && x.top > 0 && x.top < 864; }).map((b) => `${(b as HTMLElement).innerText.trim().slice(0, 30)}|${b.getAttribute('aria-label') ?? ''}|${b.getAttribute('data-testid') ?? ''}|${Math.round(b.getBoundingClientRect().x)},${Math.round(b.getBoundingClientRect().y)}`));
  console.log(btns.join('\n'));
  const at = (y0: number, y1: number) => page.evaluate(([a, b]) => [...document.querySelectorAll('*')].filter((e) => { const x = e.getBoundingClientRect(); return x.top > a && x.bottom < b && x.width > 8 && x.width < 400 && (e.matches('button,[role=button],[role=menuitem],a') ); }).map((e) => `${e.tagName}|${(e as HTMLElement).innerText.trim().slice(0, 40)}|${e.getAttribute('aria-label') ?? ''}|${e.getAttribute('data-testid') ?? ''}|${Math.round(e.getBoundingClientRect().x)},${Math.round(e.getBoundingClientRect().y)}`), [y0, y1]);
  console.log('TOOLBAR\n' + (await at(r.y - 70, r.y - 2)).join('\n'));
  await page.getByTestId('context-menu-other-apps').click();
  await page.waitForTimeout(1500);
  console.log('MENU\n' + (await page.evaluate(() => [...document.querySelectorAll('[role=menuitem],[role=menu] *,[data-testid*=other-apps] *')].map((e) => `${e.tagName}|${((e as HTMLElement).innerText ?? "").trim().slice(0, 50)}|${e.getAttribute('role') ?? ''}|${e.getAttribute('data-testid') ?? ''}`).filter((x) => x.includes('|') && !x.startsWith('svg')).slice(0, 30))).join('\n'));
  await page.screenshot({ path: 'raw/explore.png' });
}
await page.close();
process.exit(0);
