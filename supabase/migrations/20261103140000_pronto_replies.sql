-- Pronto's own last replies to each person (up to 3, encrypted), kept for 24
-- hours only so a problem report can show Martin what Pronto said (Martin,
-- 3 November). Never what the person wrote. Deleted with the person.
create table if not exists pronto_replies (
  participant_id  uuid primary key references participants(id) on delete cascade,
  texts           bytea not null,
  sent_at         timestamptz not null default now()
);
alter table pronto_replies enable row level security;
