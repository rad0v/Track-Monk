/**
 * @jest-environment node
 *
 * Phase 10: sync interrupted at awkward moments. Sets logged on the phone must never be
 * lost or duplicated, however the connection fails, and the phone and the server must
 * end up the same once a sync gets through.
 */
import { CATALOG } from '@/db/catalog';
import type { Database, SqlValue } from '@/db/database';
import { pendingCount } from '@/db/outbox';
import { openTestDatabase } from '@/db/testing/nodeDb';
import { resetClock, setClock } from '@/db/time';
import {
  addExercises,
  addSet,
  completeSet,
  finishWorkout,
  getWorkoutDetail,
  startWorkout,
  updateSet,
} from '@/db/workouts';
import type { SyncTable } from '@/db/outbox';

import {
  pull,
  PULL_PAGE,
  PUSH_BATCH,
  SyncError,
  syncOnce,
  type PullCursor,
  type SyncRemote,
} from '../engine';
import { FakeRemote } from '../testing/fakeRemote';

const bench = CATALOG.find((e) => e.name === 'Bench Press')!;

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

/** Wraps the server and fails the calls the test picks, counting calls per kind and table. */
class FlakyRemote implements SyncRemote {
  private calls = new Map<string, number>();
  constructor(
    private inner: SyncRemote,
    private shouldFail: (kind: 'push' | 'pull', table: SyncTable, nth: number) => boolean,
  ) {}

  private hit(kind: 'push' | 'pull', table: SyncTable) {
    const key = `${kind}:${table}`;
    const nth = (this.calls.get(key) ?? 0) + 1;
    this.calls.set(key, nth);
    if (this.shouldFail(kind, table, nth)) throw new Error('Network request failed');
  }

  async push(table: SyncTable, rows: Record<string, SqlValue | boolean>[]) {
    this.hit('push', table);
    return this.inner.push(table, rows);
  }

  async pull(table: SyncTable, cursor: PullCursor, limit: number) {
    this.hit('pull', table);
    return this.inner.pull(table, cursor, limit);
  }
}

/** A small repeatable random generator, so a "random" failure pattern is the same every run. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

/** One finished workout with `n` logged sets, saved on the phone only. */
async function logSets(db: Database, n: number) {
  const id = await startWorkout(db, { name: 'Long day' });
  await addExercises(db, id, [bench.id]);
  const entry = (await getWorkoutDetail(db, id))!.exercises[0]!;
  for (let i = 0; i < n; i++) {
    const setId = entry.sets[i]?.id ?? (await addSet(db, entry.entry.id));
    await completeSet(db, setId, { weightKg: 60 + (i % 20), reps: 5 + (i % 8) });
  }
  await finishWorkout(db, id);
  return id;
}

const liveSetCount = async (db: Database) =>
  (await db.first<{ n: number }>('SELECT COUNT(*) AS n FROM sets WHERE deleted_at IS NULL'))!.n;

const pendingFor = async (db: Database, table: SyncTable) =>
  (await db.first<{ n: number }>('SELECT COUNT(*) AS n FROM outbox WHERE table_name = ?', [table]))!
    .n;

/** Every set as id → "kg × reps", for comparing a phone with the server. */
async function setsOf(db: Database) {
  const rows = await db.all<{ id: string; weight_kg: number; reps: number }>(
    'SELECT id, weight_kg, reps FROM sets WHERE deleted_at IS NULL ORDER BY id',
  );
  return rows.map((r) => `${r.id}:${r.weight_kg}x${r.reps}`);
}

const serverSets = (s: FakeRemote) =>
  [...s.tables.sets.values()]
    .filter((r) => !r.deleted_at)
    .map((r) => `${r.id}:${r.weight_kg}x${r.reps}`)
    .sort();

