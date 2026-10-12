/**
 * @jest-environment node
 */
import { CATALOG } from '@/db/catalog';
import { generateDemoData } from '@/demo/generate';

import {
  computeRecords,
  deriveAnalysis,
  loadAnalysis,
  RANGE_WEEKS,
  type RangeKey,
} from '../analysis';
import type { Database } from '../database';
import { estimated1RM, recordsInWorkout } from '../history';
import { openTestDatabase } from '../testing/nodeDb';

// Weeks start on Monday in the phone's time zone. jest.global-setup.js pins it to UTC.

const id = (name: string) => CATALOG.find((e) => e.name === name)!.id;
const DAY = 86_400_000;

let db: Database;
beforeEach(async () => {
  db = await openTestDatabase();
});
afterEach(async () => {
  await db.close();
});

type Fixture = {
  id: string;
  name: string;
  at: string;
  lifts: { exercise: string; sets: [number, number][] }[];
};

async function insertWorkout(w: Fixture) {
  const end = new Date(Date.parse(w.at) + 3_600_000).toISOString();
  await db.run(
    `INSERT INTO workouts (id, name, status, started_at, ended_at, created_at, updated_at)
     VALUES (?, ?, 'completed', ?, ?, ?, ?)`,
    [w.id, w.name, w.at, end, w.at, end],
  );
  for (const [ei, lift] of w.lifts.entries()) {
    const weId = `${w.id}-e${ei}`;
    await db.run(
      `INSERT INTO workout_exercises (id, workout_id, exercise_id, position, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [weId, w.id, id(lift.exercise), ei, w.at, w.at],
    );
    for (const [si, [kg, reps]] of lift.sets.entries()) {
      await db.run(
        `INSERT INTO sets (id, workout_exercise_id, position, weight_kg, reps, completed_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [`${weId}-s${si}`, weId, si, kg, reps, w.at, w.at, w.at],
      );
    }
  }
}

