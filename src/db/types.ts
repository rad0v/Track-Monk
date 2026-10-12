import type { Equipment, MuscleGroup } from './catalog';

type Meta = {
  id: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type ExerciseRow = Meta & {
  name: string;
  equipment: Equipment | string;
  muscle_group: MuscleGroup | string;
  is_custom: number;
};

export type WorkoutStatus = 'active' | 'completed';

export type WorkoutRow = Meta & {
  name: string;
  status: WorkoutStatus;
  started_at: string;
  ended_at: string | null;
};

export type WorkoutExerciseRow = Meta & {
  workout_id: string;
  exercise_id: string;
  position: number;
};

export type SetRow = Meta & {
  workout_exercise_id: string;
  position: number;
  weight_kg: number;
  reps: number;
  completed_at: string | null;
};

export type TableRow = {
  exercises: ExerciseRow;
  workouts: WorkoutRow;
  workout_exercises: WorkoutExerciseRow;
  sets: SetRow;
};

/** A workout with its exercises and sets, as the UI needs it. */
export type WorkoutDetail = {
  workout: WorkoutRow;
  exercises: {
    entry: WorkoutExerciseRow;
    exercise: ExerciseRow;
    sets: SetRow[];
  }[];
};

export type PlannedSet = { weightKg: number; reps: number };
