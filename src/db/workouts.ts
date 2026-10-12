import type { Database, SqlExecutor } from './database';
import { KV } from './kv';
import { insertRow, NotFoundError, softDelete, updateRow } from './mutate';
import { nowIso } from './time';
import type {
  ExerciseRow,
  PlannedSet,
  SetRow,
  WorkoutDetail,
  WorkoutExerciseRow,
  WorkoutRow,
} from './types';

/** Starting weight for a new exercise with no history, by equipment. */
const DEFAULT_WEIGHT: Record<string, number> = {
  Barbell: 20,
  Dumbbell: 10,
  Cable: 20,
  Machine: 20,
  Bodyweight: 0,
};
export const DEFAULT_REPS = 8;
export const DEFAULT_SET_COUNT = 3;

export class ActiveWorkoutExistsError extends Error {
  constructor(public workoutId: string) {
    super('A workout is already in progress');
    this.name = 'ActiveWorkoutExistsError';
  }
}

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function defaultWorkoutName(date = new Date()) {
  return `${DAY_NAMES[date.getDay()]} workout`;
}

// ---------------------------------------------------------------------------
// Reads

/**
 * The workout in progress on this device. A workout started on another device
 * syncs here while it is still active, but it only shows up (in history) once
 * that device finishes it; it never takes over this device's Workout tab.
 */
export async function getActiveWorkout(db: SqlExecutor): Promise<WorkoutRow | null> {
  return db.first<WorkoutRow>(
    `SELECT w.* FROM workouts w
     JOIN kv ON kv.key = ? AND kv.value = w.id
     WHERE w.status = 'active' AND w.deleted_at IS NULL`,
    [KV.activeWorkout],
  );
}

async function clearActive(tx: SqlExecutor, workoutId: string) {
  await tx.run('DELETE FROM kv WHERE key = ? AND value = ?', [KV.activeWorkout, workoutId]);
}

export async function getWorkout(db: SqlExecutor, id: string): Promise<WorkoutRow | null> {
  return db.first<WorkoutRow>('SELECT * FROM workouts WHERE id = ? AND deleted_at IS NULL', [id]);
}

export async function getWorkoutDetail(db: SqlExecutor, id: string): Promise<WorkoutDetail | null> {
  const workout = await getWorkout(db, id);
  if (!workout) return null;
  const entries = await db.all<WorkoutExerciseRow & { ex_json: string }>(
    `SELECT we.*, json_object(
        'id', e.id, 'name', e.name, 'equipment', e.equipment, 'muscle_group', e.muscle_group,
        'is_custom', e.is_custom, 'created_at', e.created_at, 'updated_at', e.updated_at,
        'deleted_at', e.deleted_at) AS ex_json
     FROM workout_exercises we
     JOIN exercises e ON e.id = we.exercise_id
     WHERE we.workout_id = ? AND we.deleted_at IS NULL
     ORDER BY we.position, we.created_at`,
    [id],
  );
  const sets = await db.all<SetRow>(
    `SELECT s.* FROM sets s
     JOIN workout_exercises we ON we.id = s.workout_exercise_id
     WHERE we.workout_id = ? AND we.deleted_at IS NULL AND s.deleted_at IS NULL
     ORDER BY s.position, s.created_at`,
    [id],
  );
  const byEntry = new Map<string, SetRow[]>();
  for (const s of sets) {
    const list = byEntry.get(s.workout_exercise_id) ?? [];
    list.push(s);
    byEntry.set(s.workout_exercise_id, list);
  }
  return {
    workout,
    exercises: entries.map(({ ex_json, ...entry }) => ({
      entry,
      exercise: JSON.parse(ex_json) as ExerciseRow,
      sets: byEntry.get(entry.id) ?? [],
    })),
  };
}

export type WorkoutSummary = {
  id: string;
  name: string;
  started_at: string;
  ended_at: string | null;
  exercise_count: number;
  set_count: number;
  volume_kg: number;
};

