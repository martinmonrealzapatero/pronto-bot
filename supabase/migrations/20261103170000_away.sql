-- "I'm away until Wednesday" (Martin, 3 November): no scheduled messages
-- (ideas, lunch question, use-today warnings) up to and including this day.
alter table participants add column if not exists away_until date;
