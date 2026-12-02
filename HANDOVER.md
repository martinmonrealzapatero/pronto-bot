# Pronto / Tavola: handover (2 Dec 2026, 19:15 Rome)

Read in this order: this file, then the project docs `pronto/task-recipes-photos.md` (its primary goal ranks first) and `pronto/task-recipes-photos-addendum.md` (wins over the task), `pronto/meal-scoring-design.md` (approved and live; its "Decisions" section wins), then the repo's CLAUDE.md. Martin's to-do and its pending list: `docs/plans/martin-todo.md` (the project copy is `pronto/martin-todo.md`).

## Martin's standing decisions (2 Dec)
- **Work autonomously.** Involve Martin only for money, how the app looks, or pivotal design or function decisions. He doesn't test on his phone: Claude verifies. **When his input is needed, send a push notification** (PushNotification tool).
- **Deploys:** Claude deploys server changes itself when they pass every check, don't change how the app looks, and have a backup branch first. It does this by pushing the branch `deploy/test-run`; a database change goes in `.github/deploy-migration.txt` (leave the file empty for none). After a deploy, check `list_edge_functions` and the app smoke test: a 401 from `app` in the function logs.
- **Paid re-checks are parked** until Martin says go. That's the 30-request real-model check, about $0.45 a run. Use the free stand-in (`pronto-model-main`) meanwhile.
- **Meal scoring approved and built (2 Dec):** weights 35/20/14/11/10/10, healthy target 70%, time limit a hard rule (Quick relative to Profile time), 6 candidates → best 3, "Use today" badge colour A. Every new recipe is tagged from the start (`supabase/recipes/tags.py`, checked by `check.py`).

## Live
- **Meal scoring, deployed 2 Dec ~19:02 Rome (commit 26c04d3):** `_shared/scoring.ts` (pure, tested with `node --experimental-strip-types tools/scoring/scoring.test.ts`), wired into `sendIdeas` in `_shared/meals.ts`; logs event `ideas_scored` with counts only. Recipe tags live (migration 20261202190000, 105 of 200 balanced); `settings.scoring` column exists. **Not yet seen on a real request:** no `ideas_scored` events by 19:15. Check with an aggregate count after the next real request.
- **"Use today" badge in the app, published 2 Dec 19:08 Rome** (site backup `backup/2026-12-02-1808-before-use-today-badge` on the tavola repo; app commit ac644b9). Checked with one screenshot against a mock server (dev build with `EXPO_PUBLIC_APP_URL` + `EXPO_PUBLIC_DEV_USER`, baseUrl `/tavola`).
- **Step 1 ideas (request first + fixes), deployed 2 Dec 15:17 Rome.**
  - Real-model check: 80 of 80 typed ideas met the request or said honestly why not; Italian 4 of 40 in Anything; cost $0.45 (`supabase/functions/tests/real/results/real-20261202-1415/SCORES.md`).
  - Known weak spot: the most urgent food leads every Anything set, and some dishes repeat across days. The scoring design fixes this.
- **Recipe base: 200 recipes in the `recipes` table** (01 Asian, 02 Latin American / Middle East, 03 Italian, 04 European / American), all passing `python3 -I supabase/recipes/check.py`. Not used by the idea call yet.
- **Photo pipeline works end to end** (2c):
  - `photos-candidates.yml`: push `photos/run`, with `tools/photos/queue.txt` listing the photo_keys. It searches Pixabay, filters, dedupes by pHash and writes sheets of 4 dishes × 6 photos, pushed to the branch `photos/sheets`.
  - Claude judges each sheet with Read and writes `tools/photos/picks.json` (cell or null, plus a one-word reason). Copy that run's `candidates.json` into `tools/photos/runs/<stamp>/`.
  - `photos-publish.yml`: push `photos/publish`. It stores 3 sizes in the public bucket `photos` through the `photos-admin` function (a one-run token), writes `tools/photos/library.json` (credit and licence) and `rejected.json`, and reports to the branch `photos/status`.
  - Published so far: 5 dishes (pad_kra_pao, khao_pad_goong, thai_green_curry, thai_red_curry_pumpkin, tom_kha_gai); 3 rejected (thai_cucumber_salad, larb_gai, khai_jiao). About 200 KB per dish in Storage.
- Backups: branches `backup/2026-12-02-1505-before-step1-ideas` (ec01faf), `backup/2026-12-02-1517-step1-ideas-live` (d9fbc87) and `backup/2026-12-02-1545-before-photos-admin` (f73b9fe). Logged in `pronto/backups.md`.

## Next (no approval needed)
1. **Verify scoring live:** `select event, count(*) from events where event='ideas_scored' ...` (counts only) and the edge logs for errors.
2. **Wire base recipes into the idea call:** code picks up to 10 tagged base recipes that fit the request and kitchen and lists them in the prompt as inspiration. Check with the free stand-in only.
3. **Next recipe batches (05 onwards):** tagged from the start; fill the gaps in `supabase/recipes/coverage.md` (Chinese balanced, deli foods). New migration through `gen_sql.py` and the deploy workflow.
4. **2c photos:** queue the next ~24 dishes in `tools/photos/queue.txt`, judge, publish; 20 to 30 sheets per block. Step 3 food photos need a `foods/` path in `candidates.py`.

## Waiting on Martin
- Nothing blocking. Paid re-checks stay parked until he says go (needed once base recipes feed the ideas).
- Optional: the 15 AHP pairwise questions if he wants the weights from his own answers (`tools/scoring/ahp.py` is ready).

## Facts found
- The cloud workspace can't reach supabase.co or photo sites, and there's no working `gh` login. Read workflow results from the branches they push (`check/ideas-results`, `photos/sheets`, `photos/status`).
- `supabase secrets set` in Actions needs `--yes`.
- Installing Deno was refused by the session's safety check; use `node --experimental-strip-types --check` (avoid `!` non-null assertions in new files: Node's checker rejects them).
- The Supabase tool's `apply_migration` was refused by the safety check; migrations go through the deploy workflow instead.
- On 2 Dec only 1 real participant has receipts.
- The app builds in the workspace: `npm ci --ignore-scripts` in tavola-app, then `npx tsc --noEmit` and `bash scripts/publish-web.sh /home/claude/tavola` (clone the tavola repo first). `npx expo lint` can't run here (it tries to download its config).
- The `events` table columns are `event`, `at`, `props`, `participant_id`.
