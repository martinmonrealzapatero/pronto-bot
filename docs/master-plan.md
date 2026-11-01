# Pursuing Branch 1 – Testing the Value of the Idea

Action plan for validating the core loop: *receipt in → fridge list → what to cook tonight → what to buy next.*

## The question this branch answers

Does a person with a supermarket-aware fridge model actually change what they cook and buy, and do they keep using it when it asks for a small amount of effort? Everything below exists to answer that, not to build a finished app.

## Core loop being tested

1. The user sends a receipt (photo, PDF or screenshot).
2. Claude turns it into a fridge list with categories, quantities and estimated shelf life.
3. Each day, the user gets 2–3 meal options scaled to their household, with a one-line reason for each.
4. Tapping an option sends the recipe, split into "you have" and "you need to buy".
5. Weekly: a summary and a "buy this next" list where every item has a stated reason.

## Hypotheses and success thresholds

Write these down before the pilot so the goalposts can't move. The numbers are starting guesses, not proven benchmarks.

- **Receipts keep coming:** at least 60% of households still sending receipts in week 3. A drop-off here is itself a finding: it shows why a retailer data link is needed.
- **Suggestions are acted on:** at least 3 meal taps per household per week.
- **Waste goes down:** fewer items thrown away than each household's own baseline, asked about before the pilot starts.
- **Real value:** 40% or more answering "very disappointed" to "How would you feel if this stopped?"

## Step 0 – Test receipt reading (this week, before any bot)

Goal: find out how well Claude reads a real Italian receipt before building anything around it.

- Photograph one or two of your own physical receipts (Esselunga, plus Lidl or Conad if possible).
- Photo tips: lay it flat in good light, capture every line, avoid glare and shadows. For a long receipt, take two or three overlapping photos. Thermal paper fades, so photograph it soon.
- Cover or crop the loyalty card number and any card digits before sending.
- Send the photos to Claude and review the output together: item names, quantities, weighed items, discounts, non-food items, and shelf-life estimates.
- Record where it struggles. If it works well, the rest is plumbing. If it doesn't, fix this first.

## Step 1 – Decisions and prep (1–2 days)

- Write down the hypotheses and thresholds above.
- Draft the consent text and a short privacy notice in English: what is collected, that receipts are processed by an AI service, how long data is kept, and how to delete it. Have someone qualified review it.
- Start a recruit list of 15–20 people so 10–15 get onboarded. Good sources: flatmates, friends, university and coworking communities, expat groups. Screen for people who shop weekly, cook at least three times a week, and use their supermarket's app.
- Bot name: Pronto (decided).

## Step 2 – Build the minimum bot (week 1)

Channel: Telegram bot (fast to build, rich buttons, no per-message cost as far as currently known; recheck terms).

Build in this order so each piece is usable as soon as it exists:

1. Create the Telegram bot with BotFather.
2. Receive a receipt (photo or PDF), send it to Claude, get structured items back.
3. Store items in a fridge table with default shelf lives by category.
4. Build a review queue where you check low-confidence items before they go live.
5. Onboarding form → profile table. A bot can't message anyone until they press Start, so end the form with a personal deep link that connects them to the bot and ties their answers to their account.
6. Daily suggestion message with buttons.
7. Recipe sent on tap, with "you have / you need to buy".
8. Weekly summary and check-in.

## Onboarding form (about 3 minutes)

- **Household:** adults, children and their ages, default servings.
- **Restrictions:** allergies, intolerances, diets and dislikes for anyone in the household. Allergies are a hard filter on every shared meal.
- **Cooking reality:** nights per week they cook, weekday time available, skill level, equipment.
- **Preferences:** favourite cuisines, how adventurous, leftovers or not.
- **Shopping:** usual supermarket, optional weekly budget.
- **Consent:** what is collected, AI processing of receipts, retention and deletion.

## Daily message design

Around 18:30, each household gets 2–3 meal options scaled to their servings, each with a reason (for example, "uses the spinach that expires tomorrow").

