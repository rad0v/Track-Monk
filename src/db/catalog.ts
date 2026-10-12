/**
 * Built-in exercise catalog. IDs are fixed (UUIDv5 of the name) so every device and
 * the server agree on them. The server migration seeds the same rows; regenerate
 * supabase/migrations seed with `npm run gen:catalog-sql` after changing this list.
 * Never change an existing id: logged workouts reference it.
 */
export const MUSCLE_GROUPS = ['Chest', 'Back', 'Legs', 'Shoulders', 'Arms', 'Core'] as const;
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

export const EQUIPMENT = ['Barbell', 'Dumbbell', 'Cable', 'Machine', 'Bodyweight'] as const;
export type Equipment = (typeof EQUIPMENT)[number];

export type CatalogExercise = {
  id: string;
  name: string;
  equipment: Equipment;
  muscleGroup: MuscleGroup;
};

export const CATALOG: readonly CatalogExercise[] = [
  {
    id: '0ed8f601-98a8-55dd-9bbb-40e2623e0c2f',
    name: 'Bench Press',
    equipment: 'Barbell',
    muscleGroup: 'Chest',
  },
  {
    id: '41b07d23-f2b1-5b21-9466-a8cfa5780f97',
    name: 'Incline Bench Press',
    equipment: 'Barbell',
    muscleGroup: 'Chest',
  },
  {
    id: '7a39fc48-4ad1-55a4-8cdd-a286f00c1fac',
    name: 'Incline Dumbbell Press',
    equipment: 'Dumbbell',
    muscleGroup: 'Chest',
  },
  {
    id: '784d5142-85c2-51e5-ab86-c22b72d51705',
    name: 'Dumbbell Bench Press',
    equipment: 'Dumbbell',
    muscleGroup: 'Chest',
  },
  {
    id: '5d200bf6-256e-5015-b30c-fca372957146',
    name: 'Cable Fly',
    equipment: 'Cable',
    muscleGroup: 'Chest',
  },
  {
    id: '6c73be45-b803-50a9-a4fe-6caba46adf21',
    name: 'Chest Dip',
    equipment: 'Bodyweight',
    muscleGroup: 'Chest',
  },
  {
    id: '6353a503-a687-52be-ac82-33b9ea6237a6',
    name: 'Push-up',
    equipment: 'Bodyweight',
    muscleGroup: 'Chest',
  },
  {
    id: '1e93c8e1-487e-51b2-954a-e48b826db13f',
    name: 'Machine Chest Press',
    equipment: 'Machine',
    muscleGroup: 'Chest',
  },
  {
    id: '75764a36-415a-53b5-84a0-44fc62902168',
    name: 'Deadlift',
    equipment: 'Barbell',
    muscleGroup: 'Back',
  },
  {
    id: '6d6a1c32-3a9c-5f55-8c55-147a519abf03',
    name: 'Barbell Row',
    equipment: 'Barbell',
    muscleGroup: 'Back',
  },
  {
    id: '4902de25-bd8f-520f-b21a-8ca859cafee3',
    name: 'Pull-up',
    equipment: 'Bodyweight',
    muscleGroup: 'Back',
  },
  {
    id: '3f98b413-7441-5188-92e0-abfaa8a6f9f4',
    name: 'Chin-up',
    equipment: 'Bodyweight',
    muscleGroup: 'Back',
  },
  {
    id: 'ae58eea4-903a-5a57-b08f-8a248cc339a7',
    name: 'Lat Pulldown',
    equipment: 'Cable',
    muscleGroup: 'Back',
  },
  {
    id: '35aca89e-6d54-5ed6-9ba5-caa22117b4e0',
    name: 'Seated Cable Row',
    equipment: 'Cable',
    muscleGroup: 'Back',
  },
  {
    id: '25110aaa-2b41-59b4-9942-194074c99743',
    name: 'Dumbbell Row',
    equipment: 'Dumbbell',
    muscleGroup: 'Back',
  },
  {
    id: '0c6286d4-3faa-58df-9910-7bf061fe6d11',
    name: 'T-Bar Row',
    equipment: 'Barbell',
    muscleGroup: 'Back',
  },
  {
    id: '83768629-0f81-5a2f-b80a-d676ca0a790d',
    name: 'Back Squat',
    equipment: 'Barbell',
    muscleGroup: 'Legs',
  },
  {
    id: 'fb6875b6-7b27-5c14-9f25-49130fdf0564',
    name: 'Front Squat',
    equipment: 'Barbell',
    muscleGroup: 'Legs',
  },
  {
    id: '67d7192d-8ed9-5150-b242-052fec8f24d7',
    name: 'Romanian Deadlift',
    equipment: 'Barbell',
    muscleGroup: 'Legs',
  },
  {
    id: 'f0f96df8-9bab-57af-ac09-cc4822a20459',
    name: 'Leg Press',
    equipment: 'Machine',
    muscleGroup: 'Legs',
  },
  {
    id: '5e305f09-3f3f-57d8-83da-f42d106f58e8',
    name: 'Bulgarian Split Squat',
    equipment: 'Dumbbell',
    muscleGroup: 'Legs',
  },
  {
    id: 'cfef17a1-9c01-5736-8380-bdd225ae6053',
    name: 'Walking Lunge',
    equipment: 'Dumbbell',
    muscleGroup: 'Legs',
  },
  {
    id: '666959fd-6a3c-54c2-b1e3-b3a5074ff2f0',
    name: 'Leg Extension',
    equipment: 'Machine',
    muscleGroup: 'Legs',
  },
  {
    id: '5e773238-3b2b-5eb0-ac4d-55b89d63aada',
    name: 'Leg Curl',
    equipment: 'Machine',
    muscleGroup: 'Legs',
  },
  {
    id: 'f1b2c8ca-e6f4-51df-9371-211ea17499b7',
    name: 'Hip Thrust',
    equipment: 'Barbell',
    muscleGroup: 'Legs',
  },
  {
    id: '30ebecbb-eca5-52cd-a91c-85cc2cf8329d',
    name: 'Standing Calf Raise',
    equipment: 'Machine',
    muscleGroup: 'Legs',
  },
  {
    id: '23c9ee48-20a5-53b8-bbe3-afa354224684',
    name: 'Overhead Press',
    equipment: 'Barbell',
    muscleGroup: 'Shoulders',
  },
  {
    id: '4a21c6c5-8a0d-5219-83a4-ccbbc86a616c',
    name: 'Dumbbell Shoulder Press',
    equipment: 'Dumbbell',
    muscleGroup: 'Shoulders',
  },
  {
    id: 'd96e6711-d745-555e-8011-415293b0fc77',
    name: 'Lateral Raise',
    equipment: 'Dumbbell',
    muscleGroup: 'Shoulders',
  },
  {
    id: '463bf46d-848b-5237-9d23-f8f07b0c7625',
    name: 'Cable Lateral Raise',
    equipment: 'Cable',
    muscleGroup: 'Shoulders',
  },
  {
    id: '53aa0bac-7b82-5b50-8db0-b6d5712795c4',
    name: 'Face Pull',
    equipment: 'Cable',
    muscleGroup: 'Shoulders',
  },
  {
    id: '1c1c9f26-d038-531d-ba0a-8eb0360d2e9f',
    name: 'Rear Delt Fly',
    equipment: 'Dumbbell',
    muscleGroup: 'Shoulders',
  },
  {
    id: '586dcefc-c92b-592e-b6c9-1e180b70e40c',
    name: 'Barbell Curl',
    equipment: 'Barbell',
    muscleGroup: 'Arms',
  },
  {
    id: 'e375975b-71f9-5cf2-9bf8-44e5a752f414',
    name: 'Dumbbell Curl',
    equipment: 'Dumbbell',
    muscleGroup: 'Arms',
  },
  {
    id: '4452ae8f-23b9-59c7-8bc1-36359a6366db',
    name: 'Hammer Curl',
    equipment: 'Dumbbell',
    muscleGroup: 'Arms',
  },
  {
    id: 'bd677dc0-efe7-59a0-ab67-35eadd16d70a',
    name: 'Preacher Curl',
    equipment: 'Machine',
    muscleGroup: 'Arms',
  },
  {
    id: '63e53fc8-628c-5965-af45-1dffbbe46109',
    name: 'Triceps Pushdown',
    equipment: 'Cable',
    muscleGroup: 'Arms',
  },
  {
    id: 'c28f63db-601b-593d-8def-7264fd0e42e8',
    name: 'Overhead Triceps Extension',
    equipment: 'Cable',
    muscleGroup: 'Arms',
  },
  {
    id: 'b1d0a6ee-ac03-57e3-856a-904203749e68',
    name: 'Skull Crusher',
    equipment: 'Barbell',
    muscleGroup: 'Arms',
  },
  {
    id: '32ffb7fb-7622-504c-b8a3-5cc0389587b2',
    name: 'Close-Grip Bench Press',
    equipment: 'Barbell',
    muscleGroup: 'Arms',
  },
  {
    id: '98f9b378-f120-5049-97cc-26e6bed15fcb',
    name: 'Plank',
    equipment: 'Bodyweight',
    muscleGroup: 'Core',
  },
  {
    id: '1db60d7c-7c1d-5220-a919-0d447a788cdb',
    name: 'Hanging Leg Raise',
    equipment: 'Bodyweight',
    muscleGroup: 'Core',
  },
  {
    id: '21776854-76fa-5409-9224-a402d18527ac',
    name: 'Cable Crunch',
    equipment: 'Cable',
    muscleGroup: 'Core',
  },
  {
    id: 'b4493b67-d441-582a-8980-42ec6d84914f',
    name: 'Ab Wheel Rollout',
    equipment: 'Bodyweight',
    muscleGroup: 'Core',
  },
];
