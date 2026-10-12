/**
 * Test helper: the real Supabase migrations running on PGlite (Postgres in WASM),
 * with a small stand-in for Supabase's auth schema and API roles. Requests run as
 * the `authenticated` role with the JWT claims PostgREST would set for a Clerk
 * session token (`sub` is the Clerk user ID).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { PGlite } from '@electric-sql/pglite';

import type { SqlValue } from '@/db/database';
import type { SyncTable } from '@/db/outbox';

import type { PullCursor, RemoteRow, SyncRemote } from '../engine';

const MIGRATIONS = join(__dirname, '..', '..', '..', 'supabase', 'migrations');

/** Under Jest's CommonJS transform PGlite can't locate its assets, so pass them in. */
async function createPGlite() {
  const dist = join(require.resolve('@electric-sql/pglite'), '..');
  const [pgliteWasmModule, initdbWasmModule] = await Promise.all([
    WebAssembly.compile(readFileSync(join(dist, 'pglite.wasm'))),
    WebAssembly.compile(readFileSync(join(dist, 'initdb.wasm'))),
  ]);
  // jest-expo defines a global `window`, which makes PGlite's loader assume a
  // browser. Hide it while the database boots.
  const g = globalThis as { window?: unknown };
  const savedWindow = g.window;
  delete g.window;
  try {
    const db = new PGlite({
      pgliteWasmModule,
      initdbWasmModule,
      fsBundle: new Blob([readFileSync(join(dist, 'pglite.data'))]),
    });
    await db.waitReady;
    return db;
  } finally {
    g.window = savedWindow;
  }
}

export type ServerDb = {
  pg: PGlite;
  /** Runs `fn` as an API user, by Clerk user ID (`null` = the anon role). */
  as<T>(user: string | null, fn: () => Promise<T>): Promise<T>;
  /** A SyncRemote that issues the same statements PostgREST would for this user. */
  remote(user: string): SyncRemote;
  /** PostgREST-style upsert (on conflict (id) do update) for any table. */
  upsert(user: string, table: string, rows: Record<string, unknown>[]): Promise<void>;
  close(): Promise<void>;
};

export async function startServerDb(): Promise<ServerDb> {
  const pg = await createPGlite();
  // auth.users and auth.uid() exist because the earlier migrations reference them.
  await pg.exec(`
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    create function auth.jwt() returns jsonb language sql stable as $$
      select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
    $$;
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
    grant usage on schema public, auth to anon, authenticated, service_role;
    grant execute on function auth.uid(), auth.jwt() to anon, authenticated, service_role;
    -- Supabase grants table privileges to the API roles by default; RLS does the rest.
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  `);
  for (const file of readdirSync(MIGRATIONS).sort()) {
    await pg.exec(readFileSync(join(MIGRATIONS, file), 'utf8'));
  }

  async function as<T>(user: string | null, fn: () => Promise<T>): Promise<T> {
    await pg.exec(`set role ${user ? 'authenticated' : 'anon'}`);
    const claims = user ? { sub: user, role: 'authenticated' } : { role: 'anon' };
    await pg.query(`select set_config('request.jwt.claims', $1, false)`, [JSON.stringify(claims)]);
    try {
      return await fn();
    } finally {
      await pg.exec('reset role');
    }
  }

  async function upsert(user: string, table: string, rows: Record<string, unknown>[]) {
    if (rows.length === 0) return;
    const cols = Object.keys(rows[0]!);
    const values: unknown[] = [];
    const tuples = rows.map(
      (r) => `(${cols.map((c) => `$${values.push(r[c] ?? null)}`).join(', ')})`,
    );
    const updates = cols.filter((c) => c !== 'id').map((c) => `${c} = excluded.${c}`);
    await as(user, () =>
      pg.query(
        `insert into public.${table} (${cols.join(', ')}) values ${tuples.join(', ')}
         on conflict (id) do update set ${updates.join(', ')}`,
        values,
      ),
    );
  }

  function remote(user: string): SyncRemote {
    return {
      push: (table: SyncTable, rows: Record<string, SqlValue | boolean>[]) =>
        upsert(user, table, rows),
      async pull(table: SyncTable, cursor: PullCursor, limit: number) {
        const where: string[] = [];
        const params: unknown[] = [];
        if (table === 'exercises') where.push('is_custom');
        if (cursor && 'since' in cursor) {
          params.push(cursor.since);
          where.push(`server_updated_at >= $${params.length}`);
        } else if (cursor) {
          params.push(cursor.afterTs, cursor.afterId);
          where.push(`(server_updated_at, id) > ($1::timestamptz, $2::uuid)`);
        }
        params.push(limit);
        const res = await as(user, () =>
          pg.query<{ row: RemoteRow }>(
            `select to_jsonb(t) as row from public.${table} t
             ${where.length ? `where ${where.join(' and ')}` : ''}
             order by server_updated_at, id limit $${params.length}`,
            params,
          ),
        );
        return res.rows.map((r) => r.row);
      },
    };
  }

  return { pg, as, remote, upsert, close: () => pg.close() };
}
