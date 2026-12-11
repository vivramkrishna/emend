// Resolver handlers. Each builds the caller and page from the trusted context and returns {ok: true, …} or
// {ok: false, error, message, cid}. The UI only calls these names (see contract.ts).

import type { Deps } from '../service/deps';
import { composerInit, createSuggestion } from '../service/create';
import { listQueue } from '../service/queue';
import { accept, preview } from '../service/review';
import { reject, rejectMany, withdraw } from '../service/decide';
import { proposeRevert, reanchor, showHighlight } from '../service/anchor-tools';
import { getOverview } from '../service/overview';
import { getSettingsView, removeDemo, seedDemo, setPolicy } from '../service/demo';
import { liveCheckFinish, liveCheckStart } from '../service/livecheck';
import { ERROR_COPY } from '../shared/copy';
import { contentType, flagSuspicious, newCid, trustedCaller, trustedPageId, type ResolverContext } from './context';

type Payload = Record<string, unknown>;
type Handler = (d: Deps, ctx: ResolverContext, p: Payload) => Promise<object>;

const noPage = { ok: false, error: 'NOT_FOUND', message: 'Open this from a Confluence page.' };

/** Handlers reachable from the composer and queue (function `ui-resolver`). */
export const UI_HANDLERS: Record<string, Handler> = {
  'composer.init': async (d, ctx, p) => {
    const pageId = trustedPageId(ctx);
    if (!pageId) return noPage;
    return composerInit(d, trustedCaller(ctx), pageId, contentType(ctx), p.selectedText);
  },
  'suggestion.create': async (d, ctx, p) => {
    const pageId = trustedPageId(ctx);
    if (!pageId) return noPage;
    return createSuggestion(d, trustedCaller(ctx), {
      pageId,
      quote: p.quote,
      occurrence: p.occurrence,
      pageVersion: p.pageVersion,
      replacement: p.replacement,
      reason: p.reason,
      evidenceUrl: p.evidenceUrl,
      clientRequestId: p.clientRequestId,
    });
  },
  'queue.list': async (d, ctx, p) => {
    const pageId = trustedPageId(ctx);
    if (!pageId) return noPage;
    return listQueue(d, trustedCaller(ctx), pageId, p.cursor);
  },
  'review.preview': async (d, ctx, p) => {
    const pageId = trustedPageId(ctx);
    if (!pageId) return noPage;
    return preview(d, trustedCaller(ctx), pageId, p.suggestionIds);
  },
  'review.accept': async (d, ctx, p) => {
    const pageId = trustedPageId(ctx);
    if (!pageId) return noPage;
    return accept(d, trustedCaller(ctx), pageId, p.token, p.idempotencyKey);
  },
  'review.reject': async (d, ctx, p) => {
    const pageId = trustedPageId(ctx);
    if (!pageId) return noPage;
    return reject(d, trustedCaller(ctx), pageId, p.suggestionId, p.note);
  },
  'suggestion.withdraw': async (d, ctx, p) => {
    const pageId = trustedPageId(ctx);
    if (!pageId) return noPage;
    return withdraw(d, trustedCaller(ctx), pageId, p.suggestionId);
  },
  'review.rejectMany': async (d, ctx, p) => {
    const pageId = trustedPageId(ctx);
    if (!pageId) return noPage;
    return rejectMany(d, trustedCaller(ctx), pageId, p.suggestionIds, p.note);
  },
  'suggestion.reanchor': async (d, ctx, p) => {
    const pageId = trustedPageId(ctx);
    if (!pageId) return noPage;
    return reanchor(d, trustedCaller(ctx), pageId, p.suggestionId, p.occurrence, p.pageVersion);
  },
  'suggestion.revert': async (d, ctx, p) => {
    const pageId = trustedPageId(ctx);
    if (!pageId) return noPage;
    return proposeRevert(d, trustedCaller(ctx), pageId, p.suggestionId, p.occurrence, p.pageVersion);
  },
  'suggestion.showHighlight': async (d, ctx, p) => {
    const pageId = trustedPageId(ctx);
    if (!pageId) return noPage;
    return showHighlight(d, trustedCaller(ctx), pageId, p.suggestionId);
  },
};

/** Handlers reachable only from the admin settings page (function `settings-resolver`, D-17). */
export const SETTINGS_HANDLERS: Record<string, Handler> = {
  'settings.get': async (d) => getSettingsView(d),
  'overview.get': async (d) => getOverview(d),
  'settings.setPolicy': async (d, ctx, p) => setPolicy(d, trustedCaller(ctx), p.policy),
  'demo.seed': async (d, ctx, p) => seedDemo(d, trustedCaller(ctx), p.spaceId),
  'demo.remove': async (d, ctx) => removeDemo(d, trustedCaller(ctx)),
  'livecheck.start': async (d, ctx, p) => liveCheckStart(d, trustedCaller(ctx), p.spaceId),
  'livecheck.finish': async (d, ctx, p) => liveCheckFinish(d, trustedCaller(ctx), p.state),
};

/** Forge's asUser consent error (`NEEDS_AUTHENTICATION_ERR`), however the SDK version shapes it. */
export function needsAuthentication(e: unknown): boolean {
  const x = e as { name?: unknown; code?: unknown; message?: unknown } | null;
  return !!x && [x.name, x.code, x.message].some((v) => typeof v === 'string' && v.includes('NEEDS_AUTHENTICATION_ERR'));
}

export async function dispatch(handlers: Record<string, Handler>, name: string, d: Deps, ctx: ResolverContext, payload: unknown): Promise<object> {
  const cid = newCid();
  const t0 = Date.now();
  const handler = handlers[name];
  if (!handler) return { ok: false, error: 'NOT_FOUND', message: 'Unknown operation.', cid };
  flagSuspicious(name, payload, cid);
  try {
    await d.store.migrate();
    const p = (payload && typeof payload === 'object' ? payload : {}) as Payload;
    const result = (await handler(d, ctx, p)) as { ok?: boolean; error?: string };
    console.log(`op=${name} cid=${cid} ok=${result.ok !== false}${result.error ? ` error=${result.error}` : ''} ms=${Date.now() - t0}`);
    return { ...result, cid };
  } catch (e) {
    // The user hasn't allowed the app to act as them yet: let it reach the platform, which shows the consent prompt.
    if (needsAuthentication(e)) throw e;
    console.error(`op=${name} cid=${cid} failed: ${(e as Error)?.name ?? 'Error'}: ${String((e as Error)?.message ?? '').slice(0, 120)}`);
    return { ok: false, error: 'UPSTREAM_ERROR', message: `${ERROR_COPY.UPSTREAM_ERROR} Reference: ${cid}`, cid };
  }
}
