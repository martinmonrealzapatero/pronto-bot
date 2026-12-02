-- Recipe base (step 2b, 2 Dec 2026). Written by Claude in the session, checked
-- by supabase/recipes/check.py, loaded by .github/workflows/recipes-load.yml.
-- No personal data. Only the server functions read it (RLS on, no policies).
-- Roll back: drop table public.recipes;
create table if not exists public.recipes (
  id text primary key,
  title text not null,
  cuisine text not null,
  region text,
  kind text not null,
  minutes int not null check (minutes between 5 and 180),
  difficulty text not null,
  technique text not null,
  moods text[] not null default '{}',
  foods text[] not null,
  extras text[] not null default '{}',
  swaps jsonb not null default '[]',
  diets text[] not null default '{}',
  allergens text[] not null default '{}',
  steps text[] not null check (cardinality(steps) between 1 and 8),
  photo_key text not null,
  updated_at timestamptz not null default now()
);
alter table public.recipes enable row level security;
create index if not exists recipes_cuisine_kind on public.recipes (cuisine, kind);
create index if not exists recipes_foods on public.recipes using gin (foods);
create index if not exists recipes_moods on public.recipes using gin (moods);
