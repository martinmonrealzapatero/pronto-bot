# Martin's requests to action next time (saved 17 Nov 2026)

Martin is out of usage. When he says to continue, start here. Add new requests below as he sends them.


## 24 Dec, afternoon: dislikes, receipt questions, cookbook notification
- Dislikes: six types of food to tick (spicy with "never" or "a little is fine"); the filter knows plurals and other names, and uses the cookbook's spicy tag (`_shared/dislikes.ts`).
- While a receipt is read: 3 dates, or 5 "still have it?", or 2 + 2, about foods already in the kitchen; with nothing to ask, 3 taste questions once (`receipt-asks.ts`, `quick-taste.ts`).
- Lunch and dinner notification: one cookbook dish picked in code, no AI; two more made only when it is opened (`sendStarter` in meals.ts, `meal-push.ts`: 35 wordings).
- After two pilot weeks: open rate per wording (`message_opened` with `style`), drop the weak ones.

## Pending list (kept up to date by Claude; newest decisions first)
- **LIVE 21 Dec ~09:05 Rome (server 6893ac9, web f65558e; backups backup/2026-12-21-0855-before-dish-ideas-5-8 in both repos):**
  - Ideas screen = design 5.8 "Forest band" (canvas 7G5HGuywGbSWgUiwArf32A): dark green band, the "Use up your <food>" dish as the big photo (food going off within 2 days), "Fastest" and "Something new" beside it (dish-roles.ts, code only), buttons "3 new ideas" and "Tweak" (chips Quicker, Lighter, More filling, Something warm, Surprise me + own words; the ideas on screen are never repeated).
  - Limits (Martin): 10 requests a day, new rounds included; at most 3 new rounds per meal. Each round logged (app_dishes_asked: round, chips, typed yes/no, never the text) to watch API cost.
  - Real dish names with a short English line under them (model field `english`); cuisine on top of the dish page ("THAI · DINNER · FOR 1").
  - Each idea gets a cookbook dish's own photo when it is the same kind of dish and every food the photo shows is in the idea (dish-photo.ts); else the kind photo. About 1 in 5 recent ideas matched.
  - Cookbook recipes first: the prompt asks to build every idea it can on a listed recipe, and recipe-based ideas get +15 in scoring.
  - Photos: all 651 recipe photos in storage; also on GitHub (pronto-bot branches photos/dish-files and photos/all-recipe-photos, repo tavola-dish-photos).
  - Checked: type check, server type check, 103 tests, screenshots with sample data. Not checked with a real request on a phone.
