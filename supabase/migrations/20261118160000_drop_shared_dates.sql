-- The shared "learn dates from everyone" table was never switched on (it was
-- empty) and Martin chose personal learning instead (18 November): removed.
drop table if exists product_shelf_life;
alter table settings drop column if exists learn_dates;
