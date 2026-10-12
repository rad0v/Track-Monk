import { uuid } from '@/lib/uuid';

import type { SqlExecutor, SqlValue } from './database';
import { enqueue, type SyncTable } from './outbox';
import { nextUpdatedAt, nowIso } from './time';

/** Writable columns per table. Guards the dynamic SQL below. */
const COLUMNS: Record<SyncTable, readonly string[]> = {
  exercises: ['name', 'equipment', 'muscle_group', 'is_custom', 'deleted_at'],
  workouts: ['name', 'status', 'started_at', 'ended_at', 'deleted_at'],
  workout_exercises: ['workout_id', 'exercise_id', 'position', 'deleted_at'],
  sets: ['workout_exercise_id', 'position', 'weight_kg', 'reps', 'completed_at', 'deleted_at'],
};

function checkColumns(table: SyncTable, keys: string[]) {
  for (const k of keys) {
    if (!COLUMNS[table].includes(k)) throw new Error(`Unknown column ${table}.${k}`);
  }
}

export class NotFoundError extends Error {
  constructor(table: string, id: string) {
    super(`${table} ${id} not found`);
    this.name = 'NotFoundError';
  }
}

/** Inserts a new row with a client-generated UUID and queues it for sync. */
export async function insertRow(
  tx: SqlExecutor,
  table: SyncTable,
  values: Record<string, SqlValue>,
  id: string = uuid(),
): Promise<string> {
  const keys = Object.keys(values);
  checkColumns(table, keys);
  const now = nowIso();
  const cols = ['id', ...keys, 'created_at', 'updated_at'];
  await tx.run(
    `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
    [id, ...keys.map((k) => values[k] ?? null), now, now],
  );
  await enqueue(tx, table, id);
  return id;
}

/** Updates a live row, bumps updated_at monotonically, and queues it for sync. */
export async function updateRow(
  tx: SqlExecutor,
  table: SyncTable,
  id: string,
  patch: Record<string, SqlValue>,
): Promise<void> {
  const keys = Object.keys(patch);
  checkColumns(table, keys);
  const prev = await tx.first<{ updated_at: string }>(
    `SELECT updated_at FROM ${table} WHERE id = ? AND deleted_at IS NULL`,
    [id],
  );
  if (!prev) throw new NotFoundError(table, id);
  const sets = [...keys.map((k) => `${k} = ?`), 'updated_at = ?'].join(', ');
  await tx.run(`UPDATE ${table} SET ${sets} WHERE id = ?`, [
    ...keys.map((k) => patch[k] ?? null),
    nextUpdatedAt(prev.updated_at),
    id,
  ]);
  await enqueue(tx, table, id);
}

/** Soft delete: the tombstone syncs so other devices remove the row too. */
export async function softDelete(tx: SqlExecutor, table: SyncTable, id: string) {
  await updateRow(tx, table, id, { deleted_at: nowIso() });
}
