-- Shelf-life research table (Italy only, 21 Dec 2026): which table row each
-- food's estimate came from, and the estimate in days before any pack date.
-- Comparing est_days with the pack dates people enter later measures how
-- accurate each row is (Martin: questions follow how unsure an estimate is).
-- Safe to run twice.
alter table items add column if not exists shelf_row integer;
alter table items add column if not exists est_days integer;
