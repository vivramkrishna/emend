// Forge SQL implementation of Store. Statements are MySQL/TiDB; times are epoch ms (D-20).
// Conditional updates rely on affectedRows (risk R-10: verify live with LT-06).

import type {
  ApplyAttempt,
  AttemptStatus,
  AuditEvent,
  Channel,
  PreviewToken,
  ReviewerPolicy,
  Suggestion,
  SuggestionState,
} from '../shared/types';
import type { MigrationPort, SqlPort } from '../platform/ports';
import { MIGRATIONS } from './migrations';
import type { Cursor, PagePending, Settings, StateCount, Store, SuggestionPatch } from './store';

const ms = (iso: string | undefined | null) => (iso ? Date.parse(iso) : null);
const iso = (v: unknown) => (v === null || v === undefined ? undefined : new Date(Number(v)).toISOString());
const str = (v: unknown) => (v === null || v === undefined ? undefined : String(v));
const num = (v: unknown) => (v === null || v === undefined ? undefined : Number(v));

type Row = Record<string, unknown>;

function toSuggestion(r: Row): Suggestion {
  const s: Suggestion = {
    id: String(r.id),
    pageId: String(r.page_id),
    spaceId: String(r.space_id),
    state: String(r.state) as SuggestionState,
    lastVerdict: str(r.last_verdict) as Suggestion['lastVerdict'],
    lastUnsupported: str(r.last_unsupported) as Suggestion['lastUnsupported'],
    author: { accountId: String(r.author_account_id), channel: String(r.channel) as Channel, agentLabel: str(r.agent_label) },
    anchor: {
      quote: str(r.quote) ?? '',
      quoteHash: String(r.quote_hash),
      prefix: str(r.prefix_ctx) ?? '',
      suffix: str(r.suffix_ctx) ?? '',
      occurrenceIndex: Number(r.occ_index),
      occurrenceCount: Number(r.occ_count),
      baseVersion: Number(r.base_version),
      anchoredVersion: num(r.anchored_version),
      markerRef: str(r.marker_ref),
      commentId: str(r.comment_id),
      anchorState: String(r.anchor_state) as Suggestion['anchor']['anchorState'],
      anchorError: str(r.anchor_error),
    },
    replacement: str(r.replacement) ?? '',
    reason: str(r.reason) ?? '',
    evidence: { url: str(r.evidence_url) },
    clientRequestId: String(r.client_request_id),
    createdAt: iso(r.created_at)!,
    updatedAt: iso(r.updated_at)!,
    decidedBy: str(r.decided_by),
    decidedAt: iso(r.decided_at),
    decisionNote: str(r.decision_note),
    appliedVersion: num(r.applied_version),
    attemptId: str(r.attempt_id),
    applyingSince: iso(r.applying_since),
    commentResolveState: String(r.comment_resolve_state) as Suggestion['commentResolveState'],
    isDemo: Number(r.is_demo) === 1,
    rowVersion: Number(r.row_version),
  };
  // Drop undefined keys so rows compare cleanly.
  for (const k of Object.keys(s) as (keyof Suggestion)[]) if (s[k] === undefined) delete s[k];
  for (const k of Object.keys(s.anchor) as (keyof Suggestion['anchor'])[]) if (s.anchor[k] === undefined) delete s.anchor[k];
  if (s.author.agentLabel === undefined) delete s.author.agentLabel;
  if (s.evidence.url === undefined) delete s.evidence.url;
  return s;
}

function toAttempt(r: Row): ApplyAttempt {
  const a: ApplyAttempt = {
    id: String(r.id),
    pageId: String(r.page_id),
    reviewerAccountId: String(r.reviewer_account_id),
    suggestionIds: JSON.parse(String(r.suggestion_ids)) as string[],
    baseVersion: Number(r.base_version),
    expectedVersion: Number(r.expected_version),
    plannedSha256: String(r.planned_sha256),
    idempotencyKey: String(r.idempotency_key),
    status: String(r.status) as AttemptStatus,
    errorCode: str(r.error_code),
    createdAt: iso(r.created_at)!,
    finishedAt: iso(r.finished_at),
  };
  if (a.errorCode === undefined) delete a.errorCode;
  if (a.finishedAt === undefined) delete a.finishedAt;
  return a;
}

