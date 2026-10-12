/**
 * Minimal database interface used by every repository. The app implements it with
 * expo-sqlite (src/db/expo.ts); unit tests implement it with node:sqlite
 * (src/db/testing/nodeDb.ts) so the real SQL is exercised in Jest.
 *
 * Rules:
 * - Every write goes through `transaction`, and a write that must sync enqueues its
 *   outbox entry inside the same transaction. That is what guarantees a logged set
 *   is never stored without being queued for sync, or queued without being stored.
 * - Transactions are serialized by a JS lock, so the sync engine and the UI never
 *   interleave writes.
 */
export type SqlValue = string | number | null;

export interface SqlExecutor {
  run(sql: string, params?: SqlValue[]): Promise<{ changes: number }>;
  all<T>(sql: string, params?: SqlValue[]): Promise<T[]>;
  first<T>(sql: string, params?: SqlValue[]): Promise<T | null>;
  exec(sql: string): Promise<void>;
}

export interface Database extends SqlExecutor {
  transaction<T>(fn: (tx: SqlExecutor) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

/** FIFO async lock. */
export class Mutex {
  private tail: Promise<void> = Promise.resolve();

  async run<T>(fn: () => Promise<T>): Promise<T> {
    let release!: () => void;
    const next = new Promise<void>((r) => (release = r));
    const prev = this.tail;
    this.tail = prev.then(() => next);
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  }
}
