# Month 1 with 10 test personas (13 November 2026)

Ten invented people (docs/personas.md) signed up through the app and lived a simulated month: receipts, taps, questions, a trip away, leaving. The model's answers came from Claude on Martin's own account, not the paid API. Fake receipts only.

## Bugs found and fixed
- Leaving the pilot, or tapping "That wasn't me", worked but showed "something went wrong": the note to Martin failed after the person was already gone. Notes to Martin can no longer break what the person did.
- Servings never followed the sign-up's "How many people eat at home?": a typo-level bug in the database pattern. Couples and flat-shares now start at their household size.
- A fully cooked omelette recipe was blocked because it said "no runny egg left". The undercooked check now ignores negated wording, with tests.
- Pronto offered to freeze fish already past its date, then warned it was too late. Past-date food is no longer offered; the wording says "meat or fish" and "today" reads naturally.
- Dinner-only people got "Did you have lunch at home?" every day for weeks with no answer. After three unanswered, it drops to once a week until they answer.
- The "fridge looks empty" question could arrive while a receipt was still being read or waiting for an answer. It now waits.
- The weekly summary said "Nothing logged" to people who added receipts. Receipts now count as a line.
- "We finished the spinach" after a recipe had already used it said "I couldn't find spinach". It now says it's already finished.
- "Your other fresh foods are fine" appeared with no food named before it.
- Fridge: long names split mid-word ("Mushroom/s"); pumpkin showed a carrot, lentils and quinoa a tin. Fixed. The starter "Can I refreeze the mince?" was shown to vegans; replaced with "How long do leftovers keep?".
- Summaries are never sent to someone paused or away, whoever calls them.

## Seen, left as is
- After choosing an idea, "Good choice! Here's the recipe:" comes before the recipe is written; with the recipe check fixed, a failure is now rare.
- With very few foods, the ideas repeat the same two ingredients. That's honest given the list.
- Test-harness problems (not Pronto): one approval lost to two identical update numbers, and Italian search words not matching English names.
