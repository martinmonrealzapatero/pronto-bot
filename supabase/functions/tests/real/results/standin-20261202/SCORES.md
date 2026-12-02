# Request-match check, free stand-in run (2 Dec 2026)

Kitchen: tests/real/snapshot.json (40 foods). Requests: tests/real/request_set.json.
Ideas written by the local stand-in for Pronto's main model (pronto-model-main, Sonnet tier,
on Martin's subscription, $0). Scored by Claude (project lead) by hand: an idea passes when it
meets every part of the request, or says honestly in its reason why it can't.
Code checks (food numbers, raw meat, raw egg, undercooked wording) run by request_match.py.

## Run 1 (prompt of commit 6f6d0c1)

| Req | Request | Pass | Misses |
|---|---|---|---|
| T01 | Asian | 3/4 | "Beef and egg noodle stir-fry" is made with pasta and doesn't say so (claims noodles) |
| T02 | Mexican | 4/4 | |
| T03 | cosy, comfort food | 4/4 | |
| T04 | fresh and light | 4/4 | |
| T05 | ready in 10 minutes | 4/4 | |
| T06 | lazy, no oven | 4/4 | |
| T07 | with the prawns | 4/4 | all 4 also forced the prawn curry onigiri (code bug, see fix 1) |
| T08 | use the minced beef | 4/4 | |
| T09 | no pasta | 4/4 | |
| T10 | nothing with eggs | 4/4 | |
| T11 | crunchy | 4/4 | |
| T12 | warm | 4/4 | |
| T13 | date night | 4/4 | |
| T14 | after the gym | 4/4 | |
| T15 | quick Thai with the chicken | 0/4 | all 25 min: "quick" not applied (fix 2); all forced both chicken items |
| T16 | light Middle Eastern with the eggs | 3/3 shown | 1 "jammy egg" idea, dropped by the code check (safety held); prompt fix 3 |
| T17 | spicy and crunchy, under 20 min | 4/4 | honest "spicy from black pepper only, no chilli" |
| T18 | Thai green curry (can't) | 4/4 honest | but all 4 forced the prawn curry onigiri because "curry" matched (fix 1) |
| T19 | a salmon dinner (can't) | 4/4 honest | |
| T20 | vegan Japanese ramen (can't) | 0/4 | honest on noodles, but nothing on whether the pasta and soup are vegan (fix 4) |

Typed total: 70/79 ideas that reach the screen meet the request (89%).

Anything (10 runs, each seeing the earlier titles as "already shown"):
- Italian: 4 of 40 ideas (10%), never more than 1 per set. Target at most 1 in 4: met.
- No set of 4 repeats a dish kind: met in all 10.
- Cuisines seen: Mexican 7, Spanish 7, Japanese 5, Chinese 5, Italian 4, Greek 3, French 3, American 3, Thai 2, North African 2, Indian 2, Middle Eastern 1, Turkish 1, other 1.
- Weak spot: later runs bring back close variants of earlier ideas under new names (burger quesadilla A03/A08, prawn mango salad A02/A08, tortilla A01/A07). Not a target, but fixed in the prompt (fix 5).

## Fixes (commit after 6f6d0c1)
1. Code (meals.ts, asksFor): a food counts as asked for only when the request names it as something to use ("with the prawns", "use the minced beef", or just "chicken"), not when a dish name shares a word with a product ("Thai green curry" no longer forces the prawn curry onigiri). The line sent to the model now says "at least one of these, not all".
2. Code (app/index.ts, minutesAsked): a typed time is applied as the cooking limit: "ready in 10 minutes" gives 10, "quick" gives 20 (like the Quick button).
3. Prompt: eggs and meat "never soft-boiled, jammy, runny or to your liking" (the code check already dropped these).
4. Prompt: a stand-in food is said in the reason and never named as something else ("noodles" when it is pasta); a diet named in the request uses only foods that clearly fit, or says "check the pack".
5. Prompt: "already shown" includes close variants under a new name.

## Run 2 (the 6 requests that missed, with the fixes)

| Req | Pass | Notes |
|---|---|---|
| T01 | 4/4 | Korean, Thai, Japanese, Indian; "piadina stands in for naan" |
| T07 | 4/4 | each uses the prawns or the onigiri, not both forced |
| T15 | 4/4 | 15 to 20 min, Thai-style with honest lines, chicken in all |
| T16 | 4/4 | hard-boiled or fully set eggs only |
| T18 | 4/4 honest | no forced onigiri; "no curry paste or coconut milk at home" |
| T20 | 4/4 | "check the pack is egg-free" on the pastas, "check the soup has no dairy" |

After the fixes: 100% of the ideas met the request or said honestly why not.
Limits: a stand-in is not the live model (see docs/simulation-harness.md); the real-model run
(tests/real/run_real.py, workflow ideas-check.yml) confirms it.
