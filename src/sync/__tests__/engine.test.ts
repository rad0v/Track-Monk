/**
 * @jest-environment node
 */
import { CATALOG } from '@/db/catalog';
import type { Database } from '@/db/database';
import { createCustomExercise, listExercises } from '@/db/exercises';
import { pendingCount } from '@/db/outbox';
import { openTestDatabase } from '@/db/testing/nodeDb';
import { resetClock, setClock } from '@/db/time';
import {
  addExercises,
  addSet,
  completeSet,
  deleteWorkout,
  finishWorkout,
  getActiveWorkout,
  getWorkoutDetail,
  listCompletedWorkouts,
  startWorkout,
  updateSet,
} from '@/db/workouts';

import { pull, PULL_PAGE, push, SyncError, syncOnce } from '../engine';
import { FakeRemote } from '../testing/fakeRemote';

const bench = CATALOG.find((e) => e.name === 'Bench Press')!;
const fly = CATALOG.find((e) => e.name === 'Cable Fly')!;

let t: number;
let phoneA: Database;
let phoneB: Database;
let server: FakeRemote;

beforeEach(async () => {
  t = Date.parse('2026-10-11T17:00:00.000Z');
  setClock(() => (t += 1000));
  phoneA = await openTestDatabase();
  phoneB = await openTestDatabase();
  server = new FakeRemote();
});

afterEach(async () => {
  resetClock();
  await phoneA.close();
  await phoneB.close();
});

/** Logs and saves a workout offline on `db`. Returns its id. */
async function logOffline(
  db: Database,
  sets: [number, number][] = [
    [80, 8],
    [80, 8],
    [80, 7],
  ],
) {
  const id = await startWorkout(db, { name: 'Push A' });
  await addExercises(db, id, [bench.id, fly.id]);
  const d = await getWorkoutDetail(db, id);
  const benchEntry = d!.exercises[0]!;
  for (const [i, [kg, reps]] of sets.entries()) {
    const setId = benchEntry.sets[i]?.id ?? (await addSet(db, benchEntry.entry.id));
    await completeSet(db, setId, { weightKg: kg, reps });
  }
  await finishWorkout(db, id);
  return id;
}

async function liveSets(db: Database) {
  return db.all<{ id: string; weight_kg: number; reps: number }>(
    'SELECT id, weight_kg, reps FROM sets WHERE deleted_at IS NULL ORDER BY position',
  );
}