- **LIVE 21 Dec ~08:30 Rome (server f4a7d77, web published; backup backup/2026-12-21-0830-before-streak-bar):**
  - Red streak bar above the tabs (canvas ProfileFinalRed4): every tab, streak ≥1 not done today, from 18:00; not in Cook with me or the receipt review, not over the receipt note, a running timer or the tour; × hides it for the day; tap opens the Kitchen. Profile red card and Home warning removed.
  - Cook with me A3 · 2 (Martin's pick): dish photo on top, white sheet, per step a title, round photos of the foods that go in, one part per place ("In the pan · low heat"), deep green timer. Recipes written from now on come as step cards; older kept recipes fall back to plain steps.
  - Recipe writer rules: where, how hot, how long, how to tell it's done, plain words for cooking terms, one part per place; same method as the base recipe. The 652 cookbook skeletons were not rewritten (people never see them; the writer now clarifies them).
  - Not checked on a real phone or with a real recipe (no paid check). Timer note no longer promises ringing on a locked phone (not built: needs scheduled push).
- **Technique photos: on hold (Martin, 21 Dec).** Ask pilot participants at the end of week 2 whether step photos would help; if yes, start with about 15 "what done looks like" photos.
- **Pilot measurement:** consent box on the Tally form (separate, optional, unticked; agreed short text), switch in Profile → Account and privacy (canvas OptInSwitch, wording updated). Waiting: pilot end date; then notice update, build, switch on.
- **Martin to action: Unsplash photos by hand (decided 3 Dec 17:33).** No visible credits in the app; credits kept hidden in the photo records. The Unsplash API is out (it needs a visible credit) and Claude can't mass-download from the site (Unsplash forbids it), so Martin downloads by hand from the list in docs/plans/unsplash-download-list.md (180 dishes without a photo, most-suggested first, plus leek). File name: dish number in front of Unsplash's own name. Then he tells Claude where the folder is.
- **Claude, when the first photos arrive:** check each (rules as Pixabay), crop, store at 1200/600/160 px under source `unsplash-manual` with photographer and photo id from the file name, run the duplicate check, update the library. Import tool to be added to photos/publish then.
- **Parked until Martin says go: paid re-checks** (the 30-request check on the real model, about $0.45 each). Martin, 3 Dec: paused, don't pay anything.
- **Martin's standing approvals (2 Dec):** Claude deploys server changes itself when they pass every check, don't change how the app looks, and have a backup branch first. Changes to the look: mockup to Martin first. Spending money: ask.
- **Martin doesn't test on his phone; Claude verifies itself** and involves him only for money, the look, or pivotal design or function decisions.
- Older open items: notifications that say what they're about (privacy sentence), Cook with me design, colour-coded buttons (later), Tally sign-up questions and privacy link.

## 3 Dec afternoon
- **Live 14:53 Rome:** recipe batch 09, 46 new recipes (380 in total, 65% balanced, no coverage gaps): French and Italian balanced dishes, breakfasts and lunches, festive and smoky dishes, and more Ethiopian, Caribbean, Argentinian, Georgian, Brazilian and Filipino. Backup branch backup/2026-12-03-1500-before-recipes-b09.
- **Dish photos: 168 of 348 dishes now have their own photo** (was 74). Every dish has been judged once on Pixabay; 180 keep the fallback. Openverse (public domain and CC0 only, keyless) added as a second source: few good matches, and Flickr refuses downloads, so it now skips Flickr.
- Two dishes shared one photo (lentil soup, chicken soup); fixed so each photo stands for one dish.
- **Kitchen food photos started:** 23 of the 100 common fridge foods have a clean photo (one food, plain background), stored under foods/<key>/ in the photos bucket. Not shown in the app yet (wiring them in changes the look, so mockup first).

## 3 Dec, just after midnight
- **Live ~22:50 UTC:** recipe batch 06, 35 new recipes (262 in total). Every one of the 100 common fridge foods is now in 4 or more recipes, and balanced Vietnamese and Scandinavian dishes are no longer short.
- **Dish photos:** 22 more published (27 dishes in the library), 24 left on the honest fallback because no photo was good enough. The publish workflow's "push the library back" step was fixed (it failed on a rebase).
- **Live ~00:05:** recipe batch 07, 36 more (298 in total): healthy comfort dishes from cuisines that had few recipes (Spanish, Portuguese, German, Irish, Polish, Hungarian, Indonesian, Filipino, Peruvian, Brazilian, Argentinian, Caribbean, West African, Persian, Georgian and more).
- **Dish photos: 74 dishes now have their own photo** (5 more rounds overnight). 92 have no good match on Pixabay and keep the fallback; a second photo source would help (your Unsplash key, Thu 18:00).
- Base recipes: still no real request since they went live, so not yet seen live.

## 2 Dec night
- **Live 22:57:** ideas now get up to 10 recipes from Pronto's cookbook that fit the request and the kitchen (allergies, diet, dislikes and "not X" checked in code first). Free stand-in: all ideas met the request, about 1 in 3 built on a cookbook recipe.
- **Live ~23:05:** 27 new recipes (227 in total) for the gaps: deli meats, cheeses, turkey, fresh and filled pasta, pesto, smoked salmon, fruit breakfasts, more balanced Chinese and Vietnamese, festive dishes.
- **Scoring seen on a real request (21:43):** best 3 shown, all used the food due today, no errors.
- Photo search started for the 24 dishes that come up most often.

## 2 Dec, late evening
- **Live:** meal scoring (server, 19:02 Rome) and the "Use today" badge on idea cards (web app, 19:08). Backups logged in pronto/backups.md.

## 2 Dec evening
- **Live:** step 1 ideas (15:17); 200 recipes in the recipes table; photo pipeline (Pixabay → contact sheets judged by Claude → 3 sizes in the public Storage bucket "photos" with credits); first 5 dish photos published, 3 dishes left on the honest fallback.

## 2 Dec afternoon: ideas match the request, recipe base started
- **Real-model check passed (15:15):** 80 of 80 typed ideas meet the request or say honestly why not; Italian 4 of 40 in Anything; $0.45. Scores: supabase/functions/tests/real/results/real-20261202-1415/SCORES.md.
- **Deploy started by Claude 2 Dec 15:17** (push deploy/test-run, commit d9fbc87) with the recipes table and 100 recipes. Backup: branch backup/2026-12-02-1505-before-step1-ideas.
- **Done (284ea9c):** request-match check with a fixed set of 20 typed + 10 "Anything" requests (tests/real/request_set.json). Free stand-in: 89% before fixes, 100% after. Fixes: "Thai green curry" no longer forces the prawn curry onigiri; "quick" and "10 minutes" set the cooking time; stand-in foods named honestly; diets in a request get "check the pack"; no soft eggs; no close repeats.
- **Done (81249a1):** the 100 common fridge foods with sources (pronto/common-fridge-foods.md), the recipe checker (supabase/recipes/check.py) and the first 100 recipes (50 Asian, 50 Latin American / Middle Eastern / North African / Turkish / Greek), all passing. Next: Italian and European dishes, deli, fresh and filled pasta, fruit and breakfast (supabase/recipes/coverage.md).
- Known weak spot: the most urgent food leads every "Anything" set and some ideas repeat across days; fix when the base is wired in (rotate base recipes).

## 1 Dec evening, fix-run follow-up (LIVE: server run 46751109001, web app published)
- Typed messages understood again (broken 19 Nov - 1 Dec: every quick Claude call failed; fixed by the redeploy, plus a retry and error logging as a safety net).
- Home opens straight on your kitchen; Home keeps your last "My way" request after going back.
- Ideas: foods you say no to ("not pasta") are left out in code, even as a side; 4 different kinds of dish from different cuisines; ideas shown in the last 2 days avoided.
- Dish photos: the dish named first decides the photo, and no two ideas share one. Still only 10 photo kinds: the big photo library waits on a Pexels key (pronto/food-photo-pipeline.md).
- Kitchen: tapping a section scrolls up to it; "Ask Pronto about this" and "📷 Photo of the date" in each food's details.
- Discounted fresh food keeps its normal estimate with the Near date tag; fresh pasta at most 3 days (Martin, 1 Dec).
- Profile: "Tell a friend" shares the sign-up link.
- Privacy notice updated 1 Dec (Google Doc and docs/privacy-notice-app.md): photos of a pack's date are read by the AI, not kept.
- **Martin: check on your phone** the Kitchen section scroll and Photo of the date (not screenshot-tested).
- **Later (Martin, 1 Dec, not now): colour-coded buttons.** In a food's details (and elsewhere) give each kind of action its own colour so people recognise it without reading: e.g. Finished / Threw it away, Opened / Running low, Froze it, date actions, ask Pronto. Human mind is lazy; colour should carry the meaning. Plan a small colour key first, check contrast and colour-blind safety, then show Martin before building.

## 1 Dec (LIVE 1 Dec 00:50: server run 46538159841, web commit b98a519 on the tavola site)
- **Kitchen redesign live** (his picks, canvas "Tavola app redesign", project doc pronto/kitchen-decisions-30nov.md): photo header (tomatoes 07) with + Receipt and search; quick check card over it; Sections (2 photo boxes per row, a tapped one opens as the card on top) / Use soon (timeline Today, Tomorrow, In 2 days, In 3 days, one colour per day, "Check these" first) / All (3 photos per section, swipe or arrows, last page shows the last 3). No shelf names; "Next expiry: …". Real photos for ~20 checked foods (assets/kitchen, SOURCE.md); everything else keeps its icon; dishes and flavoured yogurts never get a food photo. Code: tavola-app/src/lib/kitchen.tsx.
- **Pronto chat starts empty every visit** (back within 5 min keeps it); History button in the header, by day.
- **Tour step 1** shows the "+ Receipt" button, top right of Kitchen.
- **Near date tag** for foods bought at 30%+ off with no pack date (server sends near_date).
- Filled pasta with ricotta now shows pasta, not cheese.
- **Notifications that say what they're about:** built (pushText in app-channel.ts) but OFF. Needs Martin to approve the privacy-notice sentence ("Notifications can name a food or a meal… never allergies, diet or health"), then set the Supabase secret PUSH_DETAILS=on and update the notice.
- **Food photo library:** Pexels keys are paused. Martin gets a free Unsplash key (calendar Thu 3 Dec 18:00) and saves it as the Supabase secret UNSPLASH_ACCESS_KEY. Keyless fallback offered: Openverse via a GitHub workflow. Plan: project doc pronto/food-photo-pipeline.md.

## 25 Nov
- **Live:** Home's three buttons follow your next meals: with lunch and dinner, before 16:30 "Lunch today / Tonight / Lunch tomorrow", from 16:30 "Tonight / Lunch tomorrow / Dinner tomorrow" (dinner only: tonight and tomorrow night). Server takes `lunch_today`. Lunch ideas are labelled "Idea for lunch" on the photo. Deploy run 45614633780.
- **Live 24 Nov evening:** Home photo fits the screen (the web build was drawing it at 1080×2340, so only a blown-up corner showed and the page scrolled); each photo recropped so the food sits in the clear top part; tonight's idea shown with a label (dish, minutes), tapping opens the dishes.
- **Martin to action: Cook with me design.** He doesn't like the step-list mockup yet (24 Nov). Decided so far: steps with their ingredients; only "Next step" moves on; dish photo as background; a photo per step from the library; locked-phone timer via push. The look itself is pending his ideas. Plan: docs/plans/cook-steps-photos.md.
- **Dish cards:** the "Uses your …" label on the photo is gone (Martin, 25 Nov). Note: dishes of the same kind share one photo (two pastas show the same picture); a bigger dish library would fix it.
- **Step photos (Martin approved, 25 Nov):** one-off workflow .github/workflows/step-photos.yml, run by changing tools/step-photos/MODE ("candidates" then "final"). Unsplash now refuses searches without a key (401), so it uses Pexels. **Waiting on Martin:** a free Pexels API key saved as the repository secret PEXELS_KEY (never in chat). Candidates: up to 6 free photos per key. Claude reviews contact sheets, writes tools/step-photos/picks.json, then MODE=final downloads 1200×900 into tavola-app/assets/steps with SOURCE.md.

## Built 24 Nov (LIVE 24 Nov 19:35: server run 45460578248, web app commit 4394655 on the tavola site)

From pronto/feedback-23nov.md and the 23 Nov Bocconi insights:
- **Kitchen search:** only food you have now; compact rows with the food's picture, place and date; X clears it; tapping a result opens its group and its card; cleared when you open a group, go back or leave the tab; results come from the live list, so a food marked gone drops out at once.
- **Finished vs thrown away:** taps already split; chat now reads "threw away / went off / buttato" in code (verbs.ts, binnedFoods) and logs item_binned; replies say "finished" or "thrown away". This week you saved shows used in time and thrown away side by side, with names.
- **Honest streak:** card shows the last 7 days (today last), with freezes (🧊), away days (✈) and misses; says what happened on days that didn't count; freezes left as ice cubes. Frozen days never add. Home shows a warning when the streak is at risk; an evening message (20:00-21:00, once a day, also a notification) when no freezes are left or yesterday was missed.
- Why Martin's card said 7: he was active 13-15, 17-19 and 23 Nov; 16 Nov used a freeze; 20-22 Nov were away days (the "Going away" buttons, set 18 and 19 Nov), which neither count nor break it.
- Receipt reading is already chain-agnostic (store read from the receipt); other chains' brand names are now stripped from food names too.

### Needs Martin
- The 22 Nov photo work (sharper Home photos, a new one each visit, commit fa5dda8) had never been published; it went live with this publish.
- Pilot insight 1 (pain level): add one sign-up question in Tally, e.g. "How much does throwing food away bother you?" (Not much / Somewhat / A lot), plus Martin's second one (24 Nov): "How much does having to think of what to cook bother you?" (same answers). Splits results by pain. Tally form edit; no code change.

## To do

1. **Check the last server deploy** (run 44057414951, shelf-life rules only for fresh fruit and veg, so "Apricot juice" isn't given 4 days). Redeploy if it didn't finish.
2. **Profile page, top two boxes** (Martin likes everything below them; keep it as is):
   - Left (streak): add a flame like Duolingo's streak.
   - Right: its purpose isn't clear. Give it a plain title (for example "This week you saved") and one clear line ("1 food used before it went off, about €4"). Move "receipts added" out of this box.
3. **Feedback box and automatic bug fixing**: see docs/plans/feedback-and-autofix-idea.md (decisions made, only the run time is open).
4. **Pronto's replies** (top complaints in the UI panel):
   - It ignores most of a message about someone's week.
   - "Friends ate a lot" should ask what was eaten.
   - Blank receipt lines must not become a food ("Leftovers").
   - Slow replies.
   - Empty fridge: say so plainly.
5. **"Opened" must never remove a food (Martin's real test, 17 Nov, high priority).** He wrote: "Last night I ate dinner and had the spicy chicken wings, opened the rocket, and opened the cherry tomatoes." Pronto removed all three. Expected: the wings were eaten, so they're gone (or ask "all of them?"); the rocket and tomatoes are marked opened, still in the fridge. Then Pronto asked a vague "What should I change?".
   - Fix in code, not only in the prompt: each food keeps the verb said about it. Only finished, ate all, threw away or ran out means gone. Opened, used some or had some means opened or running low.
   - Add tests with this exact sentence and variants, Italian included. Check the 3-month simulation for the same mistake.
   - When unsure, keep the food and ask one specific question ("Did you finish the rocket, or is some left?"), never a vague "What should I change?".
   - Lesson: catch this kind of mistake in testing before Martin does. Add mixed-verb messages to the simulated people.
6. **Discounted food near its date (Martin, 17 Nov).** His red shrimp tails were bought at a discount because they expire tomorrow; Pronto put them in the freezer (the avocado too). Plan:
   - Use the discount lines already read from the receipt: a big discount (about 30% or more) on fresh food means "probably near its date". Keep it in the fridge, set the date to tomorrow, and ask once: "The shrimp tails were discounted. Is that because they're near their date?"
   - One short line after a receipt with such items, plus a line in the help: "Bought something marked down? Tell me its date, or tap the food and Edit date."
   - Never assume freezer for chilled fresh fish or meat unless the receipt says frozen ("SURGELATO", "CONGELATO").
7. **Estimates are far too short (Martin, 17 Nov).** About 20 foods showed "today" or "2 days"; his meat really expires on the 21st. Our defaults are the cautious short end (raw meat 1 day, ready food 3), so "Use first" cries wolf. Plan, which touches food safety, so Martin agrees it first:
   - Packaged supermarket food gets typical pack-date lengths (for example packaged raw meat about 4 to 6 days, fresh filled pasta about 2 weeks, ready soups about a week), still labelled "estimate, the pack date comes first".
   - Cured meat sold whole or vacuum-packed (speck, prosciutto/jamón, salami, bresaola in a piece) keeps weeks, often about a month, closed (Martin's speck example). Only freshly sliced deli meat keeps a few days. Tell them apart from the receipt line (for example "TRANCIO", "SOTTOVUOTO", "AFFETTATO").
   - After each receipt, a quick date check for raw meat and fish only: swipe through and tap the date on the pack (Today, Tomorrow, +2, +4, +6, other).
   - Answer from Martin needed: OK to make the estimates longer like this?
   - **Martin's direction (17 Nov): no special rules for special cases. One general strategy for every food.** Proposed strategy (replaces the per-food rules above, including the kiwi/potato lists added on 17 Nov):
     1. Estimate per product, not per category: the receipt reading already sees the exact line ("SPECK ALTO ADIGE 250G SOTTOVUOTO"). It also returns the typical unopened life for that product as sold, how it's packed, and how sure it is. No extra AI call.
     2. Safety limits in code, by risk: **raw meat and fish never above 4 days without a pack date (Martin decided, 17 Nov)**; anything unsure takes the shorter end. With the pack date (Edit date, chat, label photo), the pack date wins.
     3. Learn from every correction: when anyone sets a date (Edit date, chat, label photo), keep "this product, so many days after purchase" with no link to the person, and use it for everyone the next time that product appears. The pilot shops at the same supermarket, so it improves fast. **Martin approved tracking it (17 Nov)**; add one sentence to the privacy notice ("When you correct a date, Pronto keeps how long that product lasts, not linked to you"), shown to Martin first.
        - **Martin's rule:** the estimate only moves after **10 corrections** of the same product (10 edits, not necessarily 10 people). Fewer than 10: keep the safe estimate (4 days for raw meat and fish).
        - Claude's safety additions, agreed in spirit ("stay on the safe side"): move to the short end of what people reported (for example, if 9 say 6 days and 1 says 4, use 4 or 5, not 6), never the most common value. Move in small steps, at most 1 day per 10 corrections. Any new correction shorter than the estimate pulls it back down at once. The person's own pack date always wins.
     4. General signals: a big discount means "near its date"; opening a food shortens its remaining life.
     5. Ask only when it matters: one tap, only for high-risk foods with a wide range.
8. **Where food is kept follows the person, not a fixed rule (Martin, 17 Nov).** Martin keeps apples, kiwis, clementines, bananas and raw potatoes on the counter; Pronto put apples, clementines and grapes in the fridge. Research: grapes belong in the fridge; apples and citrus are fine either way (about a week on the counter, weeks in the fridge); kiwis ripen on the counter. Plan, as one general strategy:
   - Default place from the product, as now, but fruit that is fine either way defaults to the counter.
   - Let people move a food (tap it, then "Keep on the counter / in the fridge"). Pronto remembers each person's habit and uses it the next time they buy that food.
   - The estimate follows the place (counter shorter, fridge longer).
   - Two potato tiles are correct: "Steam baby potatoes" are a cooked, chilled product (fridge); "Potatoes" are raw (counter). The "×2" raw potatoes are from two receipts, one old.
9. **Wrong food pictures (Martin, 17 Nov): taralli show a tomato tin.** The picture comes from matching words in the name; anything unmatched in the cupboard falls back to a tin. General fix, no per-food rules:
   - When reading the receipt, the AI also picks the picture from our list of available icons (it already knows taralli are a crunchy snack like picos). No extra call.
   - When nothing fits, show a neutral picture (for example a shopping bag), never a specific wrong one like a tin.
   - Add a few missing icons from the same free Fluent set. **Each kind gets its own (Martin, 17 Nov):** crackers and taralli 🥨, crisps and snacks a chips bag, nuts 🥜, biscuits 🍪.
   - **Piadina and protein bread show no date (Martin, 17 Nov).** Cause: bread and other breakfast staples get no countdown ("may have"). Fix: every fresh food gets a date estimate, staples included, cautious. Packaged piadina (protective atmosphere) keeps weeks closed, but only a few days once opened. Packaged bread keeps about a week, less once opened. Use the per-product estimate (item 7), and when a pack is opened, switch to the short "once opened" life. Ask Martin for his pack date if it helps calibrate.
   - **Martin (17 Nov): for bread, opened is about the same as closed.** Decision: opening shortens the life only by risk. Low-risk dry bakery (bread, piadina, crackers): opening changes nothing, or at most caps it at about a week. High-risk (meat, fish, dairy, ready meals, fresh pasta): opening shortens it to a few days. Martin will send the real pack dates of his piadina and protein bread (and the purchase day) to check the estimates.
10. **Reaching people while Pronto is a web app (Martin, 17 Nov).** How do participants get Pronto's messages and reminders?
   - Web push already exists in the code but is switched off: it needs the VAPID keys (still waiting on Martin). It works on Android in Chrome. On iPhone it only works after "Add to Home Screen" (iOS 16.4 or later); in plain Safari it doesn't.
   - So: a short, friendly "Add Pronto to your Home Screen" guide at sign-up (with pictures for iPhone and Android), then ask for notification permission at a good moment (after the first receipt, not on the first screen).
   - Backup channels for people who don't enable it: Telegram (the bot already exists, so they can choose it at sign-up) or a weekly email reminder (needs consent and a privacy notice line).
   - Check the pilot's real phones (likely mostly iPhone among Bocconi students) and decide with Martin which channel is the default.
11. **Signposts: people should know where to look (Martin, 17 Nov). A design ideal for the whole app.**
   - Fridge sections lead with what's in them, in big text, and the place second, in small text. For example "Dairy and eggs" (top shelf), "Meat and fish" (bottom shelf), "Fruit and veg" (drawer), "Ready meals, cheese and sauces", "Drinks" (door), "Cupboard: pasta, tins, snacks". Today's labels ("Top shelf · dairy and eggs", published 17 Nov) put the place first; swap them.
   - Optional: small filter chips at the top of My fridge ("Protein", "Veg", "Quick meals") that jump to the right section.
   - Apply everywhere: every screen and group gets a short, plain label saying what's there, so nobody has to hunt (profile sections, chat suggestions, settings). Check it in each UI review: "can someone find X in one look?"
12. **Food search (Martin's idea, 17 Nov).** A search field at the top of My fridge: type a food, see whether it's still there (and where), or when it was finished or thrown away (last 60 days). Search as you type, forgiving spelling, Italian and English names. If nothing is found: "Not in your fridge. Add it?" Uses data already kept, so no privacy change.
13. **First-use tutorial (Martin's idea, 17 Nov).** 3 short steps, with Skip: add a receipt (+), My fridge (Use first, tap a food), ask Pronto. Shown as tips pointing at the real buttons, not slides, and laid out for every screen size (on small screens the tip sits at the bottom, centred). Shown only on the first login; done or skipped is saved on the participant's account in the database (tutorial_done_at), not in the browser. "Show the tour again" in My profile. Measure it: share who finish it, and whether easy_to_learn scores rise in the panel.
14. **Test accounts**: repair the "3 months in" accounts (they start almost empty). Then rerun the 12-person panel.

## Done 18 Nov, second round (live 18 Nov)

- Personal date learning: shorter date applies at once, longer one after 2 corrections (the shorter of the 2); raw meat and fish still capped at 4 days without a pack date.
- Shrimp-type case: foods asked for are used even if frozen, and Pronto asks if they're defrosted.
- Pieces vs packs fixed for piadina-type foods.
- Fresh chat on each visit (after 1 hour away, changed from 4 by Martin on 18 Nov, or a new day), with "Earlier messages".
- My profile: "Meals I cooked" (with dates) and "My favourite meals" (⭐ after cooking); favourites shape ideas.
- Report tab (⚠️) with screenshot upload; sent to Martin on Telegram, nothing stored.
- Follow-ups understood ("Number 1 but with broccoli", replies to Pronto's last message).
- Push notification keys created and saved in Supabase secrets (18 Nov, run 44300638827). Never run the deploy with push_keys=make again: new keys would break everyone's existing notifications.
- **Renew the deploy token by about 14 Feb 2027** (Supabase token "github-deploy Pronto-test", 90 days, made 18 Nov). Same permissions: Edge Functions, Edge Function secrets, Database (read and write), Pronto test project only.

## Done 18 Nov, third round (live 18 Nov afternoon)

- **Feedback and auto-fix (item 3) built.** Reports (Report tab) and ideas ("Ideas to make Pronto better" in My profile) are kept 30 days in the `feedback` table (no screenshots; those go to Martin on Telegram only), deleted with the account. Scheduled task "Pronto nightly fix run" at 2:40 Rome (moved from 3:00 to avoid the on-the-hour queue) follows tools/fixrun/PLAYBOOK.md: reproduce with a test, fix simple non-critical bugs, deploy, mark the report; critical areas go to Martin. From 10:30 each person gets "Thanks to your report, we fixed it…" and Martin gets one summary on Telegram. Martin turned off model training on his Claude account (18 Nov).
- **Notifications:** offer appears on My Pronto after the first receipt (with "Not now" for a week) and always in My profile → Notifications. iPhone: a 3-step "Add to Home Screen" guide (needs Safari; sign in again in the Home Screen app). Web app now has a manifest and its own icon (plate, fork and knife), so it opens as an app from the Home Screen. Publishing: tavola-app/scripts/publish-web.sh.
- **Privacy notice, 18 Nov version** published as a new Google Doc (https://docs.google.com/document/d/1Jg6wtO-D-xuG0njaSMWndX9wRJY1cxWzh8o3rlbUszY/edit) and linked from the app. **Martin: update the link in the Tally sign-up form** (it still points to the 13 Nov doc).
- **Going away:** buttons "The weekend" (Saturday and Sunday, even if tapped on a weekday), "1 week", "Choose the day I'm back".
- **Bread dates bug:** Martin's protein bread and piadina (bought 17 Nov, before the new estimates went live) still had the old 2-day estimate. Set to his pack dates (8 Dec, 19 Dec), saved as his own dates so the next purchase uses them.
- Old items re-estimated (18 Nov, Martin's yes): apricot juice (long-life brick) to May 2027; clementines and apples moved to the counter (his habit) with 26 and 30 Nov; potatoes 7 Dec. The two Rana pestos (bought 1 Nov) stay past date: the 10-day safety cap for chilled food applies, so Martin checks the packs and uses Edit date.
- **Fridge sections cleaned up (18 Nov, Martin's screenshot):** one section per kind of food, no overlap: Dairy, cheese and eggs / Ready meals, fresh pasta and sauces / Bread and wraps / Meat, fish and cold cuts (speck, ham now here) / Fruit and veg / Drinks; outside the fridge: Freezer, Counter, Cupboard. A "Jump to" row at the top scrolls to each section. Martin's avocado moved out of the freezer to the counter.
- Shared date learning removed from the code (Martin, 18 Nov). Its empty table was dropped (18 Nov, Martin's yes).
- **A later word beats an earlier tap (Martin, 18 Nov, rocket bug):** general rule in _shared/history.ts. A food marked finished or thrown away in the last 14 days comes back on the list when the person describes it as still there (opened, low, a count, a date, "I didn't throw it away"), and Pronto says so with the earlier date. Questions ("do I have rocket?") answer with the history and a [🔄 I still have the …] button instead of "I couldn't find it". Martin's rocket restored as opened.
- Report follow-ups to participants now go out from 10:30 (Martin: not earlier). Martin's own summary stays 8:00-11:00.
- **Reminder channel decided (Martin, 18 Nov): A + C.** No extra channel by default, plus an opt-in weekly email (Sunday evening: what to use up this week). App password saved by Martin and checked on 18 Nov (sign-in to tavola.pilot@gmail.com works; check: POST {"check":"mail"} to the jobs function). Sender ready in _shared/mail.ts (sendMail). **Weekly email built and live (18 Nov, run 44322188891):** opt-in switch in My profile → Notifications (shows the sign-in address); Sunday 18:00-21:00 in the person's time zone, one plain email listing fresh foods that reach their date in the next 7 days (soonest first, max 12 lines, link to the app, how to turn it off); no email when nothing is due, or when paused, away or left; tried once a week. Code: _shared/weekly-email.ts, weekly-email-text.ts. **Hidden for the pilot until Martin says go:** master switch settings.weekly_email is off. Test send to Martin's own account: set settings.weekly_email_test to his participant id; the next job run (within 15 min) sends it and clears the field (tested 18 Nov: Martin got it with 14 foods, soonest first). **Privacy notice updated by Claude on 18 Nov** (same Google Doc and link): weekly email bullet, Google line in Who can see it and in the transfers paragraph, Gmail copies line in How long we keep it. **Changed to automatic (Martin, 18 Nov, run 44346640979):** sent to people with no notification address OR no tap/message for 3 days (last_seen_at), plus anyone who chose "Every week"; never after "Turn off" (weekly_email_stop_at). In-app message first ("email_announced", with [No emails, thanks]); emails only go out a day or more after it. My profile → Notifications → Weekly email: Every week / Only when needed / Turn off. Notice updated to match (18 Nov). **Switched on 18 Nov, 20:45 (Martin's go)** after a test of both channels (dinner ideas with notification, and the email) reached Martin. Test triggers: settings.ideas_test and settings.weekly_email_test (participant id; next job run sends and clears).
  - **Gmail Sent copies: automatic clean-up built (Martin chose it, 18 Nov; live, run 44331291172).** Every day at 4:00 Rome the jobs function signs in to tavola.pilot over IMAP and deletes for good the copies older than a day of "Your Tavola sign-in code" and the weekly email (exact subjects, sent from the pilot address only; nothing else touched, only the count is logged). Code: _shared/mail-cleanup.ts. Manual run: POST {"check":"mail_cleanup"} to the jobs function. Tested 18 Nov: worked, deleted 2 old sign-in code copies.
- Usage rules for Claude added to CLAUDE.md ("Keeping Martin's Claude subscription usage low").
- Still open: rerun the 12-person panel on the latest version.

## Done 18 Nov, evening (live)

- **Use-up plan (Martin: Pronto must be a strategic planner so nothing is wasted).** Martin's answers: freeze when there's too much; home meals learned from logs (never below 70 %, 100 % until 10 days of history); all 3 ideas follow the plan; a short plan shown. Code: _shared/plan-core.ts (pure planner, earliest date first, freeze the meat or pasta that can't fit, "freeze today" only when its date is 2 days away), plan.ts (loading, home rate, after 21:00 starts tomorrow), meals.ts (ideas built around the plan's foods for tonight; evening message adds "🗓 So nothing goes off: …" and "🧊 freeze the … today" with Freeze buttons). New principle in principles.ts: think ahead like a planner. Tests in logic.test.ts.
- **My fridge condensed** (review: docs/evals/fridge-review-18nov.md, with a 4-person simulated panel: all preferred the new one, 2-3 → 4 out of 5). Plan card on top, Use first as small squares (4 per row), everything else as short rows by kind, cupboard and drinks folded with a preview, no shelf words or jump row. Test rig for screenshots with real data: /home/claude/rig (mock.py + shot.py), rebuilt each session.

## Decided 18 Nov (to build)

- **Date learning is personal, not shared (Martin):** people buy different brands and shops, and rebuy what they like. When a person corrects a product's date, Pronto uses that for *their* next purchase of the same product straight away (no 10-correction wait). It's their own item data, deleted with the account; check the privacy notice wording. Safety: raw meat and fish still capped at 4 days unless they enter the date of that pack. The anonymous shared table (settings.learn_dates) stays off; drop it.

## Done on 17 and 18 Nov (published 18 Nov)

- Items 2, 4 (mostly), 5, 6, 7, 8, 9, 11, 12, 13 above are built, plus: streak freezes like Duolingo (start with 1, +1 per 7 days in a row, max 2, used automatically on a missed day) and a Duolingo-inspired streak card, week row and daily celebration; pieces vs packs from the person's own words (asks "3 pieces or 3 packs?" when unclear); bread and piadina estimates from Martin's real packs (protein bread 21 days, piadina 32 days).
- Learning from 10+ date corrections is built but OFF (settings.learn_dates) until Martin approves the privacy-notice sentence.
- Still open: item 3 (feedback and auto-fix), item 10 (notifications: VAPID keys), finishing the 12-person panel (6 of 12 done: receipt clearly better; replies the weak spot).

## Done on 17 Nov (published)

- Edit date on each food (estimate stays the default).
- Potatoes, onions and garlic keep longer. Avocado, kiwi, banana and stone fruit are flagged sooner.
- Change how many eggs (or packs) are left; 0 = finished.
- Fridge actions no longer post in the chat; the reply shows in the Fridge with Undo.
- Tabs: My Pronto, My fridge, + Add receipt, My profile.
- Shelves say what's on them.

## Redesign, 21-22 Nov (LIVE since 22 Nov, 21:00)

Branch principles-and-app (latest commit below). White and green look; floating tab bar with line icons: Home, Kitchen, Pronto, Profile, Report (Report marked "Only during the pilot").
22 Nov, from Martin's comments on the mockup: bottom bar, Profile, chat and Kitchen rebuilt to match the mockup (no emoji icons; Kitchen = title, search, Use first button holding the plan and checks, group buttons, Add a receipt).
Home: food photo, "What do you feel like eating tonight?", when + mood (Anything, Quick, Light, My way with typed words), dishes as photo cards (dishes.tsx), dish page (dish.tsx), Cook with me with timers (cook.tsx). Kitchen: groups as picture buttons of the foods inside; plan folded. Profile: sections open on tap, streak card on top. Pronto: the chat, with the chef-hat fridge face.
New server action `dishes` (app/index.tsx). Dish photos bundled in tavola-app/assets/dishes (Pexels/Unsplash, see SOURCE.md); dishes without a matching photo show their food picture on green.
Went live 22 Nov with Martin's yes: server deploy run 45063648075, web app commit e5767a4 on the tavola site. Also live: plan shows the next two meals with all their foods (tonight follows today's real ideas), streak counts only kitchen changes, "Streak freezes" wording, "See the dishes" button on ideas in the chat.
Open: Martin to say whether the Kitchen group alternative (canvas artboard 5b) is worth building.
Later: real photo per dish from Unsplash/Pexels needs an API key and one line in the privacy notice (the photo service would see dish names and the person's phone loads the image from it).
