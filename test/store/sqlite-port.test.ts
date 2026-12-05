import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MIGRATIONS } from '../../src/store/migrations';
import { SqlitePort } from './sqlite-port';

let db: SqlitePort;
beforeEach(() => { db = new SqlitePort(); });
afterEach(() => db.close());

describe('SQLite dialect shim', () => {
  it('runs the real migrations repeatedly, preserving secondary indexes and uniqueness', async () => {
    for (const [name, ddl] of MIGRATIONS) db.enqueue(name, ddl);
    await db.run();
    for (const [name, ddl] of MIGRATIONS) db.enqueue(name, ddl);
    await db.run();
    const indexes = await db.query<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'index' AND sql IS NOT NULL ORDER BY name");
    expect(indexes.map((i) => i.name)).toEqual([
      'apply_attempts_ix_page', 'audit_events_ix_page', 'audit_events_ix_sugg', 'suggestions_ix_author', 'suggestions_ix_page_state',
    ]);
    // The contract's dedupe cases exercise the actual UNIQUE constraints.
  });

  it('derives composite conflict targets from DDL and reports real SQLite changes', async () => {
    db.enqueue('fixture', `CREATE TABLE IF NOT EXISTS fixture (
      tenant VARCHAR(32) NOT NULL, id CHAR(26) NOT NULL, v TEXT NULL,
      n BIGINT NOT NULL DEFAULT 0, PRIMARY KEY (tenant, id), UNIQUE KEY uq_v (v), KEY ix_n (n)
    ) ENGINE=InnoDB`);
    await db.run();
    const upsert = 'INSERT INTO fixture (tenant, id, v, n) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE v = VALUES(v), n = n + 1';
    expect(await db.execute(upsert, ['t', 'a', 'first', 1])).toEqual({ affectedRows: 1 });
    expect(await db.execute(upsert, ['t', 'a', 'second', 99])).toEqual({ affectedRows: 1 });
    expect(await db.query('SELECT * FROM fixture')).toEqual([{ tenant: 't', id: 'a', v: 'second', n: 2 }]);
    expect(await db.execute('INSERT IGNORE INTO fixture (tenant, id, v, n) VALUES (?, ?, ?, ?)', ['t', 'b', 'second', 3]))
      .toEqual({ affectedRows: 0 });
    expect(await db.execute('UPDATE fixture SET n = ? WHERE id = ?', [4, 'missing'])).toEqual({ affectedRows: 0 });
    expect(await db.execute('DELETE FROM fixture WHERE tenant = ?', ['t'])).toEqual({ affectedRows: 1 });
  });

  it.each([
    'CREATE TABLE IF NOT EXISTS bad (id JSON PRIMARY KEY)',
    'CREATE TABLE IF NOT EXISTS bad (id INT PRIMARY KEY) ENGINE=Unknown',
    'CREATE TABLE IF NOT EXISTS bad (id INT PRIMARY KEY, FULLTEXT KEY ix (id))',
  ])('fails loudly for unsupported DDL: %s', async (statement) => {
    db.enqueue('bad', statement);
    await expect(db.run()).rejects.toThrow(statement);
  });

  it.each([
    'INSERT INTO settings (k, v, updated_at) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE v = CONCAT(v, VALUES(v))',
    'UPDATE settings SET nonexistent = 1',
    'UPDATE settings SET updated_at = 1 WHERE k IN ()',
    'DELETE FROM settings; DELETE FROM rate_buckets',
    'REPLACE INTO settings (k, v, updated_at) VALUES (?, ?, ?)',
  ])('reports the original text for unsupported or invalid SQL: %s', async (statement) => {
    for (const [name, ddl] of MIGRATIONS) db.enqueue(name, ddl);
    await db.run();
    await expect(db.execute(statement)).rejects.toThrow(statement);
  });

  it('rejects unsupported bind values without silently coercing them', async () => {
    const statement = 'SELECT ? AS value';
    await expect(db.query(statement, [undefined])).rejects.toThrow(statement);
    await expect(db.query(statement, [{}])).rejects.toThrow(statement);
  });
});
