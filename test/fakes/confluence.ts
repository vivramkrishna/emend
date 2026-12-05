// In-memory Confluence for service tests. Models documented behaviour plus switchable assumptions for the unverified
// spikes (S2 version semantics, S4 highlight placement). A green test here is never live evidence.

import { randomUUID } from 'node:crypto';
import type { HttpInit, HttpResponse, Platform, Requester } from '../../src/platform/ports';
import type { Deps } from '../../src/service/deps';
import { MemoryStore } from '../../src/store/memory';
import type { TrustedCaller } from '../../src/shared/types';
import { setSleep } from '../../src/confluence/http';

setSleep(async () => undefined);

export interface FakeVersion {
  number: number;
  body: string;
  authorId: string;
}

export interface FakePage {
  id: string;
  title: string;
  spaceId: string;
  ownerId: string;
  subtype?: string;
  versions: FakeVersion[];
  approvalRequired?: boolean;
  trashed?: boolean;
}

export interface FakeComment {
  id: string;
  pageId: string;
  version: number;
  body: string;
  resolved: boolean;
  markerRef: string;
}

type PutFailure = 'timeout-after-apply' | 'timeout-before-apply' | '500' | '500-after-apply';

function respond(status: number, body: unknown = {}, headers: Record<string, string> = {}): HttpResponse {
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: { get: (n: string) => headers[n] ?? headers[n.toLowerCase()] ?? null },
    json: async () => JSON.parse(text),
    text: async () => text,
  };
}

