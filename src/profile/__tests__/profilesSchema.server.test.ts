/**
 * @jest-environment node
 *
 * Runs the real profiles migration on PGlite: who can read or change a profile, and the
 * limits on bodyweight and height.
 */
import { startServerDb, type ServerDb } from '@/sync/testing/serverDb';

const ALICE = 'user_2aliceTestUser0000000000';
const BOB = 'user_2bobTestUser000000000000';

let server: ServerDb;

beforeAll(async () => {
  server = await startServerDb();
}, 60_000);

afterAll(async () => {
  await server.close();
});

const asUser = <T>(user: string | null, sql: string, params: unknown[] = []) =>
  server.as(user, () => server.pg.query<T>(sql, params));

describe('profiles', () => {
  it('fills user_id from the session and stamps updated_at', async () => {
    await asUser(
      ALICE,
      'insert into public.profiles (bodyweight_kg, height_cm) values ($1, $2)',
      [82.5, 178],
    );
    const res = await asUser<{ user_id: string; bodyweight_kg: number; height_cm: number }>(
      ALICE,
      'select user_id, bodyweight_kg, height_cm from public.profiles',
    );
    expect(res.rows).toEqual([{ user_id: ALICE, bodyweight_kg: 82.5, height_cm: 178 }]);
  });

  it('is saved with an upsert, the way the app does it', async () => {
    const upsert = (kg: number | null, cm: number | null) =>
      asUser(
        ALICE,
        `insert into public.profiles (bodyweight_kg, height_cm) values ($1, $2)
         on conflict (user_id) do update
         set bodyweight_kg = excluded.bodyweight_kg, height_cm = excluded.height_cm`,
        [kg, cm],
      );
    await upsert(80, null);
    const res = await asUser<{ bodyweight_kg: number; height_cm: number | null }>(
      ALICE,
      'select bodyweight_kg, height_cm from public.profiles',
    );
    expect(res.rows).toEqual([{ bodyweight_kg: 80, height_cm: null }]);
  });

  it('lets a user see only their own profile', async () => {
    await asUser(BOB, 'insert into public.profiles (bodyweight_kg) values (95)');
    const mine = await asUser<{ user_id: string }>(BOB, 'select user_id from public.profiles');
    expect(mine.rows.map((r) => r.user_id)).toEqual([BOB]);
  });

  it('rejects writing a profile for another user', async () => {
    await expect(
      asUser(BOB, 'insert into public.profiles (user_id, bodyweight_kg) values ($1, 60)', [
        'user_2carolTestUser00000000000',
      ]),
    ).rejects.toThrow(/row-level security/);
  });

  it('cannot change another user profile, or move its own to another user', async () => {
    const changed = await asUser(
      BOB,
      `update public.profiles set bodyweight_kg = 1 where user_id = $1`,
      [ALICE],
    );
    expect(changed.affectedRows).toBe(0);
    await asUser(BOB, 'update public.profiles set user_id = $1', [ALICE]).catch(() => undefined);
    const alice = await asUser<{ bodyweight_kg: number }>(
      ALICE,
      'select bodyweight_kg from public.profiles',
    );
    expect(alice.rows).toEqual([{ bodyweight_kg: 80 }]);
  });

  it('does not allow deleting a profile', async () => {
    await expect(asUser(ALICE, 'delete from public.profiles')).rejects.toThrow(/permission denied/);
  });

  it('shows nothing to anonymous visitors', async () => {
    await expect(asUser(null, 'select * from public.profiles')).rejects.toThrow(
      /permission denied/,
    );
  });

  it('starts on kg and remembers lb', async () => {
    const start = await asUser<{ units: string }>(BOB, 'select units from public.profiles');
    expect(start.rows).toEqual([{ units: 'kg' }]);

    // Saving only the unit, as the app does, leaves bodyweight and height alone.
    await asUser(
      BOB,
      `insert into public.profiles (units) values ('lb')
       on conflict (user_id) do update set units = excluded.units`,
    );
    const now = await asUser<{ units: string; bodyweight_kg: number }>(
      BOB,
      'select units, bodyweight_kg from public.profiles',
    );
    expect(now.rows).toEqual([{ units: 'lb', bodyweight_kg: 95 }]);
  });

  it('only accepts kg or lb as the unit', async () => {
    await expect(asUser(ALICE, `update public.profiles set units = 'stone'`)).rejects.toThrow(
      /check constraint/,
    );
  });

  it('keeps bodyweight and height in a sensible range', async () => {
    for (const [col, bad] of [
      ['bodyweight_kg', 0],
      ['bodyweight_kg', 1000],
      ['height_cm', -5],
      ['height_cm', 300],
    ] as const) {
      await expect(asUser(ALICE, `update public.profiles set ${col} = $1`, [bad])).rejects.toThrow(
        /check constraint/,
      );
    }
  });
});
