-- A use-by estimated from the label of a similar food on the same receipt
-- (Martin, 3 November): the earliest label date in that group, minus a day
-- for meat. A food's own label always replaces it.
alter table items drop constraint if exists items_shelf_life_source_check;
alter table items add constraint items_shelf_life_source_check
  check (shelf_life_source in ('category_default', 'pack_date', 'dictionary', 'similar_label'));
