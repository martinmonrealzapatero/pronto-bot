-- "Lunch only" (Martin, 1 Jan 2027): someone who has only lunch at home no longer gets dinner ideas.
-- Changes a rule, no data. Safe to run twice.
-- Roll back: restore the older server, then
--   update participants set meal_slots = 'lunch_and_dinner' where meal_slots = 'lunch_only';
--   and add the old check again with only 'dinner_only' and 'lunch_and_dinner'.
alter table participants drop constraint if exists participants_meal_slots_check;
alter table participants add constraint participants_meal_slots_check check (meal_slots in ('dinner_only', 'lunch_and_dinner', 'lunch_only'));
