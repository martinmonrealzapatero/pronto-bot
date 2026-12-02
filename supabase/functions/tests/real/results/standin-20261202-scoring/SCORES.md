# Scoring check, free stand-in (2 Dec 2026, evening)

Prompt with the scoring changes (6 candidates, dish facts, "expires today" and balanced-week lines);
the shown 3 picked by `_shared/scoring.ts` itself (through tools/scoring/pick.ts). Scored by Claude.

| Check | Result |
|---|---|
| Request match, 8 typed requests (T01 Asian, T02 Mexican, T05 10 min, T09 no pasta, T15 quick Thai chicken, T18 Thai green curry, T19 salmon, T20 vegan ramen) | 24 of 24 shown ideas meet the request or say honestly why not |
| Use it today (milk expiring today, M01-M03) | 2 of 3 shown use the milk in all 3 runs (target 2+) |
| Never worse (W1 bad week vs W2 good week, same kitchen) | bad week 3 of 3 balanced, good week 1 of 3: health leans in only when the week needs it |
| Time limit | 0 shown ideas over the limit (T05: all shown 8 to 10 min) |
| Balanced share of shown, typed requests | 20 of 24 |
| Code safety checks | 0 ideas dropped |

Unit tests: tools/scoring/scoring.test.ts (all pass; 36 of 36 ±20% weight nudges change nothing).
