-- Sign-up inside the app (Martin, 21-23 Dec): replaces the Tally form.
-- Safe to run twice (the deploy re-applies it on every push).

-- Name (as typed; greetings use the first word) and country, from the sign-in
-- screen (Martin, 23 Dec), so Pronto can greet people and suggest some dishes
-- from home. Encrypted.
alter table participants add column if not exists first_name bytea;
alter table participants add column if not exists home_country bytea;
-- The invite the person joined with (4 characters), if any.
alter table participants add column if not exists invite_code text;
-- The two pain questions, as the answer's key only: not_much, somewhat, a_lot.
alter table participants add column if not exists pain_waste text;
alter table participants add column if not exists pain_deciding text;
-- The assessment: plain answers that steer the dishes (no health data here;
-- diet, allergies and dislikes go to signups, encrypted, as before).
alter table participants add column if not exists assessment jsonb;
alter table participants add column if not exists assessed_at timestamptz;
alter table participants add column if not exists chef_type text;

-- Invites Martin makes in Profile → Pilot people. The first person to use one
-- joins straight away; anyone later with the same link waits for Martin.
create table if not exists invites (
  code        text primary key check (char_length(code) = 4),
  created_at  timestamptz not null default now(),
  used_by     uuid references participants(id) on delete set null,
  used_at     timestamptz
);
alter table invites enable row level security;

-- Who Martin is in the app: only this participant sees Pilot people and gets
-- the sign-up notifications. His own app account (code EMJ8).
alter table settings add column if not exists owner_participant uuid;
update settings set owner_participant = (select id from participants where code = 'EMJ8')
  where owner_participant is null;
