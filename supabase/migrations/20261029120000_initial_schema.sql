-- Pronto: initial schema, from docs/data-model.md.
-- Everything personal hangs off participants, so deleting a participant
-- row cascades to everything about them. llm_calls keeps the cost row but
-- loses the participant link (on delete set null).
-- No table holds message text. Sensitive answers are stored encrypted (bytea);
-- the key lives only in the server's secrets.

create extension if not exists pgcrypto;  -- for gen_random_uuid()

-- participants -------------------------------------------------------------
create table participants (
  id                    uuid primary key default gen_random_uuid(),
  code                  text not null unique check (char_length(code) = 4),
  telegram_user_id      bigint unique,
  telegram_chat_id      bigint unique,
  telegram_username     text,  -- kept to match an emailed request to leave; display name is never stored
  status                text not null default 'code_issued'
                        check (status in ('code_issued','form_received','approved','waitlisted','declined','paused','left')),
  time_zone             text,
  meal_slots            text check (meal_slots in ('dinner_only','lunch_and_dinner')),
  weekday_cook_minutes  integer check (weekday_cook_minutes > 0),
  default_servings      integer not null default 1 check (default_servings > 0),
  created_at            timestamptz not null default now(),
  form_received_at      timestamptz,
  approved_at           timestamptz,
  last_seen_at          timestamptz,
  code_expires_at       timestamptz,
  is_test               boolean not null default false
);

-- signups (Tally answers) ----------------------------------------------------
-- Field formats follow the Tally form; they may be adjusted in step 2 once
-- the real webhook payload is seen.
create table signups (
  id                    uuid primary key default gen_random_uuid(),
  participant_id        uuid not null unique references participants(id) on delete cascade,
  tally_submission_id   text not null unique,  -- de-duplicates Tally retries
  submitted_at          timestamptz,
  form_version          text,
  consent_adult         boolean not null default false,
  consent_processing    boolean not null default false,
  consent_understand    boolean not null default false,
  household_type        text,
  household_size        text,
  age_range             text,
  main_supermarket      text,
  shopping_style        text,
  cooking_nights        text,
  help_wanted           text[],
  waste_last_week       text,
  dislikes              bytea,  -- encrypted
  consent_allergy       boolean not null default false,
  allergies             bytea,  -- encrypted, empty without consent
  consent_diet          boolean not null default false,
  diet_pattern          bytea,  -- encrypted, empty without consent
  check (consent_allergy or allergies is null),
  check (consent_diet or diet_pattern is null)
);

-- habits (breakfast taps) ----------------------------------------------------
create table habits (
  participant_id           uuid primary key references participants(id) on delete cascade,
  breakfast_items          text[] not null default '{}'
                           check (breakfast_items <@ array['yoghurt_or_skyr','bread_or_toast','eggs','cereal_or_oats','fruit','coffee_only','other','none']),
  breakfast_days_per_week  text check (breakfast_days_per_week in ('1_to_3','4_to_6','every_day')),
  updated_at               timestamptz not null default now()
);

-- consumption_estimates ------------------------------------------------------
create table consumption_estimates (
  id              uuid primary key default gen_random_uuid(),
  participant_id  uuid not null references participants(id) on delete cascade,
  food_group      text,
  product_key     text,
  units_per_day   numeric(6,3) not null check (units_per_day >= 0),
  source          text not null check (source in ('habits','purchase_interval','person_correction')),
  samples         integer not null default 0,
  updated_at      timestamptz not null default now(),
  check (food_group is not null or product_key is not null)
);

-- receipts ---------------------------------------------------------------------
create table receipts (
  id                  uuid primary key default gen_random_uuid(),
  participant_id      uuid not null references participants(id) on delete cascade,
  received_at         timestamptz not null default now(),
  store               text,
  purchased_at        timestamptz,
  total_eur           numeric(10,2),
  lines_total_eur     numeric(10,2),
  discounts_eur       numeric(10,2),
  total_check         boolean,
  status              text not null default 'received'
                      check (status in ('received','read','tentative','needs_review','confirmed')),
  extracted_text      text,  -- masked text only; the text before masking is never saved
  telegram_file_id    text,  -- a reference to the photo in Telegram, never an image
  file_ref_delete_at  timestamptz,
  model_used          text
);

