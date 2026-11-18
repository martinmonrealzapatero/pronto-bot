-- Favourite meals (Martin, 18 November): after cooking, a meal can be saved as
-- a favourite; ideas then lean towards favourites. Part of the meal log, so it
-- is deleted with the participant like every meal logged.
alter table meal_log add column if not exists favourite boolean not null default false;
