-- The picture for a food, picked while reading the receipt from the app's
-- bundled icons (Martin, 17 November: taralli showed a tomato tin).
alter table items add column if not exists icon text check (char_length(icon) <= 8);
-- Where the person chose to keep a food (counter or fridge), remembered for
-- their next receipt (Martin, 17 November: fruit belongs where they keep it).
alter table items add column if not exists storage_by_person boolean not null default false;
