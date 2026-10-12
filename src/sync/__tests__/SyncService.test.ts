/**
 * @jest-environment node
 */
import { CATALOG } from '@/db/catalog';
import { observe } from '@/data/observe';
import { openTestDatabase } from '@/db/testing/nodeDb';
import { addExercises, startWorkout } from '@/db/workouts';

import { syncOnce } from '../engine';
import { isInitialLoad, SyncService, type SyncState } from '../SyncService';
import { FakeRemote } from '../testing/fakeRemote';

const bench = CATALOG.find((e) => e.name === 'Bench Press')!;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const services: SyncService[] = [];

/** Polls instead of sleeping a fixed time, so a busy machine can't make a test flaky. */
async function until(condition: () => boolean, timeoutMs = 4000) {
  const start = Date.now();
  while (!condition()) {
    if (Date.now() - start > timeoutMs) throw new Error('Timed out waiting for condition');
    await wait(10);
  }
}

afterEach(async () => {
  for (const s of services.splice(0)) {
    s.dispose();
    await s.idle();
  }
});

async function setup(opts: { autosync?: boolean; readOnly?: boolean; server?: FakeRemote } = {}) {
  const raw = await openTestDatabase();
  const { db, subscribe } = observe(raw);
  const server = opts.server ?? new FakeRemote();
  const results: string[] = [];
  const service = new SyncService(db, server, {
    debounceMs: 5,
    backoffMs: [300],
    readOnly: opts.readOnly,
    onSuccess: (manual) => results.push(manual ? 'manual-ok' : 'auto-ok'),
    onFailure: (manual) => results.push(manual ? 'manual-fail' : 'auto-fail'),
  });
  services.push(service);
  subscribe(() => void service.onLocalChange());
  await service.init();
  if (opts.autosync === false) await service.setAutosync(false);
  return { db, server, service, results, raw };
}

describe('SyncService', () => {
  it('in read-only mode (the demo account) downloads but never uploads', async () => {
    // The seeded data is already on the server, put there by another phone.
    const server = new FakeRemote();
    const seeder = await openTestDatabase();
    const seeded = await startWorkout(seeder, { name: 'Seeded' });
    await addExercises(seeder, seeded, [bench.id]);
    await syncOnce(seeder, server);
    const pushesToSeed = server.pushCalls;
    await seeder.close();

    const { db, service } = await setup({ readOnly: true, autosync: false, server });
    expect(service.getState().readOnly).toBe(true);
    await service.sync('manual');
    expect(service.getState().error).toBeNull();
    // It downloaded the seeded workout...
    expect(await db.first("SELECT id FROM workouts WHERE name = 'Seeded'")).not.toBeNull();

    // ...and whatever is tried out locally is never counted as waiting, never sent.
    await startWorkout(db, { name: 'My try-out' });
    expect(service.getState().pending).toBe(0);
    await service.sync('manual');
    expect(server.pushCalls).toBe(pushesToSeed);
    expect([...server.tables.workouts.values()].map((w) => w.name)).toEqual(['Seeded']);
  });

  it('counts unsynced records and autosyncs after a change', async () => {
    const { db, server, service } = await setup();
    const id = await startWorkout(db);
    await addExercises(db, id, [bench.id]);
    await wait(10);
    await service.idle();
    await wait(30);
    await service.idle();
    expect(service.getState().pending).toBe(0);
    expect(service.getState().lastSyncedAt).not.toBeNull();
    expect(server.count('sets')).toBe(3);
  });

  it('with autosync off, keeps records until Sync now', async () => {
    const { db, server, service, results } = await setup({ autosync: false });
    const id = await startWorkout(db);
    await addExercises(db, id, [bench.id]);
    await wait(40);
    expect(server.pushCalls).toBe(0);
    expect(service.getState().pending).toBe(5);
    await service.sync('manual');
    expect(service.getState().pending).toBe(0);
    expect(results).toEqual(['manual-ok']);
  });

  it('reports failures with what failed, keeps records, and backs off instead of looping', async () => {
    const { db, server, service } = await setup();
    server.failPush = (t) => (t === 'sets' ? new Error('permission denied') : null);
    const id = await startWorkout(db);
    await addExercises(db, id, [bench.id]);
    await until(() => service.getState().error !== null);
    await service.idle();
    const s = service.getState();
    expect(s.error?.title).toBe('Sync failed');
    expect(s.error?.message).toMatch(
      /Couldn't send 3 sets\. permission denied\. 3 records are still on this phone\./,
    );
    expect(s.pending).toBe(3);
    const callsAfterFailure = server.pushCalls;
    await wait(100); // well inside the 300ms backoff: no retry yet
    expect(server.pushCalls).toBe(callsAfterFailure);

    server.failPush = () => null;
    await until(() => service.getState().pending === 0); // the backoff elapses and the retry succeeds
    await service.idle();
    expect(service.getState().error).toBeNull();
    expect(service.getState().pending).toBe(0);
  });

  it('runs one sync at a time and schedules exactly one follow-up', async () => {
    const { db, server, service } = await setup({ autosync: false });
    const id = await startWorkout(db);
    await addExercises(db, id, [bench.id]);
    const a = service.sync('manual');
    const b = service.sync('manual');
    expect(a).toStrictEqual(b);
    await Promise.all([a, b]);
    expect(server.pushCalls).toBe(3); // one run: workouts, workout_exercises, sets
  });

  it('a manual sync while offline explains that records are safe', async () => {
    const { db, service, results } = await setup();
    service.setOnline(false);
    await startWorkout(db);
    await service.sync('manual');
    expect(service.getState().error?.message).toMatch(/offline/);
    expect(service.getState().pending).toBe(1);
    expect(results).toEqual(['manual-fail']);
  });
});

describe('isInitialLoad', () => {
  const state = (over: Partial<SyncState> = {}): SyncState => ({
    pending: 0,
    lastSyncedAt: null,
    running: false,
    autosync: true,
    online: true,
    error: null,
    readOnly: false,
    ...over,
  });

  it('is on while the first download is about to start or running', () => {
    expect(isInitialLoad(state())).toBe(true);
    expect(isInitialLoad(state({ running: true }))).toBe(true);
    expect(isInitialLoad(state({ readOnly: true }))).toBe(true); // the demo account
  });

  it('is off once a sync has finished, or has failed', () => {
    expect(isInitialLoad(state({ lastSyncedAt: '2026-10-11T10:00:00.000Z' }))).toBe(false);
    expect(isInitialLoad(state({ lastSyncedAt: '2026-10-11T10:00:00.000Z', running: true }))).toBe(
      false,
    );
    expect(isInitialLoad(state({ error: { title: 'Sync failed', message: 'x', at: 'now' } }))).toBe(
      false,
    );
  });

  it('is off when nothing is on its way: offline, or autosync off', () => {
    expect(isInitialLoad(state({ online: false }))).toBe(false);
    expect(isInitialLoad(state({ autosync: false }))).toBe(false);
    // ...unless a manual sync is running right now.
    expect(isInitialLoad(state({ autosync: false, running: true }))).toBe(true);
  });

  it('follows a real service: loading until the first sync completes', async () => {
    const { service, results } = await setup({ autosync: true });
    // The first sync starts straight away, then the flag turns off.
    await until(() => results.includes('auto-ok'));
    expect(isInitialLoad(service.getState())).toBe(false);
  });
});
