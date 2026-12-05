// SQLite is NOT TiDB/MySQL. Passing these offline tests is NOT live evidence.
// This deliberately small dialect shim executes the real SqlStore SQL and migrations.
// Supported differences:
// - CHAR/VARCHAR/TEXT -> TEXT; INT/BIGINT/TINYINT -> INTEGER (no length/range enforcement).
// - MySQL inline KEY -> a separate SQLite index; UNIQUE KEY -> UNIQUE constraint.
// - Optional ENGINE=InnoDB is discarded; other table options/types fail closed.
// - INSERT IGNORE -> INSERT OR IGNORE (SQLite's constraint-ignore rules differ from MySQL).
// - ON DUPLICATE KEY UPDATE supports only col = VALUES(col) and col = col + 1.
//   Its conflict target is read from the migrated table's primary key, not hard-coded.
// Ordinary SELECT/INSERT/UPDATE/DELETE syntax is prepared by SQLite without rewriting.
// No emulation of collation, transactions/concurrency, network failures, MySQL affected-row
// flags, or TiDB limits. In particular, upsert changes are SQLite counts, not MySQL's 2.
import { DatabaseSync } from 'node:sqlite';
import type { SQLInputValue } from 'node:sqlite';
import type { MigrationPort, SqlPort } from '../../src/platform/ports';

const IDENT = '[a-z_][a-z0-9_]*';
const COLUMN_LIST = `${IDENT}(?:\\s*,\\s*${IDENT})*`;

/** Split DDL items at top-level commas (the accepted grammar has no quoted commas). */
function ddlItems(body: string): string[] {
  let depth = 0;
  let start = 0;
  const items: string[] = [];
  for (let i = 0; i < body.length; i++) {
    if (body[i] === '(') depth++;
    if (body[i] === ')') depth--;
    if (depth < 0) throw new Error('Unbalanced DDL');
    if (body[i] === ',' && depth === 0) {
      items.push(body.slice(start, i).trim());
      start = i + 1;
    }
  }
  if (depth !== 0) throw new Error('Unbalanced DDL');
  items.push(body.slice(start).trim());
  return items;
}

export class SqlitePort implements SqlPort, MigrationPort {
  private readonly db = new DatabaseSync(':memory:');
  private readonly pending = new Map<string, string>();
  private readonly applied = new Map<string, string>();

  close() { this.db.close(); }

  enqueue(name: string, statement: string): MigrationPort {
    const previous = this.pending.get(name) ?? this.applied.get(name);
    if (previous !== undefined && previous !== statement) throw new Error(`Changed migration ${name}: ${statement}`);
    if (!this.applied.has(name)) this.pending.set(name, statement);
    return this;
  }

  async run(): Promise<void> {
    for (const [name, statement] of this.pending) {
      this.withStatement(statement, () => {
        for (const ddl of this.translateDdl(statement)) this.db.exec(ddl);
      });
      this.applied.set(name, statement);
      this.pending.delete(name);
    }
  }

  async query<T>(statement: string, params: readonly unknown[] = []): Promise<T[]> {
    return this.withStatement(statement, () => {
      if (!/^SELECT\b/i.test(statement.trim())) throw new Error('query requires SELECT');
      return this.db.prepare(this.translateDml(statement)).all(...this.bindings(params)) as T[];
    });
  }

  async execute(statement: string, params: readonly unknown[] = []): Promise<{ affectedRows: number }> {
    return this.withStatement(statement, () => {
      if (!/^(?:INSERT|UPDATE|DELETE)\b/i.test(statement.trim())) throw new Error('execute requires INSERT/UPDATE/DELETE');
      const result = this.db.prepare(this.translateDml(statement)).run(...this.bindings(params));
      return { affectedRows: Number(result.changes) };
    });
  }

  private withStatement<T>(statement: string, work: () => T): T {
    try { return work(); } catch (cause) {
      throw new Error(`SQLite shim could not translate or execute statement:\n${statement}`, { cause });
    }
  }

  private bindings(params: readonly unknown[]): SQLInputValue[] {
    return params.map((p) => {
      if (p === null || typeof p === 'string' || typeof p === 'number' || typeof p === 'bigint' || p instanceof Uint8Array) return p;
      throw new Error(`Unsupported SQL parameter type: ${typeof p}`);
    });
  }