describe('push', () => {
  it('sends everything logged offline once online, then clears the outbox', async () => {
    server.offline = true;
    const id = await logOffline(phoneA);
    const pending = await pendingCount(phoneA);
    expect(pending).toBeGreaterThan(0);

    await expect(syncOnce(phoneA, server)).rejects.toBeInstanceOf(SyncError);
    expect(await pendingCount(phoneA)).toBe(pending); // nothing lost while offline

    server.offline = false;
    await syncOnce(phoneA, server);
    expect(await pendingCount(phoneA)).toBe(0);
    expect(server.tables.workouts.get(id)).toMatchObject({ name: 'Push A', status: 'completed' });
    // Unlogged planned sets were tombstoned on finish and synced as tombstones.
    const liveServerSets = [...server.tables.sets.values()].filter((s) => !s.deleted_at);
    expect(liveServerSets).toHaveLength(3);
  });

  it('pushes parents before children', async () => {
    await logOffline(phoneA);
    await syncOnce(phoneA, server); // the fake rejects children whose parent is missing
    expect(await pendingCount(phoneA)).toBe(0);
  });

  it('keeps failed records on the device with the error, and retries later', async () => {
    await logOffline(phoneA);
    server.failPush = (table) => (table === 'sets' ? new Error('permission denied') : null);
    const err: SyncError = await syncOnce(phoneA, server).catch((e) => e);
    expect(err).toBeInstanceOf(SyncError);
    expect(err.table).toBe('sets');
    expect(err.message).toMatch(/Couldn't send \d+ sets\. permission denied\./);
    // Parents went through; the sets are still queued with the error attached.
    const left = await phoneA.all<{ table_name: string; attempts: number; last_error: string }>(
      'SELECT table_name, attempts, last_error FROM outbox',
    );
    expect(left.length).toBeGreaterThan(0);
    expect(
      left.every(
        (e) => e.table_name === 'sets' && e.attempts === 1 && e.last_error === 'permission denied',
      ),
    ).toBe(true);

    server.failPush = () => null;
    await syncOnce(phoneA, server);
    expect(await pendingCount(phoneA)).toBe(0);
  });

  it('does not duplicate rows when a sync is interrupted after the server accepted them', async () => {
    await logOffline(phoneA);
    server.dropReply = (table) => table === 'sets';
    await expect(syncOnce(phoneA, server)).rejects.toBeInstanceOf(SyncError);
    const counts = {
      w: server.count('workouts'),
      we: server.count('workout_exercises'),
      s: server.count('sets'),
    };

    server.dropReply = () => false;
    await syncOnce(phoneA, server);
    expect(await pendingCount(phoneA)).toBe(0);
    expect({
      w: server.count('workouts'),
      we: server.count('workout_exercises'),
      s: server.count('sets'),
    }).toEqual(counts);
  });

  it('keeps an edit made while a push is in flight', async () => {
    const id = await logOffline(phoneA);
    const [first] = await liveSets(phoneA);
    // Edit the set while the server is processing the push.
    server.failPush = (table) => {
      if (table === 'workouts') void updateSet(phoneA, first!.id, { reps: 12 });
      return null;
    };
    await push(phoneA, server);
    server.failPush = () => null;
    expect(await pendingCount(phoneA)).toBe(1); // the edit is still queued
    await syncOnce(phoneA, server);
    expect(server.tables.sets.get(first!.id)).toMatchObject({ reps: 12 });
    expect(await pendingCount(phoneA)).toBe(0);
    expect(id).toBeTruthy();
  });

  it('syncs custom exercises but never the built-in catalog', async () => {
    const custom = await createCustomExercise(phoneA, {
      name: 'Landmine Press',
      equipment: 'Barbell',
      muscleGroup: 'Shoulders',
    });
    await syncOnce(phoneA, server);
    expect([...server.tables.exercises.keys()]).toEqual([custom]);
    await syncOnce(phoneB, server);
    expect((await listExercises(phoneB)).find((e) => e.id === custom)).toMatchObject({
      name: 'Landmine Press',
      is_custom: 1,
    });
  });
});

describe('second device', () => {
  it('sees workouts logged on the first device, with identical rows', async () => {
    const id = await logOffline(phoneA);
    await syncOnce(phoneA, server);
    await syncOnce(phoneB, server);

    const a = await getWorkoutDetail(phoneA, id);
    const b = await getWorkoutDetail(phoneB, id);
    expect(b).toEqual(a);
    expect(await listCompletedWorkouts(phoneB)).toHaveLength(1);
    expect(await pendingCount(phoneB)).toBe(0); // pulled rows are not re-queued
  });

  it('propagates edits and deletes both ways with last-write-wins', async () => {
    const id = await logOffline(phoneA);
    await syncOnce(phoneA, server);
    await syncOnce(phoneB, server);
    const [s] = await liveSets(phoneB);

    await updateSet(phoneA, s!.id, { reps: 5 }); // earlier edit
    await updateSet(phoneB, s!.id, { reps: 6 }); // later edit wins
    await syncOnce(phoneB, server);
    await syncOnce(phoneA, server); // A's older edit is rejected by the server, then A pulls B's
    await syncOnce(phoneB, server);
    expect((await liveSets(phoneA))[0]!.reps).toBe(6);
    expect((await liveSets(phoneB))[0]!.reps).toBe(6);
    expect(await pendingCount(phoneA)).toBe(0);

    await deleteWorkout(phoneB, id);
    await syncOnce(phoneB, server);
    await syncOnce(phoneA, server);
    expect(await getWorkoutDetail(phoneA, id)).toBeNull();
    expect(await listCompletedWorkouts(phoneA)).toHaveLength(0);
  });

  it('a newer local edit survives a pull of an older server version', async () => {
    await logOffline(phoneA);
    await syncOnce(phoneA, server);
    await syncOnce(phoneB, server);
    const [s] = await liveSets(phoneA);
    await updateSet(phoneA, s!.id, { reps: 11 }); // not yet pushed
    // Force a re-pull of everything (cursor reset), as after reinstalling the cursor.
    await phoneA.run("DELETE FROM kv WHERE key LIKE 'sync.cursor.%'");
    await pull(phoneA, server);
    expect((await liveSets(phoneA))[0]!.reps).toBe(11);
    expect(await pendingCount(phoneA)).toBe(1);
  });

  it("does not take over the second phone's Workout tab with a session still in progress", async () => {
    const id = await startWorkout(phoneA, { name: 'In progress' });
    await addExercises(phoneA, id, [bench.id]);
    await syncOnce(phoneA, server);
    await syncOnce(phoneB, server);
    expect(await getActiveWorkout(phoneB)).toBeNull();
    // Phone B can start its own session meanwhile.
    await expect(startWorkout(phoneB)).resolves.toBeTruthy();
    // Once phone A finishes, the workout shows up in phone B's history.
    const d = await getWorkoutDetail(phoneA, id);
    await completeSet(phoneA, d!.exercises[0]!.sets[0]!.id, { weightKg: 60, reps: 5 });
    await finishWorkout(phoneA, id);
    await syncOnce(phoneA, server);
    await syncOnce(phoneB, server);
    expect((await listCompletedWorkouts(phoneB)).map((w) => w.id)).toContain(id);
  });

  it('pages through large pulls without missing or duplicating rows', async () => {
    const id = await startWorkout(phoneA, { name: 'Volume day' });
    const [weId] = await addExercises(phoneA, id, [bench.id]);
    for (let i = 0; i < PULL_PAGE + 40; i++) await addSet(phoneA, weId!);
    await syncOnce(phoneA, server);
    await syncOnce(phoneB, server);
    const n = await phoneB.first<{ n: number }>('SELECT COUNT(*) AS n FROM sets');
    expect(n!.n).toBe(PULL_PAGE + 43);
    // A second sync pulls only the overlap window and changes nothing.
    await syncOnce(phoneB, server);
    const again = await phoneB.first<{ n: number }>('SELECT COUNT(*) AS n FROM sets');
    expect(again!.n).toBe(PULL_PAGE + 43);
  });
});
