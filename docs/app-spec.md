# Tavola app: plan (draft for Martin)

Written 11 November 2026 by Claude (project lead). Decisions so far (Martin, 11 November):
a web app first, a phone-store app later; the app **replaces** the Telegram bot; principles
order honest, safe, helpful.

## What the app is for

The pilot asks one question: do people cook and buy differently with a fridge list built
from their receipts, and keep using it when it takes a little effort? The app must make that
loop easier than the bot did, not add features. Success is measured as before: receipts
still coming in week 3, at least 3 meal taps a week, less waste, and "very disappointed" if it
stopped.

## Screens (first version)

1. **Today**: tonight's ideas (and lunch, if set) as cards: dish, minutes, the one-line reason,
   "uses X before Friday". Tap → recipe, split into "you have" / "to buy". Buttons the bot had:
   Cooked this, Ate out, Skipped, Cooked something else.
2. **Kitchen**: fridge, freezer and pantry, grouped as in the bot, with use-by dates, "use first"
   at the top. Swipe or tap: finished, opened, frozen, defrosting, wrong.
3. **Add receipt**: take a photo or pick a PDF; the list it read appears for "Looks right" /
   "Something's off".
4. **Ask Pronto**: a chat box for everything else ("out of milk", "can I refreeze this?",
   "ideas for 4 on Saturday"). This is the same brain as the bot: the router, the principles and
   the open answers, so nothing has to be rebuilt.
5. **Settings**: servings, cooking time, meal times, time zone, breakfast, allergies and diet
   (with the same consent steps), pause, leave and delete everything, privacy notice, report a problem.

Sign-up keeps the Tally form and Martin's approval.

## How it is built

- **Same backend.** All of Pronto's logic stays in the Supabase functions it already runs in. A
  new function, `app`, accepts the app's requests and calls the same code the bot uses. The
  simulator already proves this works: it runs the bot's code with Telegram swapped out.
- **No direct database access from phones.** The app never reads tables itself; every request
  goes through `app`, which checks who is signed in. Allergy data stays encrypted on the server,
  exactly as now. (The database's "no policies" warnings stay correct: nothing outside the
  functions can read anything.)
- **Front end:** Expo (React Native) exported as a website that can be added to the home screen.
  The same code can become an iPhone and Android app later, which is why it's chosen over a
  web-only framework.
- **Cost of AI calls:** unchanged per action; the app makes the same calls as the bot.

## What changes for privacy (needs Martin, see below)

Telegram goes away, so three things replace what it did:

| Telegram did | The app needs | Privacy effect |
|---|---|---|
| Identified people (Telegram ID) | **Sign-in**: an email address with a one-time code (Supabase Auth, same EU database) | We start storing an email address |
| Delivered the evening ideas | **Notifications**: web push (Apple's or Google's push service delivers a short "Your dinner ideas are ready", with no food or personal data in it) | A new delivery service; nothing personal passes through it |
| Hosted the conversation | **Hosting** the app's files (no personal data; code only) | One more provider, for code files only |

Receipt photos: uploaded to the `app` function, read by Claude, and kept encrypted for at most
48 hours so they can be read again after "Something's off" (Telegram used to hold them). Pronto's own
messages to the person are kept encrypted for 7 days. Message text the person writes: still never stored.
Draft notice changes: `docs/privacy-notice-app-changes.md`.

The privacy notice and the sign-up consent must be updated before anyone uses the app.
Claude drafts the changes; Martin approves them.

## Plan

1. Martin's decisions on sign-in, notifications and hosting (below).
2. `app` function and sign-in, tested on the local copy with the simulator.
3. Screens, one at a time, starting with Today and Kitchen.
4. Updated privacy notice and consent text, for Martin's approval.
5. Security, privacy and code review (the installed plugins), then a full simulated week of use.
6. With Martin's go-ahead: deploy to the test setup and a small real-API test.
7. Martin and test accounts use it for a few days, then invite participants.

## Status (12 November, engagement review)
- Built on the branch, not deployed: "Your week" and the Sunday summary, quiet mode, the low-fridge question, Kitchen changes by tap in code, a Settings tab, setup and paused states on Today, a goodbye page after leaving, and app wording for Telegram-only messages. See `docs/engagement-review.md` for findings, what needs a simulator run, and the decisions waiting for Martin.
- No database change is needed for it.

## Status (12 November)
- Database change for the app applied to the test project (security check: only the intended "no policies" notes).
- Pronto deployed to the test project by the GitHub "Deploy to test" workflow (Actions tab, Run workflow). Token: test project only, 90 days.
- Sign-in emails: Gmail (tavola.pilot@gmail.com) through Supabase custom SMTP; email templates show the 6-digit code.
- Website live at https://usetavola.com/ (custom domain since 21 Dec 2026; before that https://martinmonrealzapatero.github.io/tavola/) (public repo martinmonrealzapatero/tavola holds only the built site).
- Waiting: first real sign-in by Martin; notifications (VAPID keys need Martin to enter them as secrets); APP_ORIGIN secret (CORS currently allows any site, which is low risk because sign-in uses tokens, not cookies); privacy notice for the app goes live only when participants move over.

## Status (11 November, evening)

Built and tested on the private copy: the `app` function, sign-in link, feed, taps (forged taps refused),
receipt upload and reading, Kitchen, ideas, and the web app screens. Waiting on: independent security
review, Martin's approval of the privacy changes, then deploy and a small real-API test.

## Decisions (Martin, 11 November)

- Sign-in: email + one-time code (Supabase Auth).
- Evening ideas: web push notification, with no food or personal data in it.
- Hosting: Supabase (same provider as the database).
- Martin's own tools (approve sign-ups, alerts, /export, /pausebot) stay on Telegram, for Martin only.

## Decisions asked (kept for the record)

1. **Sign-in by email code?** (Alternative: a personal link only, with no email stored. That's simpler, but a lost link means a lost account, and links get forwarded.)
2. **Evening ideas by web push notification?** (Alternatives: by email, which is reliable but noisier; or keep Telegram only for the nudge.)
3. **Hosting for the app's files:** GitHub Pages (free; the code is already on GitHub) or Supabase (the same provider as the database).
