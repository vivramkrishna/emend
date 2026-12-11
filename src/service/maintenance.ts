// Data retention (NFR-06, PRIVACY.md): clear decided suggestion text after 180 days,
// delete audit rows after 365 days, drop expired preview tokens. Runs after maintenance in the hourly scheduled trigger.
import type { Deps } from './deps';
import { repairPage } from './review';

const DAY_MS = 24 * 60 * 60 * 1000;
export const RETENTION = { decidedTextDays: 180, auditDays: 365 } as const;

export async function runRetention(d: Deps): Promise<{ decidedBefore: string; auditBefore: string }> {
  const now = d.platform.clock.now();
  const decidedBefore = new Date(now - RETENTION.decidedTextDays * DAY_MS).toISOString();
  const auditBefore = new Date(now - RETENTION.auditDays * DAY_MS).toISOString();
  await d.store.purge(decidedBefore, auditBefore, new Date(now).toISOString());
  return { decidedBefore, auditBefore };
}

export const MAINTENANCE_PAGES_PER_RUN = 50;

/**
 * Hourly maintenance (REQ-042): on every page with open work, reconcile unknown or stuck apply attempts, free rows
 * stuck in APPLYING, and retry highlight resolutions that failed. Runs as the app (`d` must bind asUser to asApp),
 * never writes a page body (reconciliation only reads), and stops at a page budget so a run stays short.
 */
export async function runMaintenance(d: Deps): Promise<{ pages: number; failed: number }> {
  const pages = await d.store.maintenancePages(MAINTENANCE_PAGES_PER_RUN);
  let failed = 0;
  for (const pageId of pages) {
    try {
      await repairPage(d, pageId);
    } catch (e) {
      failed++;
      console.warn(`maintenance: page=${pageId} failed: ${(e as Error)?.name ?? 'Error'}`);
    }
  }
  return { pages: pages.length, failed };
}
