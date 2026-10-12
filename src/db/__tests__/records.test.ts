/**
 * @jest-environment node
 */
import { CATALOG } from '@/db/catalog';

import { computeRecords, loadAnalysis } from '../analysis';
import type { Database } from '../database';
import { personalRecordKind, recordsInWorkout } from '../history';
import { betterRecord, mergeBest, recordKindFor, recordLabel } from '../records';
import { openTestDatabase } from '../testing/nodeDb';

const squat = CATALOG.find((e) => e.name === 'Back Squat')!;

describe('recordKindFor', () => {
  const prior = { maxKg: 100, repsAtMax: 6 };

  it('counts a heavier weight, whatever the reps', () => {
    expect(recordKindFor(prior, 102.5, 1)).toBe('weight');
    expect(recordKindFor(prior, 100.5, 3)).toBe('weight');
  });

  it('counts more reps at the current highest weight', () => {
    expect(recordKindFor(prior, 100, 7)).toBe('reps');
  });

  it('does not count anything else', () => {
    expect(recordKindFor(prior, 100, 6)).toBeNull(); // a tie
    expect(recordKindFor(prior, 100, 5)).toBeNull(); // fewer reps at the top weight
    expect(recordKindFor(prior, 95, 12)).toBeNull(); // lighter, however many reps
    expect(recordKindFor(prior, 97.5, 20)).toBeNull();
  });

  it('does not count a first-ever set', () => {
    expect(recordKindFor(null, 100, 5)).toBeNull();
    expect(recordKindFor(undefined, 100, 5)).toBeNull();
  });
});

describe('mergeBest and betterRecord', () => {
  it('keeps the heaviest weight and its best reps', () => {
    let best = mergeBest(null, 100, 5);
    best = mergeBest(best, 100, 8);
    best = mergeBest(best, 95, 15); // lighter: ignored
    expect(best).toEqual({ maxKg: 100, repsAtMax: 8 });
    expect(mergeBest(best, 102.5, 3)).toEqual({ maxKg: 102.5, repsAtMax: 3 });
  });

  it('shows the heaviest record, then the one with most reps', () => {
    const a = { weightKg: 100, reps: 8 };
    expect(betterRecord(undefined, a)).toBe(a);
    expect(betterRecord(a, { weightKg: 102.5, reps: 3 })).toEqual({ weightKg: 102.5, reps: 3 });
    expect(betterRecord(a, { weightKg: 100, reps: 9 })).toEqual({ weightKg: 100, reps: 9 });
    expect(betterRecord(a, { weightKg: 100, reps: 7 })).toBe(a);
  });

  it('words the record', () => {
    expect(recordLabel('weight', 105)).toBe('Heaviest weight');
    expect(recordLabel('reps', 102.5)).toBe('Most reps at 102.5 kg');
  });
});

describe('records over a history of squat sessions', () => {
  let db: Database;
  beforeEach(async () => {
    db = await openTestDatabase();
  });
  afterEach(async () => {
    await db.close();
  });

  async function session(id: string, day: number, sets: [number, number][]) {
    const at = `2026-10-${String(day).padStart(2, '0')}T10:00:00.000Z`;
    await db.run(
      `INSERT INTO workouts (id, name, status, started_at, ended_at, created_at, updated_at)
       VALUES (?, 'Legs', 'completed', ?, ?, ?, ?)`,
      [id, at, at, at, at],
    );
    await db.run(
      `INSERT INTO workout_exercises (id, workout_id, exercise_id, position, created_at, updated_at)
       VALUES (?, ?, ?, 0, ?, ?)`,
      [`${id}-e`, id, squat.id, at, at],
    );
    for (const [i, [kg, reps]] of sets.entries()) {
      await db.run(
        `INSERT INTO sets (id, workout_exercise_id, position, weight_kg, reps, completed_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [`${id}-s${i}`, `${id}-e`, i, kg, reps, at, at, at],
      );
    }
  }

  it('applies the rule workout by workout, in the database queries and in Analysis alike', async () => {
    await session('s1', 1, [[100, 5]]); // first ever: no record
    await session('s2', 2, [[100, 6]]); // same top weight, more reps: reps record
    await session('s3', 3, [[100, 6]]); // tie: nothing
    await session('s4', 4, [
      [100, 5],
      [95, 10],
    ]); // fewer reps at the top weight; a lighter set: nothing
    await session('s5', 5, [
      [102.5, 3],
      [100, 8],
    ]); // heavier weight: weight record (shown), not the 8 reps
    await session('s6', 6, [[100, 8]]); // below 102.5 now: nothing, even with 8 reps
    await session('s7', 7, [[102.5, 4]]); // more reps at the new top weight: reps record

    const expected = new Map([
      ['s2', { kind: 'reps', weightKg: 100, reps: 6 }],
      ['s5', { kind: 'weight', weightKg: 102.5, reps: 3 }],
      ['s7', { kind: 'reps', weightKg: 102.5, reps: 4 }],
    ]);

    for (const id of ['s1', 's2', 's3', 's4', 's5', 's6', 's7']) {
      const fromDb = await recordsInWorkout(db, id);
      const want = expected.get(id);
      expect(fromDb.map((r) => ({ kind: r.kind, weightKg: r.weightKg, reps: r.reps }))).toEqual(
        want ? [want] : [],
      );
    }

    const base = await loadAnalysis(db, new Date('2026-10-08T12:00:00.000Z'));
    expect(computeRecords(base).map((r) => [r.workoutId, r.kind, r.weightKg, r.reps])).toEqual([
      ['s2', 'reps', 100, 6],
      ['s5', 'weight', 102.5, 3],
      ['s7', 'reps', 102.5, 4],
    ]);
  });

  it('uses only earlier workouts: sets in the same workout never beat each other', async () => {
    await session('a', 1, [[100, 5]]);
    await session('b', 2, [
      [102.5, 5],
      [105, 5],
    ]);
    // Judged as the set is logged: both beat workout a's 100 kg.
    expect(await personalRecordKind(db, squat.id, 102.5, 5, '2026-10-02T10:00:00.000Z')).toBe(
      'weight',
    );
    expect(await personalRecordKind(db, squat.id, 105, 5, '2026-10-02T10:00:00.000Z')).toBe(
      'weight',
    );
    // Only the heaviest is shown for the workout.
    expect((await recordsInWorkout(db, 'b')).map((r) => r.weightKg)).toEqual([105]);
  });
});
