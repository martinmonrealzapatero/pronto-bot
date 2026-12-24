-- Quick taste answers (Martin, 24 Dec 2026), asked while a receipt is read. Encrypted like
-- the foods they don't eat; exported and deleted with the participant. Safe to run twice.
-- Roll back: alter table participants drop column tastes;
alter table participants add column if not exists tastes bytea; -- encrypted
