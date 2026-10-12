/**
 * @jest-environment node
 */
import { CATALOG } from '@/db/catalog';
import { estimated1RM } from '@/db/history';

import { DELOAD_WEEK, DEMO_WEEKS, generateDemoData, summarize } from '../generate';
import { uuidv5 } from '../ids';

const STAMP = '2026-10-11T18:30:00.000Z';
/** Sunday 11 Oct 2026, evening UTC: the day of the design export. */
const SUNDAY = new Date('2026-10-11T18:00:00.000Z');
const bench = CATALOG.find((e) => e.name === 'Bench Press')!;

const data = generateDemoData({ today: SUNDAY, stamp: STAMP });
const DAY = 86_400_000;
const mondayOf = (iso: string) => {
  const d = new Date(iso);
  return (
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - ((d.getUTCDay() + 6) % 7) * DAY
  );
};
const firstMonday = mondayOf(SUNDAY.toISOString()) - (DEMO_WEEKS - 1) * 7 * DAY;
const weekOf = (iso: string) => Math.round((mondayOf(iso) - firstMonday) / (7 * DAY));

describe('uuidv5', () => {
  it('matches the ids the exercise catalog was generated with', () => {
    expect(uuidv5('Bench Press', '6f1c2a7e-6b55-4d5e-9b8e-7d1f0c3a9e21')).toBe(bench.id);
  });
});

describe('generateDemoData', () => {
  it('is deterministic', () => {
    expect(generateDemoData({ today: SUNDAY, stamp: STAMP })).toEqual(data);
  });

  it('covers 12 weeks of completed, chronological sessions with no future dates', () => {
    const s = summarize(data);
    expect(s.workouts).toBeGreaterThanOrEqual(40);
    expect(s.workouts).toBeLessThanOrEqual(48);
    expect(data.workouts.every((w) => w.status === 'completed' && w.ended_at)).toBe(true);
    const starts = data.workouts.map((w) => w.started_at);
    expect([...starts].sort()).toEqual(starts);
    expect(starts.every((t) => Date.parse(t) <= SUNDAY.getTime())).toBe(true);
    expect(new Set(starts.map(weekOf)).size).toBe(DEMO_WEEKS);
    // The newest session is today's Upper day, as in the export.
    expect(data.workouts.at(-1)).toMatchObject({ name: 'Upper' });
    expect(data.workouts.at(-1)!.started_at.slice(0, 10)).toBe('2026-10-11');
  });

  it('has valid, unique ids and complete references', () => {
    const ids = [...data.workouts, ...data.workout_exercises, ...data.sets].map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    const workouts = new Set(data.workouts.map((w) => w.id));
    const entries = new Set(data.workout_exercises.map((e) => e.id));
    const exercises = new Set(CATALOG.map((e) => e.id));
    expect(
      data.workout_exercises.every(
        (e) => workouts.has(e.workout_id) && exercises.has(e.exercise_id),
      ),
    ).toBe(true);
    expect(data.sets.every((s) => entries.has(s.workout_exercise_id))).toBe(true);
  });

  it('logs realistic sets: whole reps, plate-sized weights, all completed, inside the session', () => {
    const entryWorkout = new Map(data.workout_exercises.map((e) => [e.id, e.workout_id]));
    const byWorkout = new Map(data.workouts.map((w) => [w.id, w]));
    for (const s of data.sets) {
      expect(Number.isInteger(s.reps) && s.reps >= 1 && s.reps <= 20).toBe(true);
      expect(s.weight_kg).toBeGreaterThanOrEqual(0);
      expect(Math.round(s.weight_kg * 2) / 2).toBe(s.weight_kg); // multiples of 0.5 kg
      const w = byWorkout.get(entryWorkout.get(s.workout_exercise_id)!)!;
      expect(s.completed_at! > w.started_at && s.completed_at! < w.ended_at!).toBe(true);
    }
    const minutes = data.workouts.map(
      (w) => (Date.parse(w.ended_at!) - Date.parse(w.started_at)) / 60000,
    );
    expect(Math.min(...minutes)).toBeGreaterThan(35);
    expect(Math.max(...minutes)).toBeLessThan(90);
  });

  it('shows progressive overload on the bench, ending near the export (about 100 kg est. 1RM)', () => {
    const benchEntries = new Map(
      data.workout_exercises
        .filter((e) => e.exercise_id === bench.id)
        .map((e) => [e.id, e.workout_id]),
    );
    const weekOfWorkout = new Map(data.workouts.map((w) => [w.id, weekOf(w.started_at)]));
    const e1rmByWeek = new Map<number, number>();
    for (const s of data.sets) {
      const wid = benchEntries.get(s.workout_exercise_id);
      if (!wid) continue;
      const wk = weekOfWorkout.get(wid)!;
      e1rmByWeek.set(wk, Math.max(e1rmByWeek.get(wk) ?? 0, estimated1RM(s.weight_kg, s.reps)));
    }
    const first = e1rmByWeek.get(0) ?? e1rmByWeek.get(1)!;
    const last = e1rmByWeek.get(DEMO_WEEKS - 1)!;
    expect(last).toBeGreaterThan(first * 1.1);
    expect(last).toBeGreaterThan(95);
    expect(last).toBeLessThan(108);
  });

  it('has a lighter deload week than its neighbours', () => {
    const entryWorkout = new Map(data.workout_exercises.map((e) => [e.id, e.workout_id]));
    const volume = new Map<string, number>();
    for (const s of data.sets) {
      const wid = entryWorkout.get(s.workout_exercise_id)!;
      volume.set(wid, (volume.get(wid) ?? 0) + s.weight_kg * s.reps);
    }
    const bySlot = new Map<string, number>(); // "week:name" -> volume
    for (const w of data.workouts)
      bySlot.set(`${weekOf(w.started_at)}:${w.name}`, volume.get(w.id)!);
    let compared = 0;
    for (const name of ['Pull A', 'Push A', 'Legs', 'Upper']) {
      const deload = bySlot.get(`${DELOAD_WEEK}:${name}`);
      const before = bySlot.get(`${DELOAD_WEEK - 1}:${name}`);
      const after = bySlot.get(`${DELOAD_WEEK + 1}:${name}`);
      if (deload === undefined || before === undefined || after === undefined) continue;
      compared++;
      expect(deload).toBeLessThan(0.85 * Math.min(before, after));
    }
    expect(compared).toBeGreaterThanOrEqual(2);
  });

  it('keeps ids stable as days pass, so a re-seed updates rows instead of adding new ones', () => {
    const saturday = generateDemoData({
      today: new Date('2026-10-10T18:00:00.000Z'),
      stamp: STAMP,
    });
    const sundayIds = new Set(
      [...data.workouts, ...data.workout_exercises, ...data.sets].map((r) => r.id),
    );
    for (const row of [...saturday.workouts, ...saturday.workout_exercises, ...saturday.sets]) {
      expect(sundayIds.has(row.id)).toBe(true);
    }
    expect(data.workouts.length).toBe(saturday.workouts.length + 1); // Sunday's session
    // A week later the same plan slot moves forward a week but keeps its id.
    const nextWeek = generateDemoData({
      today: new Date('2026-10-18T18:00:00.000Z'),
      stamp: STAMP,
    });
    const week1 = data.workouts.find((w) => w.name === 'Legs' && weekOf(w.started_at) === 1)!;
    const shifted = nextWeek.workouts.find((w) => w.id === week1.id)!;
    expect(shifted.started_at).toBe(new Date(Date.parse(week1.started_at) + 7 * DAY).toISOString());
  });
});
