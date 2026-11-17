-- When the person finished or skipped the first-use tour (Martin, 17 November).
-- On the account, not in the browser, so it shows once per person, on any device.
alter table participants add column if not exists tour_done_at timestamptz;