-- items (the fridge) -----------------------------------------------------------
create table items (
  id                 uuid primary key default gen_random_uuid(),
  receipt_id         uuid not null references receipts(id) on delete cascade,
  participant_id     uuid not null references participants(id) on delete cascade,
  raw_text           text,  -- masked text only
  name               text not null,
  food_group         text not null
                     check (food_group in ('raw_meat','cured_meat','fresh_pasta','chilled_ready','steam_veg','leafy','fruit_veg_hardy','dairy','eggs','bread','pantry','drink')),
  pack_count         integer not null default 1 check (pack_count > 0),
  pack_size          text,
  size_source        text not null default 'unknown'
                     check (size_source in ('printed','dictionary','photo','user','unknown')),
  storage            text not null default 'fridge'
                     check (storage in ('fridge','freezer','pantry','counter')),
  est_use_by         date,
  shelf_life_source  text check (shelf_life_source in ('category_default','pack_date','dictionary')),
  price_eur          numeric(10,2),
  discount_eur       numeric(10,2) not null default 0,
  status             text not null default 'full'
                     check (status in ('full','partly','low','gone','may_have')),
  stock_basis        text not null default 'known' check (stock_basis in ('known','estimated')),
  is_staple          boolean not null default false,  -- breakfast and snack foods; stock is only "may have"
  confidence         numeric(3,2) check (confidence between 0 and 1),
  frozen_at          timestamptz,
  thawed_at          timestamptz,
  opened_at          timestamptz,
  used_at            timestamptz,
  created_at         timestamptz not null default now()
);

-- product_dictionary (shared, no personal data) --------------------------------
create table product_dictionary (
  key                            text primary key,  -- store plus normalised receipt text
  name                           text not null,
  food_group                     text not null,
  pack_size                      text,
  shelf_life_unopened_days       integer,
  shelf_life_after_opening_days  integer,
  times_confirmed                integer not null default 0,
  source                         text,
  updated_at                     timestamptz not null default now()
);

-- questions --------------------------------------------------------------------
create table questions (
  id              uuid primary key default gen_random_uuid(),
  participant_id  uuid not null references participants(id) on delete cascade,
  receipt_id      uuid references receipts(id) on delete cascade,
  kind            text not null check (kind in ('label_photo','one_tap','quantity')),
  reason          text,
  asked_at        timestamptz not null default now(),
  answered_at     timestamptz,
  answer          text,  -- the button value only, never typed text
  ignored         boolean not null default false
);

-- suggestions ------------------------------------------------------------------
create table suggestions (
  id              uuid primary key default gen_random_uuid(),
  participant_id  uuid not null references participants(id) on delete cascade,
  slot            text not null check (slot in ('lunch','dinner')),
  sent_at         timestamptz not null default now(),
  servings        integer not null default 1,
  options         jsonb not null default '[]',
  tapped_option   smallint check (tapped_option between 1 and 3),
  tapped_at       timestamptz,
  outcome         text check (outcome in ('cooked','ate_out','skipped','other','no_response'))
);

-- meal_log ---------------------------------------------------------------------
create table meal_log (
  id                    uuid primary key default gen_random_uuid(),
  participant_id        uuid not null references participants(id) on delete cascade,
  logged_at             timestamptz not null default now(),
  dish_name             text,
  servings              integer,
  ingredients_deducted  jsonb not null default '[]',
  assumed               boolean not null default false,
  confirmed             text not null default 'not_asked'
                        check (confirmed in ('sounds_right','corrected','not_asked'))
);

