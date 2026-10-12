import { startOfWeek } from '@/lib/format';

import type { SqlExecutor } from './database';
import { estimated1RM } from './history';
import {
  betterRecord,
  mergeBest,
  recordKindFor,
  type ExerciseBest,
  type RecordKind,
} from './records';

/**
 * Analysis aggregates (DESIGN.md "Analysis").
 *
 * Weeks run Monday to Sunday in the phone's time zone. A range is the last N calendar
 * weeks including the current, partly finished one: 4W = 4, 12W = 12, 6M = 26.
 * Everything for all three ranges comes from one load of the widest range, so
 * switching the range is instant and needs no new query.
 *
 * Definitions:
 * - Volume: sum of weight × reps over completed sets. Bodyweight sets (0 kg) add 0.
 * - Session: a completed workout.
 * - Estimated 1RM: Epley, weight × (1 + reps / 30); the best set per lift per week.
 * - Record: see records.ts. A set is a record when it is heavier than any weight lifted
 *   before for that exercise, or has more reps at the current highest weight. At most
 *   one record is counted per exercise per workout: the heaviest, then the most reps.
 *   A first-ever set is not a record.
 * - Delta: this range compared with the equally long stretch just before it, cut at
 *   the same point in the week, so a half-finished current week isn't penalised.
 */

export type RangeKey = '4W' | '12W' | '6M';
export const RANGES: readonly RangeKey[] = ['4W', '12W', '6M'];
export const RANGE_WEEKS: Record<RangeKey, number> = { '4W': 4, '12W': 12, '6M': 26 };

/** Compound lifts shown first in the strength chart, in this order. */
const MAIN_LIFTS = ['Bench Press', 'Back Squat', 'Deadlift', 'Overhead Press', 'Barbell Row'];
const SHORT_NAMES: Record<string, string> = {
  'Bench Press': 'Bench',
  'Back Squat': 'Squat',
  'Overhead Press': 'OHP',
  'Barbell Row': 'Row',
  'Romanian Deadlift': 'RDL',
  'Incline Bench Press': 'Incline',
};

type LoggedSet = {
  muscleGroup: string;
  workoutId: string;
  startedAt: number;
  exerciseId: string;
  exerciseName: string;
  setId: string;
  weightKg: number;
  reps: number;
};

/** Everything loaded from the database. Pure functions below derive the view. */
export type AnalysisBase = {
  now: number;
  sets: LoggedSet[];
  /** Heaviest weight and its best reps per exercise before the loaded window, for records. */
  baseline: Record<string, ExerciseBest>;
  /** Volume (kg) of the equally long stretch before each range. */
  priorVolumeKg: Record<RangeKey, number>;
  /** Completed workouts, ever. */
  totalWorkouts: number;
};

const DAY = 86_400_000;

function addDays(ts: number, days: number): number {
  const d = new Date(ts);
  d.setDate(d.getDate() + days);
  return d.getTime();
}

/** Monday 00:00 (local) of the first week in `range`. */
export function windowStartFor(range: RangeKey, now: number): number {
  return addDays(startOfWeek(new Date(now)).getTime(), -(RANGE_WEEKS[range] - 1) * 7);
}

type Row = {
  muscle_group: string;
  workout_id: string;
  started_at: string;
  exercise_id: string;
  exercise_name: string;
  set_id: string;
  weight_kg: number;
  reps: number;
};

const COMPLETED_SETS = `
  FROM sets s
  JOIN workout_exercises we ON we.id = s.workout_exercise_id
  JOIN workouts w ON w.id = we.workout_id
  JOIN exercises e ON e.id = we.exercise_id
  WHERE s.completed_at IS NOT NULL AND s.deleted_at IS NULL
    AND we.deleted_at IS NULL AND w.deleted_at IS NULL AND w.status = 'completed'`;

