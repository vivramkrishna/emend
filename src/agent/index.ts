// Rovo action / MCP tool entry points. Proposal-only (D-10): see actions.ts.

import { makeDeps } from '../platform/forge-runtime';
import { getPageText, getSuggestionStatus, listPageSuggestions, suggestPageEdit, type ActionPayload } from './actions';

/** S5 evidence: which context field carried the caller (field names only, never ids). */
function identitySource(context: unknown): string {
  const c = (context ?? {}) as { principal?: { accountId?: unknown }; accountId?: unknown; accountType?: unknown };
  const src = typeof c.principal?.accountId === 'string' ? 'principal.accountId' : typeof c.accountId === 'string' ? 'accountId' : 'none';
  return `idsrc=${src} accountType=${typeof c.accountType === 'string' ? c.accountType : '-'}`;
}

async function run<T>(name: string, context: unknown, fn: () => Promise<T>): Promise<T | { error: string; message: string }> {
  const t0 = Date.now();
  try {
    const deps = makeDeps();
    await deps.store.migrate();
    const r = await fn();
    console.log(`action=${name} ms=${Date.now() - t0} error=${(r as { error?: string }).error ?? '-'} ${identitySource(context)}`);
    return r;
  } catch (e) {
    if ([(e as Error)?.name, (e as Error)?.message].some((v) => typeof v === 'string' && v.includes('NEEDS_AUTHENTICATION_ERR'))) throw e;
    console.error(`action=${name} failed: ${(e as Error)?.name ?? 'Error'}`);
    return { error: 'UPSTREAM_ERROR', message: 'Something went wrong. Nothing was changed.' };
  }
}

export const getText = (payload: ActionPayload, context: unknown) => run('get-page-text', context, () => getPageText(makeDeps(), payload, context));
export const suggest = (payload: ActionPayload, context: unknown) => run('suggest-page-edit', context, () => suggestPageEdit(makeDeps(), payload, context));
export const list = (payload: ActionPayload, context: unknown) => run('list-page-suggestions', context, () => listPageSuggestions(makeDeps(), payload, context));
export const status = (payload: ActionPayload, context: unknown) => run('get-suggestion-status', context, () => getSuggestionStatus(makeDeps(), payload, context));
