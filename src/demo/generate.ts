/**
 * Realistic 12-week training history for the demo account.
 *
 * Pure and deterministic: the same `today` always gives the same rows, and every id
 * is a UUIDv5 of the session's position in the plan (week, slot, exercise, set),
 * not of its date. Re-running the seed on a later day therefore updates the same
 * rows with shifted dates instead of piling up new ones.
 *
 * Node-only (see ids.ts). Imports use explicit .ts extensions so Node can run this
 * file directly; the app never imports it.
 */
import { CATALOG } from '../db/catalog.ts';
import type { SetRow, WorkoutExerciseRow, WorkoutRow } from '../db/types';
import { uuidv5 } from './ids.ts';

export const DEMO_NAMESPACE = 'b3c1f0a2-5d7e-4a68-9c21-0f4e8d6a7b19';
export const DEMO_WEEKS = 12;
/** Zero-based index of the deload week ("wk 9" in the design export). */
export const DELOAD_WEEK = 8;

type ExercisePlan = {
  name: string;
  /** Working weight in week 0. The weight goes up by `step` every `every` weeks. */
  kg: number;
  step: number;
  every: number;
  /** Target reps for the first set. After each weight step reps dip, then climb back. */
  reps: number;
  /** Bodyweight lifts grow in reps instead of weight. */
  repsPerWeek?: number;
  sets: number;
  /**
   * A main lift is programmed: weight steps up on schedule, reps dip after each step and
   * come back. Everything else is an accessory: it mostly holds its weight, and the reps
   * vary from session to session.
   */
  main?: boolean;
};

type SessionPlan = {
  name: string;
  /** Days after Monday: Pull A Mon, Push A Wed, Legs Fri, Upper Sun. */
  dayOffset: number;
  exercises: ExercisePlan[];
};

const PLAN: SessionPlan[] = [
  {
    name: 'Pull A',
    dayOffset: 0,
    exercises: [
      { name: 'Deadlift', kg: 110, step: 5, every: 2, reps: 5, sets: 3, main: true },
      { name: 'Barbell Row', kg: 60, step: 2.5, every: 3, reps: 8, sets: 4, main: true },
      { name: 'Pull-up', kg: 0, step: 0, every: 1, reps: 6, repsPerWeek: 0.35, sets: 3 },
      { name: 'Lat Pulldown', kg: 50, step: 2.5, every: 6, reps: 10, sets: 3 },
      { name: 'Face Pull', kg: 20, step: 2.5, every: 8, reps: 15, sets: 3 },
      { name: 'Dumbbell Curl', kg: 12, step: 1, every: 8, reps: 10, sets: 3 },
    ],
  },
  {
    name: 'Push A',
    dayOffset: 2,
    exercises: [
      { name: 'Bench Press', kg: 67.5, step: 2.5, every: 2, reps: 8, sets: 4, main: true },
      { name: 'Incline Dumbbell Press', kg: 24, step: 2, every: 6, reps: 10, sets: 3 },
      { name: 'Cable Fly', kg: 15, step: 2.5, every: 8, reps: 12, sets: 3 },
      { name: 'Triceps Pushdown', kg: 22.5, step: 2.5, every: 6, reps: 12, sets: 3 },
    ],
  },
  {
    name: 'Legs',
    dayOffset: 4,
    exercises: [
      { name: 'Back Squat', kg: 90, step: 5, every: 3, reps: 8, sets: 4, main: true },
      { name: 'Romanian Deadlift', kg: 80, step: 5, every: 6, reps: 8, sets: 3 },
      { name: 'Leg Press', kg: 140, step: 10, every: 5, reps: 10, sets: 3 },
      { name: 'Bulgarian Split Squat', kg: 16, step: 2, every: 8, reps: 10, sets: 3 },
      { name: 'Standing Calf Raise', kg: 60, step: 5, every: 8, reps: 12, sets: 3 },
    ],
  },
  {
    name: 'Upper',
    dayOffset: 6,
    exercises: [
      { name: 'Overhead Press', kg: 42.5, step: 2.5, every: 3, reps: 8, sets: 3, main: true },
      { name: 'Dumbbell Row', kg: 28, step: 2, every: 6, reps: 10, sets: 3 },
      { name: 'Lateral Raise', kg: 8, step: 1, every: 8, reps: 15, sets: 3 },
      { name: 'Hammer Curl', kg: 12, step: 1, every: 8, reps: 10, sets: 3 },
    ],
  },
];

/** Chance that a session before the current week was missed (life happens). */
const MISS_RATE = 0.1;
const MINUTE = 60_000;
const DAY = 86_400_000;

// ---------------------------------------------------------------------------
// Deterministic randomness

