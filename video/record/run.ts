// Record scenes: npx tsx record/run.ts <scene|prefix*|all> [...]   e.g. `queue` or `all` (runs scenes/emend.ts ORDER)
// Each scene gets a fresh tab; the clip goes to public/clips/<scene>.mp4 with its event log beside it,
// and any agent answer text to raw/answers/<scene>.txt.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { emulate, launch } from './browser';
import { prepare, RAW, Rec } from './kit';
import { openPage } from './scenes/common';
import { emend, ORDER } from './scenes/emend';

const ALL = emend;
const want = process.argv.slice(2);
if (!want.length) {
  console.log(ORDER.join('\n'));
  process.exit(0);
}
const names = want.includes('all') ? ORDER : want.flatMap((w) => (w.endsWith('*') ? ORDER.filter((n) => n.startsWith(w.slice(0, -1))) : [w]));
const ctx = await launch();
await prepare(ctx);
mkdirSync(join(RAW, 'answers'), { recursive: true });
let failed = 0;
for (const name of names) {
  const scene = ALL[name];
  if (!scene) { console.log(`FAIL ${name}: no such scene`); failed++; continue; }
  const page = await ctx.newPage();
  await emulate(page);
  await page.bringToFront();
  try {
    const rec = new Rec(page, name);
    const work = (async () => {
      if (scene.url) await openPage(page, scene.url);
      else await page.goto('https://one-atlas-xqoh.atlassian.net/wiki/home', { waitUntil: 'domcontentloaded' });
      await rec.start();
      const answer = await scene.run(rec);
      return { answer, ...(await rec.stop()) };
    })();
    const limit = new Promise<never>((_, rej) => setTimeout(() => rej(new Error('scene timed out after 360 s')), 360000));
    const { answer, duration } = await Promise.race([work, limit]);
    if (typeof answer === 'string' && answer) writeFileSync(join(RAW, 'answers', `${name}.txt`), answer);
    console.log(`OK ${name} ${duration.toFixed(1)}s${answer ? `\n   ${String(answer).replace(/\s+/g, ' ').slice(0, 400)}` : ''}`);
  } catch (e) {
    failed++;
    await page.screenshot({ path: join(RAW, `${name}-error.png`) }).catch(() => undefined);
    console.log(`FAIL ${name}: ${(e as Error).message.split('\n')[0]}`);
  } finally {
    await page.close().catch(() => undefined);
  }
}
await ctx.browser()?.close();
process.exit(failed ? 1 : 0);
