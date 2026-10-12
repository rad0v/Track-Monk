/**
 * @jest-environment node
 */
import { callInsights, InsightsError, type Invoke, type InsightsRequest } from '../api';
import { validStats } from '../testing/fixtures';

const request: InsightsRequest = { mode: 'highlights', stats: validStats() };

const good = {
  ok: true,
  mode: 'highlights',
  range: '12W',
  highlights: [{ kind: 'progress', text: 'Bench is up 7.5 kg.' }],
  full: null,
  sessions: 41,
  generatedAt: '2026-10-11T18:00:00.000Z',
  cached: false,
  regenerationsLeft: 2,
};

const httpError = (status: number, body: unknown) =>
  Object.assign(new Error('Edge Function returned a non-2xx status code'), {
    name: 'FunctionsHttpError',
    context: new Response(typeof body === 'string' ? body : JSON.stringify(body), { status }),
  });

const run = (result: { data?: unknown; error?: Error | null } | Error) => {
  const invoke: Invoke = async () => {
    if (result instanceof Error) throw result;
    return { data: result.data ?? null, error: result.error ?? null } as never;
  };
  return callInsights(invoke, request);
};

const failure = async (p: Promise<unknown>) =>
  (await p.then(
    () => null,
    (e: unknown) => e,
  )) as InsightsError;

describe('callInsights', () => {
  it('returns a good response and sends the right call', async () => {
    const seen: unknown[] = [];
    const invoke: Invoke = async (name, options) => {
      seen.push([name, options]);
      return { data: good, error: null };
    };
    expect(await callInsights(invoke, request)).toEqual(good);
    expect(seen).toEqual([['insights', { body: request }]]);
  });

  it('shows the server message for the errors the server explains', async () => {
    const cases: [number, string, string][] = [
      [429, 'limit_reached', "You've refreshed insights 2 times today. It resets at midnight UTC."],
      [503, 'busy', 'Insights are busy right now. Try again in a little while.'],
      [422, 'not_enough_data', 'Insights need at least 3 sessions across 2 weeks.'],
      [401, 'unauthorized', 'Sign in to see insights.'],
    ];
    for (const [status, code, message] of cases) {
      const e = await failure(run({ error: httpError(status, { ok: false, code, message }) }));
      expect(e).toBeInstanceOf(InsightsError);
      expect(e.code).toBe(code);
      expect(e.message).toBe(message);
    }
  });

  it('says insights are unavailable when the function is not deployed', async () => {
    const e = await failure(run({ error: httpError(404, 'Function not found') }));
    expect(e.code).toBe('unavailable');
    expect(e.message).toMatch(/aren't available yet/);
  });

  it('treats a network failure as offline, never as a server problem', async () => {
    const fetchError = Object.assign(new Error('Failed to send a request'), {
      name: 'FunctionsFetchError',
    });
    expect((await failure(run({ error: fetchError }))).code).toBe('offline');
    expect((await failure(run(new TypeError('Network request failed')))).code).toBe('offline');
  });

  it('uses a generic message for anything unexpected, without leaking details', async () => {
    const e1 = await failure(
      run({
        error: httpError(500, { ok: false, code: 'server_error', message: 'stack trace here' }),
      }),
    );
    expect(e1.code).toBe('failed');
    expect(e1.message).not.toMatch(/stack trace/);
    const e2 = await failure(run({ error: httpError(502, 'not json') }));
    expect(e2.code).toBe('failed');
    const e3 = await failure(run({ data: { ok: false } }));
    expect(e3.code).toBe('failed');
    const e4 = await failure(run({ data: null }));
    expect(e4.code).toBe('failed');
  });
});
