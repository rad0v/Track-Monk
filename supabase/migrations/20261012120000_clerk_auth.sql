-- Clerk as the identity provider.
--
-- Sign-in moves from Supabase Auth to Clerk. Supabase accepts Clerk session tokens
-- through its third-party auth integration (Authentication → Sign In / Providers →
-- Clerk), and Clerk adds the "role": "authenticated" claim PostgREST needs. A user is
-- now identified by the token's `sub` claim, a Clerk user ID such as "user_2abc…",
-- which is text, not a uuid, and has no row in auth.users.
--
-- This migration:
--   * adds public.requesting_user_id(), the Clerk user ID of the caller (null for anon
--     and for the service role);
--   * turns every user_id column into text that defaults to that ID;
--   * drops the foreign keys to auth.users (deleting a Clerk user does not cascade here);
--   * rewrites the row-level security policies and the insights functions to match.
--
-- Existing rows keep their old Supabase user IDs and are no longer visible to anyone.
-- They were test data; see README "Moving to Clerk" for the clean-up query.

create or replace function public.requesting_user_id()
returns text
language sql
stable
set search_path = ''
as $$
  select nullif(auth.jwt() ->> 'sub', '')
$$;

revoke execute on function public.requesting_user_id() from public, anon;
grant execute on function public.requesting_user_id() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Policies depend on user_id, so they go first.

drop policy "Read built-in and own exercises" on public.exercises;
drop policy "Create own custom exercises" on public.exercises;
drop policy "Update own custom exercises" on public.exercises;
drop policy "Read own workouts" on public.workouts;
drop policy "Create own workouts" on public.workouts;
drop policy "Update own workouts" on public.workouts;
drop policy "Read own workout exercises" on public.workout_exercises;
drop policy "Create own workout exercises" on public.workout_exercises;
drop policy "Update own workout exercises" on public.workout_exercises;
drop policy "Read own sets" on public.sets;
drop policy "Create own sets" on public.sets;
drop policy "Update own sets" on public.sets;
drop policy "Read own insights" on public.insights;
drop policy "Read own insight usage" on public.insight_usage;

-- ---------------------------------------------------------------------------
-- Foreign keys: the ones to auth.users go away; the (parent id, user_id) pairs are
-- rebuilt once both sides are text.

do $$
declare
  r record;
begin
  for r in
    select conrelid::regclass as tbl, conname
    from pg_constraint
    where contype = 'f'
      and confrelid = 'auth.users'::regclass
      and connamespace = 'public'::regnamespace
  loop
    execute format('alter table %s drop constraint %I', r.tbl, r.conname);
  end loop;
end;
$$;

alter table public.workout_exercises drop constraint workout_exercises_workout_id_user_id_fkey;
alter table public.sets drop constraint sets_workout_exercise_id_user_id_fkey;

-- ---------------------------------------------------------------------------
-- user_id columns

alter table public.exercises
  alter column user_id drop default,
  alter column user_id type text using user_id::text,
  alter column user_id set default public.requesting_user_id();
alter table public.workouts
  alter column user_id drop default,
  alter column user_id type text using user_id::text,
  alter column user_id set default public.requesting_user_id();
alter table public.workout_exercises
  alter column user_id drop default,
  alter column user_id type text using user_id::text,
  alter column user_id set default public.requesting_user_id();
alter table public.sets
  alter column user_id drop default,
  alter column user_id type text using user_id::text,
  alter column user_id set default public.requesting_user_id();
-- Written only by the insights function, which always passes the user explicitly.
alter table public.insights alter column user_id type text using user_id::text;
alter table public.insight_usage alter column user_id type text using user_id::text;

alter table public.workout_exercises
  add constraint workout_exercises_workout_id_user_id_fkey
  foreign key (workout_id, user_id) references public.workouts (id, user_id) on delete cascade;
alter table public.sets
  add constraint sets_workout_exercise_id_user_id_fkey
  foreign key (workout_exercise_id, user_id)
  references public.workout_exercises (id, user_id) on delete cascade;

-- ---------------------------------------------------------------------------
-- Row-level security, same rules as before with the Clerk user ID.

create policy "Read built-in and own exercises" on public.exercises
  for select to authenticated
  using (user_id is null or user_id = (select public.requesting_user_id()));
create policy "Create own custom exercises" on public.exercises
  for insert to authenticated
  with check (user_id = (select public.requesting_user_id()) and is_custom);
create policy "Update own custom exercises" on public.exercises
  for update to authenticated
  using (user_id = (select public.requesting_user_id()))
  with check (user_id = (select public.requesting_user_id()) and is_custom);

create policy "Read own workouts" on public.workouts
  for select to authenticated using (user_id = (select public.requesting_user_id()));
create policy "Create own workouts" on public.workouts
  for insert to authenticated with check (user_id = (select public.requesting_user_id()));
create policy "Update own workouts" on public.workouts
  for update to authenticated
  using (user_id = (select public.requesting_user_id()))
  with check (user_id = (select public.requesting_user_id()));

create policy "Read own workout exercises" on public.workout_exercises
  for select to authenticated using (user_id = (select public.requesting_user_id()));
create policy "Create own workout exercises" on public.workout_exercises
  for insert to authenticated with check (user_id = (select public.requesting_user_id()));
create policy "Update own workout exercises" on public.workout_exercises
  for update to authenticated
  using (user_id = (select public.requesting_user_id()))
  with check (user_id = (select public.requesting_user_id()));

create policy "Read own sets" on public.sets
  for select to authenticated using (user_id = (select public.requesting_user_id()));
create policy "Create own sets" on public.sets
  for insert to authenticated with check (user_id = (select public.requesting_user_id()));
create policy "Update own sets" on public.sets
  for update to authenticated
  using (user_id = (select public.requesting_user_id()))
  with check (user_id = (select public.requesting_user_id()));

create policy "Read own insights" on public.insights
  for select to authenticated using (user_id = (select public.requesting_user_id()));
create policy "Read own insight usage" on public.insight_usage
  for select to authenticated using (user_id = (select public.requesting_user_id()));

-- ---------------------------------------------------------------------------
-- Insights functions take the Clerk user ID.

drop function public.insights_consume_regeneration(uuid, date, integer);
drop function public.insights_refund_regeneration(uuid, date);

create function public.insights_consume_regeneration(p_user text, p_day date, p_limit integer)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  used integer;
begin
  insert into public.insight_usage as u (user_id, day, regenerations)
  values (p_user, p_day, 1)
  on conflict (user_id, day) do update
    set regenerations = u.regenerations + 1
    where u.regenerations < p_limit
  returning u.regenerations into used;
  if used is null then
    return null;
  end if;
  return p_limit - used;
end;
$$;

create function public.insights_refund_regeneration(p_user text, p_day date)
returns void
language sql
set search_path = ''
as $$
  update public.insight_usage
  set regenerations = greatest(regenerations - 1, 0)
  where user_id = p_user and day = p_day;
$$;

revoke execute on function public.insights_consume_regeneration(text, date, integer) from public, anon, authenticated;
revoke execute on function public.insights_refund_regeneration(text, date) from public, anon, authenticated;
grant execute on function public.insights_consume_regeneration(text, date, integer) to service_role;
grant execute on function public.insights_refund_regeneration(text, date) to service_role;