/** Column names for SuggestionPatch fields. */
const PATCH_COLUMNS: Record<keyof SuggestionPatch, [string, (v: unknown) => unknown]> = {
  state: ['state', (v) => v],
  lastVerdict: ['last_verdict', (v) => v],
  lastUnsupported: ['last_unsupported', (v) => v],
  decidedBy: ['decided_by', (v) => v],
  decidedAt: ['decided_at', (v) => ms(v as string)],
  decisionNote: ['decision_note', (v) => v],
  appliedVersion: ['applied_version', (v) => v],
  attemptId: ['attempt_id', (v) => v],
  applyingSince: ['applying_since', (v) => ms(v as string)],
  commentResolveState: ['comment_resolve_state', (v) => v],
  anchoredVersion: ['anchored_version', (v) => v],
  markerRef: ['marker_ref', (v) => v],
  commentId: ['comment_id', (v) => v],
  anchorState: ['anchor_state', (v) => v],
  anchorError: ['anchor_error', (v) => v],
  prefix: ['prefix_ctx', (v) => v],
  suffix: ['suffix_ctx', (v) => v],
  occurrenceIndex: ['occ_index', (v) => v],
  occurrenceCount: ['occ_count', (v) => v],
  baseVersion: ['base_version', (v) => v],
};

function patchSql(patch: SuggestionPatch, nowMs: number): { set: string; params: unknown[] } {
  const parts: string[] = [];
  const params: unknown[] = [];
  for (const key of Object.keys(patch) as (keyof SuggestionPatch)[]) {
    const v = patch[key];
    if (v === undefined) continue;
    const [col, conv] = PATCH_COLUMNS[key];
    parts.push(`${col} = ?`);
    params.push(v === null ? null : conv(v));
  }
  parts.push('updated_at = ?', 'row_version = row_version + 1');
  params.push(nowMs);
  return { set: parts.join(', '), params };
}

const placeholders = (n: number) => Array.from({ length: n }, () => '?').join(', ');

export class SqlStore implements Store {
  constructor(
    private readonly db: SqlPort,
    private readonly migrations: MigrationPort,
    private readonly now: () => number = Date.now,
  ) {}

  private migrated = false;

  async migrate() {
    if (this.migrated) return;
    let runner = this.migrations;
    for (const [name, ddl] of MIGRATIONS) runner = runner.enqueue(name, ddl);
    await runner.run();
    this.migrated = true;
  }

  async insertSuggestion(s: Suggestion) {
    const r = await this.db.execute(
      `INSERT IGNORE INTO suggestions (id, page_id, space_id, state, author_account_id, channel, agent_label, quote, quote_hash,
        prefix_ctx, suffix_ctx, occ_index, occ_count, base_version, anchor_state, replacement, reason, evidence_url,
        client_request_id, created_at, updated_at, comment_resolve_state, is_demo, row_version)
       VALUES (${placeholders(24)})`,
      [
        s.id, s.pageId, s.spaceId, s.state, s.author.accountId, s.author.channel, s.author.agentLabel ?? null, s.anchor.quote,
        s.anchor.quoteHash, s.anchor.prefix, s.anchor.suffix, s.anchor.occurrenceIndex, s.anchor.occurrenceCount,
        s.anchor.baseVersion, s.anchor.anchorState, s.replacement, s.reason, s.evidence.url ?? null, s.clientRequestId,
        ms(s.createdAt), ms(s.updatedAt), s.commentResolveState, s.isDemo ? 1 : 0, s.rowVersion,
      ],
    );
    if (r.affectedRows === 1) return { inserted: true, row: s };
    const rows = await this.db.query<Row>('SELECT * FROM suggestions WHERE author_account_id = ? AND client_request_id = ?', [
      s.author.accountId,
      s.clientRequestId,
    ]);
    if (!rows[0]) throw new Error('insertSuggestion: insert ignored but no existing row');
    return { inserted: false, row: toSuggestion(rows[0]) };
  }

  async getSuggestion(id: string) {
    const rows = await this.db.query<Row>('SELECT * FROM suggestions WHERE id = ?', [id]);
    return rows[0] ? toSuggestion(rows[0]) : null;
  }

  async getSuggestions(ids: readonly string[], pageId: string) {
    if (ids.length === 0) return [];
    const rows = await this.db.query<Row>(`SELECT * FROM suggestions WHERE page_id = ? AND id IN (${placeholders(ids.length)})`, [pageId, ...ids]);
    return rows.map(toSuggestion);
  }

