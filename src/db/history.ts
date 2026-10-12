import type { SqlExecutor } from './database';
import { betterRecord, recordKindFor, type ExerciseBest, type RecordKind } from './records';

/** Epley estimate, as in the export: weight × (1 + reps / 30). */
export function estimated1RM(weightKg: number, reps: number): number {
  if (reps <= 0) return 0;
  if (reps === 1) return weightKg;
  return weightKg * (1 + reps / 30);
}

type LoggedSet = {
  workout_id: string;
  started_at: string;
  set_id: string;
  weight_kg: number;
  reps: number;
};

async function loggedSets(
  db: SqlExecutor,
  exerciseId: string,
  { before, includeActive }: { before?: string; includeActive?: boolean } = {},
): Promise<LoggedSet[]> {
  return db.all<LoggedSet>(
    `SELECT w.id AS workout_id, w.started_at, s.id AS set_id, s.weight_kg, s.reps
     FROM sets s
     JOIN workout_exercises we ON we.id = s.workout_exercise_id
     JOIN workouts w ON w.id = we.workout_id
     WHERE we.exercise_id = ? AND s.deleted_at IS NULL AND s.completed_at IS NOT NULL
       AND we.deleted_at IS NULL AND w.deleted_at IS NULL
       AND (w.status = 'completed' OR ? = 1)
       AND (? IS NULL OR w.started_at < ?)
     ORDER BY w.started_at DESC, s.position, s.created_at`,
    [exerciseId, includeActive ? 1 : 0, before ?? null, before ?? null],
  );
}

export type ExerciseHistory = {
  sessions: {
    workout_id: string;
    started_at: string;
    sets: { weightKg: number; reps: number }[];
    e1rm: number;
  }[];
  bestE1RM: number;
  heaviest: number;
  /** Most weight lifted for at least N reps. */
  bestByReps: { reps: number; weightKg: number | null }[];
};

export async function exerciseHistory(
  db: SqlExecutor,
  exerciseId: string,
): Promise<ExerciseHistory> {
  const sets = await loggedSets(db, exerciseId);
  const sessions: ExerciseHistory['sessions'] = [];
  const index = new Map<string, number>();
  for (const s of sets) {
    let i = index.get(s.workout_id);
    if (i === undefined) {
      i = sessions.length;
      index.set(s.workout_id, i);
      sessions.push({ workout_id: s.workout_id, started_at: s.started_at, sets: [], e1rm: 0 });
    }
    const session = sessions[i]!;
    session.sets.push({ weightKg: s.weight_kg, reps: s.reps });
    session.e1rm = Math.max(session.e1rm, estimated1RM(s.weight_kg, s.reps));
  }
  const best = (n: number) => {
    const w = sets.filter((s) => s.reps >= n).map((s) => s.weight_kg);
    return w.length ? Math.max(...w) : null;
  };
  return {
    sessions,
    bestE1RM: sessions.reduce((m, s) => Math.max(m, s.e1rm), 0),
    heaviest: sets.reduce((m, s) => Math.max(m, s.weight_kg), 0),
    bestByReps: [1, 3, 5, 8].map((reps) => ({ reps, weightKg: best(reps) })),
  };
}

/**
 * What earlier workouts hold for an exercise: the heaviest weight, and the most reps
 * at that weight. null when the exercise was never logged before.
 */
export async function priorBest(
  db: SqlExecutor,
  exerciseId: string,
  workoutStartedAt: string,
): Promise<ExerciseBest | null> {
  const r = await db.first<{ max_kg: number | null; reps: number | null }>(
    `WITH earlier AS (
       SELECT s.weight_kg, s.reps
       FROM sets s
       JOIN workout_exercises we ON we.id = s.workout_exercise_id
       JOIN workouts w ON w.id = we.workout_id
       WHERE we.exercise_id = ? AND s.completed_at IS NOT NULL
         AND s.deleted_at IS NULL AND we.deleted_at IS NULL AND w.deleted_at IS NULL
         AND w.status = 'completed' AND w.started_at < ?
     )
     SELECT MAX(weight_kg) AS max_kg,
            (SELECT MAX(reps) FROM earlier WHERE weight_kg = (SELECT MAX(weight_kg) FROM earlier)) AS reps
     FROM earlier`,
    [exerciseId, workoutStartedAt],
  );
  if (!r || r.max_kg === null || r.reps === null) return null;
  return { maxKg: r.max_kg, repsAtMax: r.reps };
}

/** Which kind of personal record this set is, or null. See records.ts for the rule. */
export async function personalRecordKind(
  db: SqlExecutor,
  exerciseId: string,
  weightKg: number,
  reps: number,
  workoutStartedAt: string,
): Promise<RecordKind | null> {
  return recordKindFor(await priorBest(db, exerciseId, workoutStartedAt), weightKg, reps);
}

export async function isPersonalRecord(
  db: SqlExecutor,
  exerciseId: string,
  weightKg: number,
  reps: number,
  workoutStartedAt: string,
): Promise<boolean> {
  return (await personalRecordKind(db, exerciseId, weightKg, reps, workoutStartedAt)) !== null;
}

export type WorkoutRecord = {
  exercise_id: string;
  exercise_name: string;
  weightKg: number;
  reps: number;
  set_id: string;
  kind: RecordKind;
};

/** The record to show per exercise in a workout: heaviest, then most reps. */
export async function recordsInWorkout(
  db: SqlExecutor,
  workoutId: string,
): Promise<WorkoutRecord[]> {
  const w = await db.first<{ started_at: string }>('SELECT started_at FROM workouts WHERE id = ?', [
    workoutId,
  ]);
  if (!w) return [];
  const sets = await db.all<{
    set_id: string;
    exercise_id: string;
    exercise_name: string;
    weight_kg: number;
    reps: number;
  }>(
    `SELECT s.id AS set_id, we.exercise_id, e.name AS exercise_name, s.weight_kg, s.reps
     FROM sets s
     JOIN workout_exercises we ON we.id = s.workout_exercise_id
     JOIN exercises e ON e.id = we.exercise_id
     WHERE we.workout_id = ? AND s.completed_at IS NOT NULL
       AND s.deleted_at IS NULL AND we.deleted_at IS NULL
     ORDER BY we.position, s.position`,
    [workoutId],
  );
  const best = new Map<string, WorkoutRecord>();
  const priors = new Map<string, ExerciseBest | null>();
  for (const s of sets) {
    if (!priors.has(s.exercise_id)) {
      priors.set(s.exercise_id, await priorBest(db, s.exercise_id, w.started_at));
    }
    const kind = recordKindFor(priors.get(s.exercise_id), s.weight_kg, s.reps);
    if (!kind) continue;
    best.set(
      s.exercise_id,
      betterRecord(best.get(s.exercise_id), {
        exercise_id: s.exercise_id,
        exercise_name: s.exercise_name,
        weightKg: s.weight_kg,
        reps: s.reps,
        set_id: s.set_id,
        kind,
      }),
    );
  }
  return [...best.values()];
}

/** ISO dates (YYYY-MM-DD, local time) with at least one completed workout since `from`. */
export async function workoutDaysSince(db: SqlExecutor, fromIso: string): Promise<string[]> {
  const rows = await db.all<{ started_at: string }>(
    `SELECT started_at FROM workouts
     WHERE status = 'completed' AND deleted_at IS NULL AND started_at >= ?`,
    [fromIso],
  );
  const days = new Set<string>();
  for (const r of rows) {
    const d = new Date(r.started_at);
    days.add(
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
    );
  }
  return [...days];
}
