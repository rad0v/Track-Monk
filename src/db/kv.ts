import type { SqlExecutor } from './database';

/** Small per-account settings and sync bookkeeping, stored with the data. */
export async function kvGet(db: SqlExecutor, key: string): Promise<string | null> {
  const r = await db.first<{ value: string }>('SELECT value FROM kv WHERE key = ?', [key]);
  return r?.value ?? null;
}

export async function kvSet(db: SqlExecutor, key: string, value: string | null) {
  if (value === null) {
    await db.run('DELETE FROM kv WHERE key = ?', [key]);
    return;
  }
  await db.run(
    'INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    [key, value],
  );
}

export const KV = {
  autosync: 'sync.autosync',
  lastSyncedAt: 'sync.last_synced_at',
  lastError: 'sync.last_error',
  cursor: (table: string) => `sync.cursor.${table}`,
  restSeconds: 'workout.rest_seconds',
  /** Weight unit shown in the app: 'kg' or 'lb'. Stored weights are always kilograms. */
  units: 'profile.units',
  /** The workout in progress on this device. Local only: never synced. */
  activeWorkout: 'workout.active_id',
} as const;
