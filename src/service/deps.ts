// Service dependencies and small shared helpers.

import type { Platform } from '../platform/ports';
import type { Store } from '../store/store';
import type { AuditEvent, AuditType, TrustedCaller } from '../shared/types';
import { ulid } from '../shared/ids';

export interface Deps {
  store: Store;
  platform: Platform;
}

export const nowIso = (d: Deps) => new Date(d.platform.clock.now()).toISOString();

export async function audit(
  d: Deps,
  actor: TrustedCaller | 'system',
  type: AuditType,
  fields: Omit<AuditEvent, 'id' | 'at' | 'actorAccountId' | 'channel' | 'type'> = {},
): Promise<void> {
  const e: AuditEvent = {
    id: ulid(d.platform.clock.now()),
    at: nowIso(d),
    actorAccountId: actor === 'system' ? 'system' : actor.accountId,
    channel: actor === 'system' ? 'system' : actor.channel,
    type,
    ...fields,
  };
  try {
    await d.store.audit(e);
  } catch (err) {
    // An audit failure must not turn a completed page write into a reported failure; it is logged (ids only).
    console.error(`audit write failed type=${type} suggestion=${fields.suggestionId ?? '-'} err=${(err as Error).name}`);
  }
}

export type Fail<E extends string = string> = { ok: false; error: E; message: string; fields?: Record<string, string> };
export const fail = <E extends string>(error: E, message: string, fields?: Record<string, string>): Fail<E> =>
  fields ? { ok: false, error, message, fields } : { ok: false, error, message };
