-- Step 3 (receipts).
-- How hard Claude thinks when reading a receipt. Changeable in Table Editor
-- for the cost test, without redeploying.
alter table settings
  add column receipt_effort text not null default 'medium'
  check (receipt_effort in ('low', 'medium', 'high'));

-- A one-tap question is about one item on the receipt.
alter table questions add column item_id uuid references items(id) on delete cascade;

-- Lines that are not food (bags) still count towards the total check.
alter table receipts add column non_food_eur numeric(10,2) not null default 0;
