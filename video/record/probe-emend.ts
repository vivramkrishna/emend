// Open the recording Chrome on the Emend profile and report who is signed in (no recording).
import { ensureChrome, SITE } from './browser';
const b = await ensureChrome(`${SITE}/wiki/home`);
const page = b.contexts()[0]!.pages()[0]!;
await page.waitForTimeout(8000);
console.log(page.url());
console.log((await page.title()).slice(0, 80));
process.exit(0);
