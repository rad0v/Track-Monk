/**
 * @jest-environment node
 *
 * Runs the real Supabase migrations on PGlite (Postgres compiled to WASM) with a
 * small stand-in for Supabase's auth schema and roles, then checks row-level
 * security, last-write-wins, and a full two-device sync through the real engine.
 * Requests run as the `authenticated` role with a Clerk JWT subject, as PostgREST does.
 */
import { CATALOG } from '@/db/catalog';
import type { Database } from '@/db/database';
import { pendingCount } from '@/db/outbox';
import { openTestDatabase } from '@/db/testing/nodeDb';
import { resetClock, setClock } from '@/db/time';
import {
  addExercises,
  completeSet,
  finishWorkout,
  getWorkoutDetail,
  startWorkout,
  updateSet,
} from '@/db/workouts';

import { syncOnce } from '../engine';
import { startServerDb, type ServerDb } from '../testing/serverDb';

const ALICE = 'user_2aliceTestUser0000000000';
const BOB = 'user_2bobTestUser000000000000';
const bench = CATALOG.find((e) => e.name === 'Bench Press')!;

let server: ServerDb;
let pg: ServerDb['pg'];
const as: ServerDb['as'] = (user, fn) => server.as(user, fn);
const pgRemote = (user: string) => server.remote(user);

beforeAll(async () => {
  server = await startServerDb();
  pg = server.pg;
}, 60_000);

afterAll(async () => {
  await server.close();
});

const iso = (s: string) => new Date(s).toISOString();
const workoutRow = (id: string, updated = '2026-10-11T10:00:00.000Z', name = 'Push A') => ({
  id,
  name,
  status: 'completed',
  started_at: '2026-10-11T09:00:00.000Z',
  ended_at: '2026-10-11T10:00:00.000Z',
  created_at: '2026-10-11T09:00:00.000Z',
  updated_at: updated,
  deleted_at: null,
});

describe('migrations', () => {
  it('seed the built-in catalog, readable by signed-in users only', async () => {
    const signedIn = await as(ALICE, () =>
      pg.query<{ n: number }>('select count(*)::int as n from exercises'),
    );
    expect(signedIn.rows[0]!.n).toBe(CATALOG.length);
    await expect(as(null, () => pg.query('select count(*) from exercises'))).rejects.toThrow(
      /permission denied/,
    );
  });

  it('match the catalog ids used on the phone', async () => {
    const res = await as(ALICE, () =>
      pg.query<{ name: string }>('select name from exercises where id = $1', [bench.id]),
    );
    expect(res.rows[0]!.name).toBe('Bench Press');
  });
});

