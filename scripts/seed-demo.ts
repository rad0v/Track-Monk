/**
 * Seeds (or resets) the demo account with 12 weeks of realistic training history.
 *
 *   npm run seed:demo              write to Supabase
 *   npm run seed:demo -- --dry-run print what would be written, change nothing
 *
 * Re-runnable: rows have stable ids, so a second run updates them in place (dates
 * move forward to the current week). Anything else in the demo account, such as
 * workouts people logged while exploring, is marked deleted, which resets it to the
 * seeded state.
 *
 * The demo user lives in Clerk. The script finds it by email (or creates it, with the
 * email already verified), keeps its name and password in line with .env.local, then
 * opens a short-lived Clerk session for it and writes through row-level security
 * exactly like the app does. No Supabase secret key is needed.
 *
 * Prerequisites: .env.local has EXPO_PUBLIC_SUPABASE_URL,
 * EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY, EXPO_PUBLIC_DEMO_EMAIL,
 * EXPO_PUBLIC_DEMO_PASSWORD and CLERK_SECRET_KEY (`clerk env pull` writes it), and
 * Supabase accepts Clerk tokens (README "Clerk").
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { generateDemoData, summarize } from '../src/demo/generate.ts';

const DEMO_FIRST_NAME = 'Arjun';
const DEMO_LAST_NAME = 'Kapoor';
const DEMO_BODYWEIGHT_KG = 82;
const DEMO_HEIGHT_CM = 178;
const CLERK_API = 'https://api.clerk.com/v1';
const TABLES = ['workouts', 'workout_exercises', 'sets'] as const;
type Table = (typeof TABLES)[number];
const BATCH = 200;

function loadEnv(): Record<string, string> {
  const env: Record<string, string> = {};
  for (const file of ['.env', '.env.local']) {
    try {
      for (const line of readFileSync(join(process.cwd(), file), 'utf8').split(/\r?\n/)) {
        const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
        if (m) env[m[1]!] = m[2]!.replace(/^["']|["']$/g, '');
      }
    } catch {
      // File is optional.
    }
  }
  return { ...env, ...(process.env as Record<string, string>) };
}

function fail(message: string): never {
  console.error(`\n✖ ${message}\n`);
  process.exit(1);
}

const chunks = <T>(items: readonly T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, i) =>
    items.slice(i * size, (i + 1) * size),
  );

/** Clerk Backend API call with the instance's secret key (server-side only). */
async function clerk<T>(
  secretKey: string,
  method: string,
  path: string,
  body?: object,
): Promise<T> {
  const res = await fetch(`${CLERK_API}${path}`, {
    method,
    headers: { authorization: `Bearer ${secretKey}`, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = (await res.json().catch(() => null)) as
    (T & { errors?: { long_message?: string; message?: string }[] }) | null;
  if (!res.ok) {
    const e = json?.errors?.[0];
    throw new Error(`Clerk ${method} ${path}: ${e?.long_message ?? e?.message ?? res.status}`);
  }
  return json as T;
}

/** Finds the demo user in Clerk, or creates it; returns its Clerk user ID. */
async function demoUser(secretKey: string, email: string, password: string): Promise<string> {
  const profile = {
    first_name: DEMO_FIRST_NAME,
    last_name: DEMO_LAST_NAME,
    password,
    // The demo password is shared in the app build, so Clerk's breach and length
    // checks would only get in the way here.
    skip_password_checks: true,
  };
  const found = await clerk<{ id: string }[]>(
    secretKey,
    'GET',
    `/users?email_address=${encodeURIComponent(email)}`,
  );
  if (found[0]) {
    await clerk(secretKey, 'PATCH', `/users/${found[0].id}`, profile);
    return found[0].id;
  }
  // Created through the Backend API, the email address counts as verified.
  const created = await clerk<{ id: string }>(secretKey, 'POST', '/users', {
    email_address: [email],
    ...profile,
  });
  console.log(`  ✓ Created the demo user in Clerk (${created.id})`);
  return created.id;
}

/**
 * A Clerk session for the demo user. Its session tokens live for a minute, so the
 * Supabase client asks for a fresh one when the last is older than 30 seconds.
 */
async function demoSession(secretKey: string, userId: string) {
  const session = await clerk<{ id: string }>(secretKey, 'POST', '/sessions', { user_id: userId });
  let token: { jwt: string; at: number } | null = null;
  return {
    async getToken() {
      if (!token || Date.now() - token.at > 30_000) {
        const { jwt } = await clerk<{ jwt: string }>(
          secretKey,
          'POST',
          `/sessions/${session.id}/tokens`,
        );
        token = { jwt, at: Date.now() };
      }
      return token.jwt;
    },
    revoke: () => clerk(secretKey, 'POST', `/sessions/${session.id}/revoke`),
  };
}

async function liveIds(client: SupabaseClient, table: Table): Promise<string[]> {
  const ids: string[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await client
      .from(table)
      .select('id')
      .is('deleted_at', null)
      .order('id')
      .range(from, from + 999);
    if (error) throw new Error(`Couldn't read ${table}: ${error.message}`);
    ids.push(...data.map((r) => r.id as string));
    if (data.length < 1000) return ids;
  }
}

async function main() {
  const { values } = parseArgs({
    options: { 'dry-run': { type: 'boolean' }, today: { type: 'string' } },
  });
  const today = values.today ? new Date(values.today) : new Date();
  if (Number.isNaN(today.getTime())) fail(`Invalid --today value "${values.today}"`);

  const stamp = new Date().toISOString();
  const data = generateDemoData({ today, stamp });
  const s = summarize(data);
  console.log(
    `Generated ${s.workouts} workouts, ${s.workoutExercises} exercise entries and ${s.sets} sets` +
      ` (${s.first?.slice(0, 10)} to ${s.last?.slice(0, 10)}).`,
  );
  if (values['dry-run']) {
    console.log('Dry run: nothing was written.');
    return;
  }

  const env = loadEnv();
  const url = env.EXPO_PUBLIC_SUPABASE_URL;
  const key = env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const email = env.EXPO_PUBLIC_DEMO_EMAIL;
  const password = env.EXPO_PUBLIC_DEMO_PASSWORD;
  const clerkSecret = env.CLERK_SECRET_KEY;
  if (!url || !key)
    fail(
      'EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY must be set in .env.local.',
    );
  if (!email || !password)
    fail('EXPO_PUBLIC_DEMO_EMAIL and EXPO_PUBLIC_DEMO_PASSWORD must be set in .env.local.');
  if (!clerkSecret) fail('CLERK_SECRET_KEY must be set in .env.local (run `clerk env pull`).');

  const userId = await demoUser(clerkSecret, email, password);
  const session = await demoSession(clerkSecret, userId);
  try {
    await seed(createClient(url, key, { accessToken: session.getToken }), data, stamp);
  } finally {
    await session.revoke().catch(() => undefined);
  }
  console.log(
    `\n✔ Demo account ${email} is seeded. Open the app and tap "Explore the demo account".`,
  );
}

async function seed(
  client: SupabaseClient,
  data: ReturnType<typeof generateDemoData>,
  stamp: string,
) {
  // Parents first, so foreign keys are satisfied.
  for (const table of TABLES) {
    const rows: { id: string }[] = data[table];
    for (const batch of chunks(rows, BATCH)) {
      const { error } = await client
        .from(table)
        .upsert(batch, { onConflict: 'id', defaultToNull: false });
      if (error) throw new Error(`Couldn't write ${table}: ${error.message}`);
    }
    console.log(`  ✓ ${table}: ${data[table].length} written`);
  }

  // Profile details shown on the Profile screen (read-only for the demo account).
  const profile = await client
    .from('profiles')
    .upsert(
      { bodyweight_kg: DEMO_BODYWEIGHT_KG, height_cm: DEMO_HEIGHT_CM },
      { onConflict: 'user_id', defaultToNull: false },
    );
  if (profile.error) throw new Error(`Couldn't write the profile: ${profile.error.message}`);
  console.log(`  ✓ profile: ${DEMO_BODYWEIGHT_KG} kg, ${DEMO_HEIGHT_CM} cm`);

  // Reset: tombstone anything in the account that is not part of the seed.
  for (const table of [...TABLES].reverse()) {
    const keep = new Set((data[table] as { id: string }[]).map((r) => r.id));
    const stale = (await liveIds(client, table)).filter((id) => !keep.has(id));
    for (const batch of chunks(stale, BATCH)) {
      const { error } = await client
        .from(table)
        .update({ deleted_at: stamp, updated_at: stamp })
        .in('id', batch);
      if (error) throw new Error(`Couldn't clear old ${table}: ${error.message}`);
    }
    if (stale.length > 0) console.log(`  ✓ ${table}: ${stale.length} other rows removed`);
  }

  // Verify what the app will see.
  for (const table of TABLES) {
    const live = (await liveIds(client, table)).length;
    if (live !== data[table].length)
      throw new Error(`${table}: expected ${data[table].length} rows, found ${live}.`);
  }
}

main().catch((e: unknown) => fail(e instanceof Error ? e.message : String(e)));
