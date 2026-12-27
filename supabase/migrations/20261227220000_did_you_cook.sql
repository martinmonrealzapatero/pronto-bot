-- "Did you cook it?" (Martin, 27 Dec): a dish that was picked and never confirmed is asked about
-- once, on the sheet with the stars. Safe to run twice.
alter table suggestions add column if not exists cook_asked_at timestamptz; -- asked once at most
alter table suggestions add column if not exists meal_on date;              -- the day the meal is for
-- What the foods were before Pronto assumed a meal was cooked, so a "No" puts them back.
alter table meal_log add column if not exists foods_before jsonb;
