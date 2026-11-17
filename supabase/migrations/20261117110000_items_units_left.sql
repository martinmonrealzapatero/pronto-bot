-- How many pieces are left of a food counted one by one (eggs), as the person
-- set it in the Fridge. Null: not set, Pronto works it out from the pack.
-- Fridge item data, already covered by the privacy notice ("Estimates of what is left").
alter table items add column if not exists units_left smallint check (units_left between 0 and 99);