  async listByPage(pageId: string, states: readonly SuggestionState[], limit: number, after?: Cursor) {
    if (states.length === 0) return [];
    const params: unknown[] = [pageId, ...states];
    let where = `page_id = ? AND state IN (${placeholders(states.length)})`;
    if (after) {
      where += ' AND (created_at > ? OR (created_at = ? AND id > ?))';
      params.push(ms(after.createdAt), ms(after.createdAt), after.id);
    }
    // Forge SQL (TiDB) rejects a bound LIMIT parameter (ER_WRONG_ARGUMENTS, seen live 4 Dec), so the
    // clamped integer is written into the statement. It is never user text.
    const n = Number.isFinite(limit) ? Math.max(1, Math.min(100, Math.floor(limit))) : 50;
    const rows = await this.db.query<Row>(`SELECT * FROM suggestions WHERE ${where} ORDER BY created_at, id LIMIT ${n}`, params);
    return rows.map(toSuggestion);
  }

  async countByPage(pageId: string, state: SuggestionState) {
    const rows = await this.db.query<{ n: unknown }>('SELECT COUNT(*) AS n FROM suggestions WHERE page_id = ? AND state = ?', [pageId, state]);
    return Number(rows[0]?.n ?? 0);
  }

  async transition(ids: readonly string[], pageId: string, from: SuggestionState, patch: SuggestionPatch, attemptId?: string) {
    if (ids.length === 0) return 0;
    const { set, params } = patchSql(patch, this.now());
    let where = `page_id = ? AND state = ? AND id IN (${placeholders(ids.length)})`;
    const whereParams: unknown[] = [pageId, from, ...ids];
    if (attemptId !== undefined) {
      where += ' AND attempt_id = ?';
      whereParams.push(attemptId);
    }
    const r = await this.db.execute(`UPDATE suggestions SET ${set} WHERE ${where}`, [...params, ...whereParams]);
    return r.affectedRows;
  }

  async patch(id: string, patch: Omit<SuggestionPatch, 'state'>) {
    const { set, params } = patchSql(patch, this.now());
    await this.db.execute(`UPDATE suggestions SET ${set} WHERE id = ?`, [...params, id]);
  }

  async listApplying(pageId: string) {
    const rows = await this.db.query<Row>("SELECT * FROM suggestions WHERE page_id = ? AND state = 'APPLYING'", [pageId]);
    return rows.map(toSuggestion);
  }

  async listCommentRetries(pageId: string) {
    const rows = await this.db.query<Row>(
      "SELECT * FROM suggestions WHERE page_id = ? AND comment_resolve_state IN ('FAILED', 'PENDING') AND state NOT IN ('PENDING', 'APPLYING') LIMIT 25",
      [pageId],
    );
    return rows.map(toSuggestion);
  }

  async insertAttempt(a: ApplyAttempt) {
    const r = await this.db.execute(
      `INSERT IGNORE INTO apply_attempts (id, page_id, reviewer_account_id, suggestion_ids, base_version, expected_version,
        planned_sha256, idempotency_key, status, error_code, created_at, finished_at) VALUES (${placeholders(12)})`,
      [
        a.id, a.pageId, a.reviewerAccountId, JSON.stringify(a.suggestionIds), a.baseVersion, a.expectedVersion, a.plannedSha256,
        a.idempotencyKey, a.status, a.errorCode ?? null, ms(a.createdAt), ms(a.finishedAt),
      ],
    );
    return r.affectedRows === 1;
  }

  async getAttempt(id: string) {
    const rows = await this.db.query<Row>('SELECT * FROM apply_attempts WHERE id = ?', [id]);
    return rows[0] ? toAttempt(rows[0]) : null;
  }

  async getAttemptByKey(reviewerAccountId: string, idempotencyKey: string) {
    const rows = await this.db.query<Row>('SELECT * FROM apply_attempts WHERE reviewer_account_id = ? AND idempotency_key = ?', [
      reviewerAccountId,
      idempotencyKey,
    ]);
    return rows[0] ? toAttempt(rows[0]) : null;
  }

  async finishAttempt(id: string, from: readonly AttemptStatus[], status: AttemptStatus, errorCode: string | undefined, finishedAt: string) {
    if (from.length === 0) return 0;
    const r = await this.db.execute(`UPDATE apply_attempts SET status = ?, error_code = ?, finished_at = ? WHERE id = ? AND status IN (${placeholders(from.length)})`, [
      status,
      errorCode ?? null,
      ms(finishedAt),
      id,
      ...from,
    ]);
    return r.affectedRows;
  }