/** Completed workouts, newest first, with counts and volume from completed sets. */
export async function listCompletedWorkouts(
  db: SqlExecutor,
  { limit = 20, since }: { limit?: number; since?: string } = {},
): Promise<WorkoutSummary[]> {
  return db.all<WorkoutSummary>(
    `SELECT w.id, w.name, w.started_at, w.ended_at,
       COUNT(DISTINCT CASE WHEN s.id IS NOT NULL THEN we.id END) AS exercise_count,
       COUNT(s.id) AS set_count,
       COALESCE(SUM(s.weight_kg * s.reps), 0) AS volume_kg
     FROM workouts w
     LEFT JOIN workout_exercises we ON we.workout_id = w.id AND we.deleted_at IS NULL
     LEFT JOIN sets s ON s.workout_exercise_id = we.id
       AND s.deleted_at IS NULL AND s.completed_at IS NOT NULL
     WHERE w.status = 'completed' AND w.deleted_at IS NULL
       AND (? IS NULL OR w.started_at >= ?)
     GROUP BY w.id
     ORDER BY w.started_at DESC
     LIMIT ?`,
    [since ?? null, since ?? null, limit],
  );
}

/** True when the workout and all of its rows have been confirmed by the server. */
export async function isWorkoutSynced(db: SqlExecutor, workoutId: string): Promise<boolean> {
  const r = await db.first<{ n: number }>(
    `SELECT COUNT(*) AS n FROM outbox o
     WHERE (o.table_name = 'workouts' AND o.row_id = ?1)
        OR (o.table_name = 'workout_exercises' AND o.row_id IN
              (SELECT id FROM workout_exercises WHERE workout_id = ?1))
        OR (o.table_name = 'sets' AND o.row_id IN
              (SELECT s.id FROM sets s JOIN workout_exercises we ON we.id = s.workout_exercise_id
               WHERE we.workout_id = ?1))`,
    [workoutId],
  );
  return (r?.n ?? 0) === 0;
}

// ---------------------------------------------------------------------------
// Planning helpers

/** Completed sets from the most recent finished workout that included the exercise. */
export async function previousSets(
  db: SqlExecutor,
  exerciseId: string,
  excludeWorkoutId?: string,
): Promise<{ workout_id: string; started_at: string; sets: PlannedSet[] } | null> {
  const last = await db.first<{ workout_id: string; started_at: string; we_id: string }>(
    `SELECT w.id AS workout_id, w.started_at, we.id AS we_id
     FROM workout_exercises we
     JOIN workouts w ON w.id = we.workout_id
     WHERE we.exercise_id = ? AND we.deleted_at IS NULL
       AND w.status = 'completed' AND w.deleted_at IS NULL
       AND w.id IS NOT ?
       AND EXISTS (SELECT 1 FROM sets s WHERE s.workout_exercise_id = we.id
                   AND s.deleted_at IS NULL AND s.completed_at IS NOT NULL)
     ORDER BY w.started_at DESC LIMIT 1`,
    [exerciseId, excludeWorkoutId ?? null],
  );
  if (!last) return null;
  const sets = await db.all<{ weight_kg: number; reps: number }>(
    `SELECT weight_kg, reps FROM sets
     WHERE workout_exercise_id = ? AND deleted_at IS NULL AND completed_at IS NOT NULL
     ORDER BY position, created_at`,
    [last.we_id],
  );
  return {
    workout_id: last.workout_id,
    started_at: last.started_at,
    sets: sets.map((s) => ({ weightKg: s.weight_kg, reps: s.reps })),
  };
}

async function defaultPlan(db: SqlExecutor, exerciseId: string): Promise<PlannedSet[]> {
  const prev = await previousSets(db, exerciseId);
  if (prev && prev.sets.length > 0) return prev.sets;
  const ex = await db.first<{ equipment: string }>('SELECT equipment FROM exercises WHERE id = ?', [
    exerciseId,
  ]);
  const weightKg = DEFAULT_WEIGHT[ex?.equipment ?? ''] ?? 0;
  return Array.from({ length: DEFAULT_SET_COUNT }, () => ({ weightKg, reps: DEFAULT_REPS }));
}

async function nextPosition(
  tx: SqlExecutor,
  table: 'workout_exercises' | 'sets',
  parentCol: string,
  parentId: string,
) {
  const r = await tx.first<{ p: number | null }>(
    `SELECT MAX(position) AS p FROM ${table} WHERE ${parentCol} = ? AND deleted_at IS NULL`,
    [parentId],
  );
  return (r?.p ?? -1) + 1;
}

