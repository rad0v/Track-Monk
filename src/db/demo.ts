import type { Database } from './database';

/**
 * Wipes everything the user entered on this phone: workouts, sets, custom exercises,
 * the sync queue and sync bookkeeping. The built-in exercise catalog stays.
 * The demo account starts from this on every launch, so each visitor sees the seeded
 * data and nothing a previous visitor tried out.
 */
export async function resetLocalData(db: Database): Promise<void> {
  await db.transaction(async (tx) => {
    for (const table of ['sets', 'workout_exercises', 'workouts', 'outbox', 'kv']) {
      await tx.run(`DELETE FROM ${table}`);
    }
    await tx.run('DELETE FROM exercises WHERE is_custom = 1');
  });
}
