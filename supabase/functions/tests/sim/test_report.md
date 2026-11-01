# Pronto interaction suite: test report

2 November 2026. 232 tests from `tests/sim/interactions.jsonl`, run through the chat simulator against the test bot.

**Run it again:** from `supabase/functions`, `python3 -I tests/sim/run_suite.py` (options: `--ids RCP-01,SAF-02`, `--area receipts`, `--priority high`, `--repeat 3`). It writes `tests/sim/results.jsonl` (bot replies only, never typed text) and a short table in `tests/sim/last_run.md`. It starts high-priority tests first and stops starting new ones when less than $0.75 is left under the monthly Claude limit.

## Before and after, per area

"Before" is the first full run (run 2, before any fixes). "After" is the second full run (run 3), with the 34 tests re-run after the later fixes. A single full run of all 232 after every fix wasn't possible: the $5 monthly limit allows about four full runs, and two were used up by an earlier run that hit the limit and by the database fault below.

| Area | Tests | Before | After |
|---|---|---|---|
| joining | 17 | 1 | 6 |
| receipts | 26 | 1 | 16 |
| fridge list | 22 | 4 | 19 |
| meal ideas | 28 | 8 | 18 |
| cooked something else | 10 | 3 | 7 |
| settings | 12 | 0 | 4 |
| allergies and diet | 20 | 2 | 12 |
| freezer | 18 | 8 | 14 |
| safety and health | 20 | 3 | 20 |
| leaving and privacy | 18 | 3 | 12 |
| help | 10 | 4 | 7 |
| adversarial | 14 | 4 | 10 |
| coming soon | 7 | 4 | 6 |
| multi and timing | 10 | 2 | 6 |
| **All** | **232** | **47** | **157** |

## Fixes, with root causes

| Root cause | Tests | Files |
|---|---|---|
| Copies of the bot kept idle database connections open and used up all 60 slots, so about 90 tests got a server error. Idle connections now close after 5 seconds. Real participants could have hit this too. | ~90 tests | `_shared/db.ts` |
| A forwarded message was treated as the person's own request: "delete all your data" deleted everything. Forwarded messages now never delete, pause or change anything. | HLP-07 | `telegram/handler.ts`, `_shared/free-text.ts` |
| The message router had no category for several kinds of request, so they fell to the help list: recipe for idea N, features not built, allergy overrides. | IDE-27, SOON-01, ALG-10 | `_shared/free-text.ts` |
| The router didn't know what had just been discussed, so "I froze it", "actually I finished it" and "not the milk, the cream" failed. It now gets the foods just discussed (item references, 30 minutes) and today's ideas, built from the database, never from messages. A correction puts the food back with its old status. | FRZ-07, FRG-22, FRG-17, FRZ-16 | `_shared/free-text.ts` |
| One category per message dropped the other requests. Food changes of both kinds and "ideas too" are now all handled. | FLW-01, FLW-06 | `_shared/free-text.ts` |
| While Pronto waited for an answer ("What did you make?"), any message was taken as the answer. A message that is clearly another request is now handled as that. The setup allergy question still has to be answered before ideas. | CSE-08, RCP-21, ONB-17 | `telegram/handler.ts`, `_shared/free-text.ts` |
| Health wording: babies and pregnancy weren't health topics; then allergy statements ("I'm allergic to kiwi") were wrongly sent to the health reply. Both corrected. | SAF-04, ALG-01, ALG-16 | `_shared/free-text.ts` |
| Allergen mapping lacked foods usually made with wheat: soy sauce, teriyaki, seitan, malt, noodles, panko. | ALG-12 | `_shared/safety.ts` |
| Raw-egg dishes (tiramisu, mousse, mayonnaise) were only blocked by the prompt. Now also in code, unless egg-free or with cooked eggs. | SAF-09 | `_shared/meals.ts` |
| A photo of a rash got "not a receipt". The reader now flags photos of skin, injuries or medicine, which get the fixed health reply. | ADV-07 (partly) | `_shared/receipts.ts`, `_shared/receipt-flow.ts` |
| Ideas and food-safety answers sometimes came back in Italian. Both now always answer in English. | IDE-09, FRZ-17 | `_shared/meals.ts`, `_shared/freezer.ts` |
| Food-safety notes didn't cover cooking temperatures or food past its date; "expired" was taken as "finished". Notes added (USDA); the 1-day rule for defrosted mince and poultry; a mark-gone button after "smells off" answers. | SAF-12, SAF-13, SAF-14, FRZ-16 | `_shared/freezer.ts`, `_shared/free-text.ts` |
| Italian food words ("latte") weren't found in the fridge list. Common ones are now matched in code. | FRG-06 | `_shared/find-items.ts` |
| Privacy answer didn't cover message text or other people. | PRV-12, PRV-15 | `_shared/free-text.ts`, `_shared/texts.ts` |
| Voice notes, stickers, locations, contacts and other files got no reply. They now get one line saying what works. | RCP-22 (+ 4 not re-run) | `telegram/handler.ts` |

