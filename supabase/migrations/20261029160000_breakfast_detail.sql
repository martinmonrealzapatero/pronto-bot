-- Breakfast detail (29 October 2026).
-- 1. More breakfast categories for a typed "Something else" answer.
-- 2. The food names pulled out of that answer (for example "prosciutto"),
--    each with its category. Only these short names are kept, never the message.
-- 3. A staple kind on fridge items, so a breakfast estimate is compared
--    with the right product (skyr, not milk). Filled from step 3.

alter table habits drop constraint habits_breakfast_items_check;
alter table habits add constraint habits_breakfast_items_check
  check (breakfast_items <@ array[
    'yoghurt_or_skyr','bread_or_toast','eggs','cereal_or_oats','fruit',
    'cured_meat','cheese','milk','spreads',
    'coffee_only','other','none'
  ]);

alter table habits
  add column breakfast_foods jsonb not null default '[]'
  check (jsonb_typeof(breakfast_foods) = 'array' and jsonb_array_length(breakfast_foods) <= 10);

alter table items add column staple_kind text;
