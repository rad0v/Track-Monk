-- Weight unit choice (kg or lb) on the profile.
--
-- Weights are always stored in kilograms; this only records which unit the user prefers,
-- so a new phone starts with the same choice. The phone keeps its own copy for instant,
-- offline display. The existing profile policies already cover the new column.

alter table public.profiles
  add column units text not null default 'kg' check (units in ('kg', 'lb'));
