-- The 15:00 "did you have lunch at home?" question for people on dinner
-- ideas only (Martin, 3 November). Off when they tap [Stop asking].
alter table participants add column if not exists lunch_check boolean not null default true;