- Buttons: the options, plus **Ate out**, **Skipped**, **Cooked something else**, and **Change headcount**.
- "Cooked something else" is essential, otherwise people tap a wrong option and the fridge data drifts.
- A tap logs the plan, not the outcome. Catch drift with a quick weekly check-in.
- Tapping a meal sends the full recipe: title, time, servings, ingredients split into "you have" and "you need to buy", short steps, and buttons for **Start cooking**, **Swap this** and **Not cooking this**.
- Generate all options' recipes ahead of time so the tap feels instant.
- Run an automatic allergen check against the household profile before anything is sent, and sanity-check quantities and cooking times by cooking a few recipes yourself.

## Rules for "buy this next"

Every suggestion must come from a stated rule and show its reason in one line.

1. **Meal gaps:** ingredients missing for meals they're likely to cook (works from week 1).
2. **Running-out staples:** repeat purchases whose usual lifespan has passed (needs 3–4 weeks of data).
3. **Balance and variety:** for example, no fresh vegetables left. Phrase as suggestions, not nutrition advice.
4. **Constraints:** allergies, preferences, household size and budget filter everything.
5. **No duplicates:** never suggest what the fridge model says they already have.

Also: phrase as a check ("You may be out of milk. Worth checking."), track how often users reply "I already have it", and never push promotions silently. In the first weeks rely on meal gaps and duplicate avoidance only.

## Step 3 – Dogfood (days 5–10)

Run it on yourself and one or two flatmates for 3–5 days. Fix what breaks before strangers see it. Cook at least a few suggested recipes to check quantities and timings.

## Step 4 – The pilot (3 weeks)

- **Week 1:** onboard everyone and watch receipt submissions closely.
- **Weeks 2–3:** let it run and make fixes only, no new features.
- **Each week:** a 5-minute check-in. At the end, 2–3 longer interviews.
- **At the end:** compare results with the thresholds and decide whether to continue, change the loop, or pitch a supermarket.

## What to leave out of the pilot

Social feed, user-created recipes, calorie tracking, health-app integration, product info pages, data monetization and a native app. None of these tests the core question.

## Open decisions

