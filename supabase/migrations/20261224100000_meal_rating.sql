-- Rate the last meal (Martin, 24 Dec 2026: the Quick sheet). Part of the meal log, so it
-- is exported and deleted with the participant like every meal. Safe to run twice.
-- Roll back: alter table meal_log drop column rating, drop column rating_tags,
--   drop column rating_asked_at, drop column rated_at, drop column dish_facts;
alter table meal_log add column if not exists rating smallint check (rating between 1 and 5);
alter table meal_log add column if not exists rating_tags text[] not null default '{}';
alter table meal_log add column if not exists rating_asked_at timestamptz; -- asked at most once per meal cooked
alter table meal_log add column if not exists rated_at timestamptz;
alter table meal_log add column if not exists dish_facts jsonb; -- kind, cuisine, minutes, recipe: facts about the dish, not the person
