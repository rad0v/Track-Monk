import { useEffect, useEffectEvent, useState } from 'react';

import type { Insight, InsightStats, Range, Unit } from '../../supabase/functions/_shared/insights';
import { weekKey } from '../../supabase/functions/_shared/insights';

import { InsightsError, type InsightsResponse } from './api';
import type { Fetcher } from './client';

/**
 * The last response per account, week and range, kept while the app is open so going
 * back to the Analysis tab shows insights at once. The server keeps its own saved copy
 * (this is only to avoid asking again), so this never holds the only copy.
 */
const memory = new Map<string, InsightsResponse>();

/** For tests. */
export const clearInsightsMemory = () => memory.clear();

type Store = {
  key: string;
  res: InsightsResponse | null;
  error: InsightsError | null;
  fullLoading: boolean;
  fullError: InsightsError | null;
};

export type InsightsState = {
  highlights: Insight[] | null;
  full: Insight[] | null;
  sessions: number | null;
  generatedAt: string | null;
  /** Fresh full insights still allowed today, or null before the server has said. */
  regenerationsLeft: number | null;
  /** Highlights are on their way. */
  loading: boolean;
  /** Full insights are being generated (the first time, or a refresh). */
  fullLoading: boolean;
  error: InsightsError | null;
  fullError: InsightsError | null;
};

const toError = (e: unknown): InsightsError =>
  e instanceof InsightsError
    ? e
    : new InsightsError('failed', "Couldn't load insights right now. Try again later.");

/**
 * Loads highlights once per account, week and range, and full insights only when
 * `loadFull` is called. `regenerate` asks for fresh full insights (the server limits
 * how many per day). The stats are read when a request is made; later changes to them
 * do not trigger new requests, so a request is never made twice for the same week.
 */
export function useInsights({
  scope,
  range,
  unit = 'kg',
  stats,
  enabled,
  fetcher,
}: {
  /** The account id, so one person's insights never show for another. */
  scope: string;
  range: Range;
  /** The weight unit the insights are worded in; each unit has its own saved set. */
  unit?: Unit;
  stats: InsightStats;
  /** False until there is enough training for insights. */
  enabled: boolean;
  fetcher: Fetcher;
}): InsightsState & { loadFull(): void; regenerate(): void; retry(): void } {
  const key = `${scope}|${weekKey(new Date())}|${range}|${unit}`;
  const [store, setStore] = useState<Store | null>(null);
  const [attempt, setAttempt] = useState(0);

  const current: Store =
    store?.key === key
      ? store
      : { key, res: memory.get(key) ?? null, error: null, fullLoading: false, fullError: null };

  const requestHighlights = useEffectEvent(() => fetcher({ mode: 'highlights', unit, stats }));

  useEffect(() => {
    if (!enabled || memory.has(key)) return;
    let cancelled = false;
    requestHighlights().then(
      (res) => {
        memory.set(key, res);
        if (!cancelled) setStore({ key, res, error: null, fullLoading: false, fullError: null });
      },
      (e: unknown) => {
        if (!cancelled) {
          setStore({ key, res: null, error: toError(e), fullLoading: false, fullError: null });
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [key, enabled, attempt]);

  async function runFull(force: boolean) {
    if (current.fullLoading) return;
    setStore({ ...current, fullLoading: true, fullError: null });
    try {
      const res = await fetcher({ mode: 'full', force, unit, stats });
      memory.set(key, res);
      setStore({ key, res, error: null, fullLoading: false, fullError: null });
    } catch (e) {
      // Keep whatever is already on screen; just say why the request failed.
      setStore((s) => ({
        ...(s?.key === key ? s : current),
        fullLoading: false,
        fullError: toError(e),
      }));
      // A reached limit also means there are none left.
      if (e instanceof InsightsError && e.code === 'limit_reached' && current.res) {
        const res = { ...current.res, regenerationsLeft: 0 };
        memory.set(key, res);
        setStore((s) => ({ ...(s?.key === key ? s : current), res }));
      }
    }
  }

  const res = current.res;
  return {
    highlights: res?.highlights ?? null,
    full: res?.full ?? null,
    sessions: res?.sessions ?? null,
    generatedAt: res?.generatedAt ?? null,
    regenerationsLeft: res?.regenerationsLeft ?? null,
    loading: enabled && !res && !current.error,
    fullLoading: current.fullLoading,
    error: current.error,
    fullError: current.fullError,
    loadFull: () => void runFull(false),
    regenerate: () => void runFull(true),
    retry: () => {
      setStore({ key, res: null, error: null, fullLoading: false, fullError: null });
      setAttempt((n) => n + 1);
    },
  };
}