-- buy_suggestions --------------------------------------------------------------
create table buy_suggestions (
  id              uuid primary key default gen_random_uuid(),
  participant_id  uuid not null references participants(id) on delete cascade,
  week_start      date not null,
  item            text not null,
  rule            text not null check (rule in ('meal_gap','running_out','balance','constraint')),
  reason_text     text,
  response        text check (response in ('bought','already_have','ignored'))
);

-- shopping_list_items (week 3) -------------------------------------------------
create table shopping_list_items (
  id              uuid primary key default gen_random_uuid(),
  participant_id  uuid not null references participants(id) on delete cascade,
  item            text not null,
  quantity        text,
  from_recipe     text,
  ticked          boolean not null default false,
  added_at        timestamptz not null default now()
);

-- review_queue (for Martin) ----------------------------------------------------
create table review_queue (
  id              uuid primary key default gen_random_uuid(),
  kind            text not null
                  check (kind in ('total_mismatch','low_confidence','correction','photo_mismatch','email_withdrawal','duplicate_code','unknown_code')),
  participant_id  uuid references participants(id) on delete cascade,
  receipt_id      uuid references receipts(id) on delete cascade,
  created_at      timestamptz not null default now(),
  resolved_at     timestamptz,
  note            text  -- never message text; corrections are "which field changed" only
);

-- events -----------------------------------------------------------------------
create table events (
  id              bigint generated always as identity primary key,
  participant_id  uuid references participants(id) on delete cascade,  -- empty for system events
  event           text not null,
  at              timestamptz not null default now(),
  props           jsonb not null default '{}'  -- categories only, never message text
);

-- llm_calls (cost monitoring, no content) --------------------------------------
create table llm_calls (
  id              bigint generated always as identity primary key,
  at              timestamptz not null default now(),
  purpose         text not null check (purpose in ('receipt_read','daily_ideas','free_text','weekly','classify')),
  model           text not null,
  input_tokens    integer not null default 0,
  output_tokens   integer not null default 0,
  cached_tokens   integer not null default 0,
  cost_usd        numeric(10,6) not null default 0,
  participant_id  uuid references participants(id) on delete set null  -- link removed when someone is deleted
);

-- metrics (anonymous) ----------------------------------------------------------
create table metrics_daily (
  date   date not null,
  event  text not null,
  count  integer not null default 0,
  primary key (date, event)
);

-- One anonymous row per person who leaves: weeks active and receipts sent only.
create table metrics_leavers (
  id             bigint generated always as identity primary key,
  weeks_active   integer not null,
  receipts_sent  integer not null
);

-- settings (one row, no secrets) -----------------------------------------------
create table settings (
  id              boolean primary key default true check (id),  -- guarantees a single row
  pilot_cap       integer not null default 15,
  pilot_end_date  date,
  main_model      text not null default 'claude-sonnet-5-5',
  small_model     text not null default 'claude-haiku-5-5',
  paused          boolean not null default false
);
insert into settings default values;

-- technical tables (no message text) -------------------------------------------
create table processed_updates (
  telegram_update_id  bigint primary key,
  received_at         timestamptz not null default now()
);

create table conversation_state (
  participant_id      uuid primary key references participants(id) on delete cascade,
  waiting_for         text not null,
  related_receipt_id  uuid references receipts(id) on delete cascade,
  expires_at          timestamptz not null
);

-- indexes for the foreign keys used by deletes and daily jobs -------------------
create index on consumption_estimates (participant_id);
create index on receipts (participant_id);
create index on items (participant_id);
create index on items (receipt_id);
create index on questions (participant_id);
create index on suggestions (participant_id);
create index on meal_log (participant_id);
create index on buy_suggestions (participant_id);
create index on shopping_list_items (participant_id);
create index on review_queue (participant_id);
create index on events (participant_id);
create index on llm_calls (participant_id);

-- Row-level security on every table, with no policies: nobody gets in through
-- the public API. Only the bot's server connects, as the database owner.
-- Grants to the public API roles are also removed, as a second lock.
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;
