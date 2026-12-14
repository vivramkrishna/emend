// Type into a card's rejection note at a given speed, report what the box holds, then Cancel (nothing is rejected).
import { ensureChrome, SITE } from './browser';
const delay = Number(process.argv[2] ?? 30);
const b = await ensureChrome(`${SITE}/wiki/home`);
const page = await b.contexts()[0]!.newPage();
await page.goto(`${SITE}/wiki/pages/viewpage.action?pageId=18022401`);
const by = page.getByTestId('byline-forge-app-button').filter({ hasText: 'Emend' });
await by.waitFor({ timeout: 60000 }); await page.waitForTimeout(3000); await by.click();
const rej = page.getByRole('button', { name: 'Reject', exact: true }).last();
await rej.waitFor({ timeout: 60000 }); await rej.click();
const box = page.locator('textarea[id$="reject-note"]');
await box.waitFor(); await box.click();
const text = 'Keeping 45 seconds until the peak load test is repeated.';
await box.pressSequentially(text, { delay });
await page.waitForTimeout(3000);
const got = await box.inputValue();
console.log(`delay ${delay}ms: ${got === text ? 'OK' : 'LOST'} -> "${got}"`);
await page.getByRole('button', { name: 'Cancel', exact: true }).click();
await page.waitForTimeout(1000); await page.close(); process.exit(0);
