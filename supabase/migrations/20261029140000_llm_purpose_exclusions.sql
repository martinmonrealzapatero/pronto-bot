-- New cost-log category for the one-off call that turns a typed "Other"
-- allergy or diet answer into a list of ingredients to exclude.
alter table llm_calls drop constraint llm_calls_purpose_check;
alter table llm_calls add constraint llm_calls_purpose_check
  check (purpose in ('receipt_read','daily_ideas','free_text','weekly','classify','exclusions'));
