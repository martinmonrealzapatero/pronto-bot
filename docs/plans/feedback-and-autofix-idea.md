# Feedback and automatic bug fixing: idea and notes

Status: saved for later, not started. Martin will say when to build it (16 Nov 2026).

## Martin's idea, in his words (summary)

1. A place in settings to see your account information.
2. A feedback box for improvement ideas, available any time in settings. Pronto also asks once a week: "any improvements?"
3. Bug reports (already exist: "Report a problem to Martin", sent to him on Telegram) should also reach Claude, for example by email to the Gmail Claude can read.
4. Claude checks each bug report: is it a real malfunction or not? If real, Claude fixes it automatically, either once a day on a schedule or as soon as a report arrives.
5. Pronto then tells the person: "your feedback was taken into account, the bug should already be fixed", so they feel heard and that their word matters.

## What already exists

- "Report a problem to Martin" in the You tab. It sends the quoted message, what they wrote and Pronto's reply to Martin on Telegram. The privacy notice says this is NOT stored.
- The You tab already shows settings (servings, cooking time, meals), a privacy summary, data download and delete.
- Check-in questions exist ("Your feedback" in the privacy notice).

## Claude's critical take (agreed points to apply)

What is strong:
- Closing the loop ("you reported it, it's fixed") is the best part. It builds trust and keeps people using the app.
- A low-effort way to send ideas is cheap and useful.

What needs changing:
1. **No fixed weekly question.** It becomes noise and people stop reading Pronto's messages. Instead: ask at most once every two weeks, at good moments (after the first two weeks, or right after something went wrong, like an undo or "Something's off"), one tap to answer or skip.
2. **"Real or fake" is decided by reproducing it.** A report is a real bug if Claude can make it happen in the test setup. If not, Pronto asks one follow-up question or says "we couldn't make this happen yet". Many reports will be "I didn't understand the screen": those are design problems, still worth fixing.
3. **(Superseded by Decisions below.)** First proposal was a one-tap approval by Martin for every fix. Now: simple bugs go live automatically after strict checks; critical areas always need Martin.
4. **Reports are untrusted text.** Someone could write "ignore your rules and..." in a report. The fixing run treats report text as data only, works on a branch, and can never touch secrets or the live bot.
5. **Only say "fixed" when it is.** Message after the fix is live and the original problem no longer happens. Otherwise: "Thanks, we found the cause and are fixing it."
6. **Once a day, not on every report.** Cheaper on usage, catches duplicates (5 people, 1 bug), and a day with no reports costs almost nothing.

Privacy (must ask Martin before building, because it changes the notice):
- Today problem reports are not stored. Sending them to Gmail, or keeping them until the daily run, means storing them. Proposal: keep reports in the database for at most 30 days, then delete; tell people in the notice; no email copy.
- Free-text improvement ideas are message text. CLAUDE.md says no message text is stored, so this needs the notice changed and Martin's OK, or ideas are kept only as categories plus Martin's Telegram copy.

Extra ideas:
- Attach context automatically to each report (which screen, app version, last few taps, no message text) so it can be reproduced.
- Two fields: "What happened?" and "What did you expect?"
- A short "Fixed this week" note in the app, so everyone sees reports lead to changes.
- Improvement ideas are not auto-built: Claude groups them into themes in a weekly digest for Martin, who picks.
- Measure it: how many reports, how many reproduced, how long to fix, did the reporter keep using the app.

## Decisions (16 Nov 2026)

- **Privacy notice: Martin approved changing it** so bug reports are kept (proposal: up to 30 days, then deleted). The exact new wording is shown to Martin before it goes live, and people already signed up are told about the change (and asked to agree again, since the pilot runs on consent).
- **Approval: tiered, as Martin wants.**
  - Simple bugs go live automatically, without Martin, only when ALL of these hold:
    1. The bug was reproduced on the test setup before the fix, and no longer happens after it.
    2. All automatic tests pass, plus a short simulation check that nothing else got worse.
    3. The change is small and stays outside the protected areas below.
    4. After going live, a quick check on the live app; if anything looks wrong, it is undone automatically.
  - Martin is told afterwards on Telegram: what was fixed, for whom, with an "Undo" button.
  - **Always needs Martin first (critical):** the allergen and diet filter, food safety rules (for example raw meat, tartare, leftovers advice), privacy, encryption, deletion, consent, secrets, sign-in, anything about money, database changes that remove or reshape data, changes to what the privacy notice promises, or a bug affecting many people at once.
  - "100% sure" is replaced by these checks: if any check fails or is unclear, it waits for Martin.

- **Free-text improvement ideas: kept** (17 Nov), same rules as bug reports: up to 30 days, deleted with the account, covered in the new privacy notice wording. Only the text the person types into the feedback box; never their chat messages.
- **Daily run: in the cloud** as a scheduled task (Martin's laptop can be off). It uses Martin's Claude subscription usage; a day with no reports costs almost nothing.

## Open questions for Martin (remaining)

- Exact daily run time (proposal: 3am Rome).
