-- The night run (Martin, 30 Dec 2026): tomorrow's dishes per person, what Claude still has to write, and new dishes
-- the AI made that day. Written by _shared/night.ts. Safe to run twice. Roll back: drop table prepared_dishes, night_orders, night_dishes;
create table if not exists public.prepared_dishes (
  participant_id uuid not null references public.participants(id) on delete cascade,
  for_day date not null,
  recipe_id text not null, -- a cookbook dish, or one being written that night: it counts once it is live
  mood text not null check (mood in ('anything', 'quick', 'light')),
  primary key (participant_id, for_day, recipe_id)
);
create table if not exists public.night_orders (
  no integer primary key, -- a random number: all that Claude sees of whose kitchen it is
  participant_id uuid not null references public.participants(id) on delete cascade,
  for_day date not null,
  ask jsonb not null, -- foods with days left, time, tools, how many dishes are missing. No name, no allergy.
  ideas jsonb, -- Claude's ideas: name and foods only
  chosen jsonb, -- the ones worth writing, picked by the app's own scoring
  unique (participant_id, for_day)
);
create table if not exists public.night_dishes (
  id bigint generated always as identity primary key,
  day date not null default current_date,
  dish jsonb not null, -- the dish itself: never who it was made for or what they typed
  done boolean not null default false
);
-- Off until everyone in the pilot has been told (the privacy notice promises that): then Claude gets no orders and no AI dish is kept.
alter table public.settings add column if not exists night_claude boolean not null default false;
alter table public.prepared_dishes enable row level security; -- no policies: only the server reads them
alter table public.night_orders enable row level security;
alter table public.night_dishes enable row level security;
revoke all on public.prepared_dishes, public.night_orders, public.night_dishes from anon, authenticated;
