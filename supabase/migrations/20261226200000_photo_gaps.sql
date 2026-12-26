-- Dish photos the app is missing (Martin, 26 Dec 2026). What the picture must show, in words from a
-- fixed list ("soup", "pumpkin"): never a dish's name, who got it or what they wrote. No personal data.
-- Written by _shared/photo-gaps.ts, read by the daily photo run (docs in the photo repo). Safe to run twice.
-- Roll back: drop table photo_gaps;
create table if not exists public.photo_gaps (
  key text primary key check (key ~ '^need_[a-z0-9_]+$'),
  form text not null,
  shape text,
  sauce text,
  see text[] not null,
  days integer not null default 1,
  first_seen date not null default current_date,
  last_seen date not null default current_date,
  taken boolean not null default false -- the photo run has put it on its list
);
alter table public.photo_gaps enable row level security; -- no policies: only the server reads it
revoke all on public.photo_gaps from anon, authenticated;
