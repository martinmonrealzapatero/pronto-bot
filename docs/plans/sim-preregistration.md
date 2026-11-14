# Hidden-kitchen simulation: rules fixed before the first run

Written 13 November 2026, before any result was seen. Changing these after seeing results would let the fixes grade themselves.

- **Cases:** the 40 in `simenv/truth/cases.ts` (edge-cases-40.md).
  - Held out: E03, E08, E11, E14, E18, E22, E27, E30, E35 and E40. They are never read while iterating, and are only used in the final run.
- **Patience (`simenv/truth/params.json`):**
  - Starts at 10.
  - Costs, each multiplied by the person's sensitivity:
    - a question seen: 0.3;
    - each answering tap: 0.15;
    - a question about food they reported in the last 2 days: 1.0;
    - an ideas message where no idea is cookable: 1.5;
    - an ideas message where some ideas aren't cookable: 0.4;
    - a day with more than 2 messages from Pronto: 0.5.
  - A cooked idea adds 0.8.
  - Everyone loses 0.1 a day (novelty wearing off).
  - Background churn of 0.4% a day has nothing to do with Pronto.
  - At 0 or below, the person stops using the app.
- **Calibration:**
  - If today's Pronto (the baseline) keeps more than 85% or fewer than 20% of people active in week 4, the starting patience is changed once, before any fix is built, and the change is recorded here.
  - No other parameter changes.
- **How the measures count:**
  - **"Claimed present"** is a food Pronto lists as not gone, not past its date, and not marked "probably gone".
  - **"If you still have" ideas** that miss count as misses, the same as any other.
  - **Effort** is counted per active day.
- **Success bars** (non-held-out cases, seed 1; then held-out cases and fresh seed 2):
  - Idea fit (the share of ideas cookable from the real kitchen) up by at least 15 points.
  - Precision up by at least 10 points, with recall no more than 5 points below the baseline.
  - Ideas messages per active day at least 80% of the baseline. Fewer ideas can't buy fit.
  - Effort per active day no more than 10% above the baseline.
  - Questions repeating something just reported: not higher.
  - Week-4 retention higher.
  - The retention gain still holds when every patience cost is halved and when every cost is doubled.
  - All existing tests pass. No safety or honesty regression.

## Baseline (today's Pronto, seed 1, run 13 November before any change)

**All 40 cases:**
- week-4 retention 25%;
- idea fit 90.1%;
- precision 0.88, recall 0.44 (week 4);
- ideas messages per active day 0.89;
- effort per active day 1.70;
- repeat questions 8;
- 268 person-days over the 2-message cap.

**The 30 non-held-out cases:**
- retention 17%;
- fit 89.6%;
- precision 0.87, recall 0.42.

Averaged over seeds 1 to 3, retention was 17.5% (below the 20% floor), so per the calibration rule the starting patience was changed once, from 10 to 14, before any fix was built. Re-run baseline (seeds 1 to 3, start 14): retention 48.3%, fit 89.1%, precision 0.89, recall 0.55, ideas per active day 0.90, effort per active day 1.72, questions seen 30.9 per person, repeat questions 0.32, over-cap days 8.3 per person. Nothing else was changed.

## Round 3: 40 impatient, random people (fixed 13 November, before the first run)

- **People:** `simenv/truth/people.ts` (R01 to R40).
  - Held out: R04, R09, R14, R19, R23, R28, R32, R35 and R38. They are never read while fixing.
  - Every choice is drawn each day from the person's tendencies:
    - mood (a random walk, pulled towards "annoyed" after a bad experience);
    - opening the app, and lapses;
    - illness, trips, guests, flatmates, the fridge breaking, moving house, a few vegetarian days;
    - breakfast, snacks, shopping days and baskets;
    - receipts and delays;
    - telling Pronto, answering, careless taps;
    - what they write, drawn from 87 sentences in `bank.json`;
    - dinner (idea, own cooking, delivery, eating out or skipping).
- **Impatience:**
  - Starting patience 3 to 9 and sensitivity 1.5 to 4, drawn per person. The patience costs are the same as in rounds 1 and 2.
  - "Bad experiences" are:
    - no idea is cookable;
    - a message Pronto doesn't understand;
    - more than 3 messages from Pronto in a day.
  - On a bad experience, some people quit at once (one-strike); others quit after two within 2 days (rage chance 30%).
- **The loop:** each round uses new seeds (round k uses seeds 10k+1 to 10k+3), so Pronto is always tested on draws it hasn't been fixed for.
  - Fixes must be general rules, never tied to one person.
  - The loop stops when two rounds in a row improve week-4 retention by less than 3 points, or after 5 rounds.
  - The final check uses new seeds 101 to 103, and includes the held-out people.

**Round 3 calibration (applied once, before any fix):** with the old Pronto, only 1.7% of people were still active in week 4. That is below the 20% floor of the calibration rule above, so starting patience was raised once: the default went from 3–9 to 10–16, and the one-strike people from 3–6 to 8–13. Nothing else was changed. Round 0 was then run again.

## Round 4: ideas that use finished food (fixed 14 November, before the first run)

Plan: docs/plans/idea-misses-plan.md (Part D is the agreed shortlist).

- **People:** the same R01 to R40, with two changes agreed with Martin
  before any run: the fridge-breaking and moving-house events are switched off
  (rates set to 0), because they are rare and not something Pronto should be
  built around. Nothing else changes.
- **New measures:** foods-not-there in ideas per person (`misses`), idea sets
  where nothing fits (`noneFit`), food thrown away in the real kitchen
  (`binned`), ideas swapped after an ingredient ✕ (`swaps`).
- **Seeds:** 201 to 203, never used before. Baseline: the code at the commit
  before round 4 (worktree `pronto-r3`).
- **Each fix is measured on its own**, in the order built, against the
  version before it.
- **Bar for the whole round** (all against the baseline on seeds 201 to 203):
  1. misses per person down by at least 50%;
  2. noneFit per person down by at least 50%;
  3. retention up by at least 5 points;
  4. questions per person up by no more than 10%;
  5. binned per person not up by more than 5%.
  A fix that makes 4 or 5 fail, or does nothing for 1 and 2, is undone.
- **Sensitivity:** the final version is also run with the guests and
  flatmate rates halved, to check the gain doesn't depend on my guessed rates.
- **How a person answers an ingredient check:** the same as any other check
  question (answers with their usual chance, truthfully, careless taps
  included). Seeing it costs the same patience as any question. No extra
  willingness is assumed just because the check is next to the ideas.
