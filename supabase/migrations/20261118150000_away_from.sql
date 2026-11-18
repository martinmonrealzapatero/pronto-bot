-- "Going away" can start later (Martin, 18 November: "The weekend" tapped on
-- a Wednesday means Saturday and Sunday, not from today). Empty = from now.
alter table participants add column if not exists away_from date;
