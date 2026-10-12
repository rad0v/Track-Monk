import { formatWeight } from '@/lib/format';
import type { WeightUnit } from '@/units/units';

/**
 * The personal-record rule, in one place (used while logging, on the finish and past
 * session screens, and in Analysis).
 *
 * A set is a new PR when, compared with every earlier workout for that exercise:
 *  - 'weight': it is heavier than any weight ever lifted, or
 *  - 'reps':   it is at the current highest weight with more reps than before.
 * Nothing else counts: a lighter set never is, however many reps. The first time an
 * exercise is ever logged there is nothing to beat, so it is not a record. Sets in
 * the same workout are only compared with earlier workouts, never with each other.
 */
export type RecordKind = 'weight' | 'reps';

/** What the earlier workouts hold for one exercise. */
export type ExerciseBest = { maxKg: number; repsAtMax: number };

export function recordKindFor(
  prior: ExerciseBest | undefined | null,
  weightKg: number,
  reps: number,
): RecordKind | null {
  if (!prior) return null;
  if (weightKg > prior.maxKg) return 'weight';
  if (weightKg === prior.maxKg && reps > prior.repsAtMax) return 'reps';
  return null;
}

/** The best after adding a set: heavier wins, then more reps at that weight. */
export function mergeBest(
  prior: ExerciseBest | undefined | null,
  weightKg: number,
  reps: number,
): ExerciseBest {
  if (!prior || weightKg > prior.maxKg) return { maxKg: weightKg, repsAtMax: reps };
  if (weightKg === prior.maxKg)
    return { maxKg: prior.maxKg, repsAtMax: Math.max(prior.repsAtMax, reps) };
  return prior;
}

/** Of several record sets in one workout, the one to show: heaviest, then most reps. */
export function betterRecord<T extends { weightKg: number; reps: number }>(
  a: T | undefined,
  b: T,
): T {
  if (!a) return b;
  return b.weightKg > a.weightKg || (b.weightKg === a.weightKg && b.reps > a.reps) ? b : a;
}

/** Caption for a record, e.g. "Heaviest weight" or "Most reps at 80 kg". */
export function recordLabel(kind: RecordKind, weightKg: number, unit: WeightUnit = 'kg'): string {
  return kind === 'weight'
    ? 'Heaviest weight'
    : `Most reps at ${formatWeight(weightKg, unit)} ${unit}`;
}
