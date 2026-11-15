# Round 4: ideas that use finished food (14 November 2026)

Plan: docs/plans/idea-misses-plan.md. Rules fixed beforehand:
docs/plans/sim-preregistration.md, round 4. Seeds 201 to 203, 40 random
impatient people, stub model only. Fridge-breaking and moving-house events
switched off, as agreed with Martin.

## Results

| Version | Retention | Foods not there, per person | Nothing fits, per person | Questions | Food binned | Verdict |
|---|---|---|---|---|---|---|
| Baseline (before round 4) | 55.8% | 1.42 | 0.13 | 11.1 | 12.3 | |
| Ingredient checks on most ideas | 19.2% | 1.12 | 0.09 | 13.8 | 12.5 | Removed |
| Ingredient checks, budgeted, only for doubtful foods | 52.5% | 1.70 | 0.10 | 11.6 | 12.3 | Removed |
| Small fixes + "buying again" | 55.8% | 1.57 | 0.12 | 11.3 | 12.2 | "Buying again" removed |

None of the versions met the bar (misses down 50%, nothing-fits down 50%,
retention up 5 points).

## What we learned

1. **The misses are foods Pronto has every reason to think are there.**
   Ingredient checks asked about the foods Pronto was least sure of. People
   still had them: 75 of 76 answers were "still have it". The foods that
   really were gone were mostly bought days earlier and eaten without a word
   (guests, a big cook, a flatmate, own dinners). Nothing in Pronto's data
   distinguishes them from foods still in the fridge.
2. **Questions are expensive.** Checks on 74% of evening ideas (instead of
   27%) made a quarter of people leave in the simulation. Any new question has
   to replace one, not add one.
3. **"Buying again" fired often** (43 older packs cleared in one run) but
   didn't reduce misses. The misses happen before the next shop.
4. So the information only exists in the person's head. The lever is making it
   effortless to say, at the moment they notice: the [Something's missing]
   button on ideas (already there), saying it in one sentence, the quick swipe.

## What was kept

- **Foods Pronto just heard about count as checked** (used in a meal, opened,
  marked low). Pronto no longer asks "still have the mushrooms?" the day
  after you cooked with them. Repeat questions: 0.14 → 0.13 per person.
- **One pack at a time.** Tapping ✕ on "Protein bread ×2" now finishes one
  pack ("one pack finished, 1 left") instead of both. This was a plain bug.
- **Quick swipe in the Fridge tab.** At most 6 foods Pronto doubts most:
  swipe or tap "Still here" / "Gone" / "Not sure, skip". The simulation can't
  measure it (people there don't use the Fridge screen). In the pilot, every
  answer is counted (event `check_answer`, `where: swipe`, no text).
- **Voice hint.** The message box says "Type, or talk with 🎤 on your
  keyboard" and suggests saying it like to a friend. Pronto receives text
  only. Not measurable in the simulation either.

## Correction and re-test (15 Nov)

The rows above were run with a simulation bug ("last checked" dates never
aged). After fixing it, the baseline was re-run on fresh seeds 301 to 303 and
every later change compared with it, paired, with 95% intervals:

| Change | Misses | Nothing fits | Questions | Retention | Kept? |
|---|---|---|---|---|---|
| Calibrated "still there?" | +19% (no clear diff.) | +64% (borderline) | −5% (clear) | −3% (no clear diff.) | No |
| "Passed over" in ideas | −6% (no clear diff.) | +14% | −2% | −4% | No |

## 3-month before/after (seeds 401 to 403, 120 person-runs each)

Old = code before round 4. New = code now (pack fix, swipe, voice hint,
answer logging). Paired, 95% intervals:

| | Month 1 old → new | Month 3 old → new |
|---|---|---|
| Wrong foods in ideas per person | 2.08 → 2.15 (no clear diff.) | 2.53 → 2.54 (no clear diff.) |
| Evenings where nothing fits | 0.14 → 0.17 (no clear diff.) | 0.16 → 0.18 (no clear diff.) |
| Questions per person | 11.4 → 11.3 (no clear diff.) | 14.1 → 14.0 (no clear diff.) |
| Still using Pronto | 54% → 51% (no clear diff.) | 0% → 0% |

Honest reading: the version going to the pilot is no better and no worse than
before at avoiding wrong ideas, in the simulation. Its new parts (swipe,
voice hint) can't be used by simulated people, so they are untested here.

**Slow problems over 3 months: none found.** No errors. The list stays as
accurate in week 12 as in week 1 (about 91% of listed foods really there);
it doesn't grow out of control. Recall falls only because people stop
sending receipts after they quit.

**Limit of the simulation:** nobody lasts 3 months (median quit day 31),
for old and new alike. In my patience model annoyance only builds up and
people never come back, which is the weakness I flagged before running it.
So the 3-month retention number says nothing about real people.
