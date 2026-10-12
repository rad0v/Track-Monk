import type { SqlExecutor } from './database';
import { nowIso } from './time';

/** Tables that sync, in parent-before-child order. */
export const SYNC_TABLES = ['exercises', 'workouts', 'workout_exercises', 'sets'] as const;
export type SyncTable = (typeof SYNC_TABLES)[number];

export type OutboxEntry = {
  seq: number;
  table_name: SyncTable;
  row_id: string;
  created_at: string;
  attempts: number;
  last_error: string | null;
};

/**
 * Marks a row as changed on this device. Must be called inside the same
 * transaction as the row write. Older entries for the same row are replaced,
 * because sync always sends the row's current state.
 */
export async function enqueue(tx: SqlExecutor, table: SyncTable, rowId: string) {
  await tx.run('DELETE FROM outbox WHERE table_name = ? AND row_id = ?', [table, rowId]);
  await tx.run('INSERT INTO outbox (table_name, row_id, created_at) VALUES (?, ?, ?)', [
    table,
    rowId,
    nowIso(),
  ]);
}

/** Number of records saved on this phone only. */
export async function pendingCount(db: SqlExecutor): Promise<number> {
  const r = await db.first<{ n: number }>('SELECT COUNT(*) AS n FROM outbox');
  return r?.n ?? 0;
}

export async function pendingByTable(db: SqlExecutor): Promise<Record<SyncTable, number>> {
  const rows = await db.all<{ table_name: SyncTable; n: number }>(
    'SELECT table_name, COUNT(*) AS n FROM outbox GROUP BY table_name',
  );
  const out = { exercises: 0, workouts: 0, workout_exercises: 0, sets: 0 };
  for (const r of rows) out[r.table_name] = r.n;
  return out;
}

export async function entriesFor(db: SqlExecutor, table: SyncTable, upToSeq: number) {
  return db.all<OutboxEntry>(
    'SELECT * FROM outbox WHERE table_name = ? AND seq <= ? ORDER BY seq',
    [table, upToSeq],
  );
}

export async function maxSeq(db: SqlExecutor): Promise<number> {
  const r = await db.first<{ s: number | null }>('SELECT MAX(seq) AS s FROM outbox');
  return r?.s ?? 0;
}

/**
 * Removes entries the server has confirmed. Only entries at or below `upToSeq` are
 * removed, so a row edited while the push was in flight keeps its newer entry.
 */
export async function acknowledge(tx: SqlExecutor, seqs: number[]) {
  for (let i = 0; i < seqs.length; i += 500) {
    const chunk = seqs.slice(i, i + 500);
    await tx.run(`DELETE FROM outbox WHERE seq IN (${chunk.map(() => '?').join(',')})`, chunk);
  }
}

export async function recordFailure(tx: SqlExecutor, seqs: number[], error: string) {
  for (let i = 0; i < seqs.length; i += 500) {
    const chunk = seqs.slice(i, i + 500);
    await tx.run(
      `UPDATE outbox SET attempts = attempts + 1, last_error = ?
       WHERE seq IN (${chunk.map(() => '?').join(',')})`,
      [error, ...chunk],
    );
  }
}
