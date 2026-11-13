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
