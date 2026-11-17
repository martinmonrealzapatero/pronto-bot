-- Replies to something done in the Fridge (a food finished, Undo, "mark old
-- food as gone") are shown in the Fridge only, not added to the chat
-- (Martin, 17 November: keep the chat clean). No new data is kept.
alter table app_messages add column if not exists quiet boolean not null default false;
