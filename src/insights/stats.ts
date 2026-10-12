import type { AnalysisView } from '@/db/analysis';

import type { InsightStats } from '../../supabase/functions/_shared/insights';

const MUSCLE_GROUPS = ['Chest', 'Back', 'Legs', 'Shoulders', 'Arms', 'Core'];
const round = (n: number, digits = 1) => Math.round(n * 10 ** digits) / 10 ** digits;

/** The server only accepts plain exercise names; custom names may hold anything. */
export function safeLiftName(name: string): string {
  return name
    .replace(/[^\p{L}\p{N} '()\-./+]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);
}

/**
 * The aggregated summary sent to the insights function: totals, weekly volume, the
 * main lifts and the muscle-group balance. Never individual sets or workouts.
 */
export function buildInsightStats(view: AnalysisView): InsightStats {
  const { totals } = view;
  const muscleTotal = MUSCLE_GROUPS.reduce((n, g) => n + (totals.muscleVolumeKg[g] ?? 0), 0);
  const muscleSharePct: Record<string, number> = {};
  if (muscleTotal > 0) {
    for (const g of MUSCLE_GROUPS) {
      const kg = totals.muscleVolumeKg[g] ?? 0;
      if (kg > 0) muscleSharePct[g] = round((kg / muscleTotal) * 100, 0);
    }
  }
  return {
    range: view.range,
    weeks: view.weekCount,
    sessions: totals.sessions,
    weeksTrained: view.weeks.filter((w) => w.sessions > 0).length,
    sessionsPerWeek: round(totals.sessionsPerWeek, 1),
    volumeTonnes: round(totals.volumeKg / 1000, 1),
    volumeChangePct: totals.volumeDeltaPct === null ? null : round(totals.volumeDeltaPct, 0),
    records: totals.records,
    weeklyVolumeTonnes: view.weeks.map((w) => round(w.volumeKg / 1000, 2)),
    deloadWeek: view.deloadWeek === null ? null : view.deloadWeek + 1,
    lifts: view.lifts
      .map((l) => ({
        name: safeLiftName(l.name),
        e1rmStartKg: round(l.firstE1RM, 1),
        e1rmNowKg: round(l.lastE1RM, 1),
        changeKg: round(l.deltaKg, 1),
        changePct: round(l.deltaPct, 1),
        weeksTrained: l.points.length,
        weeksSinceBest: l.weeksSinceBest,
      }))
      .filter((l) => l.name.length > 0)
      .slice(0, 6),
    muscleSharePct,
  };
}