describe('push interrupted part-way', () => {
  const SETS = PUSH_BATCH * 2 + 50; // three batches of sets

  it('keeps the sets that were not sent, sends only those next time, and loses none', async () => {
    await logSets(phoneA, SETS);
    expect(await liveSetCount(phoneA)).toBe(SETS);

    // The connection drops on the second batch of sets.
    const flaky = new FlakyRemote(server, (kind, table, nth) => {
      return kind === 'push' && table === 'sets' && nth === 2;
    });
    const err: SyncError = await syncOnce(phoneA, flaky).catch((e) => e);
    expect(err).toBeInstanceOf(SyncError);
    expect(err.phase).toBe('push');
    expect(err.table).toBe('sets');

    // The first batch was accepted and cleared; the rest are still queued with the error.
    expect(
      server.count('sets') - [...server.tables.sets.values()].filter((s) => s.deleted_at).length,
    ).toBe(PUSH_BATCH);
    expect(await pendingFor(phoneA, 'sets')).toBe(SETS - PUSH_BATCH);
    expect(await liveSetCount(phoneA)).toBe(SETS); // nothing was lost on the phone
    // Parents went through first, so the sets already sent have their workout.
    expect(server.count('workouts')).toBe(1);

    // Next sync: only the remaining sets are sent, and everything matches.
    const callsBefore = server.pushCalls;
    await syncOnce(phoneA, server);
    expect(await pendingCount(phoneA)).toBe(0);
    expect(server.pushCalls - callsBefore).toBe(2); // the remaining sets, in two batches
    expect(serverSets(server)).toEqual(await setsOf(phoneA));
    expect(serverSets(server)).toHaveLength(SETS);
  });

  it('keeps an edit made between a failed sync and the next one', async () => {
    await logSets(phoneA, 12);
    const failing = new FlakyRemote(server, (kind, table) => kind === 'push' && table === 'sets');
    await expect(syncOnce(phoneA, failing)).rejects.toBeInstanceOf(SyncError);

    // The user keeps working while offline: change a set that is still waiting to be sent.
    const [first] = await phoneA.all<{ id: string }>(
      'SELECT id FROM sets WHERE deleted_at IS NULL ORDER BY position',
    );
    await updateSet(phoneA, first!.id, { weightKg: 100, reps: 3 });

    await syncOnce(phoneA, server);
    expect(await pendingCount(phoneA)).toBe(0);
    expect(server.tables.sets.get(first!.id)).toMatchObject({ weight_kg: 100, reps: 3 });
    expect(serverSets(server)).toEqual(await setsOf(phoneA));
  });
});

describe('pull interrupted part-way', () => {
  const SETS = PULL_PAGE + 20;

  it('resumes where it stopped, with no gaps and no duplicates', async () => {
    await logSets(phoneA, SETS);
    await syncOnce(phoneA, server);
    expect(server.count('sets')).toBeGreaterThanOrEqual(SETS);

    // The second phone loses its connection while downloading the second page of sets.
    const flaky = new FlakyRemote(server, (kind, table, nth) => {
      return kind === 'pull' && table === 'sets' && nth === 2;
    });
    const err: SyncError = await pull(phoneB, flaky).catch((e) => e);
    expect(err).toBeInstanceOf(SyncError);
    expect(err.phase).toBe('pull');
    expect(await liveSetCount(phoneB)).toBe(PULL_PAGE); // the first page was kept

    await pull(phoneB, server);
    expect(await liveSetCount(phoneB)).toBe(SETS);
    expect(await setsOf(phoneB)).toEqual(await setsOf(phoneA));
    // Nothing from the download was queued to upload again.
    expect(await pendingCount(phoneB)).toBe(0);
  });
});

describe('an unreliable connection', () => {
  it('still gets everything across, once, after enough attempts', async () => {
    await logSets(phoneA, 130);
    await logSets(phoneA, 75);
    const expected = await setsOf(phoneA);

    // One request in six fails at random (repeatably), as on a patchy mobile connection.
    const random = seeded(7);
    const flaky = new FlakyRemote(server, () => random() < 1 / 6);
    let failures = 0;
    let done = false;
    for (let attempt = 0; attempt < 200 && !done; attempt++) {
      try {
        await syncOnce(phoneA, flaky);
        done = true;
      } catch (e) {
        expect(e).toBeInstanceOf(SyncError);
        failures++;
        // Whatever failed, the phone still holds every logged set.
        expect(await setsOf(phoneA)).toEqual(expected);
      }
    }
    expect(done).toBe(true);
    expect(failures).toBeGreaterThan(0); // the test did exercise failures
    expect(await pendingCount(phoneA)).toBe(0);
    expect(serverSets(server)).toEqual(expected);
    expect(server.count('workouts')).toBe(2);
  });

  it('keeps two phones in agreement through failures on both', async () => {
    await logSets(phoneA, 40);
    const randomA = seeded(11);
    const flakyA = new FlakyRemote(server, () => randomA() < 0.25);
    for (let i = 0; i < 40; i++) await syncOnce(phoneA, flakyA).catch(() => undefined);
    await syncOnce(phoneA, server);

    const randomB = seeded(23);
    const flakyB = new FlakyRemote(server, () => randomB() < 0.4);
    for (let i = 0; i < 40; i++) await syncOnce(phoneB, flakyB).catch(() => undefined);
    await syncOnce(phoneB, server);

    expect(await setsOf(phoneB)).toEqual(await setsOf(phoneA));
    expect(await setsOf(phoneB)).toHaveLength(40);
  });
});