  async listOpenAttempts(pageId: string) {
    const rows = await this.db.query<Row>("SELECT * FROM apply_attempts WHERE page_id = ? AND status IN ('STARTED', 'UNKNOWN')", [pageId]);
    return rows.map(toAttempt);
  }

  async acquireLease(pageId: string, attemptId: string, nowMs: number, ttlMs: number) {
    await this.db.execute('DELETE FROM page_leases WHERE page_id = ? AND (expires_at <= ? OR attempt_id = ?)', [pageId, nowMs, attemptId]);
    const r = await this.db.execute('INSERT IGNORE INTO page_leases (page_id, attempt_id, expires_at) VALUES (?, ?, ?)', [pageId, attemptId, nowMs + ttlMs]);
    return r.affectedRows === 1;
  }

  async releaseLease(pageId: string, attemptId: string) {
    await this.db.execute('DELETE FROM page_leases WHERE page_id = ? AND attempt_id = ?', [pageId, attemptId]);
  }

  async insertPreview(t: PreviewToken) {
    await this.db.execute(
      'INSERT INTO preview_tokens (token, account_id, page_id, suggestion_ids, page_version, planned_sha256, expires_at, used) VALUES (?, ?, ?, ?, ?, ?, ?, 0)',
      [t.token, t.accountId, t.pageId, JSON.stringify(t.suggestionIds), t.pageVersion, t.plannedSha256, ms(t.expiresAt)],
    );
  }

  async consumePreview(token: string, accountId: string, nowIso: string) {
    const r = await this.db.execute('UPDATE preview_tokens SET used = 1 WHERE token = ? AND account_id = ? AND used = 0 AND expires_at > ?', [
      token,
      accountId,
      ms(nowIso),
    ]);
    if (r.affectedRows !== 1) return null;
    const rows = await this.db.query<Row>('SELECT * FROM preview_tokens WHERE token = ?', [token]);
    const x = rows[0];
    if (!x) return null;
    return {
      token: String(x.token),
      accountId: String(x.account_id),
      pageId: String(x.page_id),
      suggestionIds: JSON.parse(String(x.suggestion_ids)) as string[],
      pageVersion: Number(x.page_version),
      plannedSha256: String(x.planned_sha256),
      expiresAt: iso(x.expires_at)!,
      used: true,
    };
  }

  async audit(e: AuditEvent) {
    await this.db.execute(
      `INSERT INTO audit_events (id, at, actor_account_id, channel, type, suggestion_id, page_id, version_before, version_after, verdict, detail)
       VALUES (${placeholders(11)})`,
      [
        e.id, ms(e.at), e.actorAccountId, e.channel, e.type, e.suggestionId ?? null, e.pageId ?? null, e.versionBefore ?? null,
        e.versionAfter ?? null, e.verdict ?? null, e.detail ? JSON.stringify(e.detail) : null,
      ],
    );
  }

  async listAudit(filter: { suggestionId?: string; pageId?: string }) {
    const where: string[] = [];
    const params: unknown[] = [];
    if (filter.suggestionId) {
      where.push('suggestion_id = ?');
      params.push(filter.suggestionId);
    }
    if (filter.pageId) {
      where.push('page_id = ?');
      params.push(filter.pageId);
    }
    const rows = await this.db.query<Row>(`SELECT * FROM audit_events ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY at, id LIMIT 500`, params);
    return rows.map((r) => {
      const e: AuditEvent = {
        id: String(r.id),
        at: iso(r.at)!,
        actorAccountId: String(r.actor_account_id),
        channel: String(r.channel) as AuditEvent['channel'],
        type: String(r.type) as AuditEvent['type'],
      };
      if (r.suggestion_id) e.suggestionId = String(r.suggestion_id);
      if (r.page_id) e.pageId = String(r.page_id);
      if (r.version_before !== null && r.version_before !== undefined) e.versionBefore = Number(r.version_before);
      if (r.version_after !== null && r.version_after !== undefined) e.versionAfter = Number(r.version_after);
      if (r.verdict) e.verdict = String(r.verdict) as AuditEvent['verdict'];
      if (r.detail) e.detail = JSON.parse(String(r.detail)) as AuditEvent['detail'];
      return e;
    });
  }

