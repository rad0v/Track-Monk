/**
 * @jest-environment node
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { CATALOG } from '../catalog';
import type { Database } from '../database';
import { createCustomExercise, listExercises, recentExerciseIds } from '../exercises';
import { exerciseHistory, isPersonalRecord, recordsInWorkout } from '../history';
import { kvGet, kvSet } from '../kv';
import { insertRow } from '../mutate';
import { pendingByTable, pendingCount } from '../outbox';
import { openTestDatabase } from '../testing/nodeDb';
import { resetClock, setClock } from '../time';
import type { SetRow } from '../types';
import {
  ActiveWorkoutExistsError,
  addExercises,
  addSet,
  completeSet,
  deleteSet,
  deleteWorkout,
  finishWorkout,
  getActiveWorkout,
  getWorkoutDetail,
  isWorkoutSynced,
  listCompletedWorkouts,
  previousSets,
  removeWorkoutExercise,
  repeatWorkout,
  startWorkout,
  uncompleteSet,
  updateSet,
} from '../workouts';

const bench = CATALOG.find((e) => e.name === 'Bench Press')!;
const fly = CATALOG.find((e) => e.name === 'Cable Fly')!;
const squat = CATALOG.find((e) => e.name === 'Back Squat')!;

let db: Database;
let t = Date.parse('2026-10-11T17:00:00.000Z');

beforeEach(async () => {
  t = Date.parse('2026-10-11T17:00:00.000Z');
  setClock(() => (t += 1000));
  db = await openTestDatabase();
});

afterEach(async () => {
  resetClock();
  await db.close();
});

async function setsOf(workoutId: string): Promise<SetRow[]> {
  const d = await getWorkoutDetail(db, workoutId);
  return d!.exercises.flatMap((e) => e.sets);
}

describe('schema', () => {
  it('seeds the built-in catalog without queueing it for sync', async () => {
    const all = await listExercises(db);
    expect(all).toHaveLength(CATALOG.length);
    expect(await pendingCount(db)).toBe(0);
  });
});

describe('logging sets', () => {
  it('starts a workout, adds exercises with planned sets, and logs a set', async () => {
    const id = await startWorkout(db, { name: 'Push A' });
    const [weId] = await addExercises(db, id, [bench.id]);
    let sets = await setsOf(id);
    expect(sets).toHaveLength(3);
    expect(sets.every((s) => s.weight_kg === 20 && s.reps === 8 && s.completed_at === null)).toBe(
      true,
    );

    await completeSet(db, sets[0]!.id, { weightKg: 80, reps: 8 });
    sets = await setsOf(id);
    expect(sets[0]).toMatchObject({ weight_kg: 80, reps: 8 });
    expect(sets[0]!.completed_at).not.toBeNull();

    const newSet = await addSet(db, weId!);
    sets = await setsOf(id);
    expect(sets).toHaveLength(4);
    // A new set copies the last set's values.
    expect(sets.find((s) => s.id === newSet)).toMatchObject({
      weight_kg: 20,
      reps: 8,
      position: 3,
    });
  });

  it('gives every record a client-generated UUID', async () => {
    const id = await startWorkout(db);
    await addExercises(db, id, [bench.id, fly.id]);
    const d = await getWorkoutDetail(db, id);
    const ids = [
      id,
      ...d!.exercises.map((e) => e.entry.id),
      ...d!.exercises.flatMap((e) => e.sets.map((s) => s.id)),
    ];
    const v4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
    expect(ids.every((x) => v4.test(x))).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('allows only one active workout', async () => {
    const id = await startWorkout(db);
    await expect(startWorkout(db)).rejects.toBeInstanceOf(ActiveWorkoutExistsError);
    expect((await getActiveWorkout(db))!.id).toBe(id);
  });

  it('rejects invalid values without writing anything', async () => {
    const id = await startWorkout(db);
    await addExercises(db, id, [bench.id]);
    const [s] = await setsOf(id);
    const before = await pendingCount(db);
    await expect(completeSet(db, s!.id, { weightKg: -5, reps: 8 })).rejects.toThrow();
    await expect(updateSet(db, s!.id, { reps: 2.5 })).rejects.toThrow();
    expect(await pendingCount(db)).toBe(before);
    expect((await setsOf(id))[0]!.completed_at).toBeNull();
  });
});

describe('editing sets', () => {
  it('updates weight and reps and bumps updated_at', async () => {
    const id = await startWorkout(db);
    await addExercises(db, id, [bench.id]);
    const [s] = await setsOf(id);
    await updateSet(db, s!.id, { weightKg: 82.5, reps: 6 });
    const [after] = await setsOf(id);
    expect(after).toMatchObject({ weight_kg: 82.5, reps: 6 });
    expect(after!.updated_at > s!.updated_at).toBe(true);
  });

  it('keeps updated_at increasing even when the clock goes backwards', async () => {
    const id = await startWorkout(db);
    await addExercises(db, id, [bench.id]);
    const [s] = await setsOf(id);
    t -= 3_600_000; // clock jumps back an hour
    await updateSet(db, s!.id, { reps: 5 });
    const [after] = await setsOf(id);
    expect(after!.updated_at > s!.updated_at).toBe(true);
  });

  it('can undo a logged set', async () => {
    const id = await startWorkout(db);
    await addExercises(db, id, [bench.id]);
    const [s] = await setsOf(id);
    await completeSet(db, s!.id, { weightKg: 60, reps: 10 });
    await uncompleteSet(db, s!.id);
    expect((await setsOf(id))[0]!.completed_at).toBeNull();
  });
});

describe('deleting', () => {
  it('soft-deletes a set so the deletion can sync', async () => {
    const id = await startWorkout(db);
    await addExercises(db, id, [bench.id]);
    const [s] = await setsOf(id);
    await deleteSet(db, s!.id);
    expect(await setsOf(id)).toHaveLength(2);
    const raw = await db.first<SetRow>('SELECT * FROM sets WHERE id = ?', [s!.id]);
    expect(raw!.deleted_at).not.toBeNull();
    const queued = await db.first('SELECT * FROM outbox WHERE row_id = ?', [s!.id]);
    expect(queued).not.toBeNull();
  });

  it('removing an exercise tombstones its sets', async () => {
    const id = await startWorkout(db);
    const [weId] = await addExercises(db, id, [bench.id, fly.id]);
    await removeWorkoutExercise(db, weId!);
    const d = await getWorkoutDetail(db, id);
    expect(d!.exercises.map((e) => e.exercise.name)).toEqual(['Cable Fly']);
    const live = await db.first<{ n: number }>(
      'SELECT COUNT(*) AS n FROM sets WHERE workout_exercise_id = ? AND deleted_at IS NULL',
      [weId!],
    );
    expect(live!.n).toBe(0);
  });

  it('deleting a workout tombstones every row in it', async () => {
    const id = await startWorkout(db);
    await addExercises(db, id, [bench.id, fly.id]);
    await deleteWorkout(db, id);
    expect(await getWorkoutDetail(db, id)).toBeNull();
    const live = await db.first<{ n: number }>(
      `SELECT (SELECT COUNT(*) FROM workouts WHERE deleted_at IS NULL)
            + (SELECT COUNT(*) FROM workout_exercises WHERE deleted_at IS NULL)
            + (SELECT COUNT(*) FROM sets WHERE deleted_at IS NULL) AS n`,
    );
    expect(live!.n).toBe(0);
    expect(await getActiveWorkout(db)).toBeNull();
  });
});

describe('outbox', () => {
  it('queues exactly one entry per changed row', async () => {
    const id = await startWorkout(db);
    await addExercises(db, id, [bench.id]);
    const [s] = await setsOf(id);
    await updateSet(db, s!.id, { reps: 9 });
    await updateSet(db, s!.id, { reps: 10 });
    expect(await pendingByTable(db)).toEqual({
      exercises: 0,
      workouts: 1,
      workout_exercises: 1,
      sets: 3,
    });
  });

  it('rolls back the row and its outbox entry together', async () => {
    const before = await pendingCount(db);
    await expect(
      db.transaction(async (tx) => {
        await insertRow(tx, 'workouts', {
          name: 'Ghost',
          status: 'active',
          started_at: '2026-10-11T00:00:00.000Z',
          ended_at: null,
        });
        throw new Error('crash mid-write');
      }),
    ).rejects.toThrow('crash mid-write');
    expect(await pendingCount(db)).toBe(before);
    expect(await db.first("SELECT * FROM workouts WHERE name = 'Ghost'")).toBeNull();
  });

  it('serializes concurrent writes', async () => {
    const id = await startWorkout(db);
    const [weId] = await addExercises(db, id, [bench.id]);
    await Promise.all(Array.from({ length: 20 }, () => addSet(db, weId!)));
    const sets = await setsOf(id);
    expect(sets).toHaveLength(23);
    expect(new Set(sets.map((s) => s.position)).size).toBe(23);
  });

  it('marks a workout synced only when none of its rows are pending', async () => {
    const id = await startWorkout(db);
    await addExercises(db, id, [bench.id]);
    expect(await isWorkoutSynced(db, id)).toBe(false);
    await db.run('DELETE FROM outbox');
    expect(await isWorkoutSynced(db, id)).toBe(true);
    const [s] = await setsOf(id);
    await updateSet(db, s!.id, { reps: 3 });
    expect(await isWorkoutSynced(db, id)).toBe(false);
  });
});

describe('finishing and history', () => {
  async function logWorkout(
    name: string,
    plan: { exerciseId: string; sets: [number, number][] }[],
  ) {
    const id = await startWorkout(db, { name });
    await addExercises(
      db,
      id,
      plan.map((p) => p.exerciseId),
    );
    const d = await getWorkoutDetail(db, id);
    for (const [i, p] of plan.entries()) {
      const entry = d!.exercises[i]!;
      while (entry.sets.length < p.sets.length) {
        await addSet(db, entry.entry.id);
        entry.sets = (await getWorkoutDetail(db, id))!.exercises[i]!.sets;
      }
      for (const [j, [kg, reps]] of p.sets.entries()) {
        await completeSet(db, entry.sets[j]!.id, { weightKg: kg, reps });
      }
    }
    await finishWorkout(db, id);
    return id;
  }

  it('drops unlogged sets and empty exercises on finish', async () => {
    const id = await startWorkout(db);
    await addExercises(db, id, [bench.id, fly.id]);
    const d = await getWorkoutDetail(db, id);
    await completeSet(db, d!.exercises[0]!.sets[0]!.id, { weightKg: 80, reps: 8 });
    expect(await finishWorkout(db, id)).toBe(true);
    const saved = await getWorkoutDetail(db, id);
    expect(saved!.workout.status).toBe('completed');
    expect(saved!.workout.ended_at).not.toBeNull();
    expect(saved!.exercises).toHaveLength(1);
    expect(saved!.exercises[0]!.sets).toHaveLength(1);
  });

  it('refuses to finish a workout with nothing logged', async () => {
    const id = await startWorkout(db);
    await addExercises(db, id, [bench.id]);
    expect(await finishWorkout(db, id)).toBe(false);
    expect((await getActiveWorkout(db))!.id).toBe(id);
  });

  it('plans the next session from the previous one and lists summaries', async () => {
    await logWorkout('Push A', [
      {
        exerciseId: bench.id,
        sets: [
          [80, 8],
          [80, 8],
          [80, 7],
        ],
      },
    ]);
    const prev = await previousSets(db, bench.id);
    expect(prev!.sets).toEqual([
      { weightKg: 80, reps: 8 },
      { weightKg: 80, reps: 8 },
      { weightKg: 80, reps: 7 },
    ]);
    const next = await startWorkout(db);
    await addExercises(db, next, [bench.id]);
    expect((await setsOf(next)).map((s) => [s.weight_kg, s.reps])).toEqual([
      [80, 8],
      [80, 8],
      [80, 7],
    ]);

    const list = await listCompletedWorkouts(db);
    expect(list[0]).toMatchObject({
      name: 'Push A',
      exercise_count: 1,
      set_count: 3,
      volume_kg: 80 * 8 * 2 + 80 * 7,
    });
    expect(await recentExerciseIds(db)).toEqual([bench.id]);
  });

  it('repeats a workout with its logged sets', async () => {
    const src = await logWorkout('Legs', [
      {
        exerciseId: squat.id,
        sets: [
          [100, 8],
          [110, 6],
        ],
      },
    ]);
    const id = await repeatWorkout(db, src);
    const d = await getWorkoutDetail(db, id);
    expect(d!.workout.name).toBe('Legs');
    expect(d!.exercises[0]!.sets.map((s) => [s.weight_kg, s.reps, s.completed_at])).toEqual([
      [100, 8, null],
      [110, 6, null],
    ]);
  });

  it('detects personal records against earlier workouts only', async () => {
    await logWorkout('Push A', [{ exerciseId: bench.id, sets: [[80, 6]] }]);
    const id = await logWorkout('Push A', [
      {
        exerciseId: bench.id,
        sets: [
          [82.5, 6],
          [70, 12],
        ],
      },
    ]);
    const records = await recordsInWorkout(db, id);
    expect(records).toEqual([
      expect.objectContaining({ exercise_name: 'Bench Press', weightKg: 82.5, reps: 6 }),
    ]);
    expect(await isPersonalRecord(db, bench.id, 80, 6, new Date(t + 10_000).toISOString())).toBe(
      false,
    );
  });

  it('builds exercise history with best-by-reps and estimated 1RM', async () => {
    await logWorkout('A', [
      {
        exerciseId: bench.id,
        sets: [
          [85, 5],
          [80, 7],
        ],
      },
    ]);
    await logWorkout('B', [
      {
        exerciseId: bench.id,
        sets: [
          [80, 8],
          [82.5, 6],
        ],
      },
    ]);
    const h = await exerciseHistory(db, bench.id);
    expect(h.sessions).toHaveLength(2);
    expect(h.heaviest).toBe(85);
    expect(h.bestByReps).toEqual([
      { reps: 1, weightKg: 85 },
      { reps: 3, weightKg: 85 },
      { reps: 5, weightKg: 85 },
      { reps: 8, weightKg: 80 },
    ]);
    // 80 × (1 + 8/30) = 101.33 beats 85 × (1 + 5/30) = 99.17 (the export shows 101.3)
    expect(h.bestE1RM).toBeCloseTo(101.33, 1);
  });
});

describe('custom exercises and settings', () => {
  it('creates a custom exercise and queues it', async () => {
    const id = await createCustomExercise(db, {
      name: 'Landmine Press',
      equipment: 'Barbell',
      muscleGroup: 'Shoulders',
    });
    expect((await listExercises(db)).some((e) => e.id === id && e.is_custom === 1)).toBe(true);
    expect((await pendingByTable(db)).exercises).toBe(1);
    await expect(
      createCustomExercise(db, { name: 'bench press', equipment: 'Barbell', muscleGroup: 'Chest' }),
    ).rejects.toThrow('already exists');
  });

  it('stores key-value settings', async () => {
    await kvSet(db, 'a', '1');
    await kvSet(db, 'a', '2');
    expect(await kvGet(db, 'a')).toBe('2');
    await kvSet(db, 'a', null);
    expect(await kvGet(db, 'a')).toBeNull();
  });
});

describe('persistence', () => {
  it('keeps logged sets and the outbox across an app restart', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'trackmonk-'));
    const file = join(dir, 'user.db');
    try {
      const first = await openTestDatabase(file);
      const id = await startWorkout(first, { name: 'Push A' });
      await addExercises(first, id, [bench.id]);
      const d = await getWorkoutDetail(first, id);
      await completeSet(first, d!.exercises[0]!.sets[0]!.id, { weightKg: 80, reps: 8 });
      const pending = await pendingCount(first);
      await first.close();

      const second = await openTestDatabase(file); // reopen: migrations must be idempotent
      const active = await getActiveWorkout(second);
      expect(active!.id).toBe(id);
      const after = await getWorkoutDetail(second, id);
      expect(after!.exercises[0]!.sets[0]).toMatchObject({ weight_kg: 80, reps: 8 });
      expect(after!.exercises[0]!.sets[0]!.completed_at).not.toBeNull();
      expect(await pendingCount(second)).toBe(pending);
      expect(await listExercises(second)).toHaveLength(CATALOG.length);
      await second.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