  private translateDdl(statement: string): string[] {
    const match = statement.trim().match(new RegExp(`^CREATE TABLE IF NOT EXISTS (${IDENT})\\s*\\(([\\s\\S]*)\\)(?:\\s+ENGINE\\s*=\\s*InnoDB)?\\s*;?$`, 'i'));
    if (!match) throw new Error('Unsupported DDL/table options');
    const table = match[1]!;
    const indexes: string[] = [];
    const definitions: string[] = [];
    for (const item of ddlItems(match[2]!)) {
      const key = item.match(new RegExp(`^(UNIQUE\\s+)?KEY\\s+(${IDENT})\\s*\\((${COLUMN_LIST})\\)$`, 'i'));
      if (key) {
        if (key[1]) definitions.push(`UNIQUE (${key[3]})`);
        // MySQL index names are per table; SQLite index names are database-wide.
        else indexes.push(`CREATE INDEX IF NOT EXISTS ${table}_${key[2]} ON ${table} (${key[3]})`);
        continue;
      }
      if (new RegExp(`^PRIMARY KEY\\s*\\((${COLUMN_LIST})\\)$`, 'i').test(item)) {
        definitions.push(item);
        continue;
      }
      const column = item.match(new RegExp(`^(${IDENT})\\s+(CHAR\\(\\d+\\)|VARCHAR\\(\\d+\\)|TEXT|INT|BIGINT|TINYINT)((?:\\s+(?:PRIMARY KEY|NOT NULL|NULL|DEFAULT (?:-?\\d+|'[a-z0-9_]*')))*$)`, 'i'));
      if (!column) throw new Error(`Unsupported DDL item: ${item}`);
      const type = /^(?:CHAR|VARCHAR|TEXT)/i.test(column[2]!) ? 'TEXT' : 'INTEGER';
      definitions.push(`${column[1]} ${type}${column[3]}`);
    }
    return [`CREATE TABLE IF NOT EXISTS ${table} (${definitions.join(', ')})`, ...indexes];
  }

  private translateDml(statement: string): string {
    // Reject SQLite-only acceptance of empty IN lists, and prevent ignored trailing SQL.
    if (/;|--|\/\*|\bIN\s*\(\s*\)/i.test(statement)) throw new Error('Unsupported multiple/commented SQL or empty IN list');
    // Forge SQL (TiDB) rejects bound LIMIT/OFFSET parameters (ER_WRONG_ARGUMENTS, observed live 2026-12-04).
    if (/\b(?:LIMIT|OFFSET)\s+\?/i.test(statement)) throw new Error('Forge SQL rejects a bound LIMIT/OFFSET parameter; inline a clamped integer');
    let sql = statement.trim().replace(/^INSERT IGNORE INTO\b/i, 'INSERT OR IGNORE INTO');
    const upsert = sql.match(/^([\s\S]+?)\s+ON DUPLICATE KEY UPDATE\s+([\s\S]+)$/i);
    if (upsert) {
      const table = upsert[1]!.match(new RegExp(`^INSERT INTO (${IDENT})\\s*\\(`, 'i'))?.[1];
      if (!table) throw new Error('Unsupported upsert insert');
      const pk = (this.db.prepare(`PRAGMA table_info(${table})`).all() as { name: string; pk: number }[])
        .filter((c) => c.pk > 0).sort((a, b) => a.pk - b.pk).map((c) => c.name);
      if (!pk.length || pk.some((name) => !new RegExp(`^${IDENT}$`, 'i').test(name))) throw new Error('Missing/unsupported primary key');
      const updates = upsert[2]!.split(',').map((part) => {
        const values = part.trim().match(new RegExp(`^(${IDENT})\\s*=\\s*VALUES\\((${IDENT})\\)$`, 'i'));
        if (values && values[1] === values[2]) return `${values[1]} = excluded.${values[2]}`;
        const increment = part.trim().match(new RegExp(`^(${IDENT})\\s*=\\s*(${IDENT})\\s*\\+\\s*1$`, 'i'));
        if (increment && increment[1] === increment[2]) return `${increment[1]} = ${increment[2]} + 1`;
        throw new Error(`Unsupported upsert assignment: ${part}`);
      });
      sql = `${upsert[1]} ON CONFLICT(${pk.join(', ')}) DO UPDATE SET ${updates.join(', ')}`;
    }
    return sql;
  }
}
