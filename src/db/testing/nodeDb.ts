/* Test-only adapter: runs the real schema and repositories on node:sqlite. */
import { DatabaseSync } from 'node:sqlite';

import { Mutex, type Database, type SqlExecutor, type SqlValue } from '../database';
import { migrate } from '../migrations';

function wrap(db: DatabaseSync): SqlExecutor {
  return {
    run: async (sql, params: SqlValue[] = []) => {
      const r = db.prepare(sql).run(...params);
      return { changes: Number(r.changes) };
    },
    all: async <T>(sql: string, params: SqlValue[] = []) =>
      db.prepare(sql).all(...params) as unknown as T[],
    first: async <T>(sql: string, params: SqlValue[] = []) =>
      ((db.prepare(sql).get(...params) as unknown as T) ?? null) as T | null,
    exec: async (sql) => {
      db.exec(sql);
    },
  };
}

export function fromNode(raw: DatabaseSync): Database {
  const lock = new Mutex();
  const base = wrap(raw);
  return {
    ...base,
    transaction: <T>(fn: (tx: SqlExecutor) => Promise<T>) =>
      lock.run(async () => {
        raw.exec('BEGIN IMMEDIATE');
        try {
          const result = await fn(base);
          raw.exec('COMMIT');
          return result;
        } catch (e) {
          raw.exec('ROLLBACK');
          throw e;
        }
      }),
    close: async () => raw.close(),
  };
}

/** Opens (or reopens) a database file, runs migrations, and returns it. */
export async function openTestDatabase(path = ':memory:'): Promise<Database> {
  const db = fromNode(new DatabaseSync(path));
  await migrate(db);
  return db;
}
