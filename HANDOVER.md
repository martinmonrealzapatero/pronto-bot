# Pronto / Tavola: handover (3 Dec 2026, 18:00 Rome)

> Newest state (18 Dec evening: recipe batch 14 live, 652 recipes): read the project doc pronto/HANDOVER.md first.

Read in this order: this file, then the project docs `pronto/task-recipes-photos.md` (its primary goal ranks first) and `pronto/task-recipes-photos-addendum.md` (wins over the task), `pronto/meal-scoring-design.md` (approved and live; its "Decisions" section wins), then the repo's CLAUDE.md. Martin's to-do and its pending list: `docs/plans/martin-todo.md` (the project copy is `pronto/martin-todo.md`).

## Martin's standing decisions
- **Work autonomously** (2 Dec). Involve Martin only for money, how the app looks, or pivotal design or function decisions. He doesn't test on his phone: Claude verifies. **When his input is needed, send a push notification.**
- **Don't pay anything** (3 Dec, 16:27). The paid re-check (about $0.45) is paused; use the free stand-in (`pronto-model-main`).
- **Deploys:** Claude deploys server changes itself when they pass every check, don't change how the app looks, and have a backup branch first. Push `deploy/test-run` (normal push, never force); a database change is a new file in `supabase/migrations`, its name on a new line in `.github/deploy-migration.txt`. Each file runs once and is remembered (table `deploy.applied`), so leave the names there and never edit a file that has run. After a deploy, check `list_edge_functions` and the table.
- Meal scoring approved (weights 35/20/14/11/10/10, healthy target 70%, time limit a hard rule, 6 candidates → best 3, "Use today" badge colour A).

## Waiting on Martin
- **Unsplash: decided by Martin (3 Dec 17:33).** No visible credits anywhere in the app. Unsplash API is dropped (its rules need a visible credit). Photos Martin downloads by hand from unsplash.com are fine with no credit (Unsplash License; just don't compile them into a competing photo service). Credits stay hidden: photographer, source page and licence live in library.json records only. When Martin hand-picks Unsplash photos, Claude adds them to the library at l/m/s (1200/600/160 px) with source "unsplash-manual".
- Photo quality: the stored photos are fine (1200/600/160 px from Pixabay's large image). The mockup's big tiles looked soft because they were blown up from 192 px copies; mockup now says so and has no credit lines (version 1796315712-c79a).
- Paid re-check: paused (no go).
- One-off branches photos/export and photos/export-out (exported 5 food photos for the mockup) can be deleted.

## Live
- **Recipe batch 09, deployed 3 Dec 14:53 Rome (commit a40f5e5, migration 20261203140000_recipes_b09.sql):** 46 recipes in `supabase/recipes/b09_france_world.py`. **380 in the table (checked by SQL), 248 balanced (65%), no GAP lines.** Its helper `F()` takes diets and allergens from check.py's own rules (safe direction), drops kosher where meat meets dairy, and adds sulphites when a step uses vinegar. Backup `backup/2026-12-03-1500-before-recipes-b09` (edc6b4b).
- Batches 06 to 08, base recipes in the ideas, meal scoring: as before (see git log and pronto/backups.md).
- **Dish photos: 168 of 348 photo keys in the library, 180 marked with no fitting photo.** Every dish has now been judged once on Pixabay (runs 20261203-1529 to -1609, picks under `tools/photos/runs/<stamp>/`). Rules: one clear dish, cooked eggs only (runny-looking yolks rejected), no raw meat, no padded or stretched images, "close" allowed when plainly the same kind, and **one photo never stands for two dishes** (a hash check before each publish; two old duplicates removed: zuppa_lenticchie_zucca, tom_kha_gai).
- **Kitchen food photos: 67 of the 100 common fridge foods published** (onion to flatbread in foods.json order, misses listed under Next 1). Stored at `foods/<key>/{l,m,s}.jpg` in the photos bucket, library keys `food_<key>` (kind "food"). Not wired into the app (that changes the look: mockup to Martin first).
- The dish photo library is not yet wired into the app either (app still uses the bundled assets/dishes).

## Photo tooling (branches photos/run and photos/publish)
- `tools/photos/source.txt`: `pixabay` (default) or `openverse` (keyless, CC0 and public domain only, skips Flickr because it refuses downloads with 403; yield was 4 of 24, mostly poor).
- Queue keys: a dish photo_key, or `food_<key>` for a fridge food (queries "<label> isolated", "fresh <label>", "<label>").
- publish.py: records source and licence; a refused download is logged as "download refused" instead of stopping; waits and retries on HTTP 429. The workflow's push-back step now uses `checkout -f`, so an edited library.json (removals) goes through.
- **Round procedure:** (1) copy library.json and rejected.json from principles-and-app into both worktrees; (2) queue 24 keys in photos/run and push; read sheets from photos/sheets; (3) write picks.json plus candidates.json under runs/<stamp>/, run the duplicate-hash check against the library, push photos/publish. Don't push photos/run and photos/publish at the same moment (Pixabay answered 429 once); leave about 3 minutes between photos/publish and deploy/test-run.
- Ranked list of dish keys: `node --experimental-strip-types tools/photos/rank.ts` on deploy/test-run (copy the fresh library and rejected files next to it first).

## Next (no approval needed)
1. **Kitchen food photos: 67 of 100 published** (4 Dec, rounds 20261204-2240 and -2247). After `food_flatbread` in foods.json order comes the rest, 24 per round. No fit yet: leek, eggs, greek yogurt, mascarpone, cream, pecorino, soft cheese, tinned tuna (brand labels), bresaola (no results): these go on the Unsplash hand-download list or a retry with other words. Fixes made: food searches now drop "(...)" and "/" from labels (photos/run), and publish.py asks Pixabay for a fresh link when one has expired (photos/publish; Pixabay links die after about a day, so publish the same day as the sheets anyway).
2. **Recipe batch 10:** 380 now, Phase 1 aims at 800. Ideas: more French balanced (11 of 24), Italian balanced (55 of 112), breakfasts and lunches that the checker doesn't call near-duplicates, Japanese, Korean, Thai, Mexican.
3. **Cooking-action step photos** (100 approved, `tools/step-photos`): needs a key; Pixabay could replace Pexels there (same procedure). Then mood photos.
4. Dish photos for new batches as they are added (rank.ts lists the unjudged ones).

## Facts found
- The cloud workspace can't reach supabase.co or photo sites. Read workflow results from the branches they push (`photos/sheets`, `check/ideas-results`, `photos/status`); the Supabase tools work for SQL, logs and function lists. `gh secret list` is refused through the proxy.
- In a fresh session clone with `--depth 1 -b deploy/test-run`; use separate `git worktree`s for photos/run and photos/publish. Force pushes are refused.
- `supabase secrets set` in Actions needs `--yes`. Deno can't be installed; use `node --experimental-strip-types --check`.
- Supabase `apply_migration` is refused; migrations go through the deploy workflow.
- Run recipe batch scripts as `PYTHONDONTWRITEBYTECODE=1 python3 b0x.py` from supabase/recipes.
- A deploy pushed while the photo publish workflow runs fails with "409 Function was deployed concurrently"; `gh run rerun <id> --failed` fixes it, and also the occasional setup-cli rate limit.
- Don't try to get around a site refusing downloads (for example with a browser-like user agent): the session's safety check refuses it, and rightly.