describe('hand-calculated fixture', () => {
  // "Now" is Wednesday 14 Oct 2026. Weeks start on Monday, so the 4W range is
  //   W0 = 21 Sep, W1 = 28 Sep, W2 = 5 Oct, W3 = 12 Oct (the current week).
  const NOW = new Date('2026-10-14T12:00:00.000Z');

  const workouts: Fixture[] = [
    // Before the 4W range (prior stretch): bench 55 × 10 = 550 kg.
    {
      id: 'E',
      name: 'Push',
      at: '2026-09-09T10:00:00.000Z',
      lifts: [{ exercise: 'Bench Press', sets: [[55, 10]] }],
    },
    // W0: 60×10 + 60×8 = 600 + 480 = 1,080 kg. 60×10 beats the earlier 55×10 → record.
    {
      id: 'A',
      name: 'Push',
      at: '2026-09-21T10:00:00.000Z',
      lifts: [
        {
          exercise: 'Bench Press',
          sets: [
            [60, 10],
            [60, 8],
          ],
        },
      ],
    },
    // W1: 65×8 + 65×7 = 520 + 455 = 975 kg. 65×8 beats 60×8 → record (65×7 has no earlier 7s).
    {
      id: 'B',
      name: 'Push',
      at: '2026-09-30T10:00:00.000Z',
      lifts: [
        {
          exercise: 'Bench Press',
          sets: [
            [65, 8],
            [65, 7],
          ],
        },
      ],
    },
    // W2: bench 65×8 + 67.5×7 = 520 + 472.5 = 992.5; squat 100×5 = 500; total 1,492.5 kg.
    // 67.5×7 beats the earlier 65×7 → record; 65×8 only ties 65×8; squat is a first.
    {
      id: 'C',
      name: 'Push',
      at: '2026-10-05T10:00:00.000Z',
      lifts: [
        {
          exercise: 'Bench Press',
          sets: [
            [65, 8],
            [67.5, 7],
          ],
        },
        { exercise: 'Back Squat', sets: [[100, 5]] },
      ],
    },
    // W3: bench 70×8 twice = 1,120; squat 105×5 = 525; total 1,645 kg.
    // 70×8 beats 65×8 → one record (the second 70×8 ties it); 105×5 beats 100×5 → record.
    {
      id: 'D',
      name: 'Push',
      at: '2026-10-13T10:00:00.000Z',
      lifts: [
        {
          exercise: 'Bench Press',
          sets: [
            [70, 8],
            [70, 8],
          ],
        },
        { exercise: 'Back Squat', sets: [[105, 5]] },
      ],
    },
  ];

  beforeEach(async () => {
    for (const w of workouts) await insertWorkout(w);
  });

  it('4W totals', async () => {
    const v = deriveAnalysis(await loadAnalysis(db, NOW), '4W');
    // Weekly volume: [1,080, 975, 1,492.5, 1,645]; total 5,192.5 kg.
    expect(v.weeks.map((w) => w.volumeKg)).toEqual([1080, 975, 1492.5, 1645]);
    expect(v.weeks.map((w) => w.sessions)).toEqual([1, 1, 1, 1]);
    expect(v.totals.volumeKg).toBe(5192.5);
    expect(v.totals.sessions).toBe(4);
    // Elapsed: Mon 21 Sep 00:00 → Wed 14 Oct 12:00 = 23.5 days = 3.357 weeks → 4 / 3.357 = 1.19 per week.
    expect(v.totals.sessionsPerWeek).toBeCloseTo(4 / (23.5 / 7), 6);
    // Prior stretch (24 Aug to 16 Sep 12:00) holds only workout E = 550 kg.
    // Change = (5,192.5 − 550) / 550 = +844.1 %.
    expect(v.totals.volumeDeltaPct).toBeCloseTo(844.0909, 3);
    // Records: A bench 60×10, B bench 65×8, C bench 67.5×7, D bench 70×8 and D squat 105×5.
    expect(v.totals.records).toBe(5);
    expect(v.totals.recordLifts).toBe(2);
    expect(v.deloadWeek).toBeNull(); // 975 / mean(1,080, 1,492.5) = 0.76, not under 0.75
  });

  it('estimated 1RM per lift (Epley, best set per week)', async () => {
    const v = deriveAnalysis(await loadAnalysis(db, NOW), '4W');
    expect(v.lifts.map((l) => l.shortName)).toEqual(['Bench', 'Squat']);
    const bench = v.lifts[0]!;
    // W0 60×10 → 80.000; W1 65×8 → 82.333; W2 67.5×7 → 83.250; W3 70×8 → 88.667.
    expect(bench.points.map((p) => p.week)).toEqual([0, 1, 2, 3]);
    expect(bench.points.map((p) => Math.round(p.e1rm * 1000) / 1000)).toEqual([
      80, 82.333, 83.25, 88.667,
    ]);
    expect(bench.deltaKg).toBeCloseTo(8.6667, 3);
    expect(bench.deltaPct).toBeCloseTo(10.8333, 3);
    // Squat: W2 100×5 → 116.667; W3 105×5 → 122.5.
    const squat = v.lifts[1]!;
    expect(squat.points.map((p) => p.week)).toEqual([2, 3]);
    expect(squat.lastE1RM).toBeCloseTo(122.5, 6);
    expect(squat.deltaKg).toBeCloseTo(5.8333, 3);
  });

  it('volume by muscle group and weeks since each lift peaked', async () => {
    const v = deriveAnalysis(await loadAnalysis(db, NOW), '4W');
    // Chest (bench): 1,080 + 975 + 992.5 + 1,120 = 4,167.5 kg. Legs (squat): 500 + 525 = 1,025 kg.
    expect(v.totals.muscleVolumeKg).toEqual({ Chest: 4167.5, Legs: 1025 });
    // Bench peaks in W3, the latest week; squat too.
    expect(v.lifts.map((l) => l.weeksSinceBest)).toEqual([0, 0]);
  });

  it('12W includes the earlier session and has no prior stretch to compare with', async () => {
    const v = deriveAnalysis(await loadAnalysis(db, NOW), '12W');
    expect(v.weeks).toHaveLength(12);
    expect(v.totals.volumeKg).toBe(5742.5); // 5,192.5 + 550
    expect(v.totals.sessions).toBe(5);
    expect(v.totals.volumeDeltaPct).toBeNull();
    // E (Wed 9 Sep) falls in the week of Mon 7 Sep: (7 Sep − 27 Jul) / 7 = week 6.
    expect(v.weeks[6]).toMatchObject({ volumeKg: 550, sessions: 1 });
    expect(v.lifts[0]!.points[0]).toEqual({ week: 6, e1rm: 55 * (1 + 10 / 30) });
  });

  it('recent records are newest first', async () => {
    const v = deriveAnalysis(await loadAnalysis(db, NOW), '4W');
    expect(v.recentRecords.map((r) => `${r.exerciseName} ${r.weightKg}×${r.reps}`)).toEqual([
      'Back Squat 105×5',
      'Bench Press 70×8',
      'Bench Press 67.5×7',
      'Bench Press 65×8',
    ]);
  });

  it('counts the total workouts ever, for the new-user state', async () => {
    expect((await loadAnalysis(db, NOW)).totalWorkouts).toBe(5);
  });
});

