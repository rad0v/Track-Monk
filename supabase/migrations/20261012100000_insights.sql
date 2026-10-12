-- AI insights (phase 7).
--
-- The insights Edge Function saves generated insights here, one row per user, ISO week
-- and range, so a repeat request is served without calling Gemini again. It also counts
-- how many times a user asked for fresh full insights today.
--
-- Users can read their own rows. Nobody but the function (service role) writes them, so
-- there are no insert/update policies: a client cannot plant text in its own insights or
-- reset its daily count.

create table public.insights (
  user_id uuid not null references auth.users (id) on delete cascade,
  -- e.g. "2026-W41:12W"
  period_key text not null,
  range text not null check (range in ('4W', '12W', '6M')),
  sessions integer not null check (sessions >= 0),
  -- jsonb arrays of {kind, text}
  highlights jsonb check (highlights is null or jsonb_typeof(highlights) = 'array'),
  full_insights jsonb check (full_insights is null or jsonb_typeof(full_insights) = 'array'),
  model text not null,
  generated_at timestamptz not null default now(),
  primary key (user_id, period_key)
);

create table public.insight_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  -- UTC day
  day date not null,
  regenerations integer not null default 0 check (regenerations >= 0),
  primary key (user_id, day)
);

alter table public.insights enable row level security;
alter table public.insight_usage enable row level security;

revoke all on public.insights, public.insight_usage from anon, authenticated;
grant select on public.insights, public.insight_usage to authenticated;

create policy "Read own insights" on public.insights
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Read own insight usage" on public.insight_usage
  for select to authenticated using (user_id = (select auth.uid()));

-- Uses one regeneration for the day. Returns how many are left afterwards, or null when
-- the limit was already reached. One statement, so concurrent requests cannot overshoot.
create or replace function public.insights_consume_regeneration(p_user uuid, p_day date, p_limit integer)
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

-- Gives a regeneration back, for example when the model call failed.
create or replace function public.insights_refund_regeneration(p_user uuid, p_day date)
returns void
language sql
set search_path = ''
as $$
  update public.insight_usage
  set regenerations = greatest(regenerations - 1, 0)
  where user_id = p_user and day = p_day;
$$;

revoke execute on function public.insights_consume_regeneration(uuid, date, integer) from public, anon, authenticated;
revoke execute on function public.insights_refund_regeneration(uuid, date) from public, anon, authenticated;
grant execute on function public.insights_consume_regeneration(uuid, date, integer) to service_role;
grant execute on function public.insights_refund_regeneration(uuid, date) to service_role;
