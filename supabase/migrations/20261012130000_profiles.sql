-- User profile (phase 8): bodyweight and height.
--
-- One row per user, stored on the server only (not in the phone's offline outbox): the
-- Profile screen reads and writes it directly. Name and email live in Clerk. Units are
-- fixed: kilograms and centimetres.
--
-- A user can read, create and change their own row. There is no DELETE policy; the row
-- is only removed by an admin.

create table public.profiles (
  user_id text primary key default public.requesting_user_id(),
  bodyweight_kg double precision check (bodyweight_kg is null or (bodyweight_kg > 0 and bodyweight_kg < 1000)),
  height_cm double precision check (height_cm is null or (height_cm > 0 and height_cm < 300)),
  updated_at timestamptz not null default now()
);

create or replace function public.tm_profile_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    new.user_id := old.user_id;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_write before insert or update on public.profiles
  for each row execute function public.tm_profile_write();

alter table public.profiles enable row level security;

revoke all on public.profiles from anon;
revoke delete, truncate on public.profiles from authenticated;

create policy "Read own profile" on public.profiles
  for select to authenticated using (user_id = (select public.requesting_user_id()));
create policy "Create own profile" on public.profiles
  for insert to authenticated with check (user_id = (select public.requesting_user_id()));
create policy "Update own profile" on public.profiles
  for update to authenticated
  using (user_id = (select public.requesting_user_id()))
  with check (user_id = (select public.requesting_user_id()));
