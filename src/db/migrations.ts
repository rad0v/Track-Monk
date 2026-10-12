import { CATALOG } from './catalog';
import type { Database } from './database';

/**
 * Local schema. Each entry upgrades the database by one version (PRAGMA user_version).
 * Never edit a shipped migration; add a new one.
 *
 * Conventions (shared with the server tables in supabase/migrations):
 * - `id` is a client-generated UUID.
 * - `created_at` / `updated_at` / `deleted_at` are ISO-8601 UTC strings with ms.
 *   `updated_at` drives last-write-wins on sync. Deletes are tombstones
 *   (`deleted_at`), so they sync like any other change.
 * - No user_id column: each account gets its own database file.
 * - Foreign keys are not declared. Sync can deliver a child row a moment before its
 *   parent, and queries join through parents, so an orphan is simply not shown.
 */
const MIGRATIONS: string[] = [
  `
  CREATE TABLE exercises (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    equipment TEXT NOT NULL,
    muscle_group TEXT NOT NULL,
    is_custom INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );

  CREATE TABLE workouts (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('active', 'completed')),
    started_at TEXT NOT NULL,
    ended_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );
  CREATE INDEX workouts_status_started ON workouts (status, started_at);

  CREATE TABLE workout_exercises (
    id TEXT PRIMARY KEY NOT NULL,
    workout_id TEXT NOT NULL,
    exercise_id TEXT NOT NULL,
    position INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );
  CREATE INDEX workout_exercises_workout ON workout_exercises (workout_id);
  CREATE INDEX workout_exercises_exercise ON workout_exercises (exercise_id);

  CREATE TABLE sets (
    id TEXT PRIMARY KEY NOT NULL,
    workout_exercise_id TEXT NOT NULL,
    position INTEGER NOT NULL,
    weight_kg REAL NOT NULL CHECK (weight_kg >= 0),
    reps INTEGER NOT NULL CHECK (reps >= 0),
    completed_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT
  );
  CREATE INDEX sets_workout_exercise ON sets (workout_exercise_id);

  -- Rows changed on this device and not yet confirmed by the server.
  -- One entry per (table, row): enqueue replaces older entries for the same row.
  CREATE TABLE outbox (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    table_name TEXT NOT NULL,
    row_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    last_error TEXT
  );
  CREATE INDEX outbox_row ON outbox (table_name, row_id);

  CREATE TABLE kv (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
  );
  `,
];

export const SCHEMA_VERSION = MIGRATIONS.length;

export async function migrate(db: Database): Promise<void> {
  const row = await db.first<{ user_version: number }>('PRAGMA user_version');
  let version = row?.user_version ?? 0;
  while (version < MIGRATIONS.length) {
    const sql = MIGRATIONS[version]!;
    const next = version + 1;
    await db.transaction(async (tx) => {
      await tx.exec(sql);
      await tx.exec(`PRAGMA user_version = ${next}`);
    });
    version = next;
  }
  await seedCatalog(db);
}

/** Inserts built-in exercises that are missing. Built-ins never enter the outbox. */
async function seedCatalog(db: Database) {
  const epoch = '2026-01-01T00:00:00.000Z';
  await db.transaction(async (tx) => {
    for (const e of CATALOG) {
      await tx.run(
        `INSERT OR IGNORE INTO exercises
           (id, name, equipment, muscle_group, is_custom, created_at, updated_at)
         VALUES (?, ?, ?, ?, 0, ?, ?)`,
        [e.id, e.name, e.equipment, e.muscleGroup, epoch, epoch],
      );
    }
  });
}
