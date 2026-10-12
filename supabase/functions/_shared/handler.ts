/**
 * The insights request handler, with everything it touches passed in so it can be
 * tested with fakes. supabase/functions/insights/index.ts wires in the real thing.
 *
 * Rules:
 * - Highlights (1-2 insights) are made automatically; full insights (3-5) only when
 *   asked for. Both are saved per user, week and range, so repeat requests are free.
 * - Full insights can be regenerated, at most MAX_REGENERATIONS_PER_DAY per UTC day.
 *   The first full set of a week does not count. A failed attempt gives the try back.
 * - Highlights always match the full insights: they are its first two.
 */
import { GeminiError } from './gemini.ts';
import {
  buildPrompt,
  dayKey,
  enoughData,
  highlightsFromFull,
  InsightParseError,
  MAX_REGENERATIONS_PER_DAY,
  MIN_SESSIONS,
  MIN_WEEKS_TRAINED,
  parseInsights,
  periodKey,
  validateRequest,
  type Insight,
  type Mode,
  type Unit,
  type Range,
} from './insights.ts';

export type StoredInsights = {
  userId: string;
  periodKey: string;
  range: Range;
  sessions: number;
  highlights: Insight[] | null;
  full: Insight[] | null;
  model: string;
  generatedAt: string;
};

export interface InsightStore {
  get(userId: string, periodKey: string): Promise<StoredInsights | null>;
  save(row: StoredInsights): Promise<void>;
  /** Uses one daily regeneration. Returns the number left, or null if none were left. */
  consumeRegeneration(userId: string, day: string): Promise<number | null>;
  refundRegeneration(userId: string, day: string): Promise<void>;
  regenerationsLeft(userId: string, day: string): Promise<number>;
}

export type HandlerDeps = {
  now(): Date;
  /** The signed-in user for this request, or null. */
  authenticate(req: Request): Promise<{ userId: string } | null>;
  store: InsightStore;
  /** Returns the model's raw text. Throws GeminiError. */
  generate(prompt: { system: string; user: string }): Promise<string>;
  model: string;
};

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
  'access-control-allow-methods': 'POST, OPTIONS',
};

function json(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'content-type': 'application/json' },
  });
}

const fail = (status: number, code: string, message: string) =>
  json(status, { ok: false, code, message });

export function createHandler(deps: HandlerDeps) {
  return async function handle(req: Request): Promise<Response> {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (req.method !== 'POST') return fail(405, 'method_not_allowed', 'Use POST.');

    const auth = await deps.authenticate(req);
    if (!auth) return fail(401, 'unauthorized', 'Sign in to see insights.');

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return fail(400, 'invalid_request', 'The request body must be JSON.');
    }
    const parsed = validateRequest(body);
    if (!parsed.ok) return fail(400, 'invalid_request', parsed.message);
    const { mode, force, stats, unit } = parsed.value;

    if (!enoughData(stats)) {
      return fail(
        422,
        'not_enough_data',
        `Insights need at least ${MIN_SESSIONS} sessions across ${MIN_WEEKS_TRAINED} weeks.`,
      );
    }

    const now = deps.now();
    const key = periodKey(now, stats.range, unit);
    const day = dayKey(now);
    const row = await deps.store.get(auth.userId, key);

    const saved = (m: Mode, r: StoredInsights | null): Insight[] | null =>
      !r
        ? null
        : m === 'full'
          ? r.full
          : (r.highlights ?? (r.full ? highlightsFromFull(r.full) : null));

    const reply = async (r: StoredInsights, cached: boolean) =>
      json(200, {
        ok: true,
        mode,
        range: r.range,
        highlights: r.highlights ?? (r.full ? highlightsFromFull(r.full) : null),
        full: r.full,
        sessions: r.sessions,
        generatedAt: r.generatedAt,
        cached,
        regenerationsLeft: await deps.store.regenerationsLeft(auth.userId, day),
      });

    const existing = saved(mode, row);
    if (existing && !(force && mode === 'full')) return reply(row!, true);

    // Asking again for full insights uses one of the day's regenerations.
    const regenerating = mode === 'full' && !!existing;
    if (regenerating) {
      const left = await deps.store.consumeRegeneration(auth.userId, day);
      if (left === null) {
        return fail(
          429,
          'limit_reached',
          `You've refreshed insights ${MAX_REGENERATIONS_PER_DAY} times today. It resets at midnight UTC.`,
        );
      }
    }

    let insights: Insight[];
    try {
      insights = await generateInsights(deps, stats, mode, unit);
    } catch (e) {
      if (regenerating) await deps.store.refundRegeneration(auth.userId, day);
      if (e instanceof GeminiError) {
        if (e.kind === 'busy') {
          return fail(503, 'busy', 'Insights are busy right now. Try again in a little while.');
        }
        return fail(502, 'model_failed', "Couldn't generate insights right now. Try again later.");
      }
      if (e instanceof InsightParseError) {
        return fail(502, 'bad_output', "Couldn't generate insights right now. Try again later.");
      }
      throw e;
    }

    const next: StoredInsights = {
      userId: auth.userId,
      periodKey: key,
      range: stats.range,
      sessions: stats.sessions,
      highlights: mode === 'full' ? highlightsFromFull(insights) : insights,
      full: mode === 'full' ? insights : (row?.full ?? null),
      model: deps.model,
      generatedAt: now.toISOString(),
    };
    // Highlights stay the first two of the full set once there is one.
    if (mode === 'highlights' && next.full) next.highlights = highlightsFromFull(next.full);
    await deps.store.save(next);
    return reply(next, false);
  };
}

/** Asks the model, and asks once more if the reply can't be used. */
async function generateInsights(
  deps: HandlerDeps,
  stats: Parameters<typeof buildPrompt>[0],
  mode: Mode,
  unit: Unit,
): Promise<Insight[]> {
  const prompt = buildPrompt(stats, mode, unit);
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return parseInsights(await deps.generate(prompt), mode);
    } catch (e) {
      lastError = e;
      // Only an unusable reply is worth a second try; quota and network errors are not.
      if (!(e instanceof InsightParseError)) throw e;
    }
  }
  throw lastError;
}
