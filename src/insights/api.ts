import type {
  Insight,
  InsightStats,
  Mode,
  Range,
  Unit,
} from '../../supabase/functions/_shared/insights';

/** What the insights function returns on success. */
export type InsightsResponse = {
  ok: true;
  mode: Mode;
  range: Range;
  highlights: Insight[] | null;
  full: Insight[] | null;
  /** Sessions the saved insights were based on. */
  sessions: number;
  generatedAt: string;
  /** True when this was served from the saved copy, with no model call. */
  cached: boolean;
  /** Fresh full insights the user can still ask for today. */
  regenerationsLeft: number;
};

export type InsightsErrorCode =
  | 'offline'
  | 'unauthorized'
  | 'not_enough_data'
  | 'limit_reached'
  | 'busy'
  | 'unavailable'
  | 'failed';

/** An error with a message that is fine to show: what happened and what to do. */
export class InsightsError extends Error {
  constructor(
    public code: InsightsErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'InsightsError';
  }
}

export type InsightsRequest = {
  mode: Mode;
  force?: boolean;
  /** The weight unit to word the insights in; kilograms when left out. */
  unit?: Unit;
  stats: InsightStats;
};

/** The shape of supabase.functions.invoke's result, so tests can fake it. */
export type InvokeResult = {
  data: unknown;
  error: (Error & { context?: unknown }) | null;
};
export type Invoke = (name: string, options: { body: InsightsRequest }) => Promise<InvokeResult>;

const SERVER_CODES: Record<string, InsightsErrorCode> = {
  unauthorized: 'unauthorized',
  not_enough_data: 'not_enough_data',
  limit_reached: 'limit_reached',
  busy: 'busy',
};

/** Calls the function and turns every outcome into a response or an InsightsError. */
export async function callInsights(
  invoke: Invoke,
  request: InsightsRequest,
): Promise<InsightsResponse> {
  let result: InvokeResult;
  try {
    result = await invoke('insights', { body: request });
  } catch {
    throw new InsightsError(
      'offline',
      'Insights need a connection. Check your internet and try again.',
    );
  }
  const { data, error } = result;

  if (error) {
    if (error.name === 'FunctionsFetchError') {
      throw new InsightsError(
        'offline',
        'Insights need a connection. Check your internet and try again.',
      );
    }
    // The function answered with an error status: read its { code, message } body.
    let body: { code?: string; message?: string } | null = null;
    const context = error.context as Response | undefined;
    if (context && typeof context.json === 'function') {
      try {
        body = (await context.json()) as { code?: string; message?: string };
      } catch {
        body = null;
      }
    }
    const code = body?.code ? SERVER_CODES[body.code] : undefined;
    if (code && body?.message) throw new InsightsError(code, body.message);
    if (
      context &&
      typeof (context as Response).status === 'number' &&
      (context as Response).status === 404
    ) {
      throw new InsightsError('unavailable', "Insights aren't available yet. Try again later.");
    }
    throw new InsightsError('failed', "Couldn't load insights right now. Try again later.");
  }

  const response = data as Partial<InsightsResponse> | null;
  if (!response || response.ok !== true || !Array.isArray(response.highlights ?? response.full)) {
    throw new InsightsError('failed', "Couldn't load insights right now. Try again later.");
  }
  return response as InsightsResponse;
}
