// The only page-body write in the app (plan §G.7, §I.2). Requires a WriteCapability from review.accept.
// Never retried automatically: a changed page needs a new human preview.

import type { Requester } from '../platform/ports';
import { assertWriteCapability, type WriteCapability } from '../service/capability';
import { enc, errorText, jsonInit } from './http';

export const PUT_TIMEOUT_MS = 20_000;

export type PutResult =
  | { kind: 'OK'; version: number }
  | { kind: 'APPROVAL' }
  | { kind: 'VERSION_CONFLICT' }
  | { kind: 'FORBIDDEN'; status: number }
  | { kind: 'GONE' }
  | { kind: 'RATE_LIMITED' }
  | { kind: 'BAD_REQUEST'; status: number }
  /** Timeout, network failure or 5xx: the write may or may not have happened. */
  | { kind: 'UNKNOWN'; detail: string };

export interface PutRequest {
  pageId: string;
  title: string;
  /** The new version number: the version that was read + 1. */
  version: number;
  body: string;
  message: string;
}

export async function putPageBody(cap: WriteCapability, req: Requester, p: PutRequest): Promise<PutResult> {
  assertWriteCapability(cap);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<'timeout'>((resolve) => {
    timer = setTimeout(() => resolve('timeout'), PUT_TIMEOUT_MS);
  });
  try {
    const call = req(
      `/wiki/api/v2/pages/${enc(p.pageId)}`,
      jsonInit('PUT', {
        id: p.pageId,
        status: 'current',
        title: p.title,
        body: { representation: 'storage', value: p.body },
        version: { number: p.version, message: p.message },
      }),
    );
    const res = await Promise.race([call, timeout]);
    if (res === 'timeout') return { kind: 'UNKNOWN', detail: 'timeout' };
    if (res.ok) {
      const j = (await res.json().catch(() => ({}))) as { version?: { number?: unknown } };
      const version = Number(j.version?.number);
      return Number.isFinite(version) ? { kind: 'OK', version } : { kind: 'UNKNOWN', detail: 'no version in response' };
    }
    if (res.status >= 500) return { kind: 'UNKNOWN', detail: `status ${res.status}` };
    if (res.status === 429) return { kind: 'RATE_LIMITED' };
    if (res.status === 404) return { kind: 'GONE' };
    if (res.status === 401 || res.status === 403) return { kind: 'FORBIDDEN', status: res.status };
    const text = (await errorText(res)).toLowerCase();
    // The only documented 409 is the content-approval one (plan §C.1); a stale version may come back as 409 or 400
    // (spike S2). Both are refusals: nothing was written.
    if (res.status === 409 && text.includes('approval')) return { kind: 'APPROVAL' };
    if (res.status === 409 || (res.status === 400 && text.includes('version'))) return { kind: 'VERSION_CONFLICT' };
    return { kind: 'BAD_REQUEST', status: res.status };
  } catch (err) {
    return { kind: 'UNKNOWN', detail: (err as Error)?.name ?? 'error' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
