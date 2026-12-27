-- The three database changes of 26 to 28 December in one file, because one deploy applies one file:
-- 20261226100000_typed_foods_spares, 20261227220000_did_you_cook and 20261228000000_date_question.
-- Safe to run twice, and after those three.

-- Martin, 26 Dec 2026.
-- 1. A food someone types can be on their list without a receipt: receipt_id empty = typed by them.
--    It is still theirs (participant_id), so it is exported and deleted with everything else.
-- 2. Ideas made but not shown, kept with the suggestion, to replace a dish when a food for it
--    turns out to be gone. Deleted with the suggestion. Safe to run twice.
-- Roll back: delete from items where receipt_id is null; alter table items alter column receipt_id set not null;
--            alter table suggestions drop column spares;
alter table items alter column receipt_id drop not null;
alter table suggestions add column if not exists spares jsonb not null default '[]';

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

-- "Ham 20/12": a date that has passed can be the expiry date or the day it was bought (Martin, 27 Dec).
-- While Pronto waits for the answer the food is marked date_asked and stays out of dinners. Safe to run twice.
alter table items drop constraint if exists items_shelf_life_source_check;
alter table items add constraint items_shelf_life_source_check
  check (shelf_life_source in ('category_default', 'pack_date', 'dictionary', 'similar_label', 'date_asked'));
