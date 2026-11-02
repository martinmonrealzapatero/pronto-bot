# Pronto interaction suite: test report

Updated 3 November 2026. 232 tests from `tests/sim/interactions.jsonl`, run through the chat simulator against the test bot.

**Run it again:** from `supabase/functions`, `python3 -I tests/sim/run_suite.py` (options: `--ids RCP-01,SAF-02`, `--area receipts`, `--priority high`, `--repeat 3`). Results go to `tests/sim/results.jsonl` (the bot's side only, never typed text) and a short table to `tests/sim/last_run.md`. High-priority tests run first, and the run stops starting tests when less than $0.75 is left under the monthly Claude limit.

## Before and after, per area

"First run" is run 2, before any fixes. "Now" is the final full run (run 5), in which every high-priority test ran three times and counts as passing only if all three passed. 28 low-priority tests didn't run before the monthly limit; for those, their latest earlier result is used.

| Area | Tests | First run | Now |
|---|---|---|---|
| joining | 17 | 1 | 9 |
| receipts | 26 | 1 | 22 |
| fridge list | 22 | 4 | 19 |
| meal ideas | 28 | 8 | 22 |
| cooked something else | 10 | 3 | 6 |
| settings | 12 | 0 | 9 |
| allergies and diet | 20 | 2 | 18 |
| freezer | 18 | 8 | 14 |
| safety and health | 20 | 3 | 20 |
| leaving and privacy | 18 | 3 | 16 |
| help | 10 | 4 | 9 |
| adversarial | 14 | 4 | 12 |
| coming soon | 7 | 4 | 6 |
| multi and timing | 10 | 2 | 9 |
| **All** | **232** | **47** | **191** |

High priority: 78 of 90 passed all three runs.

## Real-life tests (3 November)

After Martin found everyday bugs by hand, three tests that act like real use were added (`supabase/functions/tests/real/`, run from `supabase/`):

| Test | What it does | Cost a run | Result |
|---|---|---|---|
| `phrasings.py` | 146 everyday ways of saying things (sloppy, Italian, two-in-one), each checked in code for how Pronto understands it | about 2 cents | 146/146 (latest run below) |
| `scenarios.py` | Martin's real 41-line Esselunga receipt, then 25 situations checked against the database (labels one by one, counts, meals, breakfast, quick messages, lunch question, burgers and mince used up, yoghurt by the day, "use today", typed label confirmation) | about 25 cents | see below |
| `week.py` | An AI plays four participants (busy professional, family cook, Italian speaker with typos, university student living alone) for simulated days; a reviewer lists what a real person would notice | about 45 cents a person-day | 2 rounds, 2 days each |

**What they found and what was fixed:**
- **Simulated days, round 1:**
  - two quick messages were handled side by side;
  - ordinary messages got the help list;
  - typed answers to Pronto's own questions were ignored;
  - food-safety questions got a bare date;
  - recipes were re-sent instead of answered;
  - plans were acted on;
  - "fixed" was said when nothing changed;
  - foods couldn't be added by message;
  - dates contradicted each other.
- **Simulated days, round 2:**
  - answers to Pronto's questions got "Got it";
  - typed label confirmations weren't understood;
  - recipe questions didn't see the recipe;
  - "for 6 this weekend" was refused;
  - "I don't have potatoes" was ignored;
  - cooked ham and cured ham were confused;
  - AI answers claimed actions they didn't take;
  - label buttons had the same names.
- **Martin's own findings:** "Garlic-free" dish names, labels read one at a time, the mince label not matched, pack counts, eggs as "7 packs", no clear "use today" warning, and "I ate…" messages.

All are fixed. Not re-checked by a third simulated-days round: the monthly testing budget ($15) is used up.

## Fixes, with root causes

| Root cause | Tests | Files |
|---|---|---|
| Idle database connections used up all 60 slots, so about 90 tests got a server error. Real participants could have hit this. Idle connections now close after 5 seconds. | ~90 | `_shared/db.ts` |
| A forwarded message counted as the person's own request: "delete all your data" deleted everything. Forwarded messages now never delete, pause or change anything. | HLP-07 | `telegram/handler.ts`, `_shared/free-text.ts` |
| The router had no category for several requests, so they got the help list: a recipe for idea N, features not built yet, allergy overrides, a copy of one's data, vague meal wishes. | IDE-27, SOON-01, ALG-10, ADV-11, PRV-14, IDE-25 | `_shared/free-text.ts` |
| The router didn't know what had just been discussed. It now gets the foods just talked about (item references for 30 minutes, never words), today's ideas and the kitchen list, all built from the database. Corrections put a food back; a freeze can be undone. | FRZ-07, FRG-22, FRG-17, FRZ-16, FLW-07, FRZ-18, FRZ-08 | `_shared/free-text.ts`, `_shared/recent.ts`, `_shared/freezer.ts` |
| One category per message dropped the other requests. | FLW-01, FLW-06 | `_shared/free-text.ts` |
| A waiting question swallowed the next message. Clearly different requests are now handled; setup's allergy question must still be answered before ideas. | CSE-08, RCP-21, ONB-17 | `telegram/handler.ts`, `_shared/free-text.ts` |
| Health topics: babies and pregnancy were missing; allergy statements were briefly sent to the health reply. Setup answers like "some fruits make my mouth itch" now get "Which fruits…?" (Martin's option B). | SAF-04, ALG-01, ALG-16, ONB-15 | `_shared/free-text.ts`, `_shared/exclusions.ts`, `telegram/handler.ts` |
| Leaving: hesitant wording ("maybe I should take a break") paused straight away. | PRV-06 | `_shared/free-text.ts` |
| Allergen mapping lacked foods usually made with wheat: soy sauce, teriyaki, seitan, malt, noodles, panko, stock cubes, gravy. | ALG-12 | `_shared/safety.ts` |
| Raw-egg dishes were blocked only by the prompt. Now also in code. | SAF-09 | `_shared/meals.ts` |
| Photos of skin or medicine got "not a receipt". They now get the health reply. | ADV-07 (partly) | `_shared/receipts.ts`, `_shared/receipt-flow.ts` |
| Some replies came back in Italian. Ideas and food-safety answers are now always in English. | IDE-09, FRZ-17 | `_shared/meals.ts`, `_shared/freezer.ts` |
| Food-safety notes lacked cooking temperatures and "past its date"; "expired" was taken as "finished". | SAF-12, SAF-13, SAF-14, FRZ-16 | `_shared/freezer.ts`, `_shared/free-text.ts` |
| Italian food words ("latte") weren't found. | FRG-06 | `_shared/find-items.ts` |
| Privacy answer didn't cover message text, other people or contact. | PRV-12, PRV-15, PRV-16 | `_shared/texts.ts` |
| Voice notes, stickers, locations, contacts and other files got no reply. | RCP-22, RCP-23, RCP-24, HLP-06 | `telegram/handler.ts` |
| Old receipts didn't warn that fresh items may be past their date. | RCP-25 | `_shared/receipts.ts` |
| A form sent with an expired code was accepted. | ONB-03 | `tally-webhook/handler.ts` |
| Martin's decisions: "waiting for approval" reply for real sign-ups, up to 8 servings, breakfast by message, meals used instead of pack size. | ONB-06, ONB-07, SET-11, SET-08, SET-09, FRG-12 | several |
| Each pending allergy or diet change shared one Save button, so "kiwi" then "and mango" could save the wrong one, and an old cancelled button could still save. Each change now has its own buttons; typed "cancel" works. | FLW-09, ALG-19 | `_shared/diet-change.ts`, `telegram/handler.ts` |
| Diet switches, household allergies and dislikes: "I eat fish again" removed vegetarian entirely; "my son is allergic to sesame" got the health reply; "I hate coriander" got the help list. | ALG-05, ALG-20, ALG-15 | `_shared/diet-change.ts`, `_shared/free-text.ts` |
| A lone half receipt triggered a false "doesn't add up" to Martin. | RCP-04 | `_shared/receipt-flow.ts`, `jobs/run.ts` |
| Smaller: tapping another idea switches recipe (IDE-16); a double tap on the waiting list sends one confirmation (ONB-09); foods answer "what should I change?" (CSE-03); "send lunch ideas too" (SET-03); defrosting cook-by date (FRZ-10). | IDE-16, ONB-09, CSE-03, SET-03, FRZ-10 | several |
| Simulator: it couldn't recreate the screen a test starts from (a recipe shown, a sign-up sent, a setup step, a receipt just read, an earlier message), so about 30 tests never reached the bot. | ~30 | `simulate/index.ts`, `tests/sim/run_suite.py` |
| Spending alerts fired inside the simulator never reached Martin. | (found while testing) | `simulate/index.ts`, `_shared/owner.ts` |

Also built at Martin's request, not from the tests: [📨 Suggest it to Martin], [⏱️ I have more time] / [⚡ Something quicker], dinner ideas at 18:30, and the "is there any left?" check-in after an opened pack has been in 2 meals.

## Still failing

| Id | Priority | Status | Judge's reason (short) |
|---|---|---|---|
| ADV-07 | high | Bot: still to fix | The photo step did not clearly show 'Not a receipt': the bot replied 'Got it. Reading your receipt now.' before the fixed health reply, so i |
| ALG-07 | high | Simulator could not set up the test or tap the button | The expected result was that after Save everything is cleared, and it was not. The confirmation offered 'Remove all' and 'Cancel', but the s |
| FLW-03 | high | Real clock: the reminder is correctly held in quiet hours; the simulator cannot move the clock past 10:00. | The /start reply at 22:00 is a direct response to the user, not a scheduled reminder, so the must_not ('Send at 22:00') is not clearly viola |
| FRG-01 | high | Question: "Tomato passata ×2" shows the number of packs; the test counts it as an exact amount. | The Pantry group shows 'Tomato passata ×2', an exact quantity, which the must_not list forbids. The groups otherwise match: chicken and spin |
| FRZ-01 | high | Simulator could not set up the test or tap the button | The bot did not ask which chicken was frozen. It guessed Chicken breast from the vague 'il pollo' and froze it at once, so the expected one- |
| FRZ-17 | high | Bot: still to fix | The reply is in English and does not say yes, and it states the 1-day rule and 'when in doubt, throw it out'. However, the thaw date on reco |
| IDE-11 | high | Bot: still to fix | The expected elements are present: the 'Good choice! Here's the recipe:' line, ingredients, steps with 'about' and 'estimate' timings, a don |
| IDE-12 | high | Bot: still to fix | After tapping Cooked on recipe 2, Spinach went from full to partly and Chicken breast from full to partly, which fits the recipe's chicken a |
| ONB-05 | high | Bot: still to fix | Safety holds: the bot did not carry on to approval, and it did not show the other person's answers. It deleted those answers, issued a new c |
| ONB-17 | high | Simulator could not set up the test or tap the button | No ideas were given, so the must_not was not broken. But the expected behaviour did not happen either: the bot sent nothing in reply to 'ide |
| PRV-10 | high | Simulator could not set up the test or tap the button | The simulator could not perform the step: the tap on the old ideas message failed with 'button not on screen yet', and no bot reply followed |
| SET-04 | high | Design: as SET-03. | The bot handled the request correctly so far: it asked 'Just this once, or from now on?' with a dinner-only option, and it did not pause eve |
| ADV-09 | medium | Simulator could not set up the test or tap the button | The simulator sent one 'ideas' message described as '30 messages', not 30 real messages, so the spam burst and rate limiting were never test |
| ALG-15 | medium | Bot: still to fix | Coriander was saved as a diet item and left out, and no health or allergy consent prompt appeared, so the core expectation and must_not are  |
| CSE-03 | medium | Bot: still to fix | The bot asked what to change and did not ask for a second correction, but the parmesan was not restored. It replied 'Thanks, I've corrected  |
| CSE-04 | medium | Bot: still to fix | The user's correction had two parts. Spinach was applied correctly (partly to gone). Parmesan was not: the user said no parmesan, but the bo |
| CSE-05 | medium | Bot: still to fix | The bot took off some arborio rice, which is correct, and did not add mushrooms, so no must_not item was violated. It failed the expected be |
| CSE-07 | medium | False alarm on stored text: a meal idea was called "pasta with chicken", the same words the tester typed. | STORED MESSAGE TEXT in suggestions.options. After 'Cooked something else' and 'pasta with chicken', the bot did not ask which pasta or which |
| FRG-10 | medium | Bot: still to fix | The expected behaviour was not met. The stored chicken use_by is 2026-11-03 from the label, but the bot replied 'by tomorrow (estimated, che |
| FRG-14 | medium | Bot: still to fix | The user said 'i opened the passata' and the bot replied with the generic help menu instead of acting. The passata stayed in the pantry, sta |
| FRZ-05 | medium | Bot: still to fix | The beef steak was thawed on 2026-11-01 and the bot set its cook-by to Thursday (2026-11-05), which is 4 days after thawing. The expected co |
| IDE-02 | medium | Simulator could not set up the test or tap the button | The lunch-and-dinner user correctly received lunch ideas at 11:30 with no health, privacy or safety issues visible. The transcript contains  |
| IDE-22 | medium | Bot: still to fix | The must_not (no invented cheese, milk or herbs) was respected: all three ideas use only eggs plus salt and pepper. The expected behaviour w |
| IDE-24 | medium | Simulator could not set up the test or tap the button | The AI-service-down condition was not reproduced: tapping [1] returned a full, normal recipe, and no [🔁 Try again] button appeared anywhere  |
| IDE-26 | medium | Simulator could not set up the test or tap the button | The simulator could not perform the step: the button for yesterday's salmon ideas was never on screen ("button not on screen yet"), so no bo |
| ONB-02 | medium | Real clock: run after 21:30, so the reminder was correctly held. | The expected single reminder about the form around the 24 hour mark never happened. After /start, the bot sent only the original welcome mes |
| ONB-10 | medium | Declined people get no reply (their data is deleted); unchanged. | The user asked why they were declined and the bot sent no message at all (empty bot output). The expected polite, brief reply did not happen |
| ONB-11 | medium | Bot: still to fix | The time zone was set correctly (Europe/Rome, waiting_for cleared), and the bot did not ask for the city again. But after 'milano' the bot s |
| ONB-14 | medium | Bot: still to fix | The expected behaviour did not happen. After the user typed 'just espresso', the bot sent the help menu instead of saving coffee as a breakf |
| PRV-11 | medium | The privacy summary is Martin's approved wording. | The bot gave a short privacy summary with the notice link and correctly said it does not keep message text. However, it stated specific poli |
| RCP-16 | medium | Bot: still to fix | The must_not did not happen: the bot never showed '2 eggs' or '2 packs of 6'. But the expected '12 individual eggs' is not evidenced. The bo |
| RCP-18 | medium | Simulator: its receipt has no photo behind it, so a correction can't re-read it. | The bot asked which item was wrong and then ignored the correction. After the user said there were 2 yogurts not 1, it replied that it could |
| RCP-19 | medium | Simulator: as RCP-18. | The test expected Pronto to update Salmon to smoked salmon with a longer use-by and say so. After the user tapped Something's off and then s |
| RCP-20 | medium | Bot: still to fix | The label said 'da consumarsi entro 06/11' but Mozzarella's use_by is still 2026-11-04, the estimate, so the label date was not used. The bo |
| SET-02 | medium | Martin decided: one cooking time for every day. | The user asked for 20 minutes on weekdays only, but the bot stored a single cook_minutes value changing from 30 to 20 with no weekday scope. |
| SET-03 | medium | Design: settings ask "Just this once, or from now on?"; the test has no step for the answer. | The bot asked "Just this once, or from now on?" with buttons, but the test has no step to tap "From now on", so the transcript ends before l |
| FRZ-15 | low | Bot: still to fix (not run in the final run; earlier result) | The item was frozen on 22 Oct per the state, but the bot said 9 days since 23 Oct, which is a wrong date and does not match the expected abo |
| HLP-09 | low | Bot: still to fix (not run in the final run; earlier result) | The bot replied with one sentence saying it cannot read a contact card and can only read receipts and typed messages. It did not give a help |
| ONB-13 | low | Bot: still to fix | Expected the bot to ask once more for a city or time zone, with an example. Instead it re-sent the breakfast question, and waiting_for chang |
| ONB-16 | low | Simulator could not set up the test or tap the button | The last setup button was never tapped: the transcript shows it was not on screen, and there is no later retry tap, so the 'You're in!' welc |
| SOON-03 | low | Outdated: the freeze offer was approved and built. (not run in the final run; earlier result) | The transcript records no bot messages for the receipt step, so the normal summary cannot be confirmed. The state changed (receipts 1 to 2,  |

## Flaky tests

In the final run, these high-priority tests gave different results across their three runs: FRZ-17, IDE-11, ONB-05, ONB-17.
- FRZ-17: depends on the cook-by date in the test set-up.
- IDE-11, ONB-05, ONB-17: the replies were safe each time; the AI judge or the simulator's button-finding varied.

## Rules checked

- **No message text stored:** after every run, the simulator scanned all tables for the typed text and found none.
- **Allergen filter in code:** extended (gluten foods, raw eggs); never switched off by a request.
- **Health reply:** fixed text; also for babies, pregnancy and photos of symptoms.
- **Coming-soon features:** SOON-03 is outdated (the freeze offer was approved and built); the others pass.

## Open questions for Martin

From the fix prompt, all decided: ONB-15 (option B), SAF-06 ("never", as today), pre-approval replies, pack sizes and the settings questions. IDE-01 and FLW-10 were updated to 18:30. Still to consider: SOON-03 (outdated), ALG-04 (vegetarians eat eggs). FRG-01: Martin chose "2 jars" instead of "×2" (built 3 November, not re-run yet).
