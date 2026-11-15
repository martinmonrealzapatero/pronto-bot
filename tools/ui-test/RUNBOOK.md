# UI test runbook (state 15 Nov, 06:30)

Goal: each app section ≥70% of people scoring 4-5, judged strictly: a pass
needs the whole 95% interval ≥70%. Agreed with Martin 15 Nov 06:12:
- remove both caveats: (a) chat judged on stand-in replies, (b) too few people;
- Claude helpers play Pronto's AI during UI tests (no paid API);
- pace batches (~6 at a time) to stay under the 5-hour limit;
- panel weighted ~60% students / young adults in Milan, 40% anyone.

## Done
- Rig: ui.py (phone browser, tapfile for photos, seeded dice), personas.py
  (weighted, dice_seed), AGENT.md (chat screen and replies scored apart),
  aggregate.py (Wilson 95% intervals, strict pass rule), stages.sh (accounts
  at day 1 / 2 weeks / 1 month / 3 months, auth ids ...05xx/02xx/03xx/04xx).
- Round ui1 (12 people, old app) and ui2 (10 of 12, after fixes; 2 lost to
  the usage limit). Fixes between them: commit "App, UI round 1 fixes".
- Backup of the app before UI work: git tag app-before-ui-round, build in
  /home/claude/app-before-dist.

## Next, in order
1. **Live replies** (caveat a): in stub.py, when UI_LIVE=1, every request
   except receipt_read is written to /home/claude/uitest/llm/pending/<id>.json
   and the stub waits up to 120 s for /home/claude/uitest/llm/done/<id>.json
   (fallback to the stub answer, counted). Run 2 "model worker" helpers
   (general-purpose) that loop: read a pending request (system prompt, user
   text, JSON schema), answer exactly as Pronto's model would, write done.
   ui.py send: wait until a new Pronto message appears (up to 120 s).
   Honest remainder to report: helpers are not the production model setup.
2. **Fixed panel** (caveat b): personas.py panelA 30 with one seed; reset
   run/dice-*.n before each run; run panel on the OLD build (tag
   app-before-ui-round, built to /tmp/srv-old) and on the NEW build, same
   accounts (re-run stages.sh before each so accounts start identical), same
   dice. Compare per person (paired) and per section with intervals.
3. **Second judge**: for ~1/3 of sessions, a separate helper re-scores from
   the screenshots only; report agreement (same score ±1).
4. Fix → re-run panel → repeat until pass or no further gain; then a fresh
   panel B (never seen) as the final check.
5. Rebuild prod, publish, write docs/evals/ui-rounds.md with before/after
   screenshots side by side.