export async function loadAnalysis(
  db: SqlExecutor,
  nowDate: Date = new Date(),
): Promise<AnalysisBase> {
  const now = nowDate.getTime();
  const widest = windowStartFor('6M', now);
  const widestIso = new Date(widest).toISOString();

  const rows = await db.all<Row>(
    `SELECT w.id AS workout_id, w.started_at, we.exercise_id, e.name AS exercise_name,
            e.muscle_group, s.id AS set_id, s.weight_kg, s.reps
     ${COMPLETED_SETS} AND w.started_at >= ?
     ORDER BY w.started_at, we.position, s.position, s.created_at`,
    [widestIso],
  );

  const before = await db.all<{ exercise_id: string; weight_kg: number; reps: number }>(
    `SELECT we.exercise_id, s.weight_kg, MAX(s.reps) AS reps
     ${COMPLETED_SETS} AND w.started_at < ?
     GROUP BY we.exercise_id, s.weight_kg`,
    [widestIso],
  );
  const baseline: Record<string, ExerciseBest> = {};
  for (const b of before) {
    baseline[b.exercise_id] = mergeBest(baseline[b.exercise_id], b.weight_kg, b.reps);
  }

  const priorVolumeKg = { '4W': 0, '12W': 0, '6M': 0 } as Record<RangeKey, number>;
  for (const range of RANGES) {
    const start = windowStartFor(range, now);
    const shift = -RANGE_WEEKS[range] * 7;
    const r = await db.first<{ v: number | null }>(
      `SELECT SUM(s.weight_kg * s.reps) AS v ${COMPLETED_SETS}
         AND w.started_at >= ? AND w.started_at < ?`,
      [new Date(addDays(start, shift)).toISOString(), new Date(addDays(now, shift)).toISOString()],
    );
    priorVolumeKg[range] = r?.v ?? 0;
  }

  const total = await db.first<{ n: number }>(
    `SELECT COUNT(*) AS n FROM workouts WHERE status = 'completed' AND deleted_at IS NULL`,
  );

  return {
    now,
    baseline,
    priorVolumeKg,
    totalWorkouts: total?.n ?? 0,
    sets: rows.map((r) => ({
      muscleGroup: r.muscle_group,
      workoutId: r.workout_id,
      startedAt: Date.parse(r.started_at),
      exerciseId: r.exercise_id,
      exerciseName: r.exercise_name,
      setId: r.set_id,
      weightKg: r.weight_kg,
      reps: r.reps,
    })),
  };
}

// ---------------------------------------------------------------------------
// Pure derivation

export type WeekBucket = { startMs: number; volumeKg: number; sessions: number };

export type RecordItem = {
  kind: RecordKind;
  workoutId: string;
  startedAt: number;
  exerciseId: string;
  exerciseName: string;
  weightKg: number;
  reps: number;
};

export type LiftSeries = {
  exerciseId: string;
  name: string;
  shortName: string;
  /** Best estimated 1RM per week the lift was trained; `week` is the index in `weeks`. */
  points: { week: number; e1rm: number }[];
  firstE1RM: number;
  lastE1RM: number;
  deltaKg: number;
  deltaPct: number;
  /**
   * Weeks between the lift's best week and its latest trained week; 0 when the latest
   * week is the best. A long stretch with no new best is a plateau.
   */
  weeksSinceBest: number;
};

export type AnalysisView = {
  range: RangeKey;
  weekCount: number;
  weeks: WeekBucket[];
  /** Zero-based index of a deload week (lighter sessions, not just a missed one), or null. */
  deloadWeek: number | null;
  totals: {
    volumeKg: number;
    sessions: number;
    sessionsPerWeek: number;
    /** Percent change vs the equally long prior stretch; null when there is no prior volume. */
    volumeDeltaPct: number | null;
    records: number;
    recordLifts: number;
    /** Volume (kg) per muscle group, for the balance of the training. */
    muscleVolumeKg: Record<string, number>;
  };
  lifts: LiftSeries[];
  /** Newest first, across the whole loaded window, whatever the range. */
  recentRecords: RecordItem[];
  totalWorkouts: number;
};

/** Records over every loaded set, oldest first. See records.ts for the rule. */
export function computeRecords(base: AnalysisBase): RecordItem[] {
  const best = new Map<string, ExerciseBest>(Object.entries(base.baseline));
  const out: RecordItem[] = [];
  let i = 0;
  while (i < base.sets.length) {
    // One workout at a time: its sets are only compared with earlier workouts.
    let j = i;
    while (j < base.sets.length && base.sets[j]!.workoutId === base.sets[i]!.workoutId) j++;
    const workout = base.sets.slice(i, j);
    const perExercise = new Map<string, RecordItem>();
    for (const s of workout) {
      const kind = recordKindFor(best.get(s.exerciseId), s.weightKg, s.reps);
      if (!kind) continue;
      perExercise.set(
        s.exerciseId,
        betterRecord(perExercise.get(s.exerciseId), {
          kind,
          workoutId: s.workoutId,
          startedAt: s.startedAt,
          exerciseId: s.exerciseId,
          exerciseName: s.exerciseName,
          weightKg: s.weightKg,
          reps: s.reps,
        }),
      );
    }
    out.push(...perExercise.values());
    for (const s of workout) {
      best.set(s.exerciseId, mergeBest(best.get(s.exerciseId), s.weightKg, s.reps));
    }
    i = j;
  }
  return out;
}

/**
 * A deload is a lighter week, not a skipped one: total volume well under the
 * neighbouring weeks AND each session lighter too. Missing one session lowers the
 * total but not the per-session volume, so it doesn't count.
 */
