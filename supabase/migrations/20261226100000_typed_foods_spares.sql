-- Martin, 26 Dec 2026.
-- 1. A food someone types can be on their list without a receipt: receipt_id empty = typed by them.
--    It is still theirs (participant_id), so it is exported and deleted with everything else.
-- 2. Ideas made but not shown, kept with the suggestion, to replace a dish when a food for it
--    turns out to be gone. Deleted with the suggestion. Safe to run twice.
-- Roll back: delete from items where receipt_id is null; alter table items alter column receipt_id set not null;
--            alter table suggestions drop column spares;
alter table items alter column receipt_id drop not null;
alter table suggestions add column if not exists spares jsonb not null default '[]';
