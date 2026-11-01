-- The spending limit Martin set in the Anthropic console (Tavola test
-- workspace), so Pronto can warn him at 50% and 80% before it is reached.
-- Set with /limit in Telegram; null means no limit known.
alter table settings add column if not exists spend_limit_usd numeric;
update settings set spend_limit_usd = 5;
