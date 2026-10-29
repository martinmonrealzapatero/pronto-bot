-- Hourly background job (step 2): nudges, expired codes, clean-up.
-- pg_cron runs the schedule; pg_net calls the jobs function. The jobs
-- function only does work that is already due, so calling it more often
-- is harmless, and no secret is needed here.

-- Codes are never reused: every code ever issued is remembered here.
-- Only the 4 characters, with no link to any person.
create table used_codes (
  code       text primary key,
  issued_at  date not null default current_date
);
alter table used_codes enable row level security;
revoke all on used_codes from anon, authenticated;
insert into used_codes (code) select code from participants on conflict do nothing;

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

select cron.schedule(
  'pronto-jobs-hourly',
  '5 * * * *',
  $$
  select net.http_post(
    url := 'https://icriegnfvpktzfllagnt.supabase.co/functions/v1/jobs',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body := '{}'::jsonb
  );
  $$
);