- Which supermarket to pitch later (Esselunga is the best pitch fit; Lidl has the strongest data access; decide after seeing which chains' shoppers actually stick with it).
- Telegram versus WhatsApp if recruiting stalls among busy families.
- Bot name: Pronto (decided).

**Review point:** sign-ups are approved manually for now (maximum 15). Revisit after the first week of dogfooding. If auto-approval is introduced, update the privacy notice wording first.

## Immediate next action

Photograph a physical receipt, cover the personal numbers, and send it to Claude for the Step 0 test.

## Pilot spec – running decisions (living section)

Every decision made for the pilot is recorded here and used to shape later outputs. Update it as things change.

### Status

- **Step 0 (receipt reading): passed.** A physical Esselunga receipt (43 lines, €101.21 total, €10.92 in Fidaty discounts) was read correctly; the lines reconciled exactly to the total.
- **Test household:** the founder, 1 person, as the first dogfood user. Pilot name: Project Tavola. Bot name: Pronto. Purchase date for the first test basket: Thursday 22 October 2026.

### Design principles

- **Minimize user input, maximize precision.** Ask only when a fact is uncertain *and* a wrong guess would change a decision. Never ask for something that can be inferred.
- **Target: 2 or fewer prompts per receipt,** trending toward zero by week 3.
- **Err on the side of caution:** if a user skips a question about a perishable, assume the shorter shelf life and say so.
- **Every suggestion shows its reason** in one line, including "buy this next".
- **Tap, don't type:** daily messages use buttons, always including *Ate out*, *Skipped* and *Cooked something else*.

### Receipt-reading findings to design around

- Only about 6 of 41 food lines state a size. Most quantities must be inferred.
- Cryptic abbreviations are common (e.g. beef tartare, minced beef, prosciutto, fresh soup). Some items are ambiguous (e.g. dry vs ready-made couscous).
- Loyalty-point lines ("Punti Fragola") are not products and must be dropped. Discount lines attach to the item above.
- Repeated items appear as separate lines and must be merged.
- Receipts carry no expiry dates, so shelf life is estimated by category until a partner supplies data.

### Quantity handling (layered)

1. Parse sizes printed in the item name (e.g. GR700, 150G, x6).
2. A shared product dictionary that learns from confirmations.
3. Category defaults shown as "1 pack", not invented weights.
4. Just-in-time one-tap questions, only when a recipe needs the number.
5. A single photo of labels for high-risk items (raw meat, fresh pasta) to capture weights and use-by dates.
6. Retailer catalog data later, via a partnership.

The fridge tracks packs with a status (full, partly used, low, gone), not precise grams. Estimate weighed items from price ÷ price per kilo where known.

### Perishables and safety

- Raw meat and fresh filled pasta get the highest priority and a "use first" alert.
- Add a **Freeze it** button for surplus meat, which extends its life and improves data accuracy.
- Do not suggest serving beef tartare raw unless the pack says it is suitable; otherwise offer a cooked alternative.
- Run an allergen check against the household profile before any recipe is sent.

### Metrics to track

- Receipts sent per household per week.
- Meal taps per household per week.
- Questions asked per receipt, and corrections made per receipt.
- Items thrown away versus baseline.
- "Very disappointed if this stopped" share.

### Open questions

- Does Esselunga's virtual receipt carry more detail than the paper one (weights, item codes)? Test on the next shop.
- How do Lidl and Conad receipts compare?

### Next steps

1. Write the receipt-extraction spec: output format, the prompt, and the rules for when to ask a question.
2. Create the Telegram bot and wire receipt photos to the extraction.
3. Draft the sign-up form and consent text in English.
4. Dogfood on the founder's own shopping for 3–5 days, then recruit.

## Receipt-extraction spec (v0.1)

Turns a receipt photo or PDF into fridge items with the fewest possible questions to the user. The worked example is the real Esselunga receipt from 22 October 2026.

### Pipeline

1. **Read** the receipt: store, date, every line with its price, discount lines and the printed total.
2. **Clean:** drop loyalty-point lines ("Punti Fragola") and non-food lines (bags). Attach each discount line to the item above it. Merge repeated items into one record with a pack count.
3. **Interpret:** expand abbreviations, assign a group, and parse any printed size (GR700, 150G, x6).
4. **Estimate:** storage place, use-by window by group (shorter end by default), and status (full).
5. **Reconcile:** the sum of lines minus discounts must equal the printed total. If it doesn't, flag the receipt for review instead of guessing.
6. **Decide questions** using the rules below (maximum 2 per receipt).
7. **Send** the user a short confirmation, and put low-confidence items in the review queue.

### Item record (one per product)

```json
{
  "raw_text": "B.AD/TARTARE SCOTTONA",
  "name": "Beef tartare (scottona)",
  "group": "raw_meat",
  "pack_count": 1,
  "pack_size": null,
  "size_source": "unknown",
  "storage": "fridge",
  "est_use_by": "2026-10-23",
  "shelf_life_source": "category_default",
  "price_eur": 5.50,
  "discount_eur": 0,
  "status": "full",
  "confidence": 0.7,
  "ask": {"type": "photo", "reason": "raw meat, no pack date"}
}
```

Field notes: `size_source` is one of printed, dictionary, photo, user or unknown. `shelf_life_source` is category\_default, pack\_date or dictionary. `ask` is null when nothing is needed.

### Groups and starter shelf-life defaults

These are starter assumptions to validate against pack dates and official food-safety guidance. They are not verified facts. When unsure, use the shorter end.

- **raw\_meat** (tartare, mince, chicken): 1 to 2 days
- **cured\_meat** (sliced prosciutto): 3 to 5 days once opened
- **fresh\_pasta** (filled pasta): pack date, default 3 days
- **chilled\_ready** (soups, fresh sauces, pesto, ready dishes): pack date, default 3 days
- **steam\_veg** (pre-cooked vegetables): pack date, default 3 days
- **leafy** (rocket): 2 to 3 days
- **fruit\_veg\_hardy** (apples, kiwi, mandarins): 1 to 3 weeks. Avocado and bananas depend on ripeness
- **dairy** (skyr, cheese): pack date; hard cheese keeps weeks
- **eggs:** 3 to 4 weeks
- **bread:** about 3 days
- **pantry** (dry pasta, passata, drinks): months
- **non\_food** (bags): ignore

### When to ask (minimal-input rules)

- Ask only when the item is uncertain **and** a wrong guess would change a decision (safety, or tonight's recipe).
- Never ask about pantry items, drinks, fruit, non-food lines, loyalty lines, or anything the product dictionary already answers.
- Group questions: a single photo request covers every high-risk item on the receipt (raw meat, fresh pasta).
- Use one-tap options for ambiguity (for example couscous: dry or ready-made chilled).
- Maximum 2 prompts per receipt. If more are needed, rank by risk and default the rest.
- Never repeat a question the user ignored. Apply the cautious default (shorter window) and say so.
- Ask for a quantity only at the moment a chosen recipe needs it.

### Draft prompt for receipt reading

```
You read supermarket receipts for a fridge-tracking assistant. The input is a photo or PDF of a receipt, usually Italian.
Return JSON only, following the schema provided.
Rules:
- Ignore personal data such as loyalty card numbers and payment details.
- Drop loyalty-point lines and non-food items (bags). Attach each discount line to the item above it. Merge repeated items into one record with pack_count.
- Expand abbreviations, but never invent sizes or weights. If a size is not printed, set pack_size to null and size_source to "unknown".
- Assign one group from the list provided and a storage place.
- Estimate use-by from the group defaults, choosing the shorter end of the window.
- Check that the sum of lines minus discounts equals the printed total, and set receipt.total_check to true or false.
- Set confidence below 0.8 when an item's meaning is a guess.
- Add an "ask" only when the item is uncertain and a wrong guess would change a decision. Maximum 2 asks per receipt.
- Do not give medical or nutrition advice.
```

### Worked example (real receipt, 22 October 2026)

- **ESSEL.RAVIOLI ERBETTE + SCONTO FIDATY 30%:** fresh\_pasta, €2.69 less €0.81. Covered by the grouped photo request.
- **B.AD/TARTARE SCOTTONA:** raw\_meat, 1 pack. Reported use-by is about two weeks, far longer than the other raw meat. Covered by the grouped photo request.
- **NAT.TRITA SCELTA ATP:** raw\_meat (minced beef). Covered by the grouped photo request.
- **MUTTI PASSATA GR700:** pantry, 700 g printed. No question.
- **UOVAX6 ESS. BIO (two lines):** eggs, 2 packs of 6. No question.
- **MILA SKYR COCCO (three lines):** dairy, 3 packs merged, with their discounts. No question.
- **COUS COUS VEG:** ambiguous at first read (dry or chilled ready dish). Confirmed as a chilled ready dish, so it now goes in the product dictionary. One tap on first sight.
- **SKIPPER MIRTILL.SZA:** drink, guessed as blueberry with no sugar. No question, because it is low consequence.
- **PUNTI FRAGOLA 30:** dropped as loyalty points.
- **NP SACCHETTO COMPOST.LE:** dropped as non-food.
- **BANANE \*:** fresh produce, weight unknown. No question.

Reconciliation check: 43 lines total €112.13, minus €10.92 in discounts, equals €101.21, matching the printed total.

Prompts for this receipt: **2**. One photo request covers the 7 high-risk items (4 raw meat, 3 fresh pasta). One tap resolves the couscous.

### Acceptance tests before recruiting

- Test on 5 to 10 receipts, including at least one virtual receipt and one from another chain.
- Starting targets, to adjust: reconciliation passes on at least 95% of receipts; group and name correct on at least 95% of spot-checked lines; at most 2 questions per receipt.
- Log every correction you make. Corrections feed the product dictionary.

### Open points

- Does the Esselunga virtual receipt contain weights or item codes?
- Couscous is confirmed as a chilled ready dish. Still to confirm: the "Skipper" item, and the exact printed use-by dates. First readings from this shop: the fresh pasta lasts about 10 days and the raw meat 3 to 4 days from purchase, except the beef tartare at about two weeks. That is longer than the starter defaults, which are deliberately cautious, so keep the defaults until more packs have been checked. The tartare shows that a single raw\_meat group is too coarse, since shelf life ranges from days to weeks within it. A printed date must always override the default.

## Pre-build checklist (before the Telegram bot)

Six things must be settled before any code is written, because each one shapes what the bot stores or says. The rest can run in parallel with the build.

### Must finish before any code

1. **Validate the extraction spec** on 5 to 10 receipts in chat, including a virtual receipt and one from another chain. Pass means totals reconcile and no more than 2 questions per receipt.
2. **Script every conversation flow:** onboarding via a personal link, receipt received, confirmation, label-photo request, daily message, recipe message, weekly check-in, and error cases (not a receipt, unreadable photo, totals don't reconcile).
3. **Fix the data model:** households, users, receipts, items, product dictionary, suggestions, meal log, corrections.
4. **List the events to log from day 1:** receipts sent, questions asked, answers and ignores, corrections, meal taps, freeze taps, "I already have it" replies. Metrics cannot be added retroactively.
5. **Decide consent and deletion:** what is stored, for how long, whether receipt photos are deleted after extraction, a way to leave and delete (the bot recognises "I want to stop" in plain words and confirms once, with email as a backup), and the disclosure that receipts are processed by an AI service. Have it reviewed by someone qualified.
6. **Decide the stack and limits:** where the bot runs, the database, the scheduler, and a Claude API key with a spending cap.

### Can run in parallel with the build

- Onboarding form in English, ending in the personal bot link.
- English copy for each message flow.
- A review queue for low-confidence items (a spreadsheet is enough to start).
- Recruit list (comfortable in English): weekly shoppers who cook at least 3 nights a week and use their chain's app, noting which chain each person shops at.
- Daily-message and recipe prompts, including the allergen check and safety rules (for example, serve tartare raw only if the pack says it is suitable).
- Dogfood plan: the founder alone for 3 to 5 days. Sign-up is then open to friends of friends through the bot's public link, with Martin approving each one (maximum 15). During the dogfood, compare the fridge list with your real fridge every few days and note which food groups drift most (breakfast and snack foods are the likely ones).

### Decisions needed from the founder

- Pilot language: English (decided).
- Target pilot start date.
- Receipt photos: not stored (only a Telegram file reference, kept until the list is confirmed or 48 hours pass). The extracted text lines and fridge items are kept, with card and loyalty identifiers stripped (decided). Items, logs and onboarding answers are kept during the pilot and for 60 days after it ends, then deleted or turned into anonymous totals (decided).

## Consent and privacy notice

Consent is given by ticking the boxes on the sign-up form (Tally), including the separate optional boxes for allergies and dietary pattern. The participant-facing privacy notice is linked below. Status: waiting for review by a qualified person before anyone is onboarded.

Sign-up form (Tally, includes the customer-type questions): [Pilot Sign-up Form – Tally (draft v0.3)](https://claude.ai/artifact/Cjq13vtsxpzWzgREKLAhTc). Status: draft, being built in Tally.

Bot conversation scripts and events to log: [Pronto Conversation Scripts (draft v0.1)](https://claude.ai/artifact/TjWm6WR8y6hWyUbUxtKaFU). Status: draft, ready for you to read through.

Database tables, retention and deletion jobs: [Pilot Data Model (draft v0.1)](https://claude.ai/artifact/KiiDFNy749rMfNDc8x7sfB). Status: draft, ready to read through.

Build brief for Claude Code (stack, build order, rules that must not be broken): [Pronto Build Brief for Claude Code (draft v0.1)](https://claude.ai/artifact/PXTjEzTja71FC4YPZukcNs). Status: draft, receipt image decision made (no images stored).

Participant-facing privacy notice (the page the form links to): [Project Tavola – Privacy Notice](https://claude.ai/artifact/Pd3bHX8iCH9jg96Hh4DYf5). Status: written, waiting for the placeholders and the reviewer's feedback.

Public copy of the privacy notice (what participants read; the Tally form and the bot link here): https://docs.google.com/document/d/17C6XPpp8Dcy\_BtVXnA43Zf122FfDXGzcKK2NIJejsbw/edit?usp=sharing. The Claude doc above is the source. Re-paste its text into this copy whenever it changes. The sign-up form is at https://tally.so/r/Eqk4l4.

**Telegram bots:** test bot @pronto\_test\_tavola\_bot (used while building and testing); public bot @pronto\_tavola\_bot, with the link https://t.me/pronto\_tavola\_bot to share at launch. Each has its own token, kept only in the password manager and never in documents or code. The public bot's settings (description, about text, groups disabled) are applied once the test bot is ready.

**Telegram's bot developer terms (checked 26 October 2026):** a bot must have an easily accessible privacy policy, so set the public notice link as the privacy policy in BotFather for both bots. The terms also require: collecting only what the bot needs, never using data to build datasets or train models, deleting user data on request and when it is no longer needed, encrypting user data at rest with the key stored separately, running the bot in a reasonably secure environment, and telling users about any breach. These go into the build brief and the breach procedure.

## Still pending

The sign-up form is being built in Tally. These items are waiting before it can be sent to anyone.

- **Fill the form placeholders:** \[PILOT END DATE\] (deferred until closer to launch), \[HOSTING AND DATABASE PROVIDER\] (after hosting is chosen; Supabase in an EU region is the current recommendation), \[LINK TO FULL PRIVACY NOTICE\] (the page now exists, see the link above; it must be shared so participants can open it), and the bot link (no longer a form placeholder: the bot hands out the form link itself, and you share the bot's public link).
- **Reviewer sign-off** on the sign-up form text and the privacy notice.
- **Accounts:** Telegram bot (BotFather), Anthropic API key with a spending cap, Supabase project in an EU region.
- **Next shop:** switch on Esselunga's virtual receipt and send both the virtual and paper versions.
- **Read the conversation scripts** and flag anything that doesn't sound right.
- **Do not contact recruits yet:** wait until the bot works and the reviewer has signed off.

**Before launch (reminder):** the privacy notice's public copy.

- Fill `[PILOT END DATE]` and name the host of the bot's own server in the notice.
- Update "Last updated" and freeze the text.
- Export the notice to Google Docs and set it to "Anyone with the link can view" (the Share option on the Claude doc isn't available).
- Test the link in a private window where you're not signed in to anything.
- Put that link in the Tally form's `[LINK TO FULL PRIVACY NOTICE]` line and in the bot's privacy reply.
- Keep a dated copy of the version shown. Re-export whenever the notice changes.

**Reminder to Martin (28 October 2026): update the public Google Doc copy of the privacy notice.** It is out of date. Since it was exported, the Claude notice changed: the receipt-image wording (no image is stored, only a Telegram reference kept until the list is confirmed or 48 hours pass), the Tally technical-data line, the transfers sentence, and the "Last updated" date (now 28 October 2026), the breakfast-habits line in "Your settings in the bot", and the new deletion-list wording (receipts as extracted text, no photos). Copy the full text of the Claude notice into the same Google Doc, so the link stays the same, check the date, and open the link in a private window to confirm it loads signed out. Do this before launch, and again after any later change. Optional wording fix while you are there: say that Telegram shows the bot your name, but only your ID and username are stored.

## Deletion routine

Whenever data is deleted, follow all of these steps. Deleting in one place is not finished until the others are done.

- **Tally sign-up answers:** open the form's Submissions tab, select the rows (check the code column first), delete them, then **empty Tally's Trash**. Tally says that removes the data from its live systems within an hour, and its backups are kept for 15 days. The privacy notice promises 90 days.
- **Exports:** delete any CSV you downloaded. Treat exports under the same deadline as the data.
- **Supabase (once the bot exists):** delete the person's receipts, items, logs and settings, and the link between their code and their Telegram account.
- **Declined or unused sign-ups:** delete within 7 days.
- **Someone leaves:** delete everything, and confirm to them. Email requests follow the same steps.
- **After the pilot:** delete or anonymise everything 60 days after it ends, in Tally and in Supabase.
- **Outside our control:** Anthropic keeps API data for up to 30 days under its standard policy, and Telegram keeps chat copies on its own servers. The notice says both.

## Cost controls for the build

Estimated pilot cost for 4 weeks and 10 participants: about $40 to $75, of which the Claude API is about $15 to $40. Stay with Anthropic only, with no second AI provider. Set the Anthropic monthly limit at about $50. Build in these controls, in this order:

- **Code first, model second:** reconciliation, shelf-life defaults, the product dictionary, the allergen filter, scheduling and button handling never call a model.
- **Model routing:** the larger Claude model for receipt reading, meal options and recipes, and free-text requests. A smaller Claude model for simple wording, such as the weekly summary and short clarification messages, and for classifying a free-text request. Check the smaller model's current price when building. Anything that might be a request to leave the pilot goes to the stronger model or to Martin, never ignored.
- **Prompt caching:** put the long fixed instructions first and cache them. Cached input is billed at about a tenth of the normal rate. It helps most for the daily batch, which goes out at the same time for everyone.
- **Batch pricing:** use the batch interface (about half price) for work nobody waits on, such as weekly summaries.
- **Short output:** compact JSON, tight length limits, and no extended reasoning for simple tasks.
- **Images:** resize receipt photos to what is legible. Do not crop away item lines.
- **Watch it:** log the tokens and cost of every call, and compare with this estimate after the dogfood week.
- **Later, not now:** masking card digits and barcodes before an image is sent to the AI would reduce both tokens and what the AI sees. It adds complexity, so decide after the dogfood week.

**Reviewer follow-ups (first-pass review, 25 October 2026):**

- **Form tool (Tally):** the form has moved to Tally. Tally confirmed in writing on 26 October 2026 that its data processing agreement applies on all plans, including the free plan (keep the email). Before anyone signs up, run the conditional-logic and cookie tests, keep email notifications off, and calendar the manual deletion of sign-up answers 60 days after the pilot ends.
- **Providers:** accept Anthropic's Commercial Terms (which include its data-processing agreement) and Supabase's agreement, and keep evidence. Anthropic's processing location is now in the privacy notice (stored in the United States, processed in several regions, per its own help page). Still confirm its Data Privacy Framework status. The database host (Supabase, Frankfurt) is now in the notice. The host of the bot's own server still has to be named in the notice once it is chosen.
- **Paperwork:** write an Article 30 record, a DPIA (required if the allergy questions are used), and a breach procedure.
- **Verify before promising:** the photo deletion is automated and logged, what is sent to Anthropic, and that logs keep only the type of each request.
- **Decisions for you:** keep "you don't need to hide anything on your receipts", or restore cover-the-digits advice; and whether a clear request to leave is carried out at once, with a question only when unclear (the reviewer's advice, which differs from the scripts).
- **Make the scripts' withdrawal flow match the notice: a clear request to leave is carried out at once, with a question only when it is unclear**.
- **Nice to have:** an Italian version of the notice, and a test of exporting one participant's data.

**Internal reporting rules (not in the participant notice):** report only groups of at least 5 people, and merge or leave out smaller ones. Never publish two attributes crossed together (for example household type with main supermarket). Before publishing any result, check it against what the audience already knows about the participants, and merge or drop it if someone could still be singled out.
