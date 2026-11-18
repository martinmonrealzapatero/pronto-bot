-- Problem reports and improvement ideas (Martin, 16-18 November).
-- Kept so the nightly fix run (3am Rome) can work on them, then deleted after
-- 30 days, or with the account. Only what the person typed into the Report
-- tab or the ideas box, never their chat messages. Screenshots are not kept:
-- they go to Martin on Telegram only.
create table if not exists feedback (
  id             uuid primary key default gen_random_uuid(),
  participant_id uuid not null references participants(id) on delete cascade,
  kind           text not null check (kind in ('bug', 'idea')),
  what           text not null,
  expected       text,
  screen         text,
  pronto_reply   text,                 -- Pronto's own last reply, for context
  has_screenshot boolean not null default false,
  status         text not null default 'new' check (status in (
                   'new', 'fixed', 'not_reproduced', 'needs_martin', 'not_a_bug',
                   'duplicate', 'planned', 'built', 'declined')),
  fix_note       text,                 -- one plain line for the person, written by the fix run
  handled_at     timestamptz,
  notified_at    timestamptz,
  owner_told_at  timestamptz,          -- Martin's morning summary of the night's run
  created_at     timestamptz not null default now()
);
create index if not exists feedback_open on feedback (status, created_at);
alter table feedback enable row level security;
-- No policies: only the server (service role) reads or writes it.
