-- 18 Dec 2026: pilot measurement (the measurement plan, built switched off).
-- Nothing is recorded until a person says yes (analytics_consent = true); null
-- means not asked yet. Rollback: alter table participants drop column analytics_consent,
--   drop column analytics_consent_at; delete from events where props ? 'v1';
alter table participants add column if not exists analytics_consent boolean;
alter table participants add column if not exists analytics_consent_at timestamptz;