  async getSettings(): Promise<Settings> {
    const rows = await this.db.query<{ k: string; v: string }>("SELECT k, v FROM settings WHERE k IN ('policy', 'demoPageIds')");
    const map = new Map(rows.map((r) => [String(r.k), String(r.v)]));
    const policy = map.get('policy') === 'OWNER_ONLY' ? 'OWNER_ONLY' : 'EDITORS';
    let demoPageIds: string[] = [];
    try {
      demoPageIds = JSON.parse(map.get('demoPageIds') ?? '[]') as string[];
    } catch {
      demoPageIds = [];
    }
    return { policy, demoPageIds };
  }

  private async setSetting(k: string, v: string, nowIso: string) {
    await this.db.execute('INSERT INTO settings (k, v, updated_at) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE v = VALUES(v), updated_at = VALUES(updated_at)', [
      k,
      v,
      ms(nowIso),
    ]);
  }

  async setPolicy(policy: ReviewerPolicy, nowIso: string) {
    await this.setSetting('policy', policy, nowIso);
  }

  async setDemoPageIds(ids: string[], nowIso: string) {
    await this.setSetting('demoPageIds', JSON.stringify(ids), nowIso);
  }

  async rateHit(bucket: string, limit: number, nowMs: number, windowMs: number) {
    const windowStart = Math.floor(nowMs / windowMs) * windowMs;
    const key = `${bucket}:${windowStart}`.slice(0, 200);
    await this.db.execute('INSERT INTO rate_buckets (bucket, n, window_start) VALUES (?, 1, ?) ON DUPLICATE KEY UPDATE n = n + 1', [key, windowStart]);
    const rows = await this.db.query<{ n: unknown }>('SELECT n FROM rate_buckets WHERE bucket = ?', [key]);
    return Number(rows[0]?.n ?? 0) <= limit;
  }

  async pendingSummary(limit: number): Promise<PagePending[]> {
    const n = Math.max(1, Math.min(500, Math.floor(limit)));
    const rows = await this.db.query<Row>(
      `SELECT page_id, space_id, COUNT(*) AS n, MIN(created_at) AS oldest FROM suggestions WHERE state = 'PENDING' GROUP BY page_id, space_id ORDER BY oldest, page_id LIMIT ${n}`,
    );
    return rows.map((r) => ({ pageId: String(r.page_id), spaceId: String(r.space_id), pending: Number(r.n), oldestAt: iso(r.oldest)! }));
  }

  async stateCounts(): Promise<StateCount[]> {
    const rows = await this.db.query<Row>('SELECT state, channel, COUNT(*) AS n FROM suggestions GROUP BY state, channel ORDER BY state, channel');
    return rows.map((r) => ({ state: String(r.state) as SuggestionState, channel: String(r.channel) as Channel, n: Number(r.n) }));
  }

  async maintenancePages(limit: number): Promise<string[]> {
    const n = Math.max(1, Math.min(500, Math.floor(limit)));
    const a = await this.db.query<Row>(`SELECT DISTINCT page_id FROM apply_attempts WHERE status IN ('STARTED', 'UNKNOWN') ORDER BY page_id LIMIT ${n}`);
    const b = await this.db.query<Row>(
      `SELECT DISTINCT page_id FROM suggestions WHERE state = 'APPLYING' OR (comment_resolve_state IN ('FAILED', 'PENDING') AND state NOT IN ('PENDING', 'APPLYING')) ORDER BY page_id LIMIT ${n}`,
    );
    return [...new Set([...a, ...b].map((r) => String(r.page_id)))].sort().slice(0, n);
  }

  async deleteDemoSuggestions(pageIds: readonly string[]) {
    if (pageIds.length === 0) return 0;
    const r = await this.db.execute(`DELETE FROM suggestions WHERE is_demo = 1 AND page_id IN (${placeholders(pageIds.length)})`, [...pageIds]);
    return r.affectedRows;
  }

  async purge(decidedBeforeIso: string, auditBeforeIso: string, nowIso: string) {
    await this.db.execute(
      "UPDATE suggestions SET quote = '', prefix_ctx = '', suffix_ctx = '', replacement = '', reason = '', evidence_url = NULL, decision_note = NULL WHERE decided_at IS NOT NULL AND decided_at < ?",
      [ms(decidedBeforeIso)],
    );
    await this.db.execute('DELETE FROM audit_events WHERE at < ?', [ms(auditBeforeIso)]);
    await this.db.execute('DELETE FROM preview_tokens WHERE expires_at <= ?', [ms(nowIso)]);
    await this.db.execute('DELETE FROM rate_buckets WHERE window_start < ?', [ms(nowIso)! - 24 * 3600 * 1000]);
  }
}
