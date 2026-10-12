/**
 * @jest-environment node
 *
 * Runs the real insights migration on PGlite: the atomic daily limit, and who can read
 * or write the saved insights.
 */
import { startServerDb, type ServerDb } from '@/sync/testing/serverDb';

const ALICE = 'user_2aliceTestUser0000000000';
const BOB = 'user_2bobTestUser000000000000';
const DAY = '2026-10-11';

let server: ServerDb;

beforeAll(async () => {
  server = await startServerDb();
}, 60_000);

afterAll(async () => {
  await server.close();
});

/** Runs as the Edge Function does: the service role. */
async function asService<T>(fn: () => Promise<T>): Promise<T> {
  await server.pg.exec('set role service_role');
  try {
    return await fn();
  } finally {
    await server.pg.exec('reset role');
  }
}

const consume = (user: string, day = DAY, limit = 2) =>
  asService(async () => {
    const r = await server.pg.query<{ v: number | null }>(
      'select public.insights_consume_regeneration($1, $2::date, $3) as v',
      [user, day, limit],
    );
    return r.rows[0]!.v;
  });

const refund = (user: string, day = DAY) =>
  asService(() =>
    server.pg.query('select public.insights_refund_regeneration($1, $2::date)', [user, day]),
  );

const savedRow = (user: string, key: string, extra = '') =>
  server.pg.query(
    `insert into public.insights (user_id, period_key, range, sessions, highlights, model${extra ? ', full_insights' : ''})
     values ($1, $2, '12W', 41, '[{"kind":"progress","text":"Bench is up."}]', 'test-model'${extra ? `, '${extra}'` : ''})`,
    [user, key],
  );

describe('daily regeneration limit', () => {
  it('counts down to zero, then refuses', async () => {
    expect(await consume(ALICE)).toBe(1); // 1 left
    expect(await consume(ALICE)).toBe(0); // 0 left
    expect(await consume(ALICE)).toBeNull(); // limit reached
    expect(await consume(ALICE)).toBeNull();
    const row = await server.pg.query<{ regenerations: number }>(
      'select regenerations from public.insight_usage where user_id = $1',
      [ALICE],
    );
    expect(row.rows[0]!.regenerations).toBe(2); // refusals are not counted
  });

  it('gives a try back on refund, and never below zero', async () => {
    await refund(ALICE);
    expect(await consume(ALICE)).toBe(0);
    await refund(BOB, '2030-01-01'); // nothing to refund
    const none = await server.pg.query('select * from public.insight_usage where day = $1::date', [
      '2030-01-01',
    ]);
    expect(none.rows).toHaveLength(0);
    await consume(BOB, '2030-02-01');
    await refund(BOB, '2030-02-01');
    await refund(BOB, '2030-02-01');
    const zero = await server.pg.query<{ regenerations: number }>(
      'select regenerations from public.insight_usage where day = $1::date',
      ['2030-02-01'],
    );
    expect(zero.rows[0]!.regenerations).toBe(0);
  });

  it('keeps days and users separate', async () => {
    expect(await consume(ALICE, '2026-10-12')).toBe(1); // a new day starts fresh
    expect(await consume(BOB)).toBe(1); // another user too
  });

  it('cannot be overshot by simultaneous requests', async () => {
    const results = await Promise.all(Array.from({ length: 6 }, () => consume(BOB, '2026-11-01')));
    expect(results.filter((r) => r !== null)).toHaveLength(2);
    expect(results.filter((r) => r === null)).toHaveLength(4);
  });
});

describe('saved insights and who can touch them', () => {
  beforeAll(async () => {
    await asService(async () => {
      await savedRow(ALICE, '2026-W41:12W');
      await savedRow(BOB, '2026-W41:12W');
    });
  });

  it('lets a user read only their own insights and usage', async () => {
    const mine = await server.as(ALICE, () =>
      server.pg.query<{ user_id: string }>('select user_id from public.insights'),
    );
    expect(mine.rows.map((r) => r.user_id)).toEqual([ALICE]);
    const usage = await server.as(BOB, () =>
      server.pg.query<{ user_id: string }>('select user_id from public.insight_usage'),
    );
    expect(usage.rows.every((r) => r.user_id === BOB)).toBe(true);
  });

  it('shows nothing to anonymous visitors', async () => {
    await expect(
      server.as(null, () => server.pg.query('select * from public.insights')),
    ).rejects.toThrow(/permission denied/);
  });

  it('does not let a user write, change or delete insights, or reset their own count', async () => {
    const write = (sql: string) => server.as(ALICE, () => server.pg.query(sql));
    await expect(write(`update public.insights set highlights = '[]'`)).rejects.toThrow(
      /permission denied/,
    );
    await expect(write(`delete from public.insights`)).rejects.toThrow(/permission denied/);
    await expect(
      write(
        `insert into public.insights (user_id, period_key, range, sessions, model) values ('${ALICE}', 'x', '4W', 1, 'm')`,
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(write(`update public.insight_usage set regenerations = 0`)).rejects.toThrow(
      /permission denied/,
    );
  });

  it('does not let a user call the limit functions directly', async () => {
    await expect(
      server.as(ALICE, () =>
        server.pg.query(`select public.insights_refund_regeneration('${ALICE}', current_date)`),
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      server.as(ALICE, () =>
        server.pg.query(
          `select public.insights_consume_regeneration('${ALICE}', current_date, 99)`,
        ),
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it('keeps one row per user, week and range and checks the stored shape', async () => {
    await expect(savedRow(ALICE, '2026-W41:12W')).rejects.toThrow(/duplicate key|unique/);
    await expect(
      server.pg.query(
        `insert into public.insights (user_id, period_key, range, sessions, highlights, model)
         values ($1, 'k1', '12W', 1, '{"not":"an array"}', 'm')`,
        [ALICE],
      ),
    ).rejects.toThrow(/check constraint/);
    await expect(
      server.pg.query(
        `insert into public.insights (user_id, period_key, range, sessions, model) values ($1, 'k2', '1Y', 1, 'm')`,
        [ALICE],
      ),
    ).rejects.toThrow(/check constraint/);
  });
});

describe('who is calling', () => {
  // The insights function asks the database for the caller's Clerk user ID, so the
  // token is checked by Supabase's third-party auth, not by the function.
  const whoAmI = (user: string | null) =>
    server.as(user, () =>
      server.pg.query<{ id: string | null }>('select public.requesting_user_id() as id'),
    );

  it('returns the Clerk user ID of a signed-in caller', async () => {
    expect((await whoAmI(ALICE)).rows[0]!.id).toBe(ALICE);
  });

  it('is not available to anonymous callers', async () => {
    await expect(whoAmI(null)).rejects.toThrow(/permission denied/);
  });
});
