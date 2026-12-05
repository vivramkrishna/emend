// HTTP helpers over the Requester port: GET retry policy and defensive error parsing (plan §I.2).

import type { HttpInit, HttpResponse, Requester } from '../platform/ports';

export let sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
/** Tests replace the sleeper so retries don't slow the suite. */
export function setSleep(fn: (ms: number) => Promise<void>) {
  sleep = fn;
}

const RETRY_DELAYS = [250, 1000];

/** GET with up to two retries on 429/5xx, honouring Retry-After (capped at 2 s). Never used for writes. */
export async function getWithRetry(req: Requester, path: string): Promise<HttpResponse> {
  let res = await req(path, { method: 'GET', headers: { Accept: 'application/json' } });
  for (const delay of RETRY_DELAYS) {
    if (res.status !== 429 && res.status < 500) return res;
    const retryAfter = Number(res.headers.get('Retry-After'));
    await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter * 1000, 2000) : delay);
    res = await req(path, { method: 'GET', headers: { Accept: 'application/json' } });
  }
  return res;
}

export function jsonInit(method: 'POST' | 'PUT', body: unknown): HttpInit {
  return { method, headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}

/** Best-effort error text from an undocumented v2 error body. Never logged with page content. */
export async function errorText(res: HttpResponse): Promise<string> {
  try {
    const text = await res.text();
    try {
      const j = JSON.parse(text) as { message?: unknown; errors?: { title?: unknown; detail?: unknown }[] };
      const parts = [j.message, ...(j.errors ?? []).flatMap((e) => [e.title, e.detail])].filter((x): x is string => typeof x === 'string');
      return parts.join(' ').slice(0, 500) || text.slice(0, 500);
    } catch {
      return text.slice(0, 500);
    }
  } catch {
    return '';
  }
}

export const enc = (id: string) => encodeURIComponent(id);