describe('plateau', () => {
  it('counts the weeks since a lift last reached its best', async () => {
    const NOW = new Date('2026-10-14T12:00:00.000Z'); // 4W weeks: 21 Sep, 28 Sep, 5 Oct, 12 Oct
    const push = (id: string, at: string, sets: [number, number][]) =>
      insertWorkout({ id, name: 'Push', at, lifts: [{ exercise: 'Bench Press', sets }] });
    await push('p0', '2026-09-22T10:00:00.000Z', [[100, 5]]); // W0: 116.7
    await push('p1', '2026-09-30T10:00:00.000Z', [[110, 5]]); // W1: 128.3, the best
    await push('p2', '2026-10-06T10:00:00.000Z', [[105, 5]]); // W2: 122.5
    await push('p3', '2026-10-13T10:00:00.000Z', [[105, 5]]); // W3: 122.5
    const bench = deriveAnalysis(await loadAnalysis(db, NOW), '4W').lifts[0]!;
    expect(bench.weeksSinceBest).toBe(2); // latest trained week 3, best week 1
    expect(bench.lastE1RM).toBeLessThan(bench.points[1]!.e1rm);
  });
});

describe('empty and sparse data', () => {
  it('returns zeros and no lifts with no workouts', async () => {
    const v = deriveAnalysis(await loadAnalysis(db, new Date('2026-10-14T12:00:00.000Z')), '12W');
    expect(v.totals).toMatchObject({ volumeKg: 0, sessions: 0, records: 0, volumeDeltaPct: null });
    expect(v.lifts).toEqual([]);
    expect(v.recentRecords).toEqual([]);
    expect(v.weeks.every((w) => w.volumeKg === 0)).toBe(true);
  });

  it('ignores unfinished workouts, deleted sets and unlogged sets', async () => {
    await insertWorkout({
      id: 'X',
      name: 'Push',
      at: '2026-10-13T10:00:00.000Z',
      lifts: [
        {
          exercise: 'Bench Press',
          sets: [
            [100, 10],
            [100, 10],
            [100, 10],
          ],
        },
      ],
    });
    await db.run("UPDATE sets SET deleted_at = '2026-10-13T11:00:00.000Z' WHERE id = 'X-e0-s0'");
    await db.run('UPDATE sets SET completed_at = NULL WHERE id = ?', ['X-e0-s1']);
    await db.run(
      "INSERT INTO workouts (id, name, status, started_at, created_at, updated_at) VALUES ('live', 'Live', 'active', '2026-10-14T09:00:00.000Z', 'x', 'x')",
    );
    const v = deriveAnalysis(await loadAnalysis(db, new Date('2026-10-14T12:00:00.000Z')), '4W');
    expect(v.totals.volumeKg).toBe(1000); // only the third set counts
    expect(v.totals.sessions).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// The 12-week demo history, checked against a separate, deliberately naive version.

describe('demo history', () => {
  const NOW = new Date('2026-10-11T18:00:00.000Z');
  const demo = generateDemoData({ today: NOW, stamp: '2026-10-11T18:30:00.000Z' });

  beforeEach(async () => {
    for (const w of demo.workouts) {
      await db.run(
        `INSERT INTO workouts (id, name, status, started_at, ended_at, created_at, updated_at)
         VALUES (?, ?, 'completed', ?, ?, ?, ?)`,
        [w.id, w.name, w.started_at, w.ended_at, w.created_at, w.updated_at],
      );
    }
    for (const e of demo.workout_exercises) {
      await db.run(
        `INSERT INTO workout_exercises (id, workout_id, exercise_id, position, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [e.id, e.workout_id, e.exercise_id, e.position, e.created_at, e.updated_at],
      );
    }
    for (const s of demo.sets) {
      await db.run(
        `INSERT INTO sets (id, workout_exercise_id, position, weight_kg, reps, completed_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          s.id,
          s.workout_exercise_id,
          s.position,
          s.weight_kg,
          s.reps,
          s.completed_at,
          s.created_at,
          s.updated_at,
        ],
      );
    }
  });

  // Naive reference: plain loops over the generated rows, no SQL, no shared helpers.
  const workoutOf = new Map(demo.workout_exercises.map((e) => [e.id, e]));
  const startedOf = new Map(demo.workouts.map((w) => [w.id, w.started_at]));
  const mondayUTC = (iso: string) => {
    const d = new Date(iso);
    return (
      Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) -
      ((d.getUTCDay() + 6) % 7) * DAY
    );
  };
  const flat = demo.sets.map((s) => {
    const entry = workoutOf.get(s.workout_exercise_id)!;
    return {
      ...s,
      workoutId: entry.workout_id,
      exerciseId: entry.exercise_id,
      started: startedOf.get(entry.workout_id)!,
    };
  });

  function naive(range: RangeKey) {
    const weeks = RANGE_WEEKS[range];
    const first = mondayUTC(NOW.toISOString()) - (weeks - 1) * 7 * DAY;
    const mine = flat.filter((s) => Date.parse(s.started) >= first);
    const volume = new Array<number>(weeks).fill(0);
    for (const s of mine)
      volume[Math.round((mondayUTC(s.started) - first) / (7 * DAY))]! += s.weight_kg * s.reps;
    const sessions = new Set(mine.map((s) => s.workoutId)).size;
    // Records: for each workout and exercise, compare with every set from earlier workouts.
    // A set is a record if it is heavier than all of them, or equals the heaviest weight
    // with more reps than any earlier set at that weight. Nothing earlier means no record.
    let records = 0;
    const lifts = new Set<string>();
    for (const w of demo.workouts.filter((x) => Date.parse(x.started_at) >= first)) {
      const inWorkout = flat.filter((s) => s.workoutId === w.id);
      for (const exerciseId of new Set(inWorkout.map((s) => s.exerciseId))) {
        const earlier = flat.filter((o) => o.exerciseId === exerciseId && o.started < w.started_at);
        if (earlier.length === 0) continue;
        const heaviest = Math.max(...earlier.map((o) => o.weight_kg));
        const mostReps = Math.max(
          ...earlier.filter((o) => o.weight_kg === heaviest).map((o) => o.reps),
        );
        const isRecord = inWorkout.some(
          (s) =>
            s.exerciseId === exerciseId &&
            (s.weight_kg > heaviest || (s.weight_kg === heaviest && s.reps > mostReps)),
        );
        if (isRecord) {
          records++;
          lifts.add(exerciseId);
        }
      }
    }
    return { volume, sessions, records, lifts: lifts.size };
  }

  it.each(['4W', '12W', '6M'] as const)('%s matches the naive calculation', async (range) => {
    const v = deriveAnalysis(await loadAnalysis(db, NOW), range);
    const n = naive(range);
    v.weeks.forEach((w, i) => expect(w.volumeKg).toBeCloseTo(n.volume[i]!, 6));
    expect(v.totals.volumeKg).toBeCloseTo(
      n.volume.reduce((a, b) => a + b, 0),
      6,
    );
    expect(v.totals.sessions).toBe(n.sessions);
    expect(v.totals.records).toBe(n.records);
    expect(v.totals.recordLifts).toBe(n.lifts);
    expect(v.weeks.reduce((a, w) => a + w.sessions, 0)).toBe(n.sessions);
  });

  it('shows the main lifts, each progressing, with the deload visible in 12W', async () => {
    const v = deriveAnalysis(await loadAnalysis(db, NOW), '12W');
    expect(v.lifts.map((l) => l.shortName)).toEqual(['Bench', 'Squat', 'Deadlift', 'OHP']);
    for (const l of v.lifts) {
      expect(l.lastE1RM).toBeGreaterThan(l.firstE1RM);
      const best = Math.max(...l.points.map((p) => p.e1rm));
      expect(best).toBeGreaterThanOrEqual(l.lastE1RM);
    }
    expect(v.deloadWeek).toBe(8); // "wk 9" in the design
    expect(v.totals.volumeDeltaPct).toBeNull(); // no history before the 12 weeks
    expect(deriveAnalysis(await loadAnalysis(db, NOW), '4W').totals.volumeDeltaPct).not.toBeNull();
  });

  it('records agree with the PR badges shown when a workout is finished', async () => {
    const base = await loadAnalysis(db, NOW);
    const batch = computeRecords(base);
    for (const w of demo.workouts) {
      const perSet = await recordsInWorkout(db, w.id);
      const mine = batch.filter((r) => r.workoutId === w.id);
      expect(mine.map((r) => [r.exerciseId, r.weightKg, r.reps]).sort()).toEqual(
        perSet.map((r) => [r.exercise_id, r.weightKg, r.reps]).sort(),
      );
    }
  });

  it('keeps best e1RM consistent with the exercise history screen', async () => {
    const v = deriveAnalysis(await loadAnalysis(db, NOW), '12W');
    const bench = v.lifts[0]!;
    const raw = Math.max(
      ...flat
        .filter((s) => s.exerciseId === id('Bench Press'))
        .map((s) => estimated1RM(s.weight_kg, s.reps)),
    );
    expect(Math.max(...bench.points.map((p) => p.e1rm))).toBeCloseTo(raw, 6);
  });
});
