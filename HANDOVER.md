# Pronto / Tavola: handover (3 Dec 2026, 18:00 Rome)

Read in this order: this file, then the project docs `pronto/task-recipes-photos.md` (its primary goal ranks first) and `pronto/task-recipes-photos-addendum.md` (wins over the task), `pronto/meal-scoring-design.md` (approved and live; its "Decisions" section wins), then the repo's CLAUDE.md. Martin's to-do and its pending list: `docs/plans/martin-todo.md` (the project copy is `pronto/martin-todo.md`).

## Martin's standing decisions
- **Work autonomously** (2 Dec). Involve Martin only for money, how the app looks, or pivotal design or function decisions. He doesn't test on his phone: Claude verifies. **When his input is needed, send a push notification.**
- **Don't pay anything** (3 Dec, 16:27). The paid re-check (about $0.45) is paused; use the free stand-in (`pronto-model-main`).
- **Deploys:** Claude deploys server changes itself when they pass every check, don't change how the app looks, and have a backup branch first. Push `deploy/test-run` (normal push, never force); a database change goes in `.github/deploy-migration.txt`. After a deploy, check `list_edge_functions` and the table.
- Meal scoring approved (weights 35/20/14/11/10/10, healthy target 70%, time limit a hard rule, 6 candidates → best 3, "Use today" badge colour A).

## Waiting on Martin
- **Unsplash (push sent 3 Dec ~17:40):** its free API only allows hotlinking (no copies in our storage) plus a visible "Photo by X on Unsplash" credit with a link. That changes the look, so his call: add a credit line, or skip Unsplash. Nothing built for it. Note: the ~29 Kitchen photos Martin downloaded by hand from unsplash.com are fine (Unsplash License, no API).
- Paid re-check: paused (no go).
- **Unsplash talk, 3 Dec 17:25-17:32:** Martin asked about speed and cost; answered that hotlinking from images.unsplash.com is fast (CDN, sized by URL), costs us nothing, and image loads don't count against the API limit (50 an hour in demo mode, only for searches). Real costs: the per-photo credit, a privacy-notice sentence (phones load from Unsplash), dependence, and the download trigger. Other free options: Foodiesfeed (CC0-like, no credit, no API, avoid its AI photos), Wikimedia Commons (mixed, credit usually), StockSnap and Burst (little food); AI or paid stock not advised. **Mockup made:** artifact "Pixabay vs Unsplash photos" (https://claude.ai/artifact/CzChvBCu6wmMXb2ENcENqP), Kitchen "Fruit and veg" rows with Pixabay cut-outs vs his hand-picked Unsplash photos plus the credit line. Claude's view: Pixabay cut-outs read better in small Kitchen rows; Unsplash may win on big dish photos. **Offered, not yet started:** when the key arrives, a side-by-side sheet for 12 dishes (Pixabay pick vs best Unsplash photo), no app change. Waiting for Martin's answer.
- One-off branches photos/export and photos/export-out (exported 5 food photos for the mockup) can be deleted.

## Live
- **Recipe batch 09, deployed 3 Dec 14:53 Rome (commit a40f5e5, migration 20261203140000_recipes_b09.sql):** 46 recipes in `supabase/recipes/b09_france_world.py`. **380 in the table (checked by SQL), 248 balanced (65%), no GAP lines.** Its helper `F()` takes diets and allergens from check.py's own rules (safe direction), drops kosher where meat meets dairy, and adds sulphites when a step uses vinegar. Backup `backup/2026-12-03-1500-before-recipes-b09` (edc6b4b).
- Batches 06 to 08, base recipes in the ideas, meal scoring: as before (see git log and pronto/backups.md).
- **Dish photos: 168 of 348 photo keys in the library, 180 marked with no fitting photo.** Every dish has now been judged once on Pixabay (runs 20261203-1529 to -1609, picks under `tools/photos/runs/<stamp>/`). Rules: one clear dish, cooked eggs only (runny-looking yolks rejected), no raw meat, no padded or stretched images, "close" allowed when plainly the same kind, and **one photo never stands for two dishes** (a hash check before each publish; two old duplicates removed: zuppa_lenticchie_zucca, tom_kha_gai).
- **Kitchen food photos: 23 of the 100 common fridge foods published** (run 20261203-1613: onion to lemon in foods.json order; leek had no clean one). Stored at `foods/<key>/{l,m,s}.jpg` in the photos bucket, library keys `food_<key>` (kind "food"). Not wired into the app (that changes the look: mockup to Martin first).
- The dish photo library is not yet wired into the app either (app still uses the bundled assets/dishes).

## Photo tooling (branches photos/run and photos/publish)
- `tools/photos/source.txt`: `pixabay` (default) or `openverse` (keyless, CC0 and public domain only, skips Flickr because it refuses downloads with 403; yield was 4 of 24, mostly poor).
- Queue keys: a dish photo_key, or `food_<key>` for a fridge food (queries "<label> isolated", "fresh <label>", "<label>").
- publish.py: records source and licence; a refused download is logged as "download refused" instead of stopping; waits and retries on HTTP 429. The workflow's push-back step now uses `checkout -f`, so an edited library.json (removals) goes through.
- **Round procedure:** (1) copy library.json and rejected.json from principles-and-app into both worktrees; (2) queue 24 keys in photos/run and push; read sheets from photos/sheets; (3) write picks.json plus candidates.json under runs/<stamp>/, run the duplicate-hash check against the library, push photos/publish. Don't push photos/run and photos/publish at the same moment (Pixabay answered 429 once); leave about 3 minutes between photos/publish and deploy/test-run.
- Ranked list of dish keys: `node --experimental-strip-types tools/photos/rank.ts` on deploy/test-run (copy the fresh library and rejected files next to it first).

## Next (no approval needed)
1. **Kitchen food photos:** the other 77 fridge foods, foods.json order from `food_lemon` on (index 25 onwards), 24 per round; then leek again.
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
