# Pronto / Tavola: handover (2 Dec 2026, about 16:00 Rome)

Read in this order: this file, then the project docs `pronto/task-recipes-photos.md` (the primary goal ranks first) and `pronto/task-recipes-photos-addendum.md` (wins over the task), then the repo's CLAUDE.md. `tavola-context-brief.md` is background only; it is out of date on photo approval (Martin no longer approves sheets), photo source (Pixabay, not Pexels or Unsplash) and API spending (none for the library).

## Martin's confirmed answers (2 Dec)
- Step 1 test: **option B**. A free stand-in run first, then one real-model run (about 30 calls, under $1) on the Tavola test workspace key. **Approved.**
- **Step 1 server deploy: approved** (it goes out once the real check passes).
- The rest of the first-message assumptions got no corrections:
  - Batches of about 50 recipes and 20 to 30 photo sheets.
  - The context brief is background only.
  - Aggregate counts only on live data.
  - The photo-gap log stores Pronto's dish titles and food names, never typed text.
  - Privacy notice: Claude updates it for a new data flow with no personal data and tells Martin in one line. Anything that weakens a promise goes to Martin first (CLAUDE.md).
- Subagents: none except the free stand-in for Pronto's model (`pronto-model-main`), which Martin chose with option B.

## Live (unchanged today)
Kitchen redesign and everything before it: server run 46538159841 / 46751109001, web commit b98a519. Details are in `docs/plans/martin-todo.md`.

## Committed, NOT deployed (principles-and-app)
- **6f6d0c1 + 284ea9c: step 1, ideas follow the request** (`_shared/meals.ts`, `app/index.ts`).
  - The request is the brief. Honest "can't" lines. Variety inside the request.
  - Fixes from the check:
    - `asksFor`: a food counts as asked for only when the request names it as something to use. "Thai green curry" no longer forces the prawn curry onigiri. The prompt line says "at least one of these".
    - `minutesAsked`: a typed "10 minutes" or "quick" sets the cooking limit.
    - Prompt rules:
      - Stand-in foods are named honestly (pasta isn't called noodles).
      - A diet in the request gets "check the pack".
      - No soft or jammy eggs.
      - No close repeats of earlier ideas.
  - Unit tests are added to `tests/logic.test.ts` (Deno isn't available in the cloud workspace; both functions were checked with Node).
- **81249a1: recipe base started.**
  - `supabase/recipes/` holds:
    - the 100 common foods (`foods_src.py` → `foods.json`, and the project doc `pronto/common-fridge-foods.md`);
    - the checker (`check.py`) and its coverage report (`coverage.md`);
    - the batch sources (`b01_asian.py`, `b02_latin_mideast.py` → `batches/*.json`);
    - the SQL generator (`gen_sql.py`).
  - `supabase/migrations/20261202150000_recipes.sql` creates the `recipes` table and upserts the 100 recipes. It was tested on a local Postgres and can be re-run safely. It is **not applied**: the Supabase tool's `apply_migration` was refused by the session's safety check. It goes in with the deploy instead (see below).
- Backup of the server as it is live now: branch `backup/2026-12-02-1505-before-step1-ideas` (ec01faf). Logged in the project doc `pronto/backups.md`.

## Waiting on Martin (asked 2 Dec)
1. **GitHub secret `ANTHROPIC_API_KEY`** (Tavola test workspace key).
   - The workflow `.github/workflows/ideas-check.yml` runs when the branch `check/ideas-run` is pushed. It calls the real model with `tests/real/run_real.py` and pushes the answers and `ideas.md` to the branch `check/ideas-results`, which you read with git.
   - The first run (14:00 UTC) found no key: `RESULT.txt` says NO_KEY and nothing was spent.
   - When Martin says the key is added, run `git push origin principles-and-app:check/ideas-run --force`, wait about 5 minutes, then fetch `check/ideas-results` and score `ideas.md` by hand, the same way as `results/standin-20261202/SCORES.md`.
2. **Deploy, after the check passes.** Martin opens Actions → Deploy to test → Run workflow, types `20261202150000_recipes.sql` in the migration box and leaves push_keys empty.
   - The cloud workspace has no working gh login (the GH_TOKEN is refused).
   - Adding a push trigger to `deploy.yml` was refused by the session's safety check. Don't retry it.
   - After the deploy: check with Supabase `list_edge_functions` (the updated version) and `select count(*) from recipes` (should be 100). Then send Martin the phone test: "Asian", "Quick" and one request of his own.

## Step 1 results so far (free stand-in, Sonnet tier)
- Typed requests: 89% before the fixes, 100% after. The 6 requests that had missed were all re-run.
- Anything: Italian 4 of 40 ideas (10%). No set repeated a dish kind.
- Full table: `supabase/functions/tests/real/results/standin-20261202/SCORES.md`.

## Next batches (step 2b)
- 100 of 800 recipes are written: `01-asian` (50) and `02-latin-mideast` (50). All pass `python3 -I supabase/recipes/check.py`.
- Coverage gaps, to fill first: Italian and other European dishes (Spanish, French, British, German); the deli foods (ham, prosciutto, salami, speck, bresaola, mortadella, smoked salmon); fresh and filled pasta, gnocchi; fruit, oats, jam; breakfast and light lunches; moods cold, festive, filling, sweet, smoky. 36 of the 100 foods are in 4 or more recipes so far.
- How to write a batch:
  - Write `bNN_<group>.py` with `mk.R(...)`, run it, then run `check.py --coverage`.
  - Then run `gen_sql.py` into a NEW migration file (for example `20261203..._recipes_b03.sql`). It upserts all the recipes, so only the latest file needs applying.
- Checker rules worth knowing:
  - The allergen tags must include at least what the foods imply (taken from the `safety.ts` word lists, so "coconut milk" also counts as milk and tree nuts, like the app's filter).
  - Diet tags must not go beyond what the foods allow.
  - Meat, fish and egg recipes need a "cooked through / until set / opaque / flakes" step.
  - Mayonnaise must be written as "shop-bought (pasteurised)".
  - Near-duplicates: same kind and 60% or more of the same main foods (base foods left out, extras counted).
- After about 300 recipes, **wire the base into the idea call**: base recipes where they fit the request and kitchen; adapt or invent otherwise. Then re-run the request set (it needs Martin's yes for the paid calls) and deploy (ask first).

## Not started
- 2c dish photos (Pixabay through Actions, contact sheets judged in session).
- Step 3 (1,000 extra photos), step 4 (photo matching; needs a mockup and Martin's yes), step 5 (gap pipeline; check the privacy notice), step 6.
- The local screenshot rig (/home/claude/rig) wasn't rebuilt: no screen changed this session. Rebuild it for step 4.

## Facts found this session
- Live data: on 2 Dec only 1 real participant (Martin) has receipts, so receipt counts are not a usable food source yet.
- The cloud workspace can't reach supabase.co or photo sites (the proxy refuses them). The Supabase tools work for reads.
- Installing Deno (curl script or npm) was refused by the session's safety check. Use `node --experimental-strip-types --check` for parse checks.
