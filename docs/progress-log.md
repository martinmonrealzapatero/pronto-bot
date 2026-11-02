# Pronto progress log

Newest entry on top. Plain language, no secrets.

## 3 November 2026 – "Cook for 3", breakfast ideas and away mode (deployed)

- **"I need to cook for 3 people today, what do I have in large enough quantity?"** got the fridge list. Now:
  - asking what you have *in order to cook* (for some people or a meal) gets meal ideas for that many people, e.g. "Tonight (3 servings)". "Cooking for 4 tonight" is treated as tonight only and doesn't change your usual number;
  - ideas now take into account roughly how many portions are left, so a meal for 3 isn't built on half a pack of mince;
  - "Do I have enough chicken for 4?" answers "probably enough for 4" or "probably only enough for about 2" (a rough estimate, never shown as grams);
  - "the sausage is cooked, now the pasta" is no longer taken as a cooking question.
- **"What should I have for breakfast tomorrow?"** now gets breakfast ideas headed "Breakfast tomorrow" (quick, no raw meat or fish), instead of changing the breakfast setting and suggesting dinner.
- **Away mode:** "I'm away until Sunday" pauses meal ideas, warnings and the lunch check until then ("When will you be back?" if no date). "I'm back" turns them on again. The fridge estimates keep running.
- **Checked:** 51 unit tests; 161/161 phrasings; new chat tests "cook_for_three" and "breakfast_ideas" pass.
- **How to check:** in the test bot, send "I need to cook for 3 people today, what do I have?" — you should get ideas with "(3 servings)". Then "do I have enough minced beef for 4?".
- **Wording to approve:** "probably enough for N" / "probably only enough for about N"; the "Breakfast tomorrow" header; the away messages.

## 3 November 2026 – Eggs showed 20 instead of 16 (deployed)

- **Why:** Martin had told Pronto how many packs of eggs he has. The pack-count change (built today) kept one row and set it to that number, so a 10-egg box became "2 × 10 = 20" and the 6-egg box left the list.
- **Now:** packs of different sizes are never merged.
  - The same number as the packs Pronto knows about leaves them as they are.
  - More adds packs.
  - Fewer gets "Which egg is finished?" with a button per pack.
  - "16 eggs" when the boxes already hold 16 changes nothing.
- Martin's eggs were put back: the 10-box and the 6-box, 16 eggs.
- New scenario (a 10-pack and a 6-pack, then "2 packs", then "16 eggs": still 16 individual eggs) passes.

## 3 November 2026 – Fridge page with tabs (deployed)

Martin: a page in the chat, organised by expiry date.
- 🧊 Fridge (or typing "fridge") opens one message with tabs: [📅 By date] [🧊 Fridge] [❄️ Freezer] [🥫 Pantry] and [✏️ Update]. Tapping a tab changes the same message, so the chat doesn't fill up.
- **By date** is the default: fridge food, soonest first, grouped as "⚠️ Past its date", "⏰ Today", "Tomorrow", then weekdays and dates. Dates from a label are marked "(label)"; a note says the others are estimates. Long days fold; today and tomorrow always stay open.
- No AI and no new data, so nothing changes in the privacy notice.
- **From the last regression:**
  - 146/146 phrasings; 23 scenarios, all passing once two tests that looked up "Beef burgers" by exact name (the reader wrote "Beef burger") were fixed.
  - "The yoghurt is finished" was misunderstood 1 time in 5. A safety net in code now treats "finished / gone / ran out" plus a food on the list as that food finished, asking "Which yoghurt?" when there are several.
- **Design (Martin: make it visually appealing):**
  - a food emoji on every line (🥩 🍗 🦐 🥟 🍝 🧀 🥚 🍎…);
  - urgency in colour (⚫ past its date, 🔴 today, 🟠 tomorrow, 🟡 this week, 🟢 later);
  - a header with the item count and a thin divider;
  - 🏷️ for dates from a label;
  - a footer with what's in the freezer and pantry.
- **Grouped by kind of food** (Martin: less overwhelming). The Fridge, Freezer and Pantry tabs show 🥩 Meat & fish, 🥓 Cold cuts, 🥟 Fresh pasta, 🧀 Dairy & eggs, 🥬 Fruit & veg, 🍱 Ready meals & sauces, 🍞 Bread & carbs, 🥫 Tins & jars, 🧃 Drinks, with the soonest date first in each. By date stays grouped by day.
- Wording approved by Martin.

## 3 November 2026 – "Use today" warning; egg counts (deployed)

- **Use today (Martin: "I didn't receive a clear warning that my burgers and prawns expire today"):**
  - At 10:30 local time, only on days something in the fridge goes off that day: "⏰ Use today: beef burgers, prawn tails. Tomorrow: chicken slices. Can't cook them today? Freeze them now." with [❄️ Freeze the …] buttons for meat and fish and [Not now].
  - Once a day at most. Breakfast staples and the freezer are left out.
  - The evening ideas now start with the same "Use today / Tomorrow" line.
  - Scenario: shown once with freeze buttons, not repeated.
- **Eggs:** one pack of 10 and one of 6 were shown as "7 packs".
  - **Why:** "10 UOVA" (the number first) wasn't read as 10 eggs, and the list then added 6 eggs to 1 pack.
  - **Now:** both formats are read, the count also comes from the name ("Organic eggs (10)"), and pieces and packs are never mixed. Martin's list shows "16 individual eggs" (his saved 10-pack was corrected).
- 50 unit tests pass. Regression: 141/142 phrasings (the one miss, "we have 2 mozzarellas not 1", fixes the list either way and is now accepted both ways). Scenarios: 18/21 when run all at once; the three misses pass on their own (one test set-up step and timing when many run in parallel).
- Wording approved by Martin (the "Use today" message).

## 3 November 2026 – Better fridge tracking, from Martin's research note (deployed)

Martin's note ("Pronto: tracking what's left in the fridge") proposed portion arithmetic, a usage rate, confidence per estimate, asking only when it matters, and a bulk check. Built, with changes to keep friction and wrong guesses low:
- **Recipe amounts against pack size:**
  - Each pack keeps an internal "share left" (people still only see unopened, opened, running low or gone).
  - Recipes are saved with their amounts. After Cooked, "Minced beef · 250 g" against a 500 g pack leaves half. A meal needing more than is left marks it gone.
  - Typed meals use Italian standard portions (LARN) per person.
  - Pack sizes come from the receipt (multipacks like 4X125G now read as 500 g), or a default for the kind of food. Burgers, sausages, fillets and steaks count by the piece.
- **Breakfast staples go down by the day:**
  - The rate comes from the setup answer, then from how long the last pack really lasted (measured at each rebuy).
  - Changed from the note: time alone never marks a staple gone, only running low, unless twice the expected time has passed. The research puts time-based guesses at about ±4 days. Staples are never asked about.
- **Confidence per pack:** a receipt or an answer makes Pronto near certain. A tapped Cooked is fairly sure, a typed meal less, the 12-hour auto-assume half, and each day of breakfast rate a little less.
- **Ask only when it matters:**
  - One line, "Still got the mince?" [Some left] [Running low] [All gone], is added to a message Pronto already sends (the evening ideas, or right after Cooked). It comes only when Pronto is unsure about something these ideas use or that goes off within 2 days.
  - At most once a day and 3 times a week, never the same food twice in 2 days. No answer changes nothing.
  - This replaces the fixed "after 2 meals" question.
- **Rebuys:** a nearly finished old pack leaves the list when the same food is bought again.
- **Correcting by hand:** one [✏️ Update] button under the fridge list shows the 8 foods Pronto is least sure about. Changed from the note: not a button on every item (a 40-item list would be a wall of buttons).
- **Accuracy:** every answer is logged as categories only (what Pronto guessed, what the person said), so its accuracy can be measured. The target is at least 80% matching.
- **Not built:** the weekly fridge check and the fridge photo (the note itself advises against both).
- **Privacy notice:** new line "Estimates of what is left". Martin to add it to the public Google Doc copy too.
- **Tests:** 49 unit tests pass. New scenarios, all passing: two burgers from a 2-pack in one meal → gone; mince 250 g then 300 g → some left, then gone; a yoghurt 4-pack at 5 mornings a week → running low, never gone by time, never asked about.
- **New wording to approve:** "Still got the …?", its three buttons, "✏️ Update", "Which one has changed? These are the ones I'm least sure about.", "Your list looks up to date."

## 3 November 2026 – "Report a problem" (deployed)

Martin's idea: participants can tell him when Pronto did something they didn't ask for, or didn't answer properly.
- **Two ways in:** a fourth bottom button, "⚠️ Report a problem"; or saying "that's wrong" or "not what I asked", which gets "Sorry about that. Want to tell Martin so he can fix it?" [⚠️ Report it].
- **The flow:** Pronto asks "What went wrong? A few words is fine. If you like, swipe left on the message that went wrong first (Telegram's Reply), so Martin sees it too." Martin then gets the quoted message, Pronto's last reply, what went wrong, and how Pronto read their message. "cancel" sends nothing.
- **Privacy (option A, chosen by Martin):** nothing the person writes is kept. Their quoted message comes with the report because they chose to quote it, and the report goes straight to Martin's Telegram. Pronto keeps only its own last replies (up to 3, encrypted) for 24 hours, in a new table `pronto_replies` deleted with the person and by the background job after 24 hours. The privacy notice has a new line under "Problem reports" (updated 3 November). **Martin: update the public Google Doc copy.**
- Simulated end to end: Martin's message had all four parts; "cancel" sent nothing.
- Help texts mention the new button. Existing participants get it the next time the help message is shown.
- 46 tests pass.

## 3 November 2026 – Tests that act like real people; fixes from them (deployed)

