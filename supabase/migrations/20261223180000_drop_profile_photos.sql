-- The chef type replaces the profile photo (Martin, 23 Dec). The table was
-- empty when this ran (checked 23 Dec: 0 rows), so nothing personal is lost.
-- Rollback: re-run the profile_photos part of 20261217120000_profile_photo_push.sql.
drop table if exists profile_photos;
