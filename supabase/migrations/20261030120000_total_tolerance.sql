-- Small-difference limit for the receipt total check (30 October 2026).
-- If, after the automatic re-check, the lines are off from the printed
-- total by no more than this, the list is accepted normally and the gap
-- goes to Martin's review queue. €0.50, chosen by Martin.
alter table settings
  add column total_tolerance_eur numeric(6,2) not null default 0.50
  check (total_tolerance_eur >= 0 and total_tolerance_eur <= 5);
