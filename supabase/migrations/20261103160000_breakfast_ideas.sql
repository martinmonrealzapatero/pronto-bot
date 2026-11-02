-- Ideas on request for breakfast too ("what should I have for breakfast
-- tomorrow?"), Martin, 3 November. Breakfast ideas are never scheduled.
alter table suggestions drop constraint if exists suggestions_slot_check;
alter table suggestions add constraint suggestions_slot_check check (slot in ('breakfast', 'lunch', 'dinner'));
