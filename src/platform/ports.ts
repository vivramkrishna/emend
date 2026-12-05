// Ports: the only seams between app logic and the Forge runtime. Tests bind fakes (test/fakes), production binds
// forge-runtime.ts. Keeping these small lets every service run offline.

export interface HttpResponse {
  status: number;
  ok: boolean;
  headers: { get(name: string): string | null };
  json(): Promise<unknown>;
  text(): Promise<string>;
}

export interface HttpInit {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: string;
  headers?: Record<string, string>;
}

/** Calls the Confluence REST API at `path` (starting with /wiki/). */
export type Requester = (path: string, init?: HttpInit) => Promise<HttpResponse>;

export interface SqlPort {
  query<T>(statement: string, params?: readonly unknown[]): Promise<T[]>;
  execute(statement: string, params?: readonly unknown[]): Promise<{ affectedRows: number }>;
}

export interface MigrationPort {
  enqueue(name: string, statement: string): MigrationPort;
  run(): Promise<unknown>;
}

export interface Clock {
  now(): number;
}

export interface Platform {
  /** Requests as the invoking user (asUser). */
  asUser: Requester;
  /** Requests as the app (asApp). Used only for comment-resolve fallback and reconciliation reads. */
  asApp: Requester;
  /** Confluence's own "can the invoking user update this content?" check. */
  canUpdate(pageId: string): Promise<boolean>;
  clock: Clock;
}
