-- The background job now runs every 15 minutes, so daily meal ideas go out
-- close to 17:30 (and 11:30) in each person's own time zone. Everything it
-- does is still only what is already due.
select cron.unschedule('pronto-jobs-hourly');

select cron.schedule(
  'pronto-jobs',
  '*/15 * * * *',
  $$
  select net.http_post(
    url := 'https://icriegnfvpktzfllagnt.supabase.co/functions/v1/jobs',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body := '{}'::jsonb
  );
  $$
);
