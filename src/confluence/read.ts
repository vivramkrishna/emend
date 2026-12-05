// Reading pages (v2 API, storage format). Plan §I.2.

import type { Requester } from '../platform/ports';
import { enc, getWithRetry } from './http';

export interface PageSnapshot {
  id: string;
  status: string;
  title: string;
  spaceId: string;
  ownerId?: string;
  authorId?: string;
  subtype?: string;
  version: number;
  body: string;
}

export type ReadError = 'NOT_FOUND' | 'FORBIDDEN' | 'RATE_LIMITED' | 'UPSTREAM_ERROR';
export type ReadResult = { ok: true; page: PageSnapshot } | { ok: false; error: ReadError; status: number };

interface PageJson {
  id?: unknown;
  status?: unknown;
  title?: unknown;
  spaceId?: unknown;
  ownerId?: unknown;
  authorId?: unknown;
  subtype?: unknown;
  version?: { number?: unknown; authorId?: unknown };
  body?: { storage?: { value?: unknown } };
}

function toError(status: number): ReadError {
  if (status === 404) return 'NOT_FOUND';
  if (status === 401 || status === 403) return 'FORBIDDEN';
  if (status === 429) return 'RATE_LIMITED';
  return 'UPSTREAM_ERROR';
}

export async function readPage(req: Requester, pageId: string, opts: { version?: number; draft?: boolean } = {}): Promise<ReadResult> {
  let path = `/wiki/api/v2/pages/${enc(pageId)}?body-format=storage`;
  if (opts.version !== undefined) path += `&version=${Math.floor(opts.version)}`;
  if (opts.draft) path += '&get-draft=true';
  const res = await getWithRetry(req, path);
  if (!res.ok) return { ok: false, error: toError(res.status), status: res.status };
  const j = (await res.json()) as PageJson;
  const version = Number(j.version?.number);
  const body = j.body?.storage?.value;
  if (!Number.isFinite(version) || typeof body !== 'string') return { ok: false, error: 'UPSTREAM_ERROR', status: res.status };
  return {
    ok: true,
    page: {
      id: String(j.id ?? pageId),
      status: String(j.status ?? 'current'),
      title: String(j.title ?? ''),
      spaceId: String(j.spaceId ?? ''),
      ownerId: typeof j.ownerId === 'string' ? j.ownerId : undefined,
      authorId: typeof j.version?.authorId === 'string' ? j.version.authorId : undefined,
      subtype: typeof j.subtype === 'string' ? j.subtype : undefined,
      version,
      body,
    },
  };
}

/** Current version number only (reconciliation). */
export async function readVersion(req: Requester, pageId: string): Promise<{ ok: true; version: number } | { ok: false; error: ReadError }> {
  const res = await getWithRetry(req, `/wiki/api/v2/pages/${enc(pageId)}`);
  if (!res.ok) return { ok: false, error: toError(res.status) };
  const j = (await res.json()) as PageJson;
  const version = Number(j.version?.number);
  return Number.isFinite(version) ? { ok: true, version } : { ok: false, error: 'UPSTREAM_ERROR' };
}

export interface SpaceSummary {
  id: string;
  key: string;
  name: string;
}

export async function listSpaces(req: Requester): Promise<SpaceSummary[]> {
  const res = await getWithRetry(req, '/wiki/api/v2/spaces?limit=100&status=current');
  if (!res.ok) return [];
  const j = (await res.json()) as { results?: { id?: unknown; key?: unknown; name?: unknown }[] };
  return (j.results ?? []).map((s) => ({ id: String(s.id), key: String(s.key ?? ''), name: String(s.name ?? s.key ?? '') }));
}

/** Title and version without the body (admin overview). Runs as the caller, so restricted pages stay hidden. */
export async function readMeta(req: Requester, pageId: string): Promise<{ ok: true; title: string; version: number } | { ok: false; error: ReadError }> {
  const res = await getWithRetry(req, `/wiki/api/v2/pages/${enc(pageId)}`);
  if (!res.ok) return { ok: false, error: toError(res.status) };
  const j = (await res.json()) as PageJson;
  return { ok: true, title: String(j.title ?? ''), version: Number(j.version?.number ?? 0) };
}
