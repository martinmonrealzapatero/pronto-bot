-- How much of each pack is probably left, and how sure Pronto is (Martin's
-- tracking note, 3 November). Internal only: people see unopened, opened,
-- running low or gone, never an amount.
alter table items add column if not exists est_left real;      -- share left, 0 to 1 (null = unopened)
alter table items add column if not exists confidence real;    -- 0 to 1 (null = as read from the receipt)
alter table items add column if not exists decayed_on date;    -- last day the breakfast rate was applied
