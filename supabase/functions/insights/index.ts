/**
 * Edge Function: AI insights (Deno runtime). The logic lives in ../_shared so it can be
 * tested; this file only connects it to the real services.
 *
 * Secrets (set with `supabase secrets set`, never in the app):
 *   GEMINI_API_KEY  required. Create one at https://aistudio.google.com/apikey
 *   GEMINI_MODEL    optional. Defaults to DEFAULT_GEMINI_MODEL in ../_shared/insights.ts
 */
import { createClient } from 'npm:@supabase/supabase-js@2';

import { generateText } from '../_shared/gemini.ts';
import { createHandler, type InsightStore, type StoredInsights } from '../_shared/handler.ts';
import {
  DEFAULT_GEMINI_MODEL,
  MAX_REGENERATIONS_PER_DAY,
  type Insight,
  type Range,
} from '../_shared/insights.ts';

const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
// Newer projects expose the secret key as a named dictionary; older ones as a single variable.
const secretKey =
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ??
  (JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}') as Record<string, string>).default;

const publishableKey =
  Deno.env.get('SUPABASE_ANON_KEY') ??
  (JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') ?? '{}') as Record<string, string>).default;

// Reads and writes the saved insights and the daily count. It is never exposed to the
// caller.
const admin = createClient(supabaseUrl, secretKey!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const model = Deno.env.get('GEMINI_MODEL') || DEFAULT_GEMINI_MODEL;
const apiKey = Deno.env.get('GEMINI_API_KEY') ?? '';

const store: InsightStore = {
  async get(userId, periodKey) {
    const { data, error } = await admin
      .from('insights')
      .select('*')
      .eq('user_id', userId)
      .eq('period_key', periodKey)
      .maybeSingle();
    if (error) throw new Error(`Could not read insights: ${error.message}`);
    if (!data) return null;
    return {
      userId: data.user_id as string,
      periodKey: data.period_key as string,
      range: data.range as Range,
      sessions: data.sessions as number,
      highlights: data.highlights as Insight[] | null,
      full: data.full_insights as Insight[] | null,
      model: data.model as string,
      generatedAt: data.generated_at as string,
    } satisfies StoredInsights;
  },

  async save(row) {
    const { error } = await admin.from('insights').upsert({
      user_id: row.userId,
      period_key: row.periodKey,
      range: row.range,
      sessions: row.sessions,
      highlights: row.highlights,
      full_insights: row.full,
      model: row.model,
      generated_at: row.generatedAt,
    });
    if (error) throw new Error(`Could not save insights: ${error.message}`);
  },

  async consumeRegeneration(userId, day) {
    const { data, error } = await admin.rpc('insights_consume_regeneration', {
      p_user: userId,
      p_day: day,
      p_limit: MAX_REGENERATIONS_PER_DAY,
    });
    if (error) throw new Error(`Could not check the daily limit: ${error.message}`);
    return data as number | null;
  },

  async refundRegeneration(userId, day) {
    await admin.rpc('insights_refund_regeneration', { p_user: userId, p_day: day });
  },

  async regenerationsLeft(userId, day) {
    const { data } = await admin
      .from('insight_usage')
      .select('regenerations')
      .eq('user_id', userId)
      .eq('day', day)
      .maybeSingle();
    return Math.max(
      0,
      MAX_REGENERATIONS_PER_DAY - ((data?.regenerations as number | undefined) ?? 0),
    );
  },
};

const handler = createHandler({
  now: () => new Date(),
  model,
  store,
  generate: (prompt) => generateText({ apiKey, model }, prompt),
  async authenticate(req) {
    const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
    if (!token) return null;
    // The caller signs in with Clerk. Supabase verifies the Clerk session token through
    // its third-party auth integration, so ask the database who the token belongs to
    // instead of trusting anything the token says.
    const caller = createClient(supabaseUrl, publishableKey!, { accessToken: async () => token });
    const { data, error } = await caller.rpc('requesting_user_id');
    return error || typeof data !== 'string' ? null : { userId: data };
  },
});

Deno.serve(async (req) => {
  try {
    return await handler(req);
  } catch (e) {
    // Never leak internals to the caller.
    console.error('insights function failed', e);
    return new Response(
      JSON.stringify({
        ok: false,
        code: 'server_error',
        message: 'Something went wrong. Try again later.',
      }),
      { status: 500, headers: { 'content-type': 'application/json' } },
    );
  }
});
