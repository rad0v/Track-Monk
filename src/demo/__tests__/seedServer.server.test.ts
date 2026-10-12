/**
 * @jest-environment node
 */
import { CATALOG } from '@/db/catalog';
import { exerciseHistory, estimated1RM } from '@/db/history';
import { openTestDatabase } from '@/db/testing/nodeDb';
import { listCompletedWorkouts } from '@/db/workouts';
import { syncOnce } from '@/sync/engine';
import { startServerDb, type ServerDb } from '@/sync/testing/serverDb';

import { generateDemoData } from '../generate';

const DEMO_USER = 'user_2demoTestUser00000000000';
const STAMP = '2026-10-11T18:30:00.000Z';
/** Sunday 11 Oct 2026, evening UTC: the day of the design export. */
const SUNDAY = new Date('2026-10-11T18:00:00.000Z');
const bench = CATALOG.find((e) => e.name === 'Bench Press')!;
const data = generateDemoData({ today: SUNDAY, stamp: STAMP });

describe('demo data on the real server schema', () => {
  let server: ServerDb;

  beforeAll(async () => {
    server = await startServerDb();
  }, 60_000);

  afterAll(async () => {
    await server.close();
  });

  async function seed(d: typeof data) {
    // The same order and batch size as scripts/seed-demo.ts.
    for (const table of ['workouts', 'workout_exercises', 'sets'] as const) {
      for (let i = 0; i < d[table].length; i += 200) {
        await server.upsert(DEMO_USER, table, d[table].slice(i, i + 200));
      }
    }
  }

  const live = (table: string) =>
    server.as(DEMO_USER, () =>
      server.pg.query<{ n: number }>(
        `select count(*)::int as n from ${table} where deleted_at is null`,
      ),
    );

  it('passes row-level security and every constraint', async () => {
    await seed(data);
    expect((await live('workouts')).rows[0]!.n).toBe(data.workouts.length);
    expect((await live('workout_exercises')).rows[0]!.n).toBe(data.workout_exercises.length);
    expect((await live('sets')).rows[0]!.n).toBe(data.sets.length);
  });

  it('is re-runnable: seeding again changes nothing but the dates', async () => {
    await seed(generateDemoData({ today: SUNDAY, stamp: '2026-10-12T09:00:00.000Z' }));
    expect((await live('workouts')).rows[0]!.n).toBe(data.workouts.length);
    expect((await live('sets')).rows[0]!.n).toBe(data.sets.length);
  });

  it('downloads onto a phone and the app queries agree with the raw data', async () => {
    const phone = await openTestDatabase();
    await syncOnce(phone, server.remote(DEMO_USER)); // 600+ sets: also exercises paged pulls

    const list = await listCompletedWorkouts(phone, { limit: 100 });
    expect(list).toHaveLength(data.workouts.length);
    expect(list[0]).toMatchObject({ name: 'Upper' });

    // Volume per workout from the app's SQL equals a plain sum over the generated sets.
    const entryWorkout = new Map(data.workout_exercises.map((e) => [e.id, e.workout_id]));
    const expectedVolume = new Map<string, number>();
    for (const s of data.sets) {
      const wid = entryWorkout.get(s.workout_exercise_id)!;
      expectedVolume.set(wid, (expectedVolume.get(wid) ?? 0) + s.weight_kg * s.reps);
    }
    for (const w of list) expect(w.volume_kg).toBeCloseTo(expectedVolume.get(w.id)!, 6);

    // Bench history: best estimated 1RM equals the best over the raw sets.
    const benchEntries = new Set(
      data.workout_exercises.filter((e) => e.exercise_id === bench.id).map((e) => e.id),
    );
    const best = Math.max(
      ...data.sets
        .filter((s) => benchEntries.has(s.workout_exercise_id))
        .map((s) => estimated1RM(s.weight_kg, s.reps)),
    );
    expect((await exerciseHistory(phone, bench.id)).bestE1RM).toBeCloseTo(best, 6);
    await phone.close();
  }, 60_000);
});
