-- Sign-up form v0.4: typed answers for allergy "Other" and diet "Other",
-- and the list of ingredients to exclude that comes from them.
-- All three are encrypted (bytea) and allowed only with the matching consent.

alter table signups
  add column allergies_other   bytea,  -- encrypted, empty without allergy consent
  add column diet_other        bytea,  -- encrypted, empty without diet consent
  add column exclusions_other  bytea,  -- encrypted list of ingredients to exclude
  add check (consent_allergy or allergies_other is null),
  add check (consent_diet or diet_other is null),
  add check (consent_allergy or consent_diet or exclusions_other is null);
