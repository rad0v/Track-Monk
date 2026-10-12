import * as SQLite from 'expo-sqlite';

import { Mutex, type Database, type SqlExecutor, type SqlValue } from './database';
import { migrate } from './migrations';

/** The transaction handle type; expo-sqlite does not export its class. */
type Txn = Parameters<Parameters<SQLite.SQLiteDatabase['withExclusiveTransactionAsync']>[0]>[0];

function wrap(db: SQLite.SQLiteDatabase | Txn): SqlExecutor {
  return {
    run: async (sql, params = []) => {
      const r = await db.runAsync(sql, params as SQLite.SQLiteBindValue[]);
      return { changes: r.changes };
    },
    all: (sql, params = []) => db.getAllAsync(sql, params as SQLite.SQLiteBindValue[]),
    first: (sql, params = []) => db.getFirstAsync(sql, params as SQLite.SQLiteBindValue[]),
    exec: (sql) => db.execAsync(sql),
  };
}

/**
 * expo-sqlite adapter. Writes use withExclusiveTransactionAsync because the
 * non-exclusive variant can pull unrelated queries into the transaction
 * (see the expo-sqlite docs); the mutex also keeps writes strictly ordered.
 */
export function fromExpo(db: SQLite.SQLiteDatabase): Database {
  const lock = new Mutex();
  const base = wrap(db);
  return {
    ...base,
    // Ad-hoc writes outside a transaction still take the lock.
    run: (sql: string, params?: SqlValue[]) => lock.run(() => base.run(sql, params)),
    exec: (sql: string) => lock.run(() => base.exec(sql)),
    transaction: <T>(fn: (tx: SqlExecutor) => Promise<T>) =>
      lock.run(async () => {
        let result: T | undefined;
        await db.withExclusiveTransactionAsync(async (txn) => {
          result = await fn(wrap(txn));
        });
        return result as T;
      }),
    close: () => db.closeAsync(),
  };
}

/** File name for a user's local database. One file per account keeps data separate. */
export function databaseNameFor(userId: string) {
  return `trackmonk-${userId}.db`;
}

export async function openUserDatabase(userId: string): Promise<Database> {
  const raw = await SQLite.openDatabaseAsync(databaseNameFor(userId));
  await raw.execAsync('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
  const db = fromExpo(raw);
  await migrate(db);
  return db;
}
