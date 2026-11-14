# Random, impatient month: 40 people (round 3 of testing)

Stub model only, no paid API calls. 40 simulated people (R01 to R40, 9 kept
aside as a hold-out) with random moods, random messages, wrong taps and a
patience budget that runs out. Each round runs 3 seeds (a seed is one random
version of the month). One person on one seed is about 0.8 points of
retention.

| Round | Change | Before | After |
|---|---|---|---|
| 1 | Fewer, better-timed questions; pantry and drinks fade; quiet after silence | 18% | 55% |
| 2 | Skip the weekly summary when nothing was updated; lunch check waits 2 weeks after no answer | 57% | 53% (reverted) |
| 3 | Learn each person's pace per food group; vague "we finished loads" and Italian "non ce l'ho più" get a quick check | 56% | 56% (kept: no harm, fixes real misreadings) |

Stopping rule (set before the rounds): stop after two rounds in a row gain
less than 3 points. Rounds 2 and 3 did, so the loop stopped.

## Final check on fresh seeds (101 to 103)

| | Old code | Current code |
|---|---|---|
| Retention after a month | 19% | 47% |
| Hold-out people | 11% | 48% |
| Questions per person | 14.7 | 11.1 |
| Days over the message cap | 1.18 | 0.26 |
| Ideas that fit what they had | 0.87 | 0.87 |

Honest limits:
- The final retention (47%) is lower than in the rounds (55%). Some of the
  round gains were luck of those seeds.
- Idea fit did not improve, and for the hold-out people it got a little worse
  (0.84 to 0.80). The main remaining problem: ideas still use foods the person
  has already finished (penne, broccoli, mushrooms, ricotta).
- Most people who leave do so because patience runs out, not because of one
  bad message. Next lever: fewer ideas that miss, not fewer messages.
