-- Test send of tonight's dinner ideas (Martin, 18 November): set to a
-- participant id from the database; the next job run sends that person's
-- dinner ideas at once (with the usual "ideas are ready" notification),
-- whatever the time, and clears it.
alter table settings add column if not exists ideas_test uuid;
