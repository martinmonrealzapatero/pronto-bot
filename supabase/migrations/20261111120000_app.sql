-- The Tavola app replaces the Telegram bot for participants (Martin, 11 November).
-- Pronto's code is unchanged: each app user gets an internal chat number, and
-- what Pronto "sends" to it lands in their app feed instead of Telegram.
-- Martin's own tools (approvals, alerts, /export) stay on Telegram.

-- Sign-in: Supabase Auth (email + one-time code). The email lives only in
-- Supabase Auth; participants keep just the account id.
alter table participants add column if not exists auth_user_id uuid unique;
create sequence if not exists app_chat_seq;

-- Pronto's own messages to an app user (never what the person wrote),
-- encrypted, kept 7 days so the app can show today's ideas and replies.
create table if not exists app_messages (
  id             bigserial primary key,
  participant_id uuid not null references participants(id) on delete cascade,
  payload        bytea not null,           -- encrypted JSON: text, buttons, html
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index if not exists app_messages_participant on app_messages (participant_id, id);
alter table app_messages enable row level security;

-- A receipt photo or PDF uploaded in the app: encrypted, kept at most 48
-- hours so it can be read again after "Something's off" (as Telegram's file
-- reference was), then deleted.
create table if not exists app_uploads (
  id             uuid primary key default gen_random_uuid(),
  participant_id uuid not null references participants(id) on delete cascade,
  media_type     text not null,
  data           bytea not null,           -- encrypted file
  created_at     timestamptz not null default now(),
  expires_at     timestamptz not null default now() + interval '48 hours'
);
alter table app_uploads enable row level security;

-- Where to deliver "Your ideas are ready" (web push). The address belongs to
-- the person's browser; no food or personal data is ever sent through it.
create table if not exists push_subscriptions (
  id             uuid primary key default gen_random_uuid(),
  participant_id uuid not null references participants(id) on delete cascade,
  endpoint       text not null unique,
  keys           jsonb not null,
  created_at     timestamptz not null default now()
);
alter table push_subscriptions enable row level security;

-- Deleting a participant also deletes their sign-in account. The database
-- can't call Supabase Auth itself, so it queues the account here and the app
-- and jobs functions delete it through Supabase's admin API (minutes, not days).
create table if not exists auth_deletions (
  auth_user_id uuid primary key,
  queued_at    timestamptz not null default now()
);
alter table auth_deletions enable row level security;

create or replace function queue_auth_deletion() returns trigger language plpgsql set search_path = public as $$
begin
  if old.auth_user_id is not null then
    insert into auth_deletions (auth_user_id) values (old.auth_user_id) on conflict do nothing;
  end if;
  return old;
end $$;
drop trigger if exists participants_auth_deletion on participants;
create trigger participants_auth_deletion after delete on participants
  for each row execute function queue_auth_deletion();