function hash32(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** mulberry32: a small seeded generator returning floats in [0, 1). */
function rngFor(key: string): () => number {
  let a = hash32(key);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const roundTo = (value: number, step: number) => Math.round(value / step) * step;
const clean = (n: number) => Math.round(n * 100) / 100;

const catalogByName = new Map(CATALOG.map((e) => [e.name, e]));
function exerciseNamed(name: string) {
  const e = catalogByName.get(name);
  if (!e) throw new Error(`Demo plan uses "${name}", which is not in the catalog`);
  return e;
}

// ---------------------------------------------------------------------------

export type DemoData = {
  workouts: WorkoutRow[];
  workout_exercises: WorkoutExerciseRow[];
  sets: SetRow[];
};

export type DemoOptions = {
  /** "Now". Sessions that would start after this are not generated. */
  today: Date;
  /** `updated_at` for every row. Use the run time so re-seeding always wins last-write-wins. */
  stamp: string;
};

export function generateDemoData({ today, stamp }: DemoOptions): DemoData {
  const out: DemoData = { workouts: [], workout_exercises: [], sets: [] };
  const mondayThisWeek =
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()) -
    ((today.getUTCDay() + 6) % 7) * DAY;

  for (let w = 0; w < DEMO_WEEKS; w++) {
    const weekMonday = mondayThisWeek - (DEMO_WEEKS - 1 - w) * 7 * DAY;
    PLAN.forEach((session, slot) => {
      const key = `${w}:${slot}`;
      const rng = rngFor(`session:${key}`);
      const missed = rng() < MISS_RATE && w < DEMO_WEEKS - 1;
      const startsAt =
        weekMonday + session.dayOffset * DAY + 12 * 60 * MINUTE + Math.floor(rng() * 50) * MINUTE;
      if (missed || startsAt > today.getTime()) return;

      const deload = w === DELOAD_WEEK;
      const workoutId = uuidv5(`workout:${key}`, DEMO_NAMESPACE);
      const started = new Date(startsAt).toISOString();
      let clock = startsAt + 4 * MINUTE;
      const sets: SetRow[] = [];

      session.exercises.forEach((plan, ei) => {
        const exercise = exerciseNamed(plan.name);
        const step = exercise.equipment === 'Dumbbell' ? 1 : 2.5;
        const steps = Math.floor(w / plan.every);
        const weight = (deload ? 0.9 : 1) * (plan.kg + plan.step * steps);
        const kg = plan.kg === 0 ? 0 : Math.max(step, roundTo(weight, step));
        // Main lifts: right after a weight step the first sessions have fewer reps, then
        // they come back; now and then a session is just an off day. Accessories keep the
        // same weight and the reps simply vary a little from one session to the next.
        const draw = rngFor(`day:${key}:${ei}`)();
        const reps0 = Math.round(plan.reps + (plan.repsPerWeek ?? 0) * w);
        const baseReps = plan.main
          ? reps0 -
            (steps > 0 && w % plan.every < Math.ceil(plan.every / 2) ? 2 : 0) -
            (draw < 0.15 ? 1 : 0)
          : reps0 - Math.floor(draw * 3);
        const setCount = deload ? Math.max(2, plan.sets - 1) : plan.sets;
        const entryId = uuidv5(`entry:${key}:${ei}`, DEMO_NAMESPACE);
        out.workout_exercises.push({
          id: entryId,
          workout_id: workoutId,
          exercise_id: exercise.id,
          position: ei,
          created_at: started,
          updated_at: stamp,
          deleted_at: null,
        });

        for (let j = 0; j < setCount; j++) {
          const r = rngFor(`set:${key}:${ei}:${j}`);
          // Reps fall off across sets; the last set is sometimes a lighter back-off.
          let reps = baseReps - Math.floor(r() * (j + 1) * 0.9);
          let setKg = kg;
          if (kg > 0 && j === setCount - 1 && setCount >= 3 && r() < 0.2) {
            setKg = Math.max(step, kg - step);
            reps += 1;
          }
          clock += Math.round((3.2 + r() * 1.8) * MINUTE);
          sets.push({
            id: uuidv5(`set:${key}:${ei}:${j}`, DEMO_NAMESPACE),
            workout_exercise_id: entryId,
            position: j,
            weight_kg: clean(setKg),
            reps: Math.max(1, reps),
            completed_at: new Date(clock).toISOString(),
            created_at: started,
            updated_at: stamp,
            deleted_at: null,
          });
        }
      });

      out.sets.push(...sets);
      out.workouts.push({
        id: workoutId,
        name: session.name,
        status: 'completed',
        started_at: started,
        ended_at: new Date(clock + 3 * MINUTE).toISOString(),
        created_at: started,
        updated_at: stamp,
        deleted_at: null,
      });
    });
  }
  return out;
}

/** Counts for logging and tests. */
export function summarize(data: DemoData) {
  const first = data.workouts[0]?.started_at ?? null;
  const last = data.workouts[data.workouts.length - 1]?.started_at ?? null;
  return {
    workouts: data.workouts.length,
    workoutExercises: data.workout_exercises.length,
    sets: data.sets.length,
    first,
    last,
  };
}