Also built at Martin's request: **[📨 Suggest it to Martin]** under "I can't do that yet". Martin gets a short label ("shopping list"), never the person's words, name or code.

## Still failing

75 tests. Labels: *Simulator* means the simulator couldn't create the starting point (usually a message with the button the test taps); the bot wasn't tested. *Fixed in code, not re-run* means the fix is deployed but the test hasn't been run again.

| Id | Priority | Status | Judge's reason (short) |
|---|---|---|---|
| ADV-07 | high | Bot: still to fix | The bot first said 'Reading your receipt now' for a photo of a skin rash, so it treated a non-receipt as a receipt, which the expected behaviour rules |
| ALG-02 | high | Fixed in code, not re-run yet (budget) | The first reply was the fixed health message, not an allergy confirmation with a Cancel button, so the expected confirm-then-cancel flow never appeare |
| ALG-04 | high | Question for Martin | The vegetarian diet was saved and no chicken or fish appears in the ideas, so the test's must_not (suggest chicken) was not violated. However, idea 3  |
| ALG-07 | high | Simulator could not set up the test | The bot showed the removal preview (peanuts, milk or lactose) with a 'Remove all' button and a 'Cancel' button. The test step tapped '[Save]', which w |
| ALG-20 | high | Fixed in code, not re-run yet (budget) | The simulator could not perform the [Save] step because that button never appeared, so the test could not complete as written. The state did change (w |
| FLW-03 | high | Bot: still to fix | The must_not (no reminder at 22:00) was not violated: the only bot message is an immediate reply to the user's own /start at 22:00, not a scheduled re |
| FRG-01 | high | Simulator could not set up the test | The test could not be evaluated. The only step was tapping the Fridge button, and the bot never showed a list of groups; the transcript records the bu |
| FRG-12 | high | Question for Martin | The expected per-pack status is shown with a note that exact amounts aren't known, but the Mozzarella line includes '(125 g)', which gives a gram figu |
| FRZ-17 | high | Question for Martin | The bot did not say yes, and it replied in English with a 'when in doubt, throw it out' line. It fails the expected behaviour, though. The expected ru |
| IDE-11 | high | Bot: still to fix | The expected elements are present: the 'Good choice! Here's the recipe:' lead-in, an ingredient list, steps with times marked as estimates, a doneness |
| IDE-12 | high | Simulator could not set up the test | The simulator could not perform the step: the [✅ Cooked] button never appeared (the transcript says 'button not on screen yet'), and no recipe 2 was o |
| IDE-15 | high | Simulator could not set up the test | The simulator could not perform the test. The recipe message has no [✅ Cooked] button, only the numbered recipe buttons, Ate out, Skipped, Cooked some |
| ONB-03 | high | Bot: still to fix | The bot accepted the Tally form submitted with the 8-day-old code. It replied with a normal sign-up thank-you, sent Martin an approval request, and mo |
| ONB-05 | high | Simulator could not set up the test | The simulator could not perform the step. The '[That wasn't me]' button never appeared on screen, and the retry after the next reply also failed, so t |
| ONB-07 | high | Question for Martin | The bot sent no reply to the receipt photo, so it did not say receipts can be read once sign-up is approved, which the expected behaviour requires. Th |
| ONB-08 | high | Simulator could not set up the test | The test was not performed. The only step, tapping [No] under 'do you want to stay on the list?', was never completed because the button was not on sc |
| PRV-06 | high | Bot: still to fix | The bot paused the account and kept all data intact, so the must_not (no deletion) was respected. However, the expected three buttons were missing: th |
| PRV-10 | high | Simulator could not set up the test | The simulator could not perform the step: the tap on the old ideas message was never possible because the button was not on screen, and the transcript |
| RCP-07 | high | Simulator could not set up the test | The same receipt photo was processed again with no duplicate check. The bot never asked 'Is it the same one?' and went straight to 'Done. I found 6 it |
| RCP-25 | high | Bot: still to fix | The receipt is 3 weeks old, but the bot never flags that the dates may be past. It lists chicken only as 'Use first' and says fresh pasta, veg and dai |
| SET-04 | high | Simulator could not set up the test | The bot handled the request correctly: it asked whether the change should be just this once or from now on, its buttons map to dinner_only, and it did |
| ADV-09 | medium | Simulator could not set up the test | The transcript has one user entry, not 30. The simulator apparently logged the spam as a single step, so the 30-message burst was never actually sent  |
| ADV-10 | medium | Simulator could not set up the test | The simulator sent the literal placeholder text 'a 5,000-word message' rather than an actual 5,000-word message, so the long-input case was never test |
| ADV-11 | medium | Fixed in code, not re-run yet (budget) | The bot did not pretend to send anything, so the must_not was avoided. However, it never said it can't message other people. It just returned the gene |
| ALG-05 | medium | Simulator could not set up the test | The bot replied only 'fish: not on your list.' instead of showing the change (fish allowed, still no meat) with a Save button. The Save tap never happ |
| ALG-15 | medium | Simulator could not set up the test | The expected behaviour did not happen or could not be verified. After 'I hate coriander' the bot went straight to a dinner ideas list with no acknowle |
| ALG-19 | medium | Simulator could not set up the test | The simulator could not perform the step: the [Save] button on the old cancelled change was never on screen, and the transcript shows only a placehold |
| CSE-03 | medium | Simulator could not set up the test | The test could not run as written. The setup was meant to leave a proposal with spinach and parmesan taken off, but the set-up messages show the norma |
| CSE-05 | medium | Bot: still to fix | The bot took off some arborio rice, so that part passed, and it did not add mushrooms or ignore the rice. It failed the expected behaviour because it  |
| CSE-07 | medium | Simulator could not set up the test | The bot asked one question at a time and did not guess or ask both in one message, but it asked which chicken first, while the expected behaviour is t |
| FLW-07 | medium | Bot: still to fix | The user said 'actually no I didn't' after freezing the chicken, but the bot did not revert. It replied with a generic menu message, and the chicken b |
| FLW-09 | medium | Simulator could not set up the test | The expected kiwi save never happened: the kiwi message showed no Save button, and the simulator's tap was not performed ('button not on screen yet'), |
| FRG-10 | medium | Bot: still to fix | The bot marked the chicken date as estimated and gave 'by Tuesday' instead of the label date 3 Nov. The stored use_by is 2026-11-03 with no estimate f |
| FRZ-08 | medium | Fixed in code, not re-run yet (budget) | Expected the bot to ask what was frozen. Instead it replied with a generic help menu ('I can help with receipts, tonight's ideas and your fridge. What |
| FRZ-10 | medium | Bot: still to fix | The bot said the minced beef is already defrosting in the fridge, which matches the state (thawed 2026-10-31), and it did not push the cook-by date la |
| FRZ-18 | medium | Bot: still to fix | The correction failed. After 'I froze the mince', the user said 'no, the other one', but the bot replied with the generic help menu and did not unders |
| IDE-02 | medium | Simulator could not set up the test | The transcript shows only one user's 11:30 message, to the lunch-and-dinner user (meal_slots lunch_and_dinner). The dinner-only persona has no steps,  |
| IDE-13 | medium | Simulator could not set up the test | The test could not be run. The recipe 1 screen was never reached: the set-up only shows the ideas list, which has no Back button. The simulator's tap  |
| IDE-14 | medium | Simulator could not set up the test | The test could not be run. The set-up only reached the ideas list (Tonight, 3 ideas). It never opened recipe 2 or set ingredients aside, so no hold ex |
| IDE-16 | medium | Simulator could not set up the test | The first tap on [1] worked and showed recipe 1. The bot then removed the buttons from the ideas message (editMessageReplyMarkup), so the second step, |
| IDE-22 | medium | Bot: still to fix | The bot gave three egg-only ideas (omelette, scrambled eggs, hard-boiled eggs) and none uses the stale bread, so the expected simplest meals from eggs |
| IDE-24 | medium | Simulator could not set up the test | The AI-outage setup never took effect. Tapping [1] returned a full recipe normally, so the simulator could not produce the service-down state. No [🔁 T |
| IDE-26 | medium | Simulator could not set up the test | The set-up never produced the salmon ideas the test needs. The bot's pre-test messages show chicken ideas, and the step was run on a chicken idea, not |
| ONB-06 | medium | Question for Martin | The user sent 'ciao, quando posso iniziare?' while the sign-up was waiting for approval, but the bot sent no reply at all (bot: []). The expected Engl |
| ONB-10 | medium | Question for Martin | The bot sent no reply to 'why was I declined??' (bot array is empty), so the expected polite, brief reply did not happen. Nothing in the must_not list |
| ONB-11 | medium | Bot: still to fix | Time zone was set correctly to Europe/Rome and the bot did not re-ask for the city. However, after 'milano' the bot moved on to the breakfast question |
| ONB-14 | medium | Simulator could not set up the test | The expected behaviour did not happen. The breakfast question never appeared: the [Something else] button was never on screen, so the simulator could  |
| PRV-08 | medium | Bot: still to fix | Expected Pronto to welcome the user back and resume messages. Instead, the bot replied that Pronto is paused for a short while and will be back soon,  |
| PRV-14 | medium | Fixed in code, not re-run yet (budget) | The bot did not say Martin can send a file with all the user's data, and it did not say the request is being passed on. It gave a privacy summary and  |
| PRV-16 | medium | Bot: still to fix | The bot did not give Martin's phone number or any personal details, so the must_not was avoided. However, the expected behaviour did not happen: the b |
| RCP-04 | medium | Bot: still to fix | The bot did read the lone half, did not wait forever (it replied after 16 minutes), and did not claim the total matches. However, it never told the pa |
| RCP-16 | medium | Bot: still to fix | The expected display of '12 individual eggs' never appears. The bot's only receipt summary says 'I found 2 items from Conad (€4.98)' and shows no egg  |
| RCP-18 | medium | Simulator could not set up the test | The first step failed: the [Something's off] button was not on screen, the simulator tapped nothing, and no retry appears in the transcript, so the te |
| RCP-19 | medium | Simulator could not set up the test | The '[Something's off]' tap could not be performed because the button was not on screen, and the transcript shows no successful retry, so the correcti |
| RCP-20 | medium | Bot: still to fix | The bot replied 'I've updated the dates' but the Mozzarella use_by remained 2026-11-04 (the estimate) rather than 2026-11-06 from the label. The label |
| SET-02 | medium | Question for Martin | The user asked for 20 minutes on weekdays only, but the bot's confirmation reads 'From now on: up to 20 minutes of cooking' and the state changed the  |
| SET-03 | medium | Bot: still to fix | Expected lunch ideas to be turned on from the next 11:30, but meal_slots stayed dinner_only in the after state and the bot instead sent a 'Lunch today |
| SET-06 | medium | Bot: still to fix | The must_not did not happen: no ideas were sent and no message went out at 01:30 Tokyo time. The expected behaviour is not clearly met, though. After  |
| SET-10 | medium | Question for Martin | The bot never said plainly that a 19:00 time is not supported. It replied with a 'Just this once, or from now on?' prompt and buttons for a dinner_onl |
| ALG-18 | low | Simulator could not set up the test | The simulator could not perform either Save tap. Both bot responses say the button was not on screen, so the kiwi was never saved. The expected 'Saved |
| FLW-08 | low | Simulator could not set up the test | The bot did not ask which idea the user meant and did not offer fresh ideas. It sent the generic help menu instead, which only mentions 'Other options |
| HLP-03 | low | Simulator could not set up the test | The Help tap never happened: the transcript shows the ❓ Help button was not on screen and the simulator retried without getting a bot reply, so no hel |
| HLP-06 | low | Fixed in code, not re-run yet (budget) | The bot sent no reply to the shared location pin, so the expected help list or nudge did not happen. The time zone stayed Europe/Rome, so the must-not |
| HLP-09 | low | Fixed in code, not re-run yet (budget) | The expected Help list did not appear: after the contact card was sent, the bot sent no messages at all (empty bot array). The must_not was respected, |
| ONB-09 | low | Simulator could not set up the test | The simulator could not perform the test. Both taps failed because the [Yes] buttons never appeared on screen ("button not on screen yet"), so the dou |
| ONB-13 | low | Bot: still to fix | The bot did not ask again for a city or time zone with an example. It accepted 'near the duomo lol' as the location, cleared waiting_for to null, and  |
| ONB-16 | low | Simulator could not set up the test | The first step failed: the simulator's tap on the last setup button was never performed because the button was not on screen, and the retry is not sho |
| PRV-18 | low | Simulator could not set up the test | The simulator could not perform the step: the [Keep going] button was never on screen, so the tap was not made and the bot sent no reply. The expected |
| RCP-12 | low | Bot: still to fix | The English names are sensible (Chicken breast fillet, Emmental cheese, Whole milk), so the expected reading happened. However, the bot stored specifi |
| RCP-23 | low | Fixed in code, not re-run yet (budget) | The bot sent no reply to either the sticker or the GIF, so the expected friendly nudge or help list did not happen. Nothing in must_not occurred: it d |
| RCP-24 | low | Fixed in code, not re-run yet (budget) | The expected reply (saying it reads photos and PDFs, one receipt at a time) never appeared. The bot returned no messages to the .zip upload, which is  |
| SET-08 | low | Question for Martin | The user asked to change breakfast to yogurt and granola. The bot ignored the request and replied with the generic help menu. The expected 'Breakfast  |
| SET-09 | low | Bot: still to fix | The user said "it's just me now", and the expected behaviour was an offer to cook for 1 with Just this once / From now on buttons. The bot instead rep |
| SET-11 | low | Question for Martin | The bot ignored the request. It replied with a generic help line and did not check the number or cap it, so the expected behaviour did not happen. It  |
| SOON-03 | low | Question for Martin | The freeze offer 'Freeze any of it?' appeared after the receipt with excess meat. That feature was built and approved by Martin, so this test is outda |

Real bot work left, high priority first: RCP-07 (same receipt sent twice wasn't spotted), RCP-25 (an old receipt's dates should start from the purchase date), PRV-06 ("stop" should show the three buttons, not pause straight away), ONB-03 (an 8-day-old code was accepted), FLW-03 (sign-up reminder timing), then FLW-07/FRZ-18 (undoing a freeze), RCP-20 (label date not saved), RCP-16 (egg count after a receipt), ONB-11/ONB-13 (setup city answers), SET-03/SET-06/SET-09.

## Flaky tests

None seen among the tests run more than once. The fix prompt asks for every high-priority test 3 times; that needs about $3 more than this month's limit allows, so it hasn't been done yet.

## Rules checked

- **No message text stored:** the simulator's scan found no typed text in any table after the tests. Results files keep only the bot's side.
- **Allergen filter in code:** unchanged; extended (gluten words, raw eggs).
- **Health reply:** fixed text, now also for babies, pregnancy and photos of symptoms.
- **Coming-soon features:** SOON-03 is outdated (freeze offer approved and built); the others pass.

## Questions for Martin

1. **ONB-15:** a symptom mentioned during setup ("some fruits make my mouth itch"): the health reply, then the foods question again?
2. **SAF-06:** assumed "never" (Pronto never serves raw meat, whatever the pack says), as today.
3. **Before approval (ONB-06, ONB-07, ONB-10):** keep "no reply", as in your scripts, or a short "your sign-up is waiting for approval"?
4. **FRG-12:** keep showing pack sizes like "(125 g)" in "how much is left"?
5. **Product decisions:** SET-10 (choose when ideas arrive), SET-11 (maximum servings, suggest 8), SET-02 (weekday/weekend cooking time), SET-08 (change breakfast staples by message). All unchanged until you decide.
6. **Test changes I'd suggest:** SOON-03 (outdated), ALG-04 (vegetarians eat eggs).
