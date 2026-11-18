-- Weekly email, automatic for the people Pronto can't otherwise reach
-- (Martin, 18 November): no working notification address, or nothing tapped
-- or written for 3 days. weekly_email_at (set by "Every week") still means
-- every Sunday. weekly_email_stop_at: the person turned it off; it never
-- starts again on its own.
alter table participants add column if not exists weekly_email_stop_at timestamptz;