function findDeload(weeks: WeekBucket[]): number | null {
  let found: number | null = null;
  let lowest = Infinity;
  // Not the first or last week: it needs a neighbour on each side, and the last is unfinished.
  for (let i = 1; i < weeks.length - 1; i++) {
    const prev = weeks[i - 1]!;
    const week = weeks[i]!;
    const next = weeks[i + 1]!;
    if (week.sessions === 0 || prev.sessions === 0 || next.sessions === 0) continue;
    const totalRatio = week.volumeKg / ((prev.volumeKg + next.volumeKg) / 2);
    const perSession = (w: WeekBucket) => w.volumeKg / w.sessions;
    const sessionRatio = perSession(week) / ((perSession(prev) + perSession(next)) / 2);
    if (totalRatio < 0.75 && sessionRatio < 0.8 && week.volumeKg < lowest) {
      lowest = week.volumeKg;
      found = i;
    }
  }
  return found;
}

export function deriveAnalysis(base: AnalysisBase, range: RangeKey): AnalysisView {
  const weekCount = RANGE_WEEKS[range];
  const start = windowStartFor(range, base.now);
  const weekIndex = (ts: number) =>
    Math.round((startOfWeek(new Date(ts)).getTime() - start) / (7 * DAY));

  const weeks: WeekBucket[] = Array.from({ length: weekCount }, (_, i) => ({
    startMs: addDays(start, i * 7),
    volumeKg: 0,
    sessions: 0,
  }));
  const inRange = base.sets.filter((s) => s.startedAt >= start);
  const seenWorkouts = new Set<string>();
  for (const s of inRange) {
    const w = weeks[weekIndex(s.startedAt)];
    if (!w) continue;
    w.volumeKg += s.weightKg * s.reps;
    if (!seenWorkouts.has(s.workoutId)) {
      seenWorkouts.add(s.workoutId);
      w.sessions += 1;
    }
  }
  const volumeKg = weeks.reduce((sum, w) => sum + w.volumeKg, 0);
  const sessions = seenWorkouts.size;
  const muscleVolumeKg: Record<string, number> = {};
  for (const s of inRange) {
    muscleVolumeKg[s.muscleGroup] = (muscleVolumeKg[s.muscleGroup] ?? 0) + s.weightKg * s.reps;
  }

  // Lifts: weighted exercises trained in at least two different weeks.
  type Acc = { id: string; name: string; weeks: Map<number, number>; sessions: Set<string> };
  const byLift = new Map<string, Acc>();
  for (const s of inRange) {
    if (s.weightKg <= 0) continue;
    let acc = byLift.get(s.exerciseId);
    if (!acc) {
      acc = { id: s.exerciseId, name: s.exerciseName, weeks: new Map(), sessions: new Set() };
      byLift.set(s.exerciseId, acc);
    }
    const wk = weekIndex(s.startedAt);
    acc.weeks.set(wk, Math.max(acc.weeks.get(wk) ?? 0, estimated1RM(s.weightKg, s.reps)));
    acc.sessions.add(s.workoutId);
  }
  const priority = (name: string) => {
    const i = MAIN_LIFTS.indexOf(name);
    return i === -1 ? MAIN_LIFTS.length : i;
  };
  const lifts: LiftSeries[] = [...byLift.values()]
    .filter((a) => a.weeks.size >= 2)
    .sort(
      (a, b) =>
        priority(a.name) - priority(b.name) ||
        b.sessions.size - a.sessions.size ||
        a.name.localeCompare(b.name),
    )
    .slice(0, 4)
    .map((a) => {
      const points = [...a.weeks.entries()]
        .sort((x, y) => x[0] - y[0])
        .map(([week, e1rm]) => ({ week, e1rm }));
      const firstE1RM = points[0]!.e1rm;
      const lastE1RM = points[points.length - 1]!.e1rm;
      // The latest week that reached the best value (ties count as the newest).
      const bestPoint = points.reduce((best, p) => (p.e1rm >= best.e1rm ? p : best), points[0]!);
      return {
        exerciseId: a.id,
        name: a.name,
        shortName: SHORT_NAMES[a.name] ?? a.name,
        points,
        firstE1RM,
        lastE1RM,
        deltaKg: lastE1RM - firstE1RM,
        deltaPct: firstE1RM > 0 ? ((lastE1RM - firstE1RM) / firstE1RM) * 100 : 0,
        weeksSinceBest: points[points.length - 1]!.week - bestPoint.week,
      };
    });

  const allRecords = computeRecords(base);
  const rangeRecords = allRecords.filter((r) => r.startedAt >= start);
  const prior = base.priorVolumeKg[range];

  return {
    range,
    weekCount,
    weeks,
    deloadWeek: findDeload(weeks),
    totals: {
      volumeKg,
      sessions,
      sessionsPerWeek: sessions / Math.max((base.now - start) / (7 * DAY), 1),
      volumeDeltaPct: prior > 0 ? ((volumeKg - prior) / prior) * 100 : null,
      records: rangeRecords.length,
      recordLifts: new Set(rangeRecords.map((r) => r.exerciseId)).size,
      muscleVolumeKg,
    },
    lifts,
    recentRecords: [...allRecords].reverse().slice(0, 4),
    totalWorkouts: base.totalWorkouts,
  };
}