describe('row-level security', () => {
  const aliceWorkout = 'a0000000-0000-4000-8000-000000000001';
  const aliceEntry = 'a0000000-0000-4000-8000-000000000002';

  beforeAll(async () => {
    const alice = pgRemote(ALICE);
    await alice.push('workouts', [workoutRow(aliceWorkout)]);
    await alice.push('workout_exercises', [
      {
        id: aliceEntry,
        workout_id: aliceWorkout,
        exercise_id: bench.id,
        position: 0,
        created_at: '2026-10-11T09:00:00.000Z',
        updated_at: '2026-10-11T09:00:00.000Z',
        deleted_at: null,
      },
    ]);
  });

  it('fills user_id from the session', async () => {
    const res = await as(ALICE, () =>
      pg.query<{ user_id: string }>('select user_id from workouts where id = $1', [aliceWorkout]),
    );
    expect(res.rows[0]!.user_id).toBe(ALICE);
  });

  it('hides other users rows', async () => {
    expect(await pgRemote(BOB).pull('workouts', null, 100)).toEqual([]);
    expect(await pgRemote(ALICE).pull('workouts', null, 100)).toHaveLength(1);
  });

  it('rejects overwriting another user row by reusing its id', async () => {
    await expect(
      pgRemote(BOB).push('workouts', [
        workoutRow(aliceWorkout, '2030-01-01T00:00:00.000Z', 'Hacked'),
      ]),
    ).rejects.toThrow(/row-level security/);
    const res = await as(ALICE, () =>
      pg.query<{ name: string }>('select name from workouts where id = $1', [aliceWorkout]),
    );
    expect(res.rows[0]!.name).toBe('Push A');
  });

  it('rejects writing rows for another user', async () => {
    await expect(
      as(BOB, () =>
        pg.query(
          `insert into workouts (id, user_id, name, status, started_at, created_at, updated_at)
           values (gen_random_uuid(), $1, 'x', 'active', now(), now(), now())`,
          [ALICE],
        ),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it('rejects attaching a set to another user workout', async () => {
    await expect(
      pgRemote(BOB).push('sets', [
        {
          id: 'b0000000-0000-4000-8000-000000000003',
          workout_exercise_id: aliceEntry,
          position: 0,
          weight_kg: 100,
          reps: 5,
          completed_at: null,
          created_at: '2026-10-11T09:00:00.000Z',
          updated_at: '2026-10-11T09:00:00.000Z',
          deleted_at: null,
        },
      ]),
    ).rejects.toThrow(/foreign key/);
  });

  it('does not allow hard deletes or anonymous writes', async () => {
    await expect(as(ALICE, () => pg.query('delete from workouts'))).rejects.toThrow(
      /permission denied/,
    );
    await expect(
      pgRemote('').push('workouts', [workoutRow('c0000000-0000-4000-8000-000000000001')]),
    ).rejects.toThrow();
  });

  it('keeps built-in exercises read-only and custom exercises private', async () => {
    await expect(
      as(ALICE, () => pg.query(`update exercises set name = 'x' where id = $1`, [bench.id])),
    ).resolves.toMatchObject({ affectedRows: 0 });
    const custom = {
      id: 'a0000000-0000-4000-8000-0000000000c1',
      name: 'Landmine Press',
      equipment: 'Barbell',
      muscle_group: 'Shoulders',
      is_custom: true,
      created_at: '2026-10-11T09:00:00.000Z',
      updated_at: '2026-10-11T09:00:00.000Z',
      deleted_at: null,
    };
    await pgRemote(ALICE).push('exercises', [custom]);
    expect((await pgRemote(ALICE).pull('exercises', null, 100)).map((r) => r.name)).toEqual([
      'Landmine Press',
    ]);
    expect(await pgRemote(BOB).pull('exercises', null, 100)).toEqual([]);
    await expect(
      pgRemote(ALICE).push('exercises', [
        { ...custom, id: 'a0000000-0000-4000-8000-0000000000c2', is_custom: false },
      ]),
    ).rejects.toThrow();
  });
});

describe('last-write-wins', () => {
  const id = 'a0000000-0000-4000-8000-0000000000d1';

  it('ignores an older version and applies a newer one', async () => {
    const alice = pgRemote(ALICE);
    await alice.push('workouts', [workoutRow(id, '2026-10-11T10:00:00.000Z', 'v2')]);
    const [first] = await alice
      .pull('workouts', { since: '2026-01-01T00:00:00.000Z' }, 100)
      .then((r) => r.filter((x) => x.id === id));

    await alice.push('workouts', [workoutRow(id, '2026-10-11T09:59:00.000Z', 'stale')]);
    let rows = (await alice.pull('workouts', null, 100)).filter((x) => x.id === id);
    expect(rows[0]!.name).toBe('v2');
    expect(rows[0]!.server_updated_at).toBe(first!.server_updated_at);

    await alice.push('workouts', [workoutRow(id, '2026-10-11T10:01:00.000Z', 'v3')]);
    rows = (await alice.pull('workouts', null, 100)).filter((x) => x.id === id);
    expect(rows[0]!.name).toBe('v3');
    expect(rows[0]!.server_updated_at > first!.server_updated_at).toBe(true);
    expect(iso(rows[0]!.created_at as string)).toBe('2026-10-11T09:00:00.000Z');
  });
});

describe('end-to-end sync through the real schema', () => {
  let t: number;
  let phoneA: Database;
  let phoneB: Database;

  beforeEach(async () => {
    t = Date.parse('2026-10-12T17:00:00.000Z');
    setClock(() => (t += 1000));
    phoneA = await openTestDatabase();
    phoneB = await openTestDatabase();
  });

  afterEach(async () => {
    resetClock();
    await phoneA.close();
    await phoneB.close();
  });

  it('a workout logged offline on one phone appears on a second phone, without duplicates', async () => {
    const id = await startWorkout(phoneA, { name: 'Legs' });
    await addExercises(phoneA, id, [bench.id]);
    const d = await getWorkoutDetail(phoneA, id);
    for (const s of d!.exercises[0]!.sets)
      await completeSet(phoneA, s.id, { weightKg: 82.5, reps: 6 });
    await finishWorkout(phoneA, id);

    const remote = pgRemote(ALICE);
    await syncOnce(phoneA, remote);
    await syncOnce(phoneA, remote); // a repeat sync is a no-op
    expect(await pendingCount(phoneA)).toBe(0);

    const count = await as(ALICE, () =>
      pg.query<{ n: number }>(
        `select count(*)::int as n from sets s join workout_exercises we on we.id = s.workout_exercise_id
         where we.workout_id = $1`,
        [id],
      ),
    );
    expect(count.rows[0]!.n).toBe(3);

    await syncOnce(phoneB, remote);
    expect(await getWorkoutDetail(phoneB, id)).toEqual(await getWorkoutDetail(phoneA, id));

    // An edit on the second phone comes back to the first.
    const [set] = (await getWorkoutDetail(phoneB, id))!.exercises[0]!.sets;
    await updateSet(phoneB, set!.id, { reps: 7 });
    await syncOnce(phoneB, remote);
    await syncOnce(phoneA, remote);
    expect((await getWorkoutDetail(phoneA, id))!.exercises[0]!.sets[0]!.reps).toBe(7);

    // Bob, on his own phone, never receives Alice's data.
    const bobPhone = await openTestDatabase();
    await syncOnce(bobPhone, pgRemote(BOB));
    expect(await getWorkoutDetail(bobPhone, id)).toBeNull();
    await bobPhone.close();
  });
});
