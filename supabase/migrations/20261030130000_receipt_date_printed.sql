-- Whether the purchase date was read from the receipt, or is the day it
-- arrived because no date was visible. Used to spot a receipt sent twice.
alter table receipts add column purchase_date_printed boolean not null default false;
