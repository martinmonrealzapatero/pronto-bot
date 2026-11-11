# Independent security and privacy review 1 (11 November 2026)

Reviewer: a separate agent (Opus tier) that had not seen the work, reading the diff since 9c99f95.
Verdict: no way found for one user to read or act on another's data. Fixed findings below;
all re-tested on the local copy.

| # | Finding | Severity | Status |
|---|---|---|---|
| 1 | Privacy notice doesn't yet match what the app stores (email, 7-day feed, 48-hour uploads, push addresses) | High, blocking | Draft ready (`docs/privacy-notice-app-changes.md`), waiting for Martin |
| 2 | Any new account could fill the database with uploads | Medium, blocking | Fixed: approved participants only, 10 a day, size checked before reading |
| 3 | Open answers relied on the prompt alone for raw meat (tartare, carpaccio) | Medium | Fixed: code check for raw meat, fish and egg dishes; tests added |
| 4 | Email may remain in Supabase's sign-in log after deletion | Medium, to verify | Clean-up added; **must be verified on the project after deploying** |
| 5 | Push addresses: any https address accepted; another account could take one over | Low | Fixed: browser push services only; no takeover |
| 6 | Local test sign-in rested on two settings | Low | Fixed: also requires a local Supabase address, and logs loudly |
| 7 | Two first requests at once could start two sign-ups | Low | Fixed and re-tested (3 at once → one account) |
