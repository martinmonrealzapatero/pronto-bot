-- When the person last confirmed this food is still there (docs/plans/resilience-plan.md, M1).
-- Fridge item data, already covered by the privacy notice ("Estimates of what is left").
alter table items add column if not exists checked_at timestamptz;
