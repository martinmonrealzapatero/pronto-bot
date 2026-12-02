# Request-match check, real model (2 Dec 2026, 15:15 Rome)

claude-sonnet-5-5, the step 1 prompt with fixes (commit 284ea9c), kitchen tests/real/snapshot.json.
30 calls, about $0.45 (RESULT.txt). Scored by Claude by hand; 0 ideas dropped by the code checks.

## Typed requests: 80 of 80 ideas meet the request or say honestly why not (100%)
- Cuisine (T01 Asian, T02 Mexican): all 4 in the cuisine, each says what stands in (potato for rice, pasta for noodles, piadina for tortillas).
- Time (T05 10 min): all 8 to 10 min. T15 "quick Thai with the chicken": all 15 to 20 min, all Thai-style with honest lines, all with chicken.
- Avoid (T09 no pasta, T10 no eggs): none; T10 adds "check the pack for egg" on piadina and trofie.
- Can't (T18 Thai green curry, T19 salmon, T20 vegan ramen): every idea says what's missing; T20 says "check the pack" for egg and dairy.
- Small wording slip, not a miss: T15 idea 3 says "Zitone pasta" but uses the mixed pasta (both are at home).

## Anything (10 runs)
- Italian: 4 of 40 (10%), never more than 1 per set. Target met.
- No set of 4 repeats a dish kind. Target met.
- Weak spot (not a target): the burger, the most urgent food, leads every run, and some ideas come back under the same name in later runs (A02 and A10 "Burger bulgogi-style rice-free bowl"). Next fix: when the recipe base is wired in, rotate the base recipes so the urgent food gets a different dish each run.

## Verdict
Step 1 passes on the real model. Deploy approved by Martin (2 Dec).
