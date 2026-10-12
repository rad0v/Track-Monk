import type { InsightStats } from '../../../supabase/functions/_shared/insights';

/** A plausible 12-week summary, valid under the request rules. */
export function validStats(overrides: Partial<InsightStats> = {}): InsightStats {
  return {
    range: '12W',
    weeks: 12,
    sessions: 41,
    weeksTrained: 12,
    sessionsPerWeek: 3.4,
    volumeTonnes: 63.1,
    volumeChangePct: 8,
    records: 6,
    weeklyVolumeTonnes: [4.6, 5.1, 4.8, 5.3, 5.0, 5.6, 5.2, 5.8, 4.1, 5.7, 6.0, 5.9],
    deloadWeek: 9,
    lifts: [
      {
        name: 'Bench Press',
        e1rmStartKg: 93.8,
        e1rmNowKg: 101.3,
        changeKg: 7.5,
        changePct: 8,
        weeksTrained: 12,
        weeksSinceBest: 0,
      },
      {
        name: 'Deadlift',
        e1rmStartKg: 150,
        e1rmNowKg: 160,
        changeKg: 10,
        changePct: 6.7,
        weeksTrained: 11,
        weeksSinceBest: 4,
      },
    ],
    muscleSharePct: { Chest: 24, Back: 17, Legs: 31, Shoulders: 11, Arms: 12, Core: 5 },
    ...overrides,
  };
}

export const modelReply = (kinds: string[]) =>
  JSON.stringify({
    insights: kinds.map((kind, i) => ({
      kind,
      text: `Insight number ${i + 1} about ${kind}, with a number: ${100 + i} kg.`,
    })),
  });
