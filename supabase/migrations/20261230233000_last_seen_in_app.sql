-- Using the app now counts as being here (_shared/quiet.ts, 31 Dec 2026). Before, only messages and chat buttons did,
-- so people who used the app looked silent. This catches up once, from the time a screen was last open.
-- Safe to run twice. Roll back: nothing to undo, last_seen_at only moves forward to a time they were really there.
update public.participants set last_seen_at = last_screen_at where last_screen_at > last_seen_at;
