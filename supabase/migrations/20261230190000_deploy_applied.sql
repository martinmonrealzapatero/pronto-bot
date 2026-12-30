-- Which database files have run (Martin's yes, 30 Dec 2026). Written and read by tools/deploy/db_changes.py when publishing.
-- File names and fingerprints only, no personal data. Its own schema, which the app can't reach. Safe to run twice.
-- Roll back: restore the older deploy.yml first, then drop schema deploy cascade;
create schema if not exists deploy;
revoke all on schema deploy from public;
create table if not exists deploy.applied (
  file text primary key,
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  applied_at timestamptz default now(),
  version text
);
alter table deploy.applied enable row level security;
revoke all on deploy.applied from public;
-- Everything that had run before this table existed. Checked on 30 Dec 2026: these 59 files, replayed in an empty
-- database, give exactly the live one (columns, rules, indexes, recipes).
insert into deploy.applied (file, sha256, applied_at, version) values
  ('20261029120000_initial_schema.sql', 'a0b2a14d848a3cfaafbeb0df510de9ffe10b084cb15ba4d4611f4b328b0bf586', null, 'before 30 Dec 2026'),
  ('20261029130000_signup_other_answers.sql', 'aa80164484a563cde0fab4596e30f0de53c463e03dd20919d5303d23326c90de', null, 'before 30 Dec 2026'),
  ('20261029140000_llm_purpose_exclusions.sql', '3c01ac45d9ae839fc6274d8431eb7861084c4fbcb0b5af9e64a80335771d0984', null, 'before 30 Dec 2026'),
  ('20261029150000_jobs_schedule.sql', 'a40850aec1f951ed866f6647d3cdebe280edeb5144528e0240383a6211e7bfdc', null, 'before 30 Dec 2026'),
  ('20261029160000_breakfast_detail.sql', 'a5f55c96b1c919200c1a55bc4a463126b5bf4336f1f1bb77b7cf108fb07562e8', null, 'before 30 Dec 2026'),
  ('20261029170000_receipts.sql', '7baf037ecdc1bc850b638348ce3c549e6e9f1a9964294a39b1e5b8f8813d5c63', null, 'before 30 Dec 2026'),
  ('20261030120000_total_tolerance.sql', 'd8f01564c699e665e9c436962bdd2036022ed5ebe5ddbeadac4f317df5c682d9', null, 'before 30 Dec 2026'),
  ('20261030130000_receipt_date_printed.sql', '12c762ab2741de04b09e56ed9b3d2a816b74cc2914a61f3410f4bc7827a9a55d', null, 'before 30 Dec 2026'),
  ('20261030140000_jobs_every_15_minutes.sql', '1d775cdc5fadb11e35059a7563df91ec8a5a3262644bbdc621679479df6678c8', null, 'before 30 Dec 2026'),
  ('20261030150000_suggestion_planned.sql', 'b9126501c249be313635435291cdb12891eda310251f09a2b97b7a6baa112693', null, 'before 30 Dec 2026'),
  ('20261101120000_spend_limit.sql', 'e2a5ec4acace7fc5e41b035f6e35fbb22a96107d9edc79f91df7b3cf2b5deee8', null, 'before 30 Dec 2026'),
  ('20261103120000_similar_label_dates.sql', 'd9b3a0e2bff0c99d09bba55e8c0e575a8a1e901cb8abc4bbaa17ade717c9013c', null, 'before 30 Dec 2026'),
  ('20261103130000_lunch_check.sql', 'e7713303fd68d1650d82b5f2c18abb0fed228e09785e5e2581ae94a007cdf437', null, 'before 30 Dec 2026'),
  ('20261103140000_pronto_replies.sql', 'c3e508896b03e9b4b2e30b447c398e112ed7d85cd299de9f415bd0ec19eb0fde', null, 'before 30 Dec 2026'),
  ('20261103150000_stock_estimates.sql', 'ad52f6f16fe6c603268ec3219b2f5eb565ee3af0c779de034d51945782a484a4', null, 'before 30 Dec 2026'),
  ('20261103160000_breakfast_ideas.sql', '0a78b2a042f157ac7e5870ce34ae55bfb083e7fdaee645402d5f1a1bce3caeb6', null, 'before 30 Dec 2026'),
  ('20261103170000_away.sql', '8f0c3d71e7661b36425b2964f6cc19e88afd43a46e5eeecfb7591956fb897239', null, 'before 30 Dec 2026'),
  ('20261111120000_app.sql', 'a9dd722c31fad020f8096df6f1dc3f97a4c49dd44cf3b0270b0143712d856f00', null, 'before 30 Dec 2026'),
  ('20261113180000_items_checked_at.sql', 'b8856ce8ce73316ee645d587488f1527fe45117177d1362528c7c654e4187d2f', null, 'before 30 Dec 2026'),
  ('20261117110000_items_units_left.sql', '478c68bdbb3e04591f7d6b3fa670084208821353ebe1115dcdca90c75dfae3ae', null, 'before 30 Dec 2026'),
  ('20261117120000_app_messages_quiet.sql', '688aa7bc1cb3a304aac699c0b8b96913cf6bb7a33ce112f57e6d47a679925510', null, 'before 30 Dec 2026'),
  ('20261117200000_product_shelf_life.sql', '248fb9e6d1e73440378131eb8ca8db2cda68def3aaaa13e71e53d22af3192797', null, 'before 30 Dec 2026'),
  ('20261117210000_items_icon.sql', '25ded9dfcefc230c855e3e73a7b9ca0439ca4de2374cfae326eef72aedc524fa', null, 'before 30 Dec 2026'),
  ('20261117220000_participants_tour.sql', '6637d6fdadcb4c075b2008f145f040d4c47da2607ce70bd81974ebe4288f73a3', null, 'before 30 Dec 2026'),
  ('20261118120000_meal_favourites.sql', '3c5862cdaf8db7f8d03678ea1bbe2eb8e3065ba79da1728ec3f2ee0b82a0cfc7', null, 'before 30 Dec 2026'),
  ('20261118140000_feedback.sql', 'f68cc89c072cfcfb3bce21bb5cd8d17155d20b601fcf2062fd8ed677e741f1c8', null, 'before 30 Dec 2026'),
  ('20261118150000_away_from.sql', '76e80100269d39d3d9a9d4042bf06d4f087a705cffa5f0e17b09bfd4c6a1aacc', null, 'before 30 Dec 2026'),
  ('20261118160000_drop_shared_dates.sql', 'ea1512b1dc7189515542597e5d0c7b3a1febe77363bdee40e0109c49dedc69db', null, 'before 30 Dec 2026'),
  ('20261118170000_weekly_email.sql', '80a8efc208f73041ac76e572f43b1aa4936381f0517188572d5d84254b801697', null, 'before 30 Dec 2026'),
  ('20261118180000_weekly_email_auto.sql', 'f581955884c0f0e0e6f2cc7f828574ed73a022565d9f4ddfa3304036366edd98', null, 'before 30 Dec 2026'),
  ('20261118200000_ideas_test.sql', '8e99fe18f369f27f389bb2835dd60f97d66f0ad02a053a7408f5cdde1c410a0d', null, 'before 30 Dec 2026'),
  ('20261202150000_recipes.sql', '51c6768035115be77501bcd060d2183dde977e86597c88b2ccb149b7b4efb674', null, 'before 30 Dec 2026'),
  ('20261202160000_recipes_b03_b04.sql', '10d91037915a15489771affdd146f64f236908340de82d0a3aebb25514496bc3', null, 'before 30 Dec 2026'),
  ('20261202190000_recipes_tags.sql', 'caa6369239da6a4ced908c7bb265c99ccea7bacdf5085743f46798037affbd81', null, 'before 30 Dec 2026'),
  ('20261202230000_recipes_b05.sql', '09241dc80878c025af198b225de5159d38224e04e946517663c7fda1aaf2c3bd', null, 'before 30 Dec 2026'),
  ('20261203000000_recipes_b06.sql', '7fea8ee1e721905a375e39a18d5c0259a47b970722e970cbc5d206e8cd8088eb', null, 'before 30 Dec 2026'),
  ('20261203010000_recipes_b07.sql', 'd4f0b8ce3167721a389d6e9740ec03044633275328906dfa9b4c984716691de5', null, 'before 30 Dec 2026'),
  ('20261203020000_recipes_b08.sql', '26b6ac1bbcbfa88e5b345a8373d08b1cbf61b768625ad8dbdaf3c7d0d5068f3a', null, 'before 30 Dec 2026'),
  ('20261203140000_recipes_b09.sql', '944fa933f80445c962aa5952c151a3989164247fd35f7276f378815e71108282', null, 'before 30 Dec 2026'),
  ('20261217120000_profile_photo_push.sql', 'b71ddb34b49f088f79b4d31b38ba4ca1e2239826ec8ce22a622a2a51c2881823', null, 'before 30 Dec 2026'),
  ('20261218120000_analytics_consent.sql', '83b5249ae0fd3207b8b5ca4a97887cca0d08acce662fbe01d79f6bd8dd780024', null, 'before 30 Dec 2026'),
  ('20261218170000_recipes_b10_b12.sql', '71e0c811bbea4cf3fd4b45cf005fe7123efa61903b48e2a972fa87fca8ca517b', null, 'before 30 Dec 2026'),
  ('20261218180000_recipes_b13.sql', 'dfcf3a221e29c6bee33406d4e0cf6b2c0fd78d4df8da44199f25aedc4589a7df', null, 'before 30 Dec 2026'),
  ('20261218200000_recipes_b14.sql', '95541075486ab0925361f8372d20198e243d282effccaa99acfde0da2dbc82bc', null, 'before 30 Dec 2026'),
  ('20261221090000_shelf_rows.sql', '8fe18d65f6f29955f42f50cc86a3547bfbd8ce8812af09f6dccfe2f6af1218e4', null, 'before 30 Dec 2026'),
  ('20261223020000_app_signup.sql', 'bd56303a82fb58e7f25538bbb010a822eee35a80c4ec908ecad91c0d8b01a48c', null, 'before 30 Dec 2026'),
  ('20261223180000_drop_profile_photos.sql', '67c735861466c52cddba141fc07528ef298108bb26baf63f7b6019bd7231701f', null, 'before 30 Dec 2026'),
  ('20261224020000_shelf_cat.sql', '9ad18883b236c7f1cd69369dc3032d0c0e252beab39d5a5f8283c49c577bc576', null, 'before 30 Dec 2026'),
  ('20261224100000_meal_rating.sql', '5306c6da5e8eed218adaeef904a01abe5f7eae61044ad82de5007e63a8a53800', null, 'before 30 Dec 2026'),
  ('20261224140000_tastes.sql', 'a338b265cddcc43eb0a2d9cdf506c4726ea85c817ac3837c06d9216c1260ed38', null, 'before 30 Dec 2026'),
  ('20261226100000_typed_foods_spares.sql', 'b2f09cf6f2e4122cf34926d77df33ff80e6ad87f6bed50418f9efcae3435bc1e', null, 'before 30 Dec 2026'),
  ('20261226140000_recipes_b15.sql', '493aeeaa1b498b1c98ca0b4002c42315df7fdfc6609290f10a8650fdca1a89d0', null, 'before 30 Dec 2026'),
  ('20261226200000_photo_gaps.sql', '9abb1928c70beab43f4511aed7fae65886ee21fbb13a40c3df3b8235337257c0', null, 'before 30 Dec 2026'),
  ('20261227220000_did_you_cook.sql', '1274165b708ba714a548dbef4022dcd6280dd67e1598a9792c85e87fad1b0b50', null, 'before 30 Dec 2026'),
  ('20261228000000_date_question.sql', '1fcb8b44662f1b70a10002242f47b7f156288a266d40afe012fe32a6999192ed', null, 'before 30 Dec 2026'),
  ('20261228010000_typed_foods_cook_dates.sql', 'bf808978bd0eb9a7c7b7bac2871e3d4150387e53e7706961b8e0960975c6ff69', null, 'before 30 Dec 2026'),
  ('20261228200000_recipe_needs.sql', '5a09c7416401a596b170b8904d696f5e7e24cd12c18a19524e7d17020f036915', null, 'before 30 Dec 2026'),
  ('20261230130000_full_recipes.sql', 'beea4d0c5687d3213368d7b32de5ebcd537196616098e9c6136aeca068f046c6', null, 'before 30 Dec 2026'),
  ('20261230173000_recipes_b16.sql', '2d430a2e96fc58466a32ae2981fb9e90bba29902e23e70d0e70736ca2ae32264', null, 'before 30 Dec 2026')
on conflict (file) do nothing;
