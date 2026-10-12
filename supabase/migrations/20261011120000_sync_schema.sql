-- Track-Monk sync schema (phase 5).
--
-- The phone is the source of truth for new data: every row is created on a device
-- with a client-generated UUID and pushed here with an upsert. Rules enforced here:
--   * Row-level security: a user can only read and write their own rows.
--   * Last-write-wins: an update whose updated_at is older than the stored row is
--     ignored, so a slow or retried push can never overwrite a newer edit.
--   * server_updated_at is stamped on every accepted write; devices pull by it.
--   * Deletes are tombstones (deleted_at). There is no DELETE policy: rows are only
--     removed when the account is deleted (ON DELETE CASCADE from auth.users).
--   * Child rows reference (parent id, user_id), so a row can never be attached to
--     another user's workout.

-- ---------------------------------------------------------------------------
-- Last-write-wins + server stamp

create or replace function public.tm_sync_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.updated_at < old.updated_at then
      return null; -- older version: keep the stored row
    end if;
    new.id := old.id;
    new.user_id := old.user_id;
    new.created_at := old.created_at;
  end if;
  new.server_updated_at := clock_timestamp();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Exercises: built-ins (user_id null, seeded below) and each user's custom ones.

create table public.exercises (
  id uuid primary key,
  user_id uuid default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  equipment text not null check (char_length(equipment) between 1 and 40),
  muscle_group text not null check (char_length(muscle_group) between 1 and 40),
  is_custom boolean not null default true,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default clock_timestamp(),
  check (is_custom = (user_id is not null))
);

create index exercises_user_sync on public.exercises (user_id, server_updated_at, id);

-- ---------------------------------------------------------------------------
-- Workouts

create table public.workouts (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  status text not null check (status in ('active', 'completed')),
  started_at timestamptz not null,
  ended_at timestamptz,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default clock_timestamp(),
  unique (id, user_id)
);

create index workouts_user_sync on public.workouts (user_id, server_updated_at, id);
create index workouts_user_started on public.workouts (user_id, started_at desc) where deleted_at is null;

-- ---------------------------------------------------------------------------
-- Exercises within a workout

create table public.workout_exercises (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  workout_id uuid not null,
  exercise_id uuid not null,
  position integer not null check (position >= 0),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default clock_timestamp(),
  unique (id, user_id),
  foreign key (workout_id, user_id) references public.workouts (id, user_id) on delete cascade
);

create index workout_exercises_user_sync on public.workout_exercises (user_id, server_updated_at, id);
create index workout_exercises_workout on public.workout_exercises (workout_id);

-- ---------------------------------------------------------------------------
-- Sets

create table public.sets (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  workout_exercise_id uuid not null,
  position integer not null check (position >= 0),
  weight_kg double precision not null check (weight_kg >= 0 and weight_kg < 10000),
  reps integer not null check (reps >= 0 and reps < 1000),
  completed_at timestamptz,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  server_updated_at timestamptz not null default clock_timestamp(),
  foreign key (workout_exercise_id, user_id)
    references public.workout_exercises (id, user_id) on delete cascade
);

create index sets_user_sync on public.sets (user_id, server_updated_at, id);
create index sets_workout_exercise on public.sets (workout_exercise_id);

-- ---------------------------------------------------------------------------
-- Triggers

create trigger exercises_sync_write before insert or update on public.exercises
  for each row execute function public.tm_sync_write();
create trigger workouts_sync_write before insert or update on public.workouts
  for each row execute function public.tm_sync_write();
create trigger workout_exercises_sync_write before insert or update on public.workout_exercises
  for each row execute function public.tm_sync_write();
create trigger sets_sync_write before insert or update on public.sets
  for each row execute function public.tm_sync_write();

-- ---------------------------------------------------------------------------
-- Row-level security

alter table public.exercises enable row level security;
alter table public.workouts enable row level security;
alter table public.workout_exercises enable row level security;
alter table public.sets enable row level security;

revoke all on public.exercises, public.workouts, public.workout_exercises, public.sets from anon;
revoke delete, truncate on public.exercises, public.workouts, public.workout_exercises, public.sets
  from authenticated;

create policy "Read built-in and own exercises" on public.exercises
  for select to authenticated
  using (user_id is null or user_id = (select auth.uid()));
create policy "Create own custom exercises" on public.exercises
  for insert to authenticated
  with check (user_id = (select auth.uid()) and is_custom);
create policy "Update own custom exercises" on public.exercises
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and is_custom);

create policy "Read own workouts" on public.workouts
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Create own workouts" on public.workouts
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Update own workouts" on public.workouts
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "Read own workout exercises" on public.workout_exercises
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Create own workout exercises" on public.workout_exercises
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Update own workout exercises" on public.workout_exercises
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "Read own sets" on public.sets
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Create own sets" on public.sets
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Update own sets" on public.sets
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
