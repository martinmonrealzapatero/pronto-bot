-- "Ham 20/12": a date that has passed can be the expiry date or the day it was bought (Martin, 27 Dec).
-- While Pronto waits for the answer the food is marked date_asked and stays out of dinners. Safe to run twice.
alter table items drop constraint if exists items_shelf_life_source_check;
alter table items add constraint items_shelf_life_source_check
  check (shelf_life_source in ('category_default', 'pack_date', 'dictionary', 'similar_label', 'date_asked'));
