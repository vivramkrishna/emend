// Demo page create/delete (settings only). Runs as the admin user; Confluence enforces their permissions.

import type { Requester } from '../platform/ports';
import { enc, jsonInit } from './http';

export async function createPage(
  req: Requester,
  p: { spaceId: string; title: string; body: string },
): Promise<{ ok: true; id: string; version: number } | { ok: false; status: number }> {
  const res = await req('/wiki/api/v2/pages', jsonInit('POST', { spaceId: p.spaceId, status: 'current', title: p.title, body: { representation: 'storage', value: p.body } }));
  if (!res.ok) return { ok: false, status: res.status };
  const j = (await res.json()) as { id?: unknown; version?: { number?: unknown } };
  return { ok: true, id: String(j.id), version: Number(j.version?.number ?? 1) };
}

/** Moves the page to the trash (not a purge). */
export async function trashPage(req: Requester, pageId: string): Promise<boolean> {
  const res = await req(`/wiki/api/v2/pages/${enc(pageId)}`, { method: 'DELETE' });
  return res.ok || res.status === 404;
}
