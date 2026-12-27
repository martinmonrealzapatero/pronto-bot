-- "Did you cook it?" (Martin, 27 Dec): a dish that was picked and never confirmed is asked about
-- once, on the sheet with the stars. Safe to run twice.
alter table suggestions add column if not exists cook_asked_at timestamptz; -- asked once at most
alter table suggestions add column if not exists meal_on date;              -- the day the meal is for
-- What the foods were before Pronto assumed a meal was cooked, so a "No" puts them back.
alter table meal_log add column if not exists foods_before jsonb;
-- Pronto's own guesses are the meals with foods_before. Earlier ones are marked too, without foods to put back.
update meal_log m set foods_before = '[]' where assumed and confirmed = 'not_asked' and foods_before is null
  and exists (select 1 from events e where e.participant_id = m.participant_id and e.event = 'cooked_assumed' and e.at between m.logged_at - interval '2 seconds' and m.logged_at + interval '10 seconds');
-- The old job may still guess for a few minutes after this: its rows are marked too.
alter table meal_log alter column foods_before set default '[]';
-- Which meal it was, so a sandwich at lunch never counts as the dinner they picked.
alter table meal_log add column if not exists slot text;
-- The request for these ideas named something to leave out (only that it did, never the words).
alter table suggestions add column if not exists limited boolean not null default false;
