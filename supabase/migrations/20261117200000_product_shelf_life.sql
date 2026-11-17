-- How long a product lasted, learned from people's own date corrections
-- (Martin, 17 November). Only the product (shop and receipt line) and the
-- number of days: no person, no receipt, no date of purchase. Switched on by
-- settings.learn_dates once the privacy notice says so.
create table if not exists product_shelf_life (
  id bigserial primary key,
  key text not null,
  days smallint not null check (days between 0 and 730),
  created_at timestamptz not null default now()
);
create index if not exists product_shelf_life_key on product_shelf_life (key, created_at desc);
alter table product_shelf_life enable row level security;
alter table settings add column if not exists learn_dates boolean not null default false;