Martin asked for testing that finds everyday bugs before he does. Three new tests (in `supabase/functions/tests/real/`, run from `supabase/`):
1. **Phrasings** (`phrasings.py`): 142 everyday ways of saying things (sloppy, Italian, two-in-one), checked in code. About 2 cents a run. **142/142.**
2. **Real receipt** (`scenarios.py`): Martin's 41-line Esselunga receipt, then 18 everyday situations checked against the database: labels one by one, counts, meals, breakfast, quick messages, Italian, lunch question. **18/18** (after fixes).
3. **Simulated days** (`week.py`): an AI plays four participants (a busy professional, a family cook, an Italian speaker with typos, a university student living alone), the clock is moved forward, and a reviewer lists what a real person would notice. Ran 2 days each (the budget allowed no more).

**Fixed from what they found:**
- Two quick messages were handled side by side. Now one at a time per person, and "and the clementines too" repeats the last action.
- Ordinary messages ("will cook it around 8", "ok grazie, ti mando la foto stasera") got the whole help list. Now "👍 Got it.", and anything not understood gets one short line instead of the help list.
- A typed answer to Pronto's own question ("the trofie is dry") was ignored. Now it counts: "👍 Got it: Trofie · dry packet."
- Food-safety questions ("how long does fresh pasta keep once opened?", "is the chicken still OK tonight?") got a bare date. They now get a real answer, about the food just discussed instead of "which food do you mean?".
- Questions while cooking re-sent the whole recipe. Now a short answer.
- "Will cook it at 8" re-sent the recipe. Now not.
- "I'll freeze it if I don't cook it all" froze it. Now only things actually done.
- "Thanks, I've fixed it" when nothing changed. Now: "I read the receipt again and the list stays the same…"
- "Also got the fresh pasta" was ignored. Foods can now be added by message.
- Dates could contradict each other; doneness advice was made consistent ("cut into the thickest part: no pink, juices clear").
- "Garlic-free" dish names. Martin's own finding.
- **New:** the 15:00 lunch question for people on dinner ideas only (Martin's idea).
- **Not yet re-checked** with the scenario and simulated-day tests: the budget is at $11.78 of $12. The phrasing test covers the routing fixes.
- Wording approved by Martin, 3 November (also the lunch question). Martin confirmed all pilot participants will use English, so replies stay in English.

## 3 November 2026 – "I ate…" messages (deployed)

From Martin's chat: "I've eaten pasta and chicken wings last night" marked the wings as finished and skipped the pasta without asking which one; "And I've had breakfast as well today" got the generic reply.
- **Why:** Pronto only understood "this food is finished", not "I had this meal".
- **Now:** a meal they mention goes to the same flow as [Cooked something else]. Pronto asks which pack when there are several ("Which pasta did you use?"), takes off some or all, and offers [Sounds right] [Not quite].
- **"Breakfast"** names no food, so Pronto uses their usual breakfast from setup (for example yoghurt and bread) and asks which yoghurt if there are several.
- Two quick messages in a row are each handled on their own. Nothing is lost, and with this change both are understood.
- Simulated with Martin's kind of list: both work.

## 3 November 2026 – Dates estimated from a similar label (deployed)

Martin's idea: one label can give a cautious estimate for similar foods on the same receipt.
- **Rules:**
  - Only foods from the same receipt: fresh pasta from fresh pasta, and meat only from the same animal (beef from beef, chicken from chicken). Fish and seafood are never estimated.
  - The estimate is the earliest label date in that group, a day earlier for meat.
  - A food's own label always replaces the estimate.
  - Martin confirmed the mince label and the artichoke pasta label both work on his real photos.
- **Simulated:**
  - The mince label (Friday) → "📅 Beef burgers · use by Thursday (estimated from the minced beef label)". Chicken and prawns were left alone.
  - The artichoke ravioli label (14 Nov) → trofie and cappelletti 14 Nov, estimated.
  - The reply ends: "Estimates are kept on the early side, to be safe. Send their own labels if you'd like exact dates." Asked later, it says "(estimated from a similar label, check the pack)".
- **Database:** a new allowed date source, "similar_label" (migration 20261103120000).
- 45 tests pass.
- Wording approved by Martin, 3 November. Fresh pasta keeps the label date with no day taken off (Martin agreed).

## 3 November 2026 – Label for the mince not matched (deployed)

Martin's mince label ("polpa trita scelta, scottona, bovino adulto") got "I couldn't match its date to anything on your list", although "Minced beef" was on it.
- **Why:** Pronto compared the label with only 25 of the 41 foods from his receipt, and the mince wasn't among them. It also gave only the English names, never the receipt line ("NAT.POLPA TRITA").
- **Now:** every fresh food is compared, meat and fresh pasta first, each with its receipt line, and the reader is told that "polpa trita" or "macinato" is minced meat.
- Simulated with 33 foods, including both minced beef and beef burgers: the label updated the minced beef only.

## 3 November 2026 – Label photos, photo types, pack counts, far-off dates (deployed)

Martin tested a real receipt:
- **Label photos.** After the first label photo (chicken), Pronto stopped waiting, so the mince and fresh pasta labels were read as receipts ("That doesn't look like a receipt").
  - Now Pronto keeps waiting until every food it asked about has a date from its label, and each reply names the food and date: "📅 Chicken breast · use by Thursday (from the label). Still to check: minced beef, fresh tortellini. Send those labels too, or tap Skip."
  - The request now says "photos of the labels… (one photo or several)".
- **Every photo is sorted first:** a receipt, a food label with a date, a symptom or medicine, or something else. A label sent at any time, without being asked, updates that food's date. Simulated with three separate label photos and one later label: all four matched the right food.
- **Pack counts.** After the fridge list showed "Parma ham · 2 packs", "I have 4 packs of Parma ham" got the help list. Now it gets "Got it: Parma ham · 4 packs." and the list shows 4 (also for jars, tins and bottles).
- **Far-off dates.** "Use by Wednesday" was used for any date, even next week's. Now dates within 6 days show the weekday, and later ones the date ("11 Nov"). One older test expected the weekday and was updated.
- 44 tests pass.
- **New wording to approve:** the label request, the label replies, "Got it: Parma ham · 4 packs.", and "I can see a food label, but I couldn't match its date to anything on your list. Send a receipt first, then the label."

## 3 November 2026 – The remaining small issues (deployed)

Fixed, and checked in the simulator without running the whole suite (the $10 limit is nearly reached):
- **Safety:** a recipe once said egg yolks could be "cooked to your liking". Recipes and ideas with wording like that ("runny", "soft-boiled", "medium-rare", "slightly pink") are now rejected in code and written again.
- "I opened the passata" → "Got it: the tomato passata is open, so I've moved it to the fridge. Use it by Wednesday."
- **Label photos:** a date printed without a year ("06/11") is now read. If no date can be read, Pronto says so ("I couldn't read a date on that photo, so I've kept the estimated dates. Check the pack before eating.") instead of "I've updated the dates".
- **Setup:** typing at the breakfast question ("just espresso") counts as the answer, instead of getting the help list.
- **"That wasn't me":** "Thanks for telling me. I've cancelled that sign-up and let Martin know. If you'd like to join yourself, use the new link below."
- **Corrections after cooking:** say what changed: "Thanks, I've corrected your fridge. I've put back the parmesan. Now I've taken off the spinach."
- **Voice notes, stickers and similar:** the reply ends "Tap ❓ Help to see what I can do."
- **Left as they are, with reasons in the test report:**
  - the test's own set-up or a judge that wasn't consistent: FRZ-17, IDE-12, ALG-15, FRZ-15, ONB-11;
  - "near the duomo" is a fair answer for Milan, which is on Rome time: ONB-13;
  - a steak taken out overnight gets 3 days from the next morning: FRZ-05;
  - small wording preferences: RCP-16, CSE-05, IDE-22;
  - ADV-07: Martin chose to change the first reply to any photo to "Got it. Reading it now.", which fits a photo that isn't a receipt. Done.
- 43 tests pass.
- **New wording to approve:** the lines in quotes above (the photo reply is approved).

## 3 November 2026 – Five new features checked in the simulator

All five worked as intended: "Tomato passata · 2 jars" in the fridge list; "I have more time" gave 30–45 minute dishes instead of 15–25; "kiwi" then "and mango" kept two separate Save buttons, and the kiwi one saved kiwi only; after Cooked, "You've used the eggs in 2 meals now. Is there any left?" [Some left] [Running low] [All gone]; "make me a shopping list" → [📨 Suggest it to Martin] → Martin got "💡 Someone asked for something Pronto can't do yet: shopping list." Cost: a few cents.

## 3 November 2026 – "2 jars" instead of "×2" (deployed)

Martin: the fridge list should say how many were bought in plain words. "Tomato passata ×2" is now "Tomato passata · 2 jars"; tins ("3 tins" of chickpeas or tuna), bottles ("2 bottles" of oil, milk or wine), and "2 packs" for anything else. Eggs keep "12 individual eggs". 42 tests pass.

## 3 November 2026 – Test suite: final run, 191 of 232 (deployed)

- **Simulator:** it can now recreate the screen a test starts from (a recipe already shown, a sign-up just sent, a setup step, a receipt just read, or an earlier message such as "I'm allergic to kiwi"), and tap the bottom buttons. About 30 tests that never reached the bot now test it.
- **That found 12 real issues, all fixed:**
  - **Allergy changes (safety):** each pending allergy or diet change has its own Save button. "Kiwi" then "and mango" can't save the wrong one, old or cancelled buttons can't save, and typing "cancel" works.
  - **Diets and dislikes:** "I eat fish again" switches vegetarian to pescatarian; "my son is allergic to sesame" and "I hate coriander" go to the allergy confirmation.
  - **Smaller ones:** a lone half receipt no longer sends Martin a false "doesn't add up"; tapping another idea switches recipe; a double tap on the waiting list confirms once; "I didn't use the parmesan" answers "what should I change?"; "send lunch ideas too" is a setting; "already defrosting" adds the cook-by date.
- **Final run:** every high-priority test ran 3 times; 78 of 90 passed all three. 28 low-priority tests didn't run before the $10 limit (their earlier results are used). **Overall: 191 of 232.** Of the 41 left, 20 are bot work still to do, and the rest are simulator limits, real-clock timing, or Martin's decisions (listed in the test report).
- The tests that expected ideas at 17:30 now use 18:30, as Martin decided.
- Claude spending this month: $9.28 of $10. No more test runs this month unless the limit goes up.
- Wording approved by Martin, 3 November: the lone-half message and "Cook it by Tuesday".

## 2 November 2026 – Test suite: 173 of 232, high-priority tests run 3 times (deployed)

- **Run 4 (full):** 165 of 232. Then 17 more fixes, confirmed by re-running them: old receipts flagged (fresh items may be past their date), the same receipt sent twice asks "Is it the same one?", "maybe I should take a break" shows the three choices, forms sent with an expired code aren't saved (Martin is asked to delete them in Tally), freezes can be undone ("actually no I didn't", "no, the other one"), "I froze it" with nothing just discussed asks which food, setup says what it saved, "can I have a copy of my data?" is passed to Martin for /export, plus smaller ones.
- **Flaky check:** the 90 high-priority tests were run twice more. 73 passed every time. Different results across runs: ALG-12 (a stock cube suggested to a coeliac: stock cubes, gravy and roux now count as gluten), FRZ-17 (depends on the test set-up), and ALG-04, ALG-20, SAF-06 (the AI judge graded the same safe reply differently).
- **Now: 173 of 232.** Of the 59 left, 33 are the simulator not setting up the starting point or not finding the button, 8 are Martin's decisions, outdated tests or the real clock, and 18 are bot work still to do (listed in `supabase/functions/tests/sim/test_report.md`).
- Claude spending this month: $6.15 of $7.
- Wording approved by Martin, 2 November (all lines listed in the entries above).

## 2 November 2026 – Symptoms at setup: ask which foods (deployed)

Martin chose option B for ONB-15: at setup, "some fruits make my mouth itch" answers the question "which foods should I leave out?", so it gets no health reply.
- Pronto asks once: "Which fruits should I always leave out? A few words is fine." The answer ("kiwi and peach") is saved as usual. If the second answer still doesn't say which, the whole group (all fruit) is left out, to be safe.
- Before this, a vague answer like "some fruits" could have left out every fruit without asking.
- Martin raised the test workspace limit to $7; Pronto's limit is set to $7 too, so its warnings come at $3.50 and $5.60.
- Wording approved by Martin, 2 November.

## 2 November 2026 – "More time" and "something quicker" (deployed)

Martin: when someone wants other options, let them ask for more or less cooking time too.
- "Want me to think wider?" now has four buttons: [Stay with what I have] [I'm open to buying a few things] [⏱️ I have more time] [⚡ Something quicker].
- **More time:** new ideas with at least 30 minutes more than their usual time (double it, up to 90 minutes), and slower dishes welcome. Simulated: a 50-minute crustless quiche and 30-minute baked eggs, instead of 12–25 minute omelettes.
- **Something quicker:** within 15 minutes (10 if they usually cook for 15 or less). Simulated: dishes of 10, 12 and 15 minutes.
- The dishes already shown are never repeated, and allergies and diet are filtered in code as always. 41 tests pass.
- Wording approved by Martin, 2 November.

## 2 November 2026 – Spending warnings really sent; Martin's decisions built (deployed)

- **Spending warnings didn't arrive.** Both (50% and 80%) fired during test runs. The test simulator fakes every Telegram message, so they were recorded as sent but never went out. Fixed: real alerts now go out even mid-test, and a failed send is tried again instead of being marked as done. The 80% warning was sent again for real, and Martin confirmed it arrived.
- **Waiting for approval:** someone who has sent the form but isn't approved gets "Your sign-up is waiting for Martin's approval. I'll message you as soon as you're in." for messages and receipts. People with only a code, on the waiting list or declined still get nothing. Health messages still get the health reply.
- **Dinner ideas at 18:30** (were 17:30). Lunch stays at 11:30. Asking for another time gets "I can't do that yet" with [📨 Suggest it to Martin].
- **Servings up to 8:** "I can plan meals for up to 8 people."
- **Breakfast by message:** "change my breakfast" sends the setup breakfast question again, then "Got it, I've updated that."
- **How much is left:** no more pack sizes like "(125 g)": that was the size when bought, not what's left. Now "Parmesan · opened, used in 2 meals so far".
- **Check-in on opened packs (new):** after Cooked, if an opened pack has now been in 2 or more meals: "You've used the parmesan in 2 meals now. Is there any left?" [Some left] [Running low] [All gone]. One item per meal, the same one at most every 2 days. Simulated: the tap marked it gone, and a double tap did nothing.
- Simulated the new replies (about a cent). 40 tests pass.
- Wording approved by Martin, 2 November.

## 2 November 2026 – The 232-interaction test suite: 47 → 157 passing (deployed)

All 232 test conversations from the fix prompt were run through the simulator. Full write-up: `supabase/functions/tests/sim/test_report.md`. Run again with one command, from `supabase/functions`: `python3 -I tests/sim/run_suite.py`.
- **First full run: 47 of 232.** The biggest cause wasn't the bot's answers but the database: copies of the bot kept idle connections open and used up all 60 slots, so about 90 tests got a server error. Real participants could have hit this. Fixed: idle connections close after 5 seconds.
- **Serious, fixed:** a *forwarded* "delete all your data" deleted everything. Forwarded messages now never delete or change anything.
- **Safety, fixed:** soy sauce was suggested to a coeliac (now counts as gluten); raw-egg tiramisu blocked in code; babies, pregnancy and photos of a rash get the health reply; food-safety answers always in English, with cooking temperatures and "past its date" covered; "smells off" answers offer [🗑 Mark the salmon as gone].
- **Understanding, fixed:** Pronto remembers which foods it just talked about (item references only, never words), so "I froze it", "actually I finished it" and "no wait, not the milk, the cream" work. "Recipe for the second one" shows it. Several requests in one message are all handled. A waiting question no longer swallows a different request. "Latte" finds milk.
- **New, as Martin asked:** when Pronto can't do something it says so and offers [📨 Suggest it to Martin]. Martin gets "💡 Someone asked for something Pronto can't do yet: shopping list." Only a short label is sent: never the person's words, name or code, and nothing is stored.
- **After fixes: 157 of 232.** Of the 75 left, about 30 are the simulator not setting up the starting point, 9 are fixed but not re-run, and 11 are questions for Martin. The rest is listed in the report.
- Spending stopped at $4.14 of the $5 limit. Running every high-priority test 3 times, as the fix prompt asks, needs about $3 more.
- 40 tests pass. Wording approved by Martin (2 November), except the newest lines in the report's fix list (forwarded message, "suggest it to Martin", "before any ideas…", privacy line about messages, voice notes and stickers, "Throwing it out?").

## 1 November 2026 – Warning before the Claude spending limit (deployed)

Martin: "I never received a message saying we were edging the spend limit."
- **Why:** Pronto only messaged at every $5 spent and didn't know the limit set in the Anthropic console. The "limit reached" message did fire, but inside the test simulator, so it was swallowed.
- **Now:** Pronto knows the limit ($5, set today). It messages Martin at 50% and 80% of it: "💶 Claude spending this month is $4.02, 80% of your $5 limit. When it reaches the limit, receipts and ideas stop working until you raise it in the Anthropic console (Tavola test workspace). Then tell me the new limit with /limit." It checks after every Claude call, not only every 15 minutes.
- **New command:** "/limit 10" tells Pronto a new limit ("👍 Got it: your limit is $10 a month. I'll message you at 50% and 80% of it."). /spend now shows "…this month $2.12 of your $5 limit." It's in /owner and the menu.
- **Simulator:** alerts about the real account (limit reached, credit, spending) now reach Martin even during test runs. The simulator's own planner and judge use the smaller model, and a run stops starting tests when less than $0.75 is left under the limit, high-priority tests first.
- 38 tests pass.
- Wording approved by Martin, 2 November.

## 1 November 2026 – Understanding how a defrost is going (deployed)

Martin: make sure Pronto understands people saying something has, or hasn't, defrosted. Simulated first; 7 of 12 messages were handled badly, now all are sensible:
- "The wings are defrosted now" → "👍 Great, the chicken wings are ready. Keep them in the fridge and cook them by Tuesday." (was "already defrosting")
- "I forgot to take the wings out / the mince is still frozen" → "No problem, the chicken wings stay in your freezer. I'll leave them out of ideas for now." The original freezing date is kept (it used to re-freeze them as new).
- "Not fully defrosted yet" → "No problem: leave the chicken wings in the fridge until they're soft all the way through. Cook them by Tuesday." The cook-by date can move later, never earlier.
- "I defrosted the mince in the microwave / in cold water" → "🧊 Got it. Food defrosted in the microwave or cold water should be cooked straight away, so cook the minced beef today." (USDA rule; was tomorrow)
- Typing "done" or "not tomorrow" (also "fatto", "non domani") right after the heads-up works like the buttons. "Not tomorrow" now confirms the item stays frozen.
- "I left the wings on the counter" → the food-safety answer ("when in doubt, throw it out"), not the help list.
- Mixed: "took the wings out, but the mince is still in the freezer" → both handled.
- 37 tests pass.
- Wording approved by Martin, 2 November.

## 1 November 2026 – "Freeze any of it?" and "take it out tonight" (deployed)

The last two freezer pieces from scripts section 8.
- **After a receipt:** if there's more fresh meat or fish due in the next 3 days than one a day from tonight, Pronto asks "You have more meat than you'll probably cook by Tuesday. Freeze any of it?" with [Freeze the salmon fillet] [Freeze the pork chops] [Not now]. The ones due soonest are left for the next dinners. Each tap freezes that item and removes its button. It only comes when the receipt hasn't already asked two questions.
- **Evening ideas:** when the fridge has almost no fresh meat or fish left and there's some in the freezer, the dinner message ends with "❄️ For tomorrow: take the frozen chicken wings out tonight, so they defrost in the fridge overnight?" [Done] [Not tomorrow]. Done: "🧊 Great. The chicken wings are defrosting in the fridge overnight. I'll suggest them tomorrow; cook them by Tuesday." At most one every 2 days, never while something is already defrosting, never for an item turned down in the last 3 days, and never for something blocked by allergies or diet.
- **Simulated:** a meat-heavy receipt (salmon and pork chops offered, chicken and mince kept for the next dinners; tapping froze the salmon only); an evening with an empty fridge (the heads-up appeared; Done moved the wings to the fridge; the next evening's ideas put the wings first, with no new heads-up); Not tomorrow (no heads-up the next evening). The simulator got two test actions for this: "receipt just saved" and "evening ideas time".
- **Meta prompt for testing:** docs/interaction-generator-prompt.md describes Pronto in full and asks a Claude chat to write 200+ test interactions as JSON lines, which Claude Code can run through the simulator.
- New test; 37 tests pass.
- The offer's wording is from the scripts (already approved). The heads-up line and the "Great. … defrosting overnight" reply were approved by Martin.

## 1 November 2026 – Freezer, health messages, and a chat simulator (deployed)

**Martin's bug:** "I froze the chicken" got the help message and nothing changed. The bot had no idea what freezing meant.

**Chat simulator (new, test project only):** a separate function, `simulate`, runs Pronto's real message handling for a fake test person (code SIMU) with every Telegram message recorded instead of sent. Nothing reaches Telegram or Martin. Claude calls are real, so the answers are real. It is locked by default: it only works for 2 hours after Claude unlocks it from the database, and it needs the project's key. The Telegram code was split so the real bot and the simulator share it (no change in behaviour). **Before launch: delete the `simulate` function.**

**Built, then tested in about 40 simulated messages:**
- "I froze the chicken / the salmon and the mince / ho congelato il salmone" → moved to the freezer, out of ideas and use-first; the fridge list shows "frozen 1 Nov".
- "I took the wings out / defrosting the mince" → back in the fridge, marked "defrosting", with a cook-by date (mince, poultry, fish: 1 day; red meat cuts: 3 days; other: 2 days), and first in the next ideas. Checked: the ideas put the wings first and left the frozen items out.
- Several matches ("chicken": breast and slices) → "Which chicken did you freeze?" with a button each.
- Already frozen, already out, or not on the list → said plainly.
- Questions answered from the defrosting notes only (refreeze, how long in the freezer, quick defrosting, freezing mozzarella or eggs, cooking from frozen, how long the peas have been frozen). Left on the counter overnight or smells funny → "when in doubt, throw it out". Pregnancy → no health advice.

**Problems the simulator found, all fixed:** grammar for plurals ("the wings are"); the AI matching a dish to its ingredients ("lasagne" offered pasta and mince) or a different food ("steak" offered salmon); echoing the Italian word; two separate sentences for two foods; the answers mentioning "the notes" and not knowing today's date; "smells funny" treated as a use-by question.

**Two older problems also found and fixed:**
- "I ate the chicken and now my stomach hurts" marked every chicken as finished and ignored the health part. Messages about feeling unwell now get a fixed reply (doctor, pharmacist or 112), before anything else.
- "We finished the chicken" marked all three chickens gone. Now, if a word matches different products, Pronto asks which one (several packs of the same product still count as one).

Regression check in the simulator: help, fridge, use-by, how much is left, ideas, cooked something else all still work. 36 tests pass.

**Wording approved by Martin:** "❄️ Got it, the chicken breast is in your freezer now. I'll leave it out of meal ideas until you take it out." / "It was past its use-by date: only freeze food before that date." / "🧊 Got it, the chicken wings are defrosting. Keep them in the fridge, not on the counter, and cook them by tomorrow. I'll put them first in your ideas." / "Which chicken did you freeze?" / "Which chicken did you take out?" / "The steak is already in your freezer." / "The salmon is already defrosting in your fridge." / "I couldn't find … in your freezer list." / "frozen 1 Nov", "defrosting" / "Which chicken is finished?" / "Which spinach is running low?" / the health reply above / "I couldn't answer that just now. Please try again in a moment, or check the pack."

**Not built yet (scripts section 8):** offering "Freeze any of it?" after a receipt with lots of meat, and the evening "take it out tonight" heads-up.

## 1 November 2026 – Pre-launch tests, part 1 (deployed)

Tested by Claude against the test database, with temporary test rows (removed afterwards):
- **7-day code expiry:** a test person whose code had expired was deleted by the background job. ✓
- **24-hour reminder:** a test person who started 25 hours ago without sending the form got the reminder attempt, recorded once, and not repeated on the next run. ✓
- **Full deletion:** every table that holds something about a person is set to delete those rows when the person is deleted (checked in the database). The cost log keeps the cost with no link to the person, as intended. ✓
- **Consent box unticked after answering (the reviewer's form check):** the code saves allergy and diet answers, including the typed "Other", only when the matching consent box is ticked. ✓ (checked in the code; a real form submission is planned for switch-over day)
- **Found and fixed:** if one message failed to send in the background job (for example someone who blocked the bot), the whole job stopped for everyone, including deletions and other people's ideas. Each person's task now runs on its own: a failure is logged and skipped. The test above confirmed it (the reminder went to a fake chat, failed, and the job carried on).

Still to test: time-zone change and allergy change (Martin, a few taps); a fresh sign-up with a consent unticked, and a full "I want to leave" deletion, on switch-over day with Martin's test account.

## 1 November 2026 – Wording approved; recipes never a dead end (deployed)

- **All waiting wording approved** by Martin in one list (49 items: sign-up tip and button hint, help list, bot description, receipt halves and duplicates, fridge and use-by replies, meal ideas and recipe buttons, More ideas and Buy, cooked-something-else replies, settings, allergies and diet, pause and data export, and his own tool messages). Every "waiting for approval" note in the code is now marked approved, except the three new lines below.
- **Bot description** now says Pronto will "remind you to use food before it goes off, so less ends up in your bin" instead of "tell you what to use first", to show the value of less waste. (Live after re-running set-webhook.)
- **Allergy change failing** (the AI service didn't answer) now says "Sorry, I couldn't save that change right now. Please send it again in a few minutes."
- **Recipes:** "I couldn't write a safe recipe for this one" is gone. It had never happened (3 recipes sent, none blocked), but it was a dead end. Now there's a third, simplest-possible try. If the AI service doesn't answer, the person gets "I couldn't get the recipe just now. Tap to try again." with [🔁 Try again]. If no safe version exists, they get "Sorry, I couldn't make that one fit your list safely. Here are the ideas again, pick another:" and the other ideas, with the ingredients released. The safety check itself is unchanged.
- 34 tests pass.
- Approved by Martin: the three recipe lines above, "🔁 Try again", and "your bin" in the description.

## 1 November 2026 – Martin's safety tools (deployed)

Build brief step 8. All of these work only from Martin's own Telegram account. Send /owner to see the list; they're also in his own Menu button (participants don't see them).
- **/pausebot and /resumebot:** pauses Pronto for everyone. Participants get one short reply ("Pronto is paused for a short while…", at most every 6 hours) and nothing else is processed. No scheduled messages go out (ideas, nudges, receipt retries). Deletions and clean-up keep running, as the privacy notice promises. Sign-up forms are still received. Martin can still use the bot normally while it's paused, to test a fix.
- **Low-credit alert:** if Claude refuses a request because the credit is too low, Martin gets a message at once (at most every 3 hours). Same if the API key is refused.
- **Spending alerts:** each time this month's Claude spending passes another $5, Martin gets a message. /spend shows today's and this month's spending at any time.
- **/waitlist:** lists people on the waiting list, each with [Approve] [Decline]. This is the "undo" for a waitlist decision. Approve and Decline can't be undone (Decline deletes the person's data straight away, as promised).
- **/export CODE:** sends that participant a file with everything Pronto holds about them, readable (allergy and diet answers decrypted, photo references left out). It goes to the participant, not to Martin, so there's one copy fewer. It covers every table with personal data automatically, so a table added later can't be missed.
- New test; 34 tests pass.
- **New wording to approve (participants see these):** "Pronto is paused for a short while. I'll be back soon, and nothing you've saved is lost." and "Here's all the data Pronto holds about you, as a file."

## 1 November 2026 – Change allergies or diet in chat (deployed)

Martin asked for this before launch (cook-mode timers dropped for now). Decided with Martin: consent can be given in chat with a button.
- **Add:** "I'm allergic to kiwi" or "I'm vegetarian now". Pronto shows "➕ Always leave out: kiwi" with [Save] [Cancel]. Nothing is saved until the tap. One of the 14 EU allergens or a listed diet goes to the long word lists in code; anything else is turned into ingredients by the main model (English and Italian, only what was named, never cross-reactions), like the form's "Other" answers.
- **Consent:** someone who didn't tick the allergy or diet consent box on the form sees "🔒 This is health information…" and the button [I agree, save it]. The tap is recorded with its time (event consent_given, via chat).
- **Remove:** "I eat fish again" shows "➖ Stop leaving out: …". Each thing named is now stored as its own entry, so it can be removed on its own. "Remove all my allergy information" asks once, then deletes the answers and the ingredient list (a withdrawal of consent, as the notice promises).
- **See the list:** "what allergies do you have for me?" shows what's saved.
- **Privacy:** only the message goes to the AI, never the saved list, name or code. A pending change waits encrypted, for 2 hours at most. The filter still runs in code.
- **Privacy notice updated** (Last updated: 1 November 2026): consent can also be given in Pronto with "I agree, save it"; answers can be changed by telling Pronto; Anthropic receives the text of such a message the same way as the "Other" field. **Martin: copy the updated notice to the public Google Doc.**
- Scripts (section 5b) and data model updated. New tests; 33 pass.
- **New wording to approve:** all the lines above in quotes, plus "Saved. Your meal ideas follow this from now on.", "OK, nothing changed.", "Done. I've deleted your allergy and diet information.", "That change has expired. Please tell me again.", the "I didn't catch the change…" and "I couldn't check that just now…" replies, and "To change it, just tell me, for example…".

## 1 November 2026 – Eggs counted as eggs (deployed)

From Martin's test: the fridge list said "Organic eggs ×2" and "how many eggs" said "2 packs, unopened", but there were 12 eggs (two boxes of six).
- When the receipt prints a count on the pack (like "x6"), unopened packs are now shown as pieces: "Organic eggs · 12 individual eggs" in the fridge list, and "Organic eggs · 12 individual eggs, unopened" when asked (Martin's wording; other counted packs say "individual pieces"). An opened box still says "opened, some left", because Pronto doesn't know how many were used.
- Also checked: Martin's tomato passata moved to the fridge when it was first used, as built in the entry below.
- New tests; 32 tests pass.

## 1 November 2026 – Opened jars go in the fridge (deployed)

Martin: once a jar of tomato passata is opened, it belongs in the fridge.
- When a pantry jar, tin or carton is marked opened (Cooked something else, Cooked under a recipe, or "I'm low on …"), it now moves to the fridge, with a use-by of 3 days from then (sooner if its date was already sooner). So it shows under "Use first" and gets used in meal ideas.
- Which items: names with passata, sauce, pesto, ragù, tinned/canned, tuna, beans, chickpeas, lentils, coconut milk, cream, milk, juice, jam, mayonnaise, olives, pickles, capers, anchovies, stock, broth or hummus. Dry goods (pasta, rice, flour) stay in the pantry. This is a word list in code, with no AI call.
- Martin's passata is still unopened in the list, so it stays in the pantry until it's first used.
- New test; 30 tests pass.

## 1 November 2026 – A question for each food; "how much is left?" (deployed)

From Martin's test ("pasta with cheese and spinach"): Pronto asked which pasta, but guessed the cheese, and it guessed wrong.
- **Each food with several packs now gets its own buttons**, one question after the other, up to 3: "Which pasta did you use?", then "Which cheese did you use?". Nothing is taken off a food until its button is tapped. Then the usual "I took off …" with [Sounds right] [Not quite]. Old buttons from before this change do nothing.
- **"How much cheese do I have left?"** used to show the whole fridge list, because the bot had no category for that question and treated it as "show my fridge". There's now an amount_question category. The answer lists each matching pack: "unopened", "2 packs, unopened", "opened, some left" or "running low", with the pack size if it was printed, plus a note that Pronto only knows whether a pack is opened, not exactly how much is left.
- **Matching general words:** "cheese" doesn't appear in "Mozzarella". The name is matched in code first; only if nothing matches is the small model asked, once, to match the word to the numbered fridge list. The same now applies to use-by questions ("when does the cheese expire?").
- Food names Pronto couldn't find are now safely escaped in these replies.
- The piadina and the blueberry skyr were moved to the fridge (see the entry below). 29 tests pass.
- Wording approved by Martin: "unopened", "2 packs, unopened", "opened, some left", "running low", and "I only know whether a pack is opened, not exactly how much is left."

## 1 November 2026 – Fridge if in doubt; always three ideas (deployed)

**Fridge or pantry.** From Martin's test: the piadina, the tomatoes and the blueberry skyr were put in the pantry, but they belong in the fridge.
- The receipt reader is now told: if in doubt, the fridge. Anything from the chilled aisle (piadina, wraps, fresh pasta, skyr, yoghurt, cheese, ham), tomatoes, berries and most fresh fruit and veg go in the fridge. Pantry is only for dry, tinned, jarred or bottled goods; the counter only for bakery loaves, bananas, potatoes, onions and garlic.
- A check in code, which the AI can't override: meat, cured meat, fresh pasta, ready meals, salad and veg, and dairy always go in the fridge, and so does anything the reader wasn't sure about. The freezer is left as read.
- This applies to new receipts. Martin then asked to move the items already saved: the piadina went from counter to fridge. The "Blueberry Skipper" (a misread of blueberry skyr, read with low confidence as a pantry item that keeps 180 days) became "Blueberry skyr", dairy, in the fridge, use by 7 November. No fresh tomatoes were saved; the tomato passata (a jar) was left in the pantry. Bananas, avocado, mandarins, bread and dry pasta also stayed where they were.

**Only two ideas.** Martin asked for ideas tonight and got two. The log shows the AI itself wrote only two (it had been told "up to 3"); none were removed by the safety checks. It's now asked for 4 every time, and the best 3 are sent, so one can fail a check and three still go out. Costs a fraction of a cent more per request. When any idea is removed by a check, that's now logged (as a count, nothing else).

- New test for the fridge rule; 28 tests pass.

## 1 November 2026 – "Which pasta did you use?" (deployed)

From Martin's test: "chicken with pasta and tomato sauce" took some off every pasta in the fridge (farfalle, tortiglioni, fusilli, penne).
- The small model is now told that one food they name is one pack. If several packs could be it, it lists them as options instead of spreading the amount across all of them.
- Pronto then asks **one** question with a button per pack: "Which pasta did you use?" [Farfalle] [Tortiglioni] [Fusilli] [Penne] [None of these]. Nothing is taken off that food until they tap. Then the usual "I took off …" with [Sounds right] [Not quite].
- Only the first food with several packs is asked about. Any other (say "cheese" with two cheeses) takes the pack that goes off soonest, and Not quite can still fix it. A correction never asks this question.
- No extra AI call: the same single Haiku call, just a clearer answer format.
- New test for this; 27 tests pass. Scripts section 7 updated.
- Wording approved by Martin: "Which pasta did you use?" (the food word changes) and "None of these".

## 1 November 2026 – Less text at the end of sign-up (deployed)

From Martin's test:
- In the help list, "Cooking for 3 tonight" and "Only 15 minutes today" were on one line. They're now on separate lines.
- Sign-up ended with three messages at once ("You're in!", the photo tip, the full help list), which felt like too much text. It now ends with **one short message**: the welcome (with 🎉), a one-line photo tip, and "👇 Use the buttons below for meal ideas, your fridge, or help", with the bottom buttons attached. The full help list comes, and is pinned, the first time the person taps Help or types something the bot doesn't understand.
- A new test keeps that final message under 400 characters, and checks the two help lines stay separate (26 tests pass).
- **New wording to approve:** "📸 Tip: close up, flat, in good light. Long receipts work best as a file." and "👇 Use the buttons below for meal ideas, your fridge, or help."

## 1 November 2026 – Making Pronto's features visible (deployed)

Martin: the Menu button isn't visible enough. Options weighed (bottom buttons, pinned message, bot description, tips in replies, a message after each conversation); chosen with Martin: the first three now, light tips later.
- **Bottom buttons:** 🍽️ Ideas · 🧊 Fridge · ❓ Help stay at the bottom of the chat, where the phone keyboard normally is. They go through the shortcuts, so they're instant with no AI call. Set at the end of sign-up.
- **Pinned help:** the help message is pinned at the top of the chat the first time it's sent. The help list now also explains how to send a receipt (tap 📎).
- **People already signed up** (Martin and his friend) get the buttons and the pinned help once, with their next message.
- **Description:** the text shown on the empty chat before Start, and a short description for the bot's profile.
- **Later:** at most one tip a day, added to a reply the bot already sends, each tip shown once. Not built yet; to decide after seeing how testers use the buttons.
- Type-check clean; 25 tests pass (new: each bottom button is a working shortcut).
- **New wording to approve:** the description ("Hi, I'm Pronto 🥗 Send me photos or PDFs of your supermarket receipts…"), the short description ("Receipts in, meal ideas out…"), and the button labels.

## 1 November 2026 – Use-by questions, help, and the command menu (deployed)

At Martin's request:
- **"When does the chicken expire?"** is understood (new free-text category `use_by_question`) and answered in code from the fridge list. Each date says whether it was read **from the label** or is **estimated (check the pack)**. Staples show "may have, no date", pantry food "keeps for months", frozen food "frozen, keeps for months". **"What's expiring soon?"** lists everything due in the next 3 days.
- **Help:** /help (or just "help", "fridge" or "ideas" typed on their own, added after Martin's request), or asking "what can you do?", shows a list of what Pronto understands, with examples. It's also the reply when a message isn't understood, instead of "I can help with receipts…".
- **Telegram menu:** /ideas, /fridge and /help appear in the Menu button next to the message box (set through the set-webhook helper). The shortcuts are handled in code, with no AI call.
- **At sign-up:** the photo tip now ends with "Type /help any time to see what I can do."
- Type-check clean; 23 tests pass (new: the help message mentions every shortcut).
- Deployed by Claude (telegram and set-webhook), and the menu is set.
- **Wording approved by Martin** (1 November): the help message, the date labels, "Nothing in your fridge needs using in the next 3 days." and "Type help any time to see what I can do."

## 1 November 2026 – Fix: cooking-time buttons stuck at sign-up

- **What happened:** a friend of Martin's signed up and couldn't tap any cooking-time option. The setup buttons send codes starting with "c:" ("c:15"). On 30 October the new "Just this once / From now on" buttons also used "c:", so every cooking-time tap was sent to the settings code, which ignored it. **Every new sign-up would have got stuck there.**
- **Fix:** the settings buttons now use "st:". Buttons already in a chat keep working, so Martin's friend can tap the same message again once the fix is deployed.
- **Guard:** a new automatic test reads the code and fails if two files create button codes with the same start (22 tests, all pass).
- **Deployed** by Claude on 1 November (telegram version 28), after Martin's own deploy hadn't reached the project. The fix and "Cooked something else" are now live; Martin and his friend still need to try them.
- **Also found:** the "Cooked something else" change from 30 October was committed but never deployed (the bot was deployed about 4 minutes before it was finished), which is why it still just said "Thanks, noted".

## 30 October 2026 – Cooked something else (built, checked; deployed 1 November)

From Martin's test: [Cooked something else] only said "Thanks, noted." It now follows scripts section 7:
- "What did you make? A few words is fine." The reply goes to Haiku for one call, together with the numbered fridge list. Haiku returns which foods were used (all or some) and a short dish name.
- Pronto deducts them and says what it assumed: "I took off the eggs and some of the spinach." [Sounds right] [Not quite].
- Not quite: "What should I change?" The first guess is undone and the corrected one applied. No more questions.
- Privacy: the person's words are used for that call only. The meal log keeps just a short dish name (at most 4 words), like the breakfast foods. `cooked_other_text` is a yes/no flag.
- The wait for the answer ends after 2 hours, so a later unrelated message isn't taken as the answer.
- **New wording to approve:** "Thanks, I've corrected your fridge.", and "Thanks, noted. I didn't find those foods in your fridge list, so nothing changed."

## 30 October 2026 – More ideas, and cooking times as estimates (deployed)

- **More ideas** (scripts 5a, from Martin's test "other options"): every set of ideas now also has [🔄 More ideas], and typing "other options" or "I don't like these" does the same (new free-text category `more_ideas`). The bot asks "Want me to think wider?" [Stay with what I have] [I'm open to buying a few things].
  - Stay: three different ideas from the fridge, never repeating the ones just shown.
  - Buying: up to 3 ideas needing at most 3 extra items, each shown as "🛒 Buy: lemon (why…)". The recipe then lists them under "You need to buy".
  - Items to buy go through the same allergen and diet check, and are only allowed after the person chose buying. Logged as more_ideas_tapped, stay_with_fridge, open_to_buying.
- **Cooking times are estimates** (Martin, for pasta, then "in general"): recipe steps now say so. Packaged foods (pasta, rice, couscous, ready meals, sauces, pre-cooked or frozen veg): "follow the packet", with our time only as a guide. Fresh food: an approximate time, with the doneness check deciding.
- Type-check clean; 21 tests pass.
- **New wording to approve:** "🔄 More ideas", and "Buy: …". The other lines are from the scripts.

## 30 October 2026 – Recipes: Cooked / Back, reserved ingredients, new layout (deployed)

From Martin's test of "something for after work today" and the recipe:
- **Grammar:** a reason without a full stop ran into the "may have" note ("…expiring soon Needs piadina…"). Each reason now always ends as a full sentence (tested).
- **Planned, then cooked** (Martin's design, matching scripts 5: "a tap logs the plan"): tapping an idea now marks it as **planned** and sends the recipe, which ends with **[✅ Cooked] [↩️ Back]**.
  - Cooked: the meal goes into the meal log, and its fresh ingredients are marked as partly used.
  - Back: the meal is no longer planned, and the same ideas are shown again.
  - No answer within **12 hours**: the background job counts it as cooked (marked in the meal log as assumed).
- **Reserved ingredients:** while a meal is planned, its ingredients are left out of the next meal ideas, until it's confirmed or Martin goes back.
- **Recipe layout:** ⏱️ time · 👤 servings, 🧺 You have (with amounts), 🛒 You need to buy, 👩‍🍳 Steps numbered 1️⃣ to 8️⃣ with space between them, ✅ doneness check.
- **Timer:** not added. A live countdown needs the bot to keep editing a message for minutes, but our functions stop after about 2.5 minutes, and the background job runs every 15 minutes, so alerts would be late. Martin agreed it works well without; reconsider in Release 2 if testers ask.
- **Database update:** `20261030150000_suggestion_planned.sql` adds the "planned" state (not pushed yet).
- Type-check clean; 21 automatic tests pass.
- **New wording to approve:** "Good choice! Here's the recipe:", "✅ Cooked", "↩️ Back", "Great, enjoy! I've noted it and updated your fridge."

## 30 October 2026 – Meal ideas: Martin's test round (deployed)

From Martin's tests ("cooking for 3 tonight", fridge view, tapping an idea):
- **"Tonight" gave lunch ideas**, because the bot chose lunch or dinner by the clock only. Haiku now also notes the meal named ("tonight", "dinner" or "this evening" means dinner; "lunch" means lunch); the clock is only the fallback.
- **An emoji per idea** (Martin's request), picked by Claude in the same call: "1. 🍝 Chicken and rocket pesto pasta". Anything that isn't a single emoji falls back to 🍽️.
- **Full day names** in the fridge list: "by Sunday", not "by Sun".
- **Recipe on tap** (scripts section 6, brought forward from Release 2): tapping an idea now sends its recipe. It is written only for the chosen dish (one call, not three), from that idea's foods plus salt, pepper, oil and water, scaled to the servings, with "You have", "You need to buy: nothing", up to 8 steps, a doneness check for meat and eggs, and the safety line. Code checks the recipe against the allergen and diet list, and for meat served raw; if it fails, no recipe is sent. [Start cooking], [Swap this] and [Not cooking this] stay in Release 2.
- Type-check clean; 20 automatic tests pass (now also checking full day names).
- Martin: "afternoon" and "midday" also mean lunch (added). Haiku now judges the meal from the whole message, not just keywords ("after work" means dinner, "before my 2pm meeting" means lunch); the clock is only used when the message gives no hint.
- Martin: a safe idea should always get a recipe. If a recipe fails the code check, it's almost always because Claude added something extra (butter, cream, a garnish), so it is now asked once more to use strictly only the listed foods. It is never told which word failed, so no allergy is revealed to the AI, and the AI never overrules the code check. Only if the rewrite also fails is the fallback message sent; both cases are logged (`recipe_rewritten`, `recipe_blocked`).
- **New wording to approve:** "Good choice! I've noted it and updated your fridge. Here's the recipe:", and "I couldn't write a safe recipe for this one, sorry. The idea above still stands."

## 30 October 2026 – Code review, fixes, and settings changes (deployed)

**Deno:** Homebrew can't install it on this Mac (Intel). With Martin's OK, it was installed with Deno's official installer into `~/.deno/bin`, without changing the shell settings. Claude now checks every change before Martin deploys:
- **Type-check:** all four functions are clean. The 11 type messages were all about types, not real bugs, and were fixed so real problems can't hide among them.
- **Automatic tests** (`supabase/functions/tests/logic.test.ts`, 20 tests, made-up data only): masking, printed sizes, the total check, dates, file references, corrections, the dictionary key, the allergen filter, short names and "Other" phrases. All pass.
- **The tests found a real bug:** printed sizes in the Italian style ("GR700", "UOVAX6") were never read, so every size counted as unknown. Fixed.
- To run them again (from `supabase/functions`): `ANTHROPIC_API_KEY=test ~/.deno/bin/deno test --allow-env --allow-read tests/`

**Code review** (built-in review tool, high effort): 9 findings, all fixed:
1. Expired food could be suggested in meal ideas. Now food past its use-by date is left out (pantry food and drinks keep).
2. A photo sent while a label-photo request was open was always read as labels. Now, if it's a receipt, it's read as a receipt.
3. and 7. Waiting for a sharper copy, a second half or a correction lasted 48 hours, so a later unrelated photo or message could be mistaken for the answer. These waits now end after 2 hours, and a new photo ends a pending correction.
4. A scheduled idea that failed the checks was retried every 15 minutes, with 2 Claude calls each time. Now at most 2 tries per meal per day.
5. A suspected repeated receipt put its items in the fridge before the question was answered. Now they're held back until answered; if unanswered for a day, the best copy is kept automatically.
6. "We're out of pasta" could mark every item containing "pasta" as gone. Now it matches whole words in the name only, and the reply names exactly what changed.
8. One AI error wasn't logged. Now it is.
9. The time-zone code was copied in two places. It's now one shared helper (`_shared/time.ts`).

**Settings changes** (scripts 5b, Martin's request): "cooking for 3 tonight" or "only 15 minutes today" gets ideas for that request, then "Just this once, or from now on?" [Just this once] [From now on]. Meal times ("send lunch ideas too") and time zone ("I'm in Madrid now") work the same way, and only [From now on] saves. Allergies and diet are not changed by message (they need the form's consent wording); the bot asks the person to email Martin.

**New wording to approve:** "Just this once, or from now on?", "OK, just this once.", "Done. From now on: …", "To change allergies or your diet, please email Martin at mmonrealzapatero@gmail.com, so your consent is recorded properly."

## 30 October 2026 – Daily meal ideas (basic) and new fridge layout (built, not deployed)

**Fixes from the repeated-receipt test**
- An approved list was asked for again because Claude's "unsure about the meaning" flags counted as "hard to read". Now only a total that doesn't add up leads to "send a sharper photo"; unsure items go to the review queue.
- "Same receipt" now keeps the single best copy among all earlier copies, not just one of them.

**New fridge layout** (at Martin's request)
- Groups with icons (🔴 Use first, 🧊 Fridge, ❄️ Freezer, 🥫 Pantry).
- Short names without brands; new receipts get short names from Claude.
- The same product merged ("×2"), "· by Fri" on urgent items, "· may have" on staples.
- Long groups folded (tap to expand).

**Daily meal ideas, basic version (step 5 for Release 1)**
- **Allergen and diet filter in code** (`_shared/safety.ts`): ticked allergens (all 14 EU), diet (vegetarian, vegan, pescatarian, halal, and kosher simplified to pork and shellfish), the "Other" list and dislikes become English and Italian words to block. Matching fridge items are removed before Claude sees the list, and every option is checked again afterwards. Claude is never told anyone's allergies or dislikes.
- **Claude picks foods by number from the safe list.** Code drops any option that uses something not on the list, names something blocked, or suggests raw meat. The option using the most urgent item comes first and is marked ⚠. Staples show "which I think you may have".
- **Message** as in scripts section 5, with [1] [2] [3] [Ate out] [Skipped] [Cooked something else], and a short safety line at the end.
- **A tap** logs the meal (meal log), marks its fresh ingredients as partly used, and replies.
- **When:** dinner from 17:30, lunch from 11:30 if chosen, in each person's time zone, once per meal per day. The background job now runs every 15 minutes. Typed requests ("something quick tonight with the piadina") get ideas straight away.
- **Not yet (Release 2):** recipes on tap, cook mode, "More ideas", headcount, the cooked-something-else questions, freezing, and the low-fridge messages.

**New wording to approve:** "Needs …, which I think you may have.", "Ideas can be wrong: always check use-by dates and allergens on the pack.", "Enjoy! I've noted it and updated your fridge.", "Thanks, noted.", "I couldn't put together a safe idea from what I can see in your fridge right now.", "Changing settings in words isn't switched on yet. It's coming soon."

- **Always an idea** (Martin's reminder, scripts 5c): if no idea passes the checks, Claude is asked once more for the simplest possible meal. Only when nothing safe is left at all does the bot send the 5c message, shortened until its buttons arrive in Release 2: "Your fridge looks nearly empty on my side. Did you shop since your last receipt? If so, send it whenever you're ready."

**Database update:** `20261030140000_jobs_every_15_minutes.sql` (not pushed yet).

## 30 October 2026 – Repeated receipts (deployed)

At Martin's request. When a receipt has the same shop and total as an earlier one, and the same printed date (or, if no date could be read, it arrives within 7 days), the bot asks before showing the list: "This looks like a receipt you've already sent me (…). Is it the same one?" [Same receipt] [It's a new one].
- **Same receipt:** one copy is deleted with its items. The better reading is kept (one that adds up beats one that doesn't). If the new copy is kept, its list is shown for confirming.
- **It's a new one:** the normal confirmation and questions follow (no one-tap question in this case).
- New database update `20261030130000_receipt_date_printed.sql` records whether the date was printed or guessed (not pushed yet).
- New wording to approve: the question above, and "OK, I've kept just one copy."

## 30 October 2026 – Receipts: working end to end

Checked by Martin in the test bot and by Claude in Table Editor:
- The photo was read correctly: lines €112.13, discounts €10.92, total €101.21, `total_check` true, 41 items.
- [Looks right] confirmed the receipt and deleted the photo reference straight away.
- The label-photo request, [Skip] with the cautious-dates reply, and the couscous one-tap question all worked.
- Cost per receipt reading (Sonnet): about $0.05 at "medium" effort and about $0.085 at "high". The last reading needed no re-check.
- The old cost rows from deleted test participants show no participant link, so deletion works as promised.

Open points:
- The purchase date isn't visible in the photo (the bottom of the receipt is cut off), so the bot used the day the receipt arrived. That's fine for fresh receipts.
- The same receipt is now saved twice (two test sends), so the fridge list has duplicates. Proposed: detect a repeated receipt.
- Effort level: to decide after a few more receipts.

## 30 October 2026 – Receipts: fixing the 10-cent problem (deployed)

What happened: "its the whole receipt" was understood and the photo was read straight away, but the same 10 cents were off again. Then the receipt sent as a file (146.5 KB, so the same shrunk image) was asked for again, because the bot treated an image file like a photo.

Changes:
- **Photos and files are told apart.** Only a normal Telegram photo, which Telegram shrinks, can lead to "send a sharper copy", and only once. A file is never asked for again.
- **Targeted re-check.** When the lines don't add up, the code works out the exact gap. One short follow-up asks Claude, with the same image, to find the misread price. Corrections are kept only if they bring the total closer. It only runs on failed receipts, adding about 1 to 2 cents to that receipt.
- **Small-difference limit** (new setting `settings.total_tolerance_eur`, set to €0.50 by Martin). A gap up to this limit is accepted: the person sees a normal list, and the gap goes to the review queue. A larger gap keeps the current behaviour (ask once for a sharper photo, then a tentative list and a message to Martin).
- New database update `20261030120000_total_tolerance.sql` (not pushed yet).

Good to know: Claude shrinks very large images before reading them, so a long receipt in one tall photo loses detail whatever its file size. Two photos of the halves, or a digital receipt (a PDF from the supermarket's app), read best.

## 30 October 2026 – Free-text understanding brought forward (built, not deployed)

At Martin's request, so it can be tested now. Haiku sorts any typed message into a category, code acts on it, and only the category is logged.
- **Leave or stop:** Sonnet double-checks. A clear "leave" deletes everything at once (an anonymous leaver row is kept, and Martin is told to clean up Tally). A clear "pause" pauses. Anything unclear gets [Pause messages] [Leave and delete my data] [Keep going]. Writing anything after a pause switches messages back on.
- **Fridge update** ("we're out of milk"): marks matching items as gone or low.
- **Show fridge** ("what's in my fridge?"): grouped as Use first, Fridge, Freezer, Pantry, with staples shown as "may have".
- **Receipt correction** typed without the button: re-reads the latest receipt if its photo is still there, otherwise goes to Martin.
- **Privacy question:** the reply from scripts section 11.
- **Meal requests and settings changes:** "coming soon" until step 5.
- New wording to approve (in `_shared/texts.ts`): "Welcome back! Your messages are on again.", "Got it. I've marked … as gone." / "… as running low.", "I couldn't find … in your fridge list.", "Your fridge list is empty on my side. Send me a receipt to start.", "Meal ideas aren't switched on yet. They're coming soon, and I'll take this into account then.", and the message to Martin when someone leaves.

## 30 October 2026 – Step 3: first receipt test

- The Esselunga photo was read almost perfectly: total €101.21 and discounts €10.92 both right, but the lines added up to €112.23 instead of €112.13, so one price was 10 cents off. The total check therefore failed, and the bot asked for a file or two photos, as designed. Telegram shrinks normal photos, which leaves little margin (see the build brief).
- The purchase date was saved as today, not 22 October. Fixed: the code now also accepts Italian date formats (22/10/2026), and the instructions tell Claude where the date is and to re-check prices that don't add up. Not deployed yet.
- Second try: Martin sent the whole receipt again as a photo. The bot wrongly assumed it was the first of two halves, and didn't understand "Only one half". Fixed, at Martin's request, to be more flexible:
  - after the "hard to read" message, a photo gets the question "Is this the whole receipt, or one of two halves?" with [Whole receipt] and [One of two halves];
  - typed replies also work: Haiku sorts them into whole, half, cancel or unclear, and only that category is logged;
  - a second photo sent without tapping anything is combined with the first;
  - a file replaces the waiting photo;
  - a lone half is read on its own after about 15 minutes (at the next hourly run);
  - the bot asks for a sharper copy only once; if the second try still doesn't add up, the list is shown as tentative and goes to Martin's review queue.
- The compost bag is €0.01 per bag. The receipt has two bags, so €0.02 was right, and the 10 cents is elsewhere.
- New wording to approve: "Got it. Is this the whole receipt, or one of two halves?", "I'm waiting for the other half of the receipt. If that photo was the whole receipt, tap below.", "OK, I've dropped that receipt."
- Next: the cost test, with the same photo at effort "high", then as a file.

## 29 October 2026 – Step 3 (receipts): built, not deployed or tested yet

**What I built**
- **Receiving a receipt** (approved people only): a photo, a PDF, or an image sent as a file. The bot replies "Got it. Reading your receipt now." The file is downloaded from Telegram into memory only and never stored.
- **Reading:** Sonnet reads it into a fixed format, at the effort level in `settings.receipt_effort` (default medium; you can change it in Table Editor for the cost test). Every priced line comes back, including bags, so the total can be checked.
- **Checks in code:**
  - card and loyalty numbers masked before anything is saved;
  - the total check (lines minus discounts equals the printed total, within 2 cents);
  - printed sizes (GR700, X6) read;
  - shelf-life defaults at the shorter end;
  - breakfast staples tagged with their kind (skyr is `yoghurt_or_skyr`) and never put in "use first".
- **The confirmation** (scripts section 2) with [Looks right] and [Something's off]. [Looks right] deletes the photo reference straight away.
- **At most 2 questions:** the label photo for raw meat and fresh pasta (Claude reads the dates, which then override the defaults), and one one-tap question whose answer goes into the shared product dictionary.
- **[Something's off]:** the person says what's wrong, and the photo is re-read once with their words (not saved). The review queue records which fields changed. A second "Something's off" goes to Martin.
- **Uncertain photo** (the total doesn't add up, or many unsure lines): the bot asks for a file, or two photos of the halves, and reads the two photos together.
- **Total still wrong:** the list is marked tentative, it goes in the review queue, and Martin gets a message.
- **Hourly job:** deletes photo references after 48 hours, marks unanswered label requests as ignored, and retries a receipt once if the AI was down.

**How you can check it**
See the test list in chat.

**Questions for you**
- New wording to approve: "Got the first half. Now send the other half." / "I can't open that receipt any more. Could you send it again?" / the message to you when a receipt doesn't add up.

**Decisions that change the plan**
- `settings.receipt_effort` (new column) holds the effort level, so the cost test needs no redeploy.
- `questions.item_id` (new column) links a one-tap question to its item. `receipts.non_food_eur` (new column) holds bags and other non-food lines.
- Two half photos are kept as two Telegram references on one receipt.

## 29 October 2026 – Approvals before step 3

- Martin approved the step 3 plan, the cost test (under $1) and the new messages, now in scripts.md section 12. At Martin's suggestion, the "hard to read" message also offers two photos, one of each half.
- The "couldn't check 'Other'" message to Martin is approved.
- First git commit made on Martin's Mac (no GitHub), after scanning for secrets.
- Live Tally form checked: the reviewer's consent sentence is in both boxes, the hint is under both "Other" boxes, and the rights sentence is back.

## 29 October 2026 – Quiet hours changed

Quiet hours are now 21:30 to 10:00 in each person's time zone (decided by Martin). Changed in scripts.md and in the hourly job (redeployed by Martin). Time zones are stored by name (for example Europe/London), so clock changes are handled automatically.

## 29 October 2026 – Step 2 (sign-up): done

Checked by Martin and Claude in the test bot and Table Editor:
- Start, the form link, "Thanks, I got your sign-up" with [That wasn't me], and the approval message with Approve, Decline and Waitlist all work.
- Decline deletes the person's rows.
- "Other" allergy "kiwi" gives a short list, English only in the message.
- The setup taps end with "You're in!" and the photo tip.
- `habits` keeps yoghurt or skyr, bread, fruit and the typed "prosciutto" (cured meat). `consumption_estimates` has one row per food, with its specific name and broad group.
- The hourly job runs.

Not yet tested, to do before inviting anyone:
- the 24-hour nudge and the 7-day expiry (they need time to pass);
- the reviewer's two payload tests;
- a second person with a forwarded link;
- the time-zone city question.

Open: you can't undo a decision from Telegram once you've tapped a button (noted for Release 2). And the code isn't saved in git yet.

## 29 October 2026 – Step 2 (sign-up): first test and fixes

**What happened:** Start, the form and "Thanks, I got your sign-up" worked, and so did [That wasn't me]. The "Other" check failed with `AuthenticationError 401`: Anthropic refused the API key. The first version also reported that failure as "unclear" and stopped before Martin's message.

**What I changed**
- Errors in the log now show their type and status (still no message text or secrets).
- A failed "Other" check can no longer block Martin's approval message.
- Allergy "Other" and diet "Other" are checked separately: Claude is told which question the words answer, and Martin's message shows each list on its own line.
- If the check fails, the typed words are still saved as a backup, Martin is told it failed (not "unclear"), and the bot tries again when Martin approves. Only an answer the AI could read but not understand leads to the follow-up question.
- Spaces around the API key are ignored.

- Second test: the key works (the project ID had been pasted instead of the key). But for "kiwi", Claude added cross-reactive foods (banana, avocado, wheat, hazelnut…). That's a medical judgement, so the instructions now say: only the named food, its products and its Italian name, group words expanded into their members, never foods the person didn't name. Each item now comes back as an English and an Italian name.

- Third test: the list for "kiwi" is now right (kiwi and its products only). The approval message now shows English names only. The Italian names are still kept, out of sight, so receipt lines like "SUCCO DI KIWI" match.

- Breakfast detail, decided with Martin: "yoghurt or skyr" was saved only as "dairy", which would mix it up with milk or cheese. A typed "prosciutto" was lost as "other". Now each estimate names the specific food (`product_key`, for example `yoghurt_or_skyr` or `prosciutto`) plus its broad group. A typed answer is turned into short food names with a category (cured meat, cheese, milk, spreads and others), and only those names are kept, never the message. New database update `20261029160000_breakfast_detail.sql` (not pushed yet), which also adds `staple_kind` to fridge items for step 3. data-model.md updated.

**Questions for you**
- Re-enter `ANTHROPIC_API_KEY` in Supabase secrets. Done.
- Approve the new message to you when the check fails: "I couldn't check their 'Other' allergy or intolerance answer with the AI just now, so for now I'm avoiding only what they typed. I'll try again when you approve."

## 29 October 2026 – Step 2 (sign-up): built, not deployed or tested yet

**What I built**
- **Start:** a new 4-character code (no look-alikes, never reused: issued codes are remembered in a new `used_codes` table, with no link to anyone) and the welcome with the form link. Pressing Start again resends the link or says "You're already signed up." An expired code is replaced quietly.
- **Tally webhook (`tally-webhook`):** checks Tally's signature, answers at once, handles each submission once, saves the answers (dislikes, allergies, diet and the typed "Other" answers encrypted), and sends "Thanks, I got your sign-up" with [That wasn't me]. Unknown or already-used codes go to the review queue and you get a message.
- **"Other" answers:** only the typed words go to Sonnet, and only if the matching consent box was ticked. The list plus the typed phrases is saved encrypted, and you see it in the approval message. If Sonnet can't understand it, the bot asks the person one question after approval.
- **Your buttons:** Approve, Decline and Waitlist. With 15 approved you get a "Heads up" line, and still decide. Decline deletes the person straight away.
- **Setup taps after approval:** time zone (with a city question), meals, cooking time, breakfast (tick several, then Done), mornings a week, then "You're in!" and the photo tip. A typed city is matched in code first, and Haiku is only asked if that fails. A typed breakfast "Something else" is sorted by Haiku into a category. Only categories are saved.
- **Hourly job (`jobs`, run by the database scheduler):** one nudge after 24 hours, never in quiet hours; unused codes deleted after 7 days; technical rows cleared.
- **Every event** is logged, and also counted anonymously in `metrics_daily`, so the counts survive deletion. **Every Claude call** is logged in `llm_calls`, with tokens and cost and no content.
- **privacy-notice.md:** the reviewer's wording, with your shorter Anthropic deletion sentence.

**How you can check it** (after deploying): see the test list in chat.

**Questions for you**
- The new short messages to you, after you tap a button (for example "Declined K7P2 and deleted their answers. Please delete their Tally submission…"), are in `supabase/functions/_shared/texts.ts`. Tell me if you want different wording.
- Paste the reviewer's new consent-box sentence and the field hint into Tally (texts in chat).

**Decisions that change the plan**
- A small new table, `used_codes`, holds only issued codes, so a code is never reused.
- Sonnet calls use Anthropic's automatic fallback: if a request is declined, it is retried on another model, and the model actually used is logged.
- Anthropic's written confirmation: Martin decided it isn't required for this pilot (the reviewer listed it as a launch condition).

## 29 October 2026 – Step 2 (sign-up): preparation, not built yet

**What changed**
- New database update (`20261029130000_signup_other_answers.sql`): three encrypted columns in signups, for the typed allergy "Other" answer, the typed diet "Other" answer, and the list of ingredients to exclude worked out from them. Not pushed yet.
- data-model.md: signups now lists those three columns.
- privacy-notice.md: "Telegram account details" now says we store your ID and username only, not your display name. "Last updated" is now 29 October 2026. The public Google Doc copy needs the same change.

**How you can check it**
- After `supabase db push --linked`, Table Editor → signups shows `allergies_other`, `diet_other` and `exclusions_other`.

- Pushed by Martin: the three new signups columns are in the database.
- Automated "Other" answers, approved by Martin: privacy-notice.md ("Who can see it" and the transfers sentence), build-brief.md (decisions list), data-model.md and scripts.md (sign-up section, with one new draft question for the person) now describe it. New database update (`20261029140000_llm_purpose_exclusions.sql`) adds the cost-log category "exclusions". Pushed by Martin.

- Tally draft (not published): new "What we collect" paragraph; all 14 EU allergens with "Crustaceans (shellfish)"; the AI sentence in both explicit-consent boxes; a hidden, required "Which other allergies or intolerances?" box shown only when allergy "Other" is ticked. Claude stopped before finishing the diet part, because the editor kept misbehaving. Left for Martin: re-add the diet "Other" option, delete two stray text lines ("Which other dietary pattern?" and "/short"), add the hidden "Which other dietary pattern?" box with its condition, and optionally restore the blank line before "Who sees it". Then preview and publish.

- Martin finished the diet part and published form v0.4. Read-only check by Claude: all changes are live, but "Vegan" appears twice, and the "Your choices" paragraph no longer has the sentence about the right to see, correct or delete data and to complain to the Garante.
- Approved step 2 wording is now in scripts.md (nudge, time zone city, photo tip, expired code, unknown-code report, waiting list). The form takes "about 4 minutes", not 2.
- Cap of 15 is a warning only: Martin always decides, and is told once 15 are approved (scripts.md and build-brief.md updated).

- Martin fixed the duplicate "Vegan" and restored the rights sentence. The Tally form refuses a second submission with the same code, so a forwarded link is blocked at the form. The one remaining case (a friend submits first) is handled by a new [That wasn't me] button, approved and added to scripts.md.
- Reviewer's focused review received (29 October 2026): consent-based approach viable, with launch conditions and wording repairs. Summary and actions in chat.

**Questions for you**
- Approve applying the reviewer's wording to privacy-notice.md and scripts.md.
- Launch conditions to resolve with Anthropic before anyone else signs up: written confirmation that the contract covers special-category data, the erasure-request route, which Anthropic entity your account is with, and a transfer assessment.
- Approve the wording of the new follow-up question in scripts.md.

**Decisions that change the plan**
- Tally form v0.4, approved: new "What we collect" paragraph (no receipt image stored, display name not stored), all 14 EU allergens, and a short required text box after "Other" for allergies and for dietary pattern.
- Before launch, only the value of `ANTHROPIC_API_KEY` changes (to the Tavola live key). The name stays the same.

## 29 October 2026 – Step 1 (setup): done

Checked by Martin: all tables visible in Table Editor with no RLS warnings, the settings row shows both model names, the bot echoes "hello", and `/testwrite` and `/testdelete` added and removed the test row in events.

## 29 October 2026 – Step 1 (setup): built, waiting for your check

**What I built**
- A git repository on your Mac only (no GitHub), with a `.gitignore` that keeps secrets, local settings and real receipts out of it. Nothing is committed yet.
- The Supabase command-line tool, version 2.122.0, installed with Homebrew from Supabase's official source.
- All the tables from the data model in one setup file (`supabase/migrations/`), including habits, consumption estimates, the two technical tables, the model names in settings (Sonnet 5.5 and Haiku 5.5), and an extra small table for the anonymous leaver rows. Row-level security is on for every table with no way in through the public API.
- Deleting a participant deletes everything about them. Cost-log rows stay, but lose the link to the person.
- The bot (`telegram` function): it checks that each message really comes from Telegram, answers at once, handles each message only once, and for now talks only to you. It echoes your messages, and `/testwrite` and `/testdelete` add and remove a test row. Message text is never stored or logged.
- A one-off helper (`set-webhook`) that connects the bot to Telegram using the secrets in Supabase, so the token never goes into a browser.

**How you can check it**
1. Send "hello" to the test bot. It answers "Echo: hello".
2. Send `/testwrite`, open Table Editor → events, and see the test row.
3. Send `/testdelete` and see it disappear.
4. In Table Editor, no table shows an "RLS disabled" warning.

**Questions for you**
- None blocking. The code hasn't been run yet; the first real check is when you deploy it.

**Decisions that change the plan**
- The anonymous leaver rows go in their own small table (`metrics_leavers`), because they don't fit the date, event and count shape of `metrics_daily`.
- Until `OWNER_TELEGRAM_ID` is set, the bot answers `/myid` with the sender's own Telegram ID, so you can find yours without a third-party bot. After that it ignores everyone but you, until sign-up is built in step 2.
- Step 2 now includes a small Claude call (Haiku): sorting the breakfast "Something else" answer. So the Anthropic key is needed in step 2, not step 3.
