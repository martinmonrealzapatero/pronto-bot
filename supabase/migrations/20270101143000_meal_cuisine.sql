-- The cuisine of a meal someone cooked (Martin, 1 Jan 2027), so "Surprise me" knows what they usually cook.
-- Part of the meal log: exported and deleted with it. Safe to run twice.
-- Roll back: alter table meal_log drop column cuisine;
alter table meal_log add column if not exists cuisine text;
