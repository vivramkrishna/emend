// The only place the Forge SDKs are bound to the ports. Everything else is testable offline.

import api, { assumeTrustedRoute, authorize } from '@forge/api';
import sql, { migrationRunner } from '@forge/sql';
import type { HttpInit, HttpResponse, MigrationPort, Platform, Requester, SqlPort } from './ports';
import { SqlStore } from '../store/sql';
import type { Deps } from '../service/deps';

/** Logs the statement shape (first words, never parameter values) and the SQL error fields. */
function sqlFailure(statement: string, e: unknown): never {
  const err = e as { name?: string; code?: string; message?: string; context?: unknown; debug?: unknown };
  const head = statement.replace(/\s+/g, ' ').trim().slice(0, 90);
  const ctx = JSON.stringify(err?.context ?? err?.debug ?? null)?.slice(0, 400);
  console.error(`sql failed: [${head}] ${err?.name ?? 'Error'} code=${err?.code ?? '-'} msg=${String(err?.message ?? '').slice(0, 200)} ctx=${ctx}`);
  throw e;
}

const db: SqlPort = {
  async query<T>(statement: string, params: readonly unknown[] = []) {
    try {
      const r = await sql.prepare<T>(statement).bindParams(...params).execute();
      return r.rows as T[];
    } catch (e) {
      return sqlFailure(statement, e);
    }
  },
  async execute(statement: string, params: readonly unknown[] = []) {
    try {
      const r = await sql.prepare<{ affectedRows: number }>(statement).bindParams(...params).execute();
      const rows = r.rows as unknown as { affectedRows?: number };
      return { affectedRows: Number(rows?.affectedRows ?? 0) };
    } catch (e) {
      return sqlFailure(statement, e);
    }
  },
};

function migrations(): MigrationPort {
  const wrap = (r: typeof migrationRunner): MigrationPort => ({
    enqueue: (n, s) => wrap(r.enqueue(n, s)),
    run: () => r.run().catch((e: unknown) => sqlFailure('MIGRATIONS', e)),
  });
  return wrap(migrationRunner);
}

/** Paths are built by the adapters from validated numeric ids and fixed segments. */
function requester(fn: (route: ReturnType<typeof assumeTrustedRoute>, init?: object) => Promise<unknown>, label: string): Requester {
  return async (path: string, init?: HttpInit) => {
    if (!path.startsWith('/wiki/')) throw new Error('only Confluence /wiki/ paths are allowed');
    try {
      return (await fn(assumeTrustedRoute(path), init)) as HttpResponse;
    } catch (e) {
      console.warn(`${label} ${init?.method ?? 'GET'} ${path.split('?')[0]} failed: ${(e as Error)?.name ?? 'Error'}`);
      throw e;
    }
  };
}

const store = new SqlStore(db, migrations());

export function makeDeps(): Deps {
  const user = api.asUser();
  const app = api.asApp();
  const platform: Platform = {
    asUser: requester((r, i) => user.requestConfluence(r, i as never), 'asUser'),
    asApp: requester((r, i) => app.requestConfluence(r, i as never), 'asApp'),
    canUpdate: async (pageId) => Boolean(await authorize().onConfluenceContent(pageId).canUpdate?.()),
    clock: { now: () => Date.now() },
  };
  return { store, platform };
}
