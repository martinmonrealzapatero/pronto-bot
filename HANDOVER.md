# Pronto / Tavola: handover (2 Dec 2026, 19:00 Rome)

Read in this order: this file, then the project docs `pronto/task-recipes-photos.md` (its primary goal ranks first) and `pronto/task-recipes-photos-addendum.md` (wins over the task), `pronto/meal-scoring-design.md` (proposal, waiting for Martin), then the repo's CLAUDE.md. Martin's to-do and its pending list: `docs/plans/martin-todo.md` (the project copy is `pronto/martin-todo.md`).

## Martin's standing decisions (2 Dec)
- **Work autonomously.** Involve Martin only for money, how the app looks, or pivotal design or function decisions. He doesn't test on his phone: Claude verifies. **When his input is needed, send a push notification** (PushNotification tool).
- **Deploys:** Claude deploys server changes itself when they pass every check, don't change how the app looks, and have a backup branch first. It does this by pushing the branch `deploy/test-run`; a database change goes in `.github/deploy-migration.txt` (leave the file empty for none). After a deploy, check `list_edge_functions` and the app smoke test: a 401 from `app` in the function logs.
- **Paid re-checks are parked** until Martin says go. That's the 30-request real-model check, about $0.45 a run. Use the free stand-in (`pronto-model-main`) meanwhile.
- **No new recipe batch until Martin approves the scoring design** (`pronto/meal-scoring-design.md`, 7 yes-or-no questions). After his yes, add the design to this file and the plan, then build, in this order:
  1. the tag fields in the recipe table and the checker;
  2. tags on the 200 recipes;
  3. the scoring code;
  4. extend the step 1 check (balanced share, use-it-today, never-worse);
  5. re-run the check, paid only if he unparks it;
  6. deploy. The badge on the idea card needs his yes on the mockup first.

## Live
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
- **2c photos:** queue the next ~24 dishes (6 sheets) from batches 01 to 04 in `queue.txt`, run, judge and publish. Spread the work at 20 to 30 sheets per block. Gaps go to `rejected.json`, which feeds the step 5 gap list later.
- Step 3 ingredient photos for the 100 common foods can use the same pipeline once a `foods/` path is added to `candidates.py` (`photos-admin` already allows `foods/`).

## Waiting on Martin
- The scoring design: 7 questions, including option B (+$0.006 per request, which is spending), the privacy sentence and the "Use today" badge (mockup sent 2 Dec).
- Paid re-checks: parked.

## Facts found
- The cloud workspace can't reach supabase.co or photo sites, and there's no working `gh` login. Read workflow results from the branches they push (`check/ideas-results`, `photos/sheets`, `photos/status`).
- `supabase secrets set` in Actions needs `--yes`.
- Installing Deno was refused by the session's safety check; use `node --experimental-strip-types --check` (avoid `!` non-null assertions in new files: Node's checker rejects them).
- The Supabase tool's `apply_migration` was refused by the safety check; migrations go through the deploy workflow instead.
- On 2 Dec only 1 real participant has receipts.
