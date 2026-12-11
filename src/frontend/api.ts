// Typed bridge to the resolvers. `Operations` lists every UI operation with its payload and success shape, so a
// renamed handler or changed result breaks the type check instead of failing at runtime. Errors come back as `Failure`.
import { invoke } from '@forge/bridge';
import type { ComposerView, CreateResult } from '../service/create';
import type { QueueOk } from '../service/queue';
import type { PreviewOk, AcceptOk } from '../service/review';
import type { DecideOk, RejectManyOk } from '../service/decide';
import type { PlacesOk, ReanchorOk } from '../service/anchor-tools';
import type { OverviewOk } from '../service/overview';
import type { SettingsView, SeedOk } from '../service/demo';
import type { LiveCheckFinishOk, LiveCheckStartOk, LiveCheckState } from '../service/livecheck';
import type { ReviewerPolicy } from '../shared/types';
import { ERROR_COPY } from '../shared/copy';

export interface Failure {
  ok: false;
  error: string;
  message: string;
  fields?: Record<string, string>;
  cid?: string;
  candidates?: { occurrence: number; before: string; after: string }[];
}
type Operations = {
  'composer.init': [{ selectedText: string }, ComposerView];
  'suggestion.create': [{ quote: string; occurrence?: number; pageVersion: number; replacement: string; reason: string; evidenceUrl?: string; clientRequestId: string }, Extract<CreateResult, { ok: true }>];
  'queue.list': [{ cursor?: string }, QueueOk];
  'review.preview': [{ suggestionIds: string[] }, PreviewOk];
  'review.accept': [{ token: string; idempotencyKey: string }, AcceptOk];
  'review.reject': [{ suggestionId: string; note?: string }, DecideOk];
  'suggestion.withdraw': [{ suggestionId: string }, DecideOk];
  'review.rejectMany': [{ suggestionIds: string[]; note?: string }, RejectManyOk];
  'suggestion.reanchor': [{ suggestionId: string; occurrence?: number; pageVersion?: number }, PlacesOk | ReanchorOk];
  'suggestion.showHighlight': [{ suggestionId: string }, { ok: true; suggestionId: string }];
  'suggestion.revert': [{ suggestionId: string; occurrence?: number; pageVersion?: number }, PlacesOk | Extract<CreateResult, { ok: true }>];
  'overview.get': [Record<string, never>, OverviewOk];
  'settings.get': [Record<string, never>, SettingsView];
  'settings.setPolicy': [{ policy: ReviewerPolicy }, { ok: true; policy: ReviewerPolicy }];
  'demo.seed': [{ spaceId: string }, SeedOk];
  'demo.remove': [Record<string, never>, { ok: true; removedPages: number; removedSuggestions: number }];
  'livecheck.start': [{ spaceId: string }, LiveCheckStartOk];
  'livecheck.finish': [{ state: LiveCheckState }, LiveCheckFinishOk];
};
export async function call<N extends keyof Operations>(name: N, payload: Operations[N][0]): Promise<Operations[N][1] | Failure> {
  try {
    const response = await invoke<Operations[N][1] | Failure>(name, payload);
    const result = 'body' in response ? response.body : response;
    if (!result.ok && result.error.includes('NEEDS_AUTHENTICATION')) return { ...result, message: ERROR_COPY.NEEDS_CONSENT };
    return result;
  } catch (error) {
    const e = error as { name?: string; code?: string; message?: string } | null;
    const consent = [e?.name, e?.code, e?.message, String(error)].some((s) => s?.includes('NEEDS_AUTHENTICATION'));
    return { ok: false, error: consent ? 'NEEDS_CONSENT' : 'BRIDGE_ERROR', message: consent ? ERROR_COPY.NEEDS_CONSENT : 'The request could not be completed. Try again.' };
  }
}
export function uuid(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') return globalThis.crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    return (c === 'x' ? r : (r & 3) | 8).toString(16);
  });
}