/** Map visible UTF-16 characters to storage spans, keeping entity references atomic. */
function visibleStorage(storage: string) {
  const entities: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" };
  let text = '';
  const offsets: { start: number; end: number }[] = [];
  // Quoted attribute values can contain >; they still belong to the tag.
  for (const token of storage.matchAll(/<(?:[^>"']|"[^"]*"|'[^']*')*>|&(?:[a-zA-Z][a-zA-Z0-9]*|#\d+|#x[\da-fA-F]+);|[^<]/g)) {
    const raw = token[0];
    if (raw.startsWith('<')) continue;
    const decoded = entities[raw] ?? raw;
    text += decoded;
    for (let i = 0; i < decoded.length; i++) offsets.push({ start: token.index, end: token.index + raw.length });
  }
  return { text, offsets };
}

export class FakeConfluence {
  pages = new Map<string, FakePage>();
  comments = new Map<string, FakeComment>();
  replies: { id: string; parentId: string; body: string; user: string }[] = [];
  viewers = new Set<string>();
  editors = new Set<string>();
  /** 'prevent': stale version.number → 409. 'lww': any PUT becomes current + 1. (Spike S2 decides.) */
  putMode: 'prevent' | 'lww' = 'prevent';
  /** Live S1 (4 Dec 2026): Confluence re-serializes macro start tags on save and attribute order changes. */
  reorderMacroAttrsOnPut = true;
  nextPutFailure?: PutFailure;
  nextCommentFailure?: number;
  failResolve = false;
  failCommentList = false;
  failReply = false;
  /** Put the highlight on a different occurrence than requested (S4 risk). */
  misplaceHighlight = false;
  /** Runs just before a PUT is processed (simulate a concurrent writer). */
  beforePut?: () => void;
  putCount = 0;
  nextId = 1000;

  addPage(p: { id?: string; title?: string; spaceId?: string; ownerId?: string; body: string; authorId?: string; subtype?: string }): FakePage {
    const page: FakePage = {
      id: p.id ?? String(this.nextId++),
      title: p.title ?? 'Test page',
      spaceId: p.spaceId ?? '42',
      ownerId: p.ownerId ?? 'owner',
      subtype: p.subtype,
      versions: [{ number: 1, body: p.body, authorId: p.authorId ?? 'owner' }],
    };
    this.pages.set(page.id, page);
    return page;
  }

  current(pageId: string): FakeVersion {
    const p = this.pages.get(pageId)!;
    return p.versions[p.versions.length - 1]!;
  }

  /** A direct edit by someone else (outside Redline). */
  edit(pageId: string, body: string, authorId = 'colleague') {
    const p = this.pages.get(pageId)!;
    p.versions.push({ number: this.current(pageId).number + 1, body, authorId });
  }

  canView(user: string, _page: FakePage) {
    return this.viewers.has(user) || this.editors.has(user);
  }

  requester(user: string): Requester {
    return async (path: string, init?: HttpInit) => this.handle(user, path, init);
  }

  platform(user: string, clock: { now(): number }): Platform {
    return {
      asUser: this.requester(user),
      asApp: this.requester('app'),
      canUpdate: async (pageId: string) => this.editors.has(user) && this.pages.has(pageId),
      clock,
    };
  }

  private async handle(user: string, path: string, init?: HttpInit): Promise<HttpResponse> {
    const method = init?.method ?? 'GET';
    const url = new URL(path, 'https://fake.atlassian.net');
    const body = init?.body ? (JSON.parse(init.body) as Record<string, unknown>) : {};
    const isApp = user === 'app';
    let m: RegExpMatchArray | null;

    if ((m = url.pathname.match(/^\/wiki\/api\/v2\/pages\/(\d+)$/))) {
      const page = this.pages.get(m[1]!);
      if (!page || page.trashed || (!isApp && !this.canView(user, page))) return respond(404, { message: 'not found' });
      if (method === 'GET') {
        const wanted = url.searchParams.get('version');
        const v = wanted ? page.versions.find((x) => x.number === Number(wanted)) : this.current(page.id);
        if (!v) return respond(404);
        return respond(200, {
          id: page.id,
          status: url.searchParams.get('get-draft') ? 'current' : 'current',
          title: page.title,
          spaceId: page.spaceId,
          ownerId: page.ownerId,
          ...(page.subtype ? { subtype: page.subtype } : {}),
          version: { number: v.number, authorId: v.authorId },
          ...(url.searchParams.get('body-format') === 'storage' ? { body: { storage: { representation: 'storage', value: v.body } } } : {}),
        });
      }
      if (method === 'PUT') {
        this.beforePut?.();
        this.beforePut = undefined;
        this.putCount++;
        if (!this.editors.has(user)) return respond(403, { message: 'forbidden' });
        if (page.approvalRequired) return respond(409, { message: 'This page requires approval; save as a draft, then complete the approval workflow.' });
        const failure = this.nextPutFailure;
        this.nextPutFailure = undefined;
        if (failure === 'timeout-before-apply') throw new Error('TimeoutError');
        if (failure === '500') return respond(500, { message: 'boom' });
        const requested = Number((body.version as { number?: unknown })?.number);
        const cur = this.current(page.id).number;
        if (this.putMode === 'prevent' && requested !== cur + 1) return respond(409, { message: 'Version must be incremented; stale version' });
        const sent = (body.body as { value?: string }).value!;
        const storage = this.reorderMacroAttrsOnPut ? reorderMacroAttrs(sent) : sent;
        page.versions.push({ number: cur + 1, body: storage, authorId: user });
        if (failure === 'timeout-after-apply') throw new Error('TimeoutError');
        if (failure === '500-after-apply') return respond(502, { message: 'bad gateway' });
        return respond(200, { id: page.id, version: { number: cur + 1 } });
      }
      if (method === 'DELETE') {
        if (!this.editors.has(user)) return respond(403);
        page.trashed = true;
        return respond(204, '');
      }
    }

    if (url.pathname === '/wiki/api/v2/pages' && method === 'POST') {
      if (!this.editors.has(user)) return respond(403);
      const page = this.addPage({ title: String(body.title), spaceId: String(body.spaceId), ownerId: user, authorId: user, body: (body.body as { value: string }).value });
      return respond(200, { id: page.id, version: { number: 1 } });
    }

    if (url.pathname === '/wiki/api/v2/spaces') return respond(200, { results: [{ id: '42', key: 'DEMO', name: 'Demo space' }] });

    if ((m = url.pathname.match(/^\/wiki\/api\/v2\/pages\/(\d+)\/inline-comments$/)) && method === 'GET') {
      if (this.failCommentList) return respond(500, { message: 'boom' });
      const page = this.pages.get(m[1]!);
      if (!page || !this.canView(user, page)) return respond(404);
      const want = url.searchParams.get('resolution-status');
      const all = [...this.comments.values()].filter((c) => c.pageId === m![1] && (!want || (want === 'resolved') === c.resolved));
      // Two per page, to exercise the cursor.
      const start = Number(url.searchParams.get('cursor') ?? 0);
      const slice = all.slice(start, start + 2);
      const next = start + 2 < all.length ? `/wiki/api/v2/pages/${m[1]}/inline-comments?resolution-status=${want ?? ''}&cursor=${start + 2}` : undefined;
      return respond(200, { results: slice.map((c) => ({ id: c.id, resolutionStatus: c.resolved ? 'resolved' : 'open' })), _links: next ? { next } : {} });
    }

    if (url.pathname === '/wiki/api/v2/inline-comments' && method === 'POST') {
      if (body.parentCommentId !== undefined) {
        if (this.failReply) return respond(500, { message: 'Cannot create reply' });
        const parentId = String(body.parentCommentId);
        if (!this.comments.has(parentId)) return respond(404);
        const id = String(this.nextId++);
        this.replies.push({ id, parentId, body: (body.body as { value: string }).value, user });
        return respond(200, { id, version: { number: 1 } });
      }
      if (this.nextCommentFailure) {
        const status = this.nextCommentFailure;
        this.nextCommentFailure = undefined;
        return respond(status, { message: 'Cannot create inline comment' });
      }
      const pageId = String(body.pageId);
      const page = this.pages.get(pageId);
      if (!page || !this.canView(user, page)) return respond(404);
      const props = body.inlineCommentProperties as { textSelection: string; textSelectionMatchIndex: number };
      const v = this.current(pageId);
      const visible = visibleStorage(v.body);
      // Find the nth occurrence in visible text, then wrap each raw text run separately.
      let at = -1;
      let idx = this.misplaceHighlight ? props.textSelectionMatchIndex + 1 : props.textSelectionMatchIndex;
      let from = 0;
      for (;;) {
        at = visible.text.indexOf(props.textSelection, from);
        if (at === -1 || idx === 0) break;
        idx--;
        from = at + props.textSelection.length;
      }
      if (at === -1 || !props.textSelection.length) return respond(400, { message: 'Cannot find the text selection' });
      const ref = randomUUID();
      const runs: { start: number; end: number }[] = [];
      for (const span of visible.offsets.slice(at, at + props.textSelection.length)) {
        const last = runs[runs.length - 1];
        if (last && last.end >= span.start) last.end = span.end;
        else runs.push({ ...span });
      }
      // Confluence adds the marker to the stored body (modelled here without a version bump).
      // Work backwards so inserting markers does not invalidate the remaining offsets.
      for (const { start, end } of runs.reverse()) {
        v.body = v.body.slice(0, start) + `<ac:inline-comment-marker ac:ref="${ref}">${v.body.slice(start, end)}</ac:inline-comment-marker>` + v.body.slice(end);
      }
      const c: FakeComment = { id: String(this.nextId++), pageId, version: 1, body: (body.body as { value: string }).value, resolved: false, markerRef: ref };
      this.comments.set(c.id, c);
      return respond(200, { id: c.id, version: { number: 1 }, properties: { inlineMarkerRef: ref } });
    }

    if ((m = url.pathname.match(/^\/wiki\/api\/v2\/inline-comments\/(\d+)$/))) {
      const c = this.comments.get(m[1]!);
      if (!c) return respond(404);
      if (method === 'GET') return respond(200, { id: c.id, version: { number: c.version }, body: { storage: { value: c.body } }, resolutionStatus: c.resolved ? 'resolved' : 'open' });
      if (method === 'PUT') {
        if (this.failResolve) return respond(500, { message: 'boom' });
        c.version++;
        c.resolved = body.resolved !== false;
        return respond(200, { id: c.id });
      }
    }
    return respond(404, { message: `no fake route ${method} ${url.pathname}` });
  }
}

export class TestClock {
  constructor(public t = Date.parse('2026-12-04T10:00:00.000Z')) {}
  now() {
    return this.t;
  }
  advance(ms: number) {
    this.t += ms;
  }
}

export const caller = (accountId: string, accountType: TrustedCaller['accountType'] = 'licensed'): TrustedCaller => ({ accountId, accountType, channel: 'human-ui' });

export function world() {
  const confluence = new FakeConfluence();
  const store = new MemoryStore();
  const clock = new TestClock();
  const deps = (user: string): Deps => ({ store, platform: confluence.platform(user, clock) });
  return { confluence, store, clock, deps };
}

export const uuid = () => randomUUID();

/** Reverses the attribute order of every ac:structured-macro start tag (what Confluence did live on 4 Dec). */
export function reorderMacroAttrs(storage: string): string {
  return storage.replace(/<ac:structured-macro((?:\s+[^\s=>]+="[^"]*")+)\s*>/g, (_all, attrs: string) => {
    const list = attrs.match(/[^\s=>]+="[^"]*"/g) ?? [];
    return `<ac:structured-macro ${[...list].reverse().join(' ')}>`;
  });
}
