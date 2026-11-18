-- Weekly email, opt-in (Martin, 18 November: reminder channel "A + C").
-- On Sunday evening, people who turned it on get one plain email from the
-- pilot's Gmail with the foods to use up this week.
-- weekly_email_at: when the person turned it on (null = off). Deleted with
-- the participant like everything else.
alter table participants add column if not exists weekly_email_at timestamptz;

-- Master switch: the option only shows in the app once Martin has added the
-- line to the privacy notice. Off until then.
alter table settings add column if not exists weekly_email boolean not null default false;

-- Test send (Martin's own account): set this to a participant id from the
-- database (never from the internet); the next job run sends that person's
-- weekly email at once, whatever the day, and clears it.
alter table settings add column if not exists weekly_email_test uuid;
