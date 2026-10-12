/**
 * @jest-environment node
 */
import { deriveAnalysis, loadAnalysis } from '@/db/analysis';
import type { Database } from '@/db/database';
import { openTestDatabase } from '@/db/testing/nodeDb';
import { generateDemoData } from '@/demo/generate';

import { validateRequest } from '../../../supabase/functions/_shared/insights';
import { buildInsightStats, safeLiftName } from '../stats';

const NOW = new Date('2026-10-11T18:00:00.000Z');
let db: Database;

beforeEach(async () => {
  db = await openTestDatabase();
  const demo = generateDemoData({ today: NOW, stamp: NOW.toISOString() });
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
afterEach(async () => {
  await db.close();
});

describe('buildInsightStats', () => {
  it('summarises the 12-week demo history in a form the server accepts', async () => {
    const view = deriveAnalysis(await loadAnalysis(db, NOW), '12W');
    const stats = buildInsightStats(view);

    expect(validateRequest({ mode: 'full', stats }).ok).toBe(true);
    expect(stats).toMatchObject({ range: '12W', weeks: 12, sessions: 45, weeksTrained: 12 });
    expect(stats.weeklyVolumeTonnes).toHaveLength(12);
    expect(stats.deloadWeek).toBe(9); // week index 8, one-based for people
    expect(stats.lifts.map((l) => l.name)).toEqual([
      'Bench Press',
      'Back Squat',
      'Deadlift',
      'Overhead Press',
    ]);
    const share = Object.values(stats.muscleSharePct).reduce((a, b) => a + b, 0);
    expect(share).toBeGreaterThanOrEqual(97);
    expect(share).toBeLessThanOrEqual(103); // rounding to whole percents
    expect(stats.volumeChangePct).toBeNull(); // nothing before the 12 weeks
  });

  it('works for every range and sends only totals, never sets', async () => {
    const base = await loadAnalysis(db, NOW);
    for (const range of ['4W', '12W', '6M'] as const) {
      const stats = buildInsightStats(deriveAnalysis(base, range));
      expect(validateRequest({ mode: 'highlights', stats }).ok).toBe(true);
      expect(stats.weeklyVolumeTonnes).toHaveLength(stats.weeks);
      const text = JSON.stringify(stats);
      expect(text).not.toMatch(/started_at|completed_at|workout|set_id|weight_kg/);
      expect(text.length).toBeLessThan(3000); // a small, bounded summary
    }
  });

  it('reports the volume against the earlier period when there is one', async () => {
    const stats = buildInsightStats(deriveAnalysis(await loadAnalysis(db, NOW), '4W'));
    expect(stats.volumeChangePct).not.toBeNull();
    expect(Number.isInteger(stats.volumeChangePct)).toBe(true);
  });
});

describe('safeLiftName', () => {
  it('keeps ordinary names and removes anything the server would reject', () => {
    expect(safeLiftName('Bench Press')).toBe('Bench Press');
    expect(safeLiftName("Farmer's Walk (heavy)")).toBe("Farmer's Walk (heavy)");
    expect(safeLiftName('Squat 💪🔥')).toBe('Squat');
    expect(safeLiftName('Curl <script>alert(1)</script>')).toBe('Curl scriptalert(1)/script');
    expect(safeLiftName('   spaced    out   ')).toBe('spaced out');
    expect(safeLiftName('x'.repeat(100))).toHaveLength(40);
    expect(safeLiftName('🔥🔥')).toBe('');
  });
});
