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
- Follow-up the same evening (Martin approved, live session):
  - Root cause of the chat reports (a5f11244, ed3a0b3a + duplicates): no
    'classify' call has succeeded since 19 Nov 22:43; quick ("low" effort)
    calls get HTTP 400, so every typed message was "unclear". Fix: a 400 is
    retried once without effort, and the API's reason is logged
    (_shared/api-retry.ts). Not yet confirmed: needs one typed message.
  - 0f109fbb fixed: Home shows a spinner while loading, not the welcome button.
  - 9de57c1f built: "Ask Pronto about this" in a food's details.
  - 5c941d62: cause is the 30%-discount rule (1 day); waiting on Martin A/B/C.
  - 4686e77b, 61419480 parked (privacy notice / pilot size).
  - Merge fe9b952, deploy run 46748293549 OK, web app published.
- Confirmed later that evening: classify calls succeed again from 21:24 UTC
  (first since 19 Nov), with no API error logged, so the redeploy itself
  cleared it; the retry stays as a safety net. a5f11244, ed3a0b3a fixed.
- Batch 2 (Martin's decisions and screen recordings, 1 Dec): discounted fresh
  food keeps its estimate (fresh pasta max 3 days) -> 5c941d62 fixed; "Photo
  of the date" (privacy notice updated) -> 4686e77b built; "Tell a friend"
  share link -> 61419480 built; plus: foods said no to ("not pasta") left out
  in code, varied cuisines, recently shown ideas avoided, distinct dish
  photos, last request kept on Home, Kitchen scrolls to an opened section.
  Merge 134e488, deploy run 46751109001 OK, web app published.

## 2026-12-03 (nightly run)

- 2 new bug reports; setup OK (91 tests pass). No code changed, nothing deployed.
- needs_martin (2):
  - e5b9494a (thank-you message after a fix not seen): the 2 Dec 10:30
    follow-ups were written to the app chat and logged (feedback_reply_sent);
    push was attempted, but push errors other than 404/410 are swallowed
    without a log (app-channel.ts notify). Proposed: log push failures and
    send one combined line per person instead of one per report.
  - 487440f6 (Fridge quick swipe asks about the same food again): cause
    reproduced with beliefOf: a "low" food confirmed a minute ago is still
    "probably" (0.95 x 0.6), and swipeCandidates includes "probably", so it
    returns on every visit; past-date foods kept as still here return too.
    Proposed: skip foods checked in the last day (needs checked_at in the
    kitchen items) and cap swipe rounds per day. Undo for a wrong tap and a
    minimum gap between questions are design calls. Not fixed: changes the
    belief used for ideas and touches past-date food.
