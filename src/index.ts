// Forge entry points (manifest handlers are paths relative to src/).

import Resolver from '@forge/resolver';
import { makeDeps } from './platform/forge-runtime';
import { dispatch, SETTINGS_HANDLERS, UI_HANDLERS } from './resolvers/handlers';
import type { ResolverContext } from './resolvers/context';
import { bylineTitle } from './service/queue';
import { runMaintenance, runRetention } from './service/maintenance';
import { APP_NAME } from './shared/brand';

const ui = new Resolver();
for (const name of Object.keys(UI_HANDLERS)) {
  ui.define(name, async ({ payload, context }) => dispatch(UI_HANDLERS, name, makeDeps(), context as ResolverContext, payload));
}
export const uiResolver = ui.getDefinitions();

const settings = new Resolver();
for (const name of Object.keys(SETTINGS_HANDLERS)) {
  settings.define(name, async ({ payload, context }) => dispatch(SETTINGS_HANDLERS, name, makeDeps(), context as ResolverContext, payload));
}
export const settingsResolver = settings.getDefinitions();

/** Byline dynamic properties: "Redline · 3" (REQ-006). */
export const bylineDynamic = async (payload: unknown) => {
  const p = (payload ?? {}) as { extension?: { content?: { id?: string | number } } };
  const id = p.extension?.content?.id;
  const deps = makeDeps();
  await deps.store.migrate().catch(() => undefined);
  return { title: await bylineTitle(deps, id === undefined ? undefined : String(id), APP_NAME) };
};

/**
 * Hourly scheduled trigger (REQ-042): repair open work on every page, then the retention purge (PRIVACY.md).
 * There is no user here, so Confluence calls run as the app. Logs counts only.
 */
export const maintenanceTrigger = async () => {
  const deps = makeDeps();
  const appDeps = { ...deps, platform: { ...deps.platform, asUser: deps.platform.asApp } };
  try {
    await deps.store.migrate();
    const r = await runMaintenance(appDeps);
    console.log(`maintenance: pages=${r.pages} failed=${r.failed}`);
  } catch (e) {
    console.warn(`maintenance: failed: ${(e as Error)?.name ?? 'Error'}`);
  }
  try {
    await runRetention(deps);
  } catch (e) {
    console.warn(`retention: failed: ${(e as Error)?.name ?? 'Error'}`);
  }
  return { statusCode: 204 };
};

/** Kept for the previous manifest wiring; same work as maintenanceTrigger. */
export const retentionTrigger = maintenanceTrigger;
