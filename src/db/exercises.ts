import type { Database, SqlExecutor } from './database';
import { insertRow } from './mutate';
import type { ExerciseRow } from './types';

export async function listExercises(db: SqlExecutor): Promise<ExerciseRow[]> {
  return db.all<ExerciseRow>(
    'SELECT * FROM exercises WHERE deleted_at IS NULL ORDER BY name COLLATE NOCASE',
  );
}

export async function getExercise(db: SqlExecutor, id: string): Promise<ExerciseRow | null> {
  return db.first<ExerciseRow>('SELECT * FROM exercises WHERE id = ?', [id]);
}

/** Exercises from the most recent completed workouts, most recent first. */
export async function recentExerciseIds(db: SqlExecutor, limit = 3): Promise<string[]> {
  const rows = await db.all<{ exercise_id: string }>(
    `SELECT we.exercise_id, MAX(w.started_at) AS last
     FROM workout_exercises we
     JOIN workouts w ON w.id = we.workout_id
     WHERE we.deleted_at IS NULL AND w.deleted_at IS NULL AND w.status = 'completed'
     GROUP BY we.exercise_id
     ORDER BY last DESC
     LIMIT ?`,
    [limit],
  );
  return rows.map((r) => r.exercise_id);
}

export async function createCustomExercise(
  db: Database,
  input: { name: string; equipment: string; muscleGroup: string },
): Promise<string> {
  const name = input.name.trim();
  if (!name) throw new Error('Name is required');
  return db.transaction(async (tx) => {
    const clash = await tx.first<{ id: string }>(
      'SELECT id FROM exercises WHERE deleted_at IS NULL AND name = ? COLLATE NOCASE',
      [name],
    );
    if (clash) throw new Error(`"${name}" already exists`);
    return insertRow(tx, 'exercises', {
      name,
      equipment: input.equipment,
      muscle_group: input.muscleGroup,
      is_custom: 1,
    });
  });
}