async function addExerciseWithSets(
  tx: SqlExecutor,
  workoutId: string,
  exerciseId: string,
  sets: PlannedSet[],
): Promise<string> {
  const position = await nextPosition(tx, 'workout_exercises', 'workout_id', workoutId);
  const weId = await insertRow(tx, 'workout_exercises', {
    workout_id: workoutId,
    exercise_id: exerciseId,
    position,
  });
  for (let i = 0; i < sets.length; i++) {
    await insertRow(tx, 'sets', {
      workout_exercise_id: weId,
      position: i,
      weight_kg: sets[i]!.weightKg,
      reps: sets[i]!.reps,
      completed_at: null,
    });
  }
  return weId;
}

// ---------------------------------------------------------------------------
// Workout lifecycle

export async function startWorkout(
  db: Database,
  { name, plan = [] }: { name?: string; plan?: { exerciseId: string; sets: PlannedSet[] }[] } = {},
): Promise<string> {
  return db.transaction(async (tx) => {
    const active = await getActiveWorkout(tx);
    if (active) throw new ActiveWorkoutExistsError(active.id);
    const id = await insertRow(tx, 'workouts', {
      name: name?.trim() || defaultWorkoutName(),
      status: 'active',
      started_at: nowIso(),
      ended_at: null,
    });
    await tx.run(
      'INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      [KV.activeWorkout, id],
    );
    for (const p of plan) await addExerciseWithSets(tx, id, p.exerciseId, p.sets);
    return id;
  });
}

/** Starts a new workout with the same exercises and the sets that were completed. */
export async function repeatWorkout(db: Database, sourceWorkoutId: string): Promise<string> {
  const source = await getWorkoutDetail(db, sourceWorkoutId);
  if (!source) throw new NotFoundError('workouts', sourceWorkoutId);
  const plan = source.exercises
    .map((e) => ({
      exerciseId: e.exercise.id,
      sets: e.sets
        .filter((s) => s.completed_at)
        .map((s) => ({ weightKg: s.weight_kg, reps: s.reps })),
    }))
    .filter((p) => p.sets.length > 0);
  return startWorkout(db, { name: source.workout.name, plan });
}

export async function renameWorkout(db: Database, id: string, name: string) {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('Name is required');
  await db.transaction((tx) => updateRow(tx, 'workouts', id, { name: trimmed }));
}

/**
 * Saves the workout. Sets that were planned but never logged are removed, and so
 * are exercises left with no logged sets. Returns false if nothing was logged
 * (the caller should offer to discard instead).
 */
export async function finishWorkout(db: Database, id: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    const w = await getWorkout(tx, id);
    if (!w) throw new NotFoundError('workouts', id);
    const entries = await tx.all<{ id: string }>(
      'SELECT id FROM workout_exercises WHERE workout_id = ? AND deleted_at IS NULL',
      [id],
    );
    let logged = 0;
    for (const e of entries) {
      const sets = await tx.all<{ id: string; completed_at: string | null }>(
        'SELECT id, completed_at FROM sets WHERE workout_exercise_id = ? AND deleted_at IS NULL',
        [e.id],
      );
      const done = sets.filter((s) => s.completed_at).length;
      logged += done;
      for (const s of sets) if (!s.completed_at) await softDelete(tx, 'sets', s.id);
      if (done === 0) await softDelete(tx, 'workout_exercises', e.id);
    }
    if (logged === 0) return false;
    await updateRow(tx, 'workouts', id, { status: 'completed', ended_at: nowIso() });
    await clearActive(tx, id);
    return true;
  });
}

/** Discard (active) or delete (saved): tombstones the workout and everything in it. */
export async function deleteWorkout(db: Database, id: string) {
  await db.transaction(async (tx) => {
    const w = await getWorkout(tx, id);
    if (!w) throw new NotFoundError('workouts', id);
    const entries = await tx.all<{ id: string }>(
      'SELECT id FROM workout_exercises WHERE workout_id = ? AND deleted_at IS NULL',
      [id],
    );
    for (const e of entries) {
      const sets = await tx.all<{ id: string }>(
        'SELECT id FROM sets WHERE workout_exercise_id = ? AND deleted_at IS NULL',
        [e.id],
      );
      for (const s of sets) await softDelete(tx, 'sets', s.id);
      await softDelete(tx, 'workout_exercises', e.id);
    }
    await softDelete(tx, 'workouts', id);
    await clearActive(tx, id);
  });
}

