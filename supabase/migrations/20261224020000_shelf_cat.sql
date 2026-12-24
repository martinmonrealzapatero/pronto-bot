-- Kind of food (shelf-life category) for foods with no row of their own in the
-- Italian shelf-life table, so opening uses the category's rule (24 Dec 2026).
-- Safe to run twice.
alter table items add column if not exists shelf_cat text;
