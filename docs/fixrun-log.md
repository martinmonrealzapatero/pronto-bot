# Nightly fix run log

One entry per night with reports (see tools/fixrun/PLAYBOOK.md). Report ids
only; no report text or personal details here.


## 2026-11-29 (run started by schedule, finished with Martin present)
- a0cb67e0: fixed. A receipt's reading was kept only on the Add a receipt
  screen, so changing tab lost the progress and the answer. It now lives in the
  shared feed (tavola-app/src/lib/reading.ts); coming back shows it still going
  or its answer, and other tabs show a "Your receipt is read" note. Test:
  tests/fixrun.test.ts. Commit e6d6193, merge c8ad2e5, deploy run 39 OK, web
  app published.
- Gate: the type check failed at the start (4 untyped database rows in
  app/index.ts and jobs/run.ts, from 24 Nov). Martin chose to fix those first;
  typed as `any[]` like the rest of the code, no change in behaviour.
- The change is about 90 lines, over the ~60 guideline; Martin approved it live.

## 2026-12-01 (nightly run)

- 10 new bug reports; setup OK (85 tests pass). No code changed, nothing deployed.
- needs_martin (7): 0f109fbb (opening/sign-in screen), 4686e77b, 9de57c1f,
  61419480 (feature ideas), 5c941d62 (shelf-life estimate: food safety),
  ed3a0b3a, a5f11244 (chat understanding / follow-up context).
- duplicate (2): 7ec3b572, 41dfd444 (of a5f11244).
- not_reproduced (1): 9219179d (pack count; the change was saved correctly).
