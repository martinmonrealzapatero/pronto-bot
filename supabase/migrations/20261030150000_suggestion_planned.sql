-- A tapped idea is first "planned" (recipe sent, ingredients reserved), then
-- "cooked" when the person taps [Cooked], or automatically after 12 hours.
alter table suggestions drop constraint suggestions_outcome_check;
alter table suggestions add constraint suggestions_outcome_check
  check (outcome in ('planned', 'cooked', 'ate_out', 'skipped', 'other', 'no_response'));
