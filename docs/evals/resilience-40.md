# Forty hard users and a hidden real kitchen (13 November 2026)

**The question:** does Pronto keep people, and keep its list honest, when they log badly, eat differently from what they said, use the app irregularly, or get annoyed?

Plan: docs/plans/resilience-plan.md. Cases: docs/plans/edge-cases-40.md. Rules fixed before the first run: docs/plans/sim-preregistration.md.

## How it was tested

- **The real kitchen.** Each of the 40 cases lived 28 simulated days with a hidden real kitchen that Pronto never sees:
  - breakfasts that differ from setup;
  - eating out;
  - guests and flatmates;
  - forgotten or late receipts;
  - market food with no receipt;
  - food going off.
- **What Pronto learns.** Only what the simulated person sent or tapped, through the real app and Pronto's real code.
- **Who answers for the AI.** Pronto's AI calls were answered by a fixed stand-in, so runs repeat exactly and cost nothing. This tests Pronto's code and rules, not its wording.
- **A separate language check.** A real stand-in model answered the router for 16 hard sentences: angry, sarcastic, vague, "clear everything", "too many messages".
- **Before and after.** Today's Pronto (the frozen copy before these changes) was compared with the new one on:
  - seeds 1 to 3 for all 40 cases;
  - 10 cases held out (never looked at while fixing);
  - fresh seeds 4 and 5 at the end;
  - patience costs halved and doubled.

## Results (all 40 cases; seeds 1 to 3, then fresh seeds 4 and 5)

| | Before | After | Fresh seeds, before → after |
|---|---|---|---|
| Still using the app in week 4 | 34% | **89%** | 36% → 91% |
| Held-out cases still using it | 57% | **97%** | 55% → 95% |
| Ideas that could really be cooked | 89.3% | 92.0% | 88.6% → 92.4% |
| Foods on the list that are really there (precision) | 0.88 | 0.91 | 0.86 → 0.91 |
| Real foods that are on the list (recall) | 0.51 | **0.65** | 0.49 → 0.65 |
| Ideas messages per active day | 0.91 | 0.89 | 0.90 → 0.90 |
| Taps and messages needed per active day | 1.99 | **1.55** (−22%) | 1.96 → 1.56 |
| Questions seen per person per month | 31 | **19** | 30 → 19 |
| Questions repeating what they had just said | 0.29 | 0.12 | 0.24 → 0.13 |
| Days with more than 2 messages from Pronto | 8.1 | **3.2** | 7.9 → 3.2 |

### Against the bars set before the first run

**Met:**
- Retention is higher, including the held-out cases and the fresh seeds.
- Effort is lower.
- Repeated questions are fewer.
- Ideas per day are still at least 80% of the baseline (98%).
- Recall stayed above its floor; it rose by 14 points.
- All 67 tests pass.

**Not met:**
- **Idea fit +15 points:** it rose 3 points. The baseline was already 89%, so +15 was impossible; the bar was set before the baseline was known.
- **Precision +10 points:** it rose 3 points.
- **Retention at half patience costs:** when people are twice as patient, both versions keep almost everyone (95% before, 92.5% after, a difference of 2 people). At double costs the gain holds (0% → 12.5%).

**What this means:** most of the gain comes from Pronto asking and sending less. Very patient people don't need that, impatient people do. The patience model is our assumption, not a measurement. The pilot will show how real people behave.

## What was built

- **How sure Pronto is about each food** (`belief.ts`), worked out from:
  - the food's age (from the receipt date);
  - its kind and how much is left;
  - when the person last confirmed it;
  - how often this person tells Pronto things at all.

  Probably-gone foods are never used for ideas. Unsure ones are used only when there's little else, and then the idea says "if you still have…". Only the time a food was last confirmed is stored (`items.checked_at`).
- **Ideas always come first.** At most one optional line about at most 2 foods rides on them: "Not sure you still have the spinach", answered with one tap. There are at most 3 questions a week and 1 a day, shared with the other questions.
- **Message budget:**
  - The lunch question is asked at most once a week, only when fresh food is due.
  - The morning "use today" comes only for meat or fish (everything else is on the evening ideas).
  - The label photo is asked at most once a week, and never again after two skips.
- **Fixing mistakes:**
  - [Something's missing] under every set of ideas: tap the foods you don't have, and new ideas follow.
  - "I don't have that" or "already ate it" right after ideas: the same one-tap picker.
  - Repeated or angry complaints about the list: one plain sentence and the two quick fixes ([Quick check], [Mark old fresh food as gone]), plus [Report it].
- **Whole-list messages:**
  - "I threw everything away", "my fridge broke" and "everything on the list is gone" offer to mark the fresh food gone, with Undo for 24 hours. The cupboard, drinks and freezer stay.
  - "Update my fridge", "ate most of the stuff", "used some veg" and "I haven't updated this in ages" start a quick check of the foods Pronto is unsure of. For "veg", it asks only about vegetables.
- **"Too many messages"** says what Pronto now sends and offers a pause. Before, it paused straight away.
- **Fridge screen:**
  - Unsure foods say "still there?".
  - Probably-gone foods move to "Check these first", with [Quick check] and [Mark old fresh food as gone].
  - "Still have it" on bread or sturdy vegetables past Pronto's estimated date makes them usable for 2 more days. Raw meat and fish, fresh pasta, ready meals and soft dairy stay out.
- **Small fixes:**
  - [Some left] no longer turns an unopened pack into "opened".
  - Food from a late receipt is aged from the printed date.

**No new AI calls.** Everything above is code with fixed wording. The privacy notice is unchanged: no new kind of personal data.

## Language check (real stand-in model, 16 sentences)

**Handled correctly:**
- angry, sarcastic and "why do you think I have chicken??" (the list fixes);
- "nope, no spinach here" (taken off);
- clear-everything sentences (confirm first);
- "I'm so done with this app" (pause or leave);
- the vague updates (quick check).

**Fixed during the check:**
- "Too many messages" had been paused at once without asking. It now explains and offers a pause.
- "I haven't updated this in ages", and checks just asked for, had found nothing to ask about.
- A complaint with no recent ideas had got only "I can't see what went wrong".

**Left as is:**
- "I don't have that anymore" can be read by the AI as being about the last food mentioned. That's acceptable, and the picker covers it when ideas are recent.

## Known limits

- **Rule-based people.** The simulated people follow rules written by us, with dates and amounts we chose. Bread, mozzarella and broccoli caused most of the remaining wrong ideas. That partly reflects our guesses about how long they really last.
- **The patience costs are assumptions.** Read the retention numbers as a direction, not a forecast.
- **What the pilot should measure:** check-answer rates, [Something's missing] taps, complaints and drop-off by week.
