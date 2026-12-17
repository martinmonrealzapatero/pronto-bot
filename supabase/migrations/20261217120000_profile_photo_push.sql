-- 17 Dec 2026 (Martin): profile photo, and notifications that say what they're about.
-- Rollback: drop table profile_photos; alter table participants drop column last_screen,
--   drop column last_screen_at, drop column push_details.

-- Which app screen the person last had open (only its name, e.g. 'pronto'),
-- so a reply or a read receipt doesn't send a notification to someone who is
-- already looking at it. Only the latest one is kept.
alter table participants add column if not exists last_screen text;
alter table participants add column if not exists last_screen_at timestamptz;

-- Profile, Notifications, "Show details": off means the lock screen only
-- ever says "Something new from Pronto".
alter table participants add column if not exists push_details boolean not null default true;

-- The profile photo, encrypted with the app key, shown only to its owner.
-- Removed with the person (on delete cascade) or when they remove it.
create table if not exists profile_photos (
  participant_id uuid primary key references participants(id) on delete cascade,
  payload text not null,
  updated_at timestamptz not null default now()
);
alter table profile_photos enable row level security;
