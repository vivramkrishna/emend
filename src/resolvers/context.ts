// Trusted caller and page from the resolver context (decision D-06). Payload identity fields are ignored.

import type { TrustedCaller } from '../shared/types';
import { isPageId } from '../shared/validate';
import { ulid } from '../shared/ids';

export interface ResolverContext {
  accountId?: string;
  accountType?: string;
  moduleKey?: string;
  extension?: { type?: string; content?: { id?: string | number; type?: string }; space?: { id?: string | number; key?: string } };
}

const SUSPICIOUS = ['accountId', 'pageId', 'isHuman', 'contentId', 'reviewer', 'authorAccountId'];

export function trustedCaller(ctx: ResolverContext): TrustedCaller {
  const t = ctx.accountType;
  const accountType = t === 'licensed' || t === 'unlicensed' || t === 'customer' || t === 'anonymous' ? t : 'unknown';
  return { accountId: typeof ctx.accountId === 'string' ? ctx.accountId : '', accountType, channel: 'human-ui', moduleKey: ctx.moduleKey };
}

/** The page the UI was opened on. Never taken from the payload. */
export function trustedPageId(ctx: ResolverContext): string | null {
  const id = ctx.extension?.content?.id;
  const s = typeof id === 'number' ? String(id) : id;
  return isPageId(s) ? s : null;
}

export function contentType(ctx: ResolverContext): string | undefined {
  return ctx.extension?.content?.type;
}

/** Logs (never echoes) payload fields that try to name an identity or page (threat A-2). */
export function flagSuspicious(op: string, payload: unknown, cid: string): void {
  if (!payload || typeof payload !== 'object') return;
  const hits = SUSPICIOUS.filter((k) => k in (payload as Record<string, unknown>));
  if (hits.length > 0) console.warn(`suspicious_payload_field cid=${cid} op=${op} fields=${hits.join(',')}`);
}

export const newCid = () => ulid();