// ---------------------------------------------------------------------------
// Exercises within a workout

export async function addExercises(
  db: Database,
  workoutId: string,
  exerciseIds: string[],
): Promise<string[]> {
  return db.transaction(async (tx) => {
    if (!(await getWorkout(tx, workoutId))) throw new NotFoundError('workouts', workoutId);
    const ids: string[] = [];
    for (const exId of exerciseIds) {
      ids.push(await addExerciseWithSets(tx, workoutId, exId, await defaultPlan(tx, exId)));
    }
    return ids;
  });
}

export async function removeWorkoutExercise(db: Database, workoutExerciseId: string) {
  await db.transaction(async (tx) => {
    const sets = await tx.all<{ id: string }>(
      'SELECT id FROM sets WHERE workout_exercise_id = ? AND deleted_at IS NULL',
      [workoutExerciseId],
    );
    for (const s of sets) await softDelete(tx, 'sets', s.id);
    await softDelete(tx, 'workout_exercises', workoutExerciseId);
  });
}

// ---------------------------------------------------------------------------
// Sets

/** Adds a planned set, copying weight and reps from the last set of the exercise. */
export async function addSet(db: Database, workoutExerciseId: string): Promise<string> {
  return db.transaction(async (tx) => {
    const entry = await tx.first<{ exercise_id: string }>(
      'SELECT exercise_id FROM workout_exercises WHERE id = ? AND deleted_at IS NULL',
      [workoutExerciseId],
    );
    if (!entry) throw new NotFoundError('workout_exercises', workoutExerciseId);
    const last = await tx.first<{ weight_kg: number; reps: number }>(
      `SELECT weight_kg, reps FROM sets WHERE workout_exercise_id = ? AND deleted_at IS NULL
       ORDER BY position DESC, created_at DESC LIMIT 1`,
      [workoutExerciseId],
    );
    const fallback = last ? null : (await defaultPlan(tx, entry.exercise_id))[0];
    return insertRow(tx, 'sets', {
      workout_exercise_id: workoutExerciseId,
      position: await nextPosition(tx, 'sets', 'workout_exercise_id', workoutExerciseId),
      weight_kg: last?.weight_kg ?? fallback?.weightKg ?? 0,
      reps: last?.reps ?? fallback?.reps ?? DEFAULT_REPS,
      completed_at: null,
    });
  });
}

function validate(values: { weightKg?: number; reps?: number }) {
  if (values.weightKg !== undefined && !(values.weightKg >= 0 && values.weightKg < 10000)) {
    throw new Error('Weight must be between 0 and 9999 kg');
  }
  if (
    values.reps !== undefined &&
    !(Number.isInteger(values.reps) && values.reps >= 0 && values.reps < 1000)
  ) {
    throw new Error('Reps must be a whole number between 0 and 999');
  }
}

export async function updateSet(
  db: Database,
  setId: string,
  values: { weightKg?: number; reps?: number },
) {
  validate(values);
  const patch: Record<string, number> = {};
  if (values.weightKg !== undefined) patch.weight_kg = values.weightKg;
  if (values.reps !== undefined) patch.reps = values.reps;
  await db.transaction((tx) => updateRow(tx, 'sets', setId, patch));
}

/** Logs a set: stores the final weight and reps and marks it completed. */
export async function completeSet(
  db: Database,
  setId: string,
  values: { weightKg: number; reps: number },
) {
  validate(values);
  await db.transaction((tx) =>
    updateRow(tx, 'sets', setId, {
      weight_kg: values.weightKg,
      reps: values.reps,
      completed_at: nowIso(),
    }),
  );
}

export async function uncompleteSet(db: Database, setId: string) {
  await db.transaction((tx) => updateRow(tx, 'sets', setId, { completed_at: null }));
}

export async function deleteSet(db: Database, setId: string) {
  await db.transaction((tx) => softDelete(tx, 'sets', setId));
}
