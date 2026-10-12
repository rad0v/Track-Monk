/**
 * @jest-environment node
 */
import { CATALOG } from '@/db/catalog';

import type { Database } from '../database';
import { resetLocalData } from '../demo';
import { createCustomExercise, listExercises } from '../exercises';
import { pendingCount } from '../outbox';
import { openTestDatabase } from '../testing/nodeDb';
import { addExercises, getActiveWorkout, listCompletedWorkouts, startWorkout } from '../workouts';

let db: Database;
beforeEach(async () => {
  db = await openTestDatabase();
});
afterEach(async () => {
  await db.close();
});

describe('resetLocalData', () => {
  it('clears everything entered on the phone and keeps the built-in catalog', async () => {
    const id = await startWorkout(db, { name: 'Try-out' });
    await addExercises(db, id, [CATALOG[0]!.id]);
    await createCustomExercise(db, { name: 'My lift', equipment: 'Barbell', muscleGroup: 'Chest' });
    expect(await pendingCount(db)).toBeGreaterThan(0);

    await resetLocalData(db);

    expect(await getActiveWorkout(db)).toBeNull();
    expect(await listCompletedWorkouts(db)).toEqual([]);
    expect(await pendingCount(db)).toBe(0);
    const exercises = await listExercises(db);
    expect(exercises).toHaveLength(CATALOG.length);
    expect(exercises.some((e) => e.is_custom === 1)).toBe(false);
    for (const t of ['workouts', 'workout_exercises', 'sets', 'kv']) {
      expect((await db.first<{ n: number }>(`SELECT COUNT(*) AS n FROM ${t}`))!.n).toBe(0);
    }
  });
});
