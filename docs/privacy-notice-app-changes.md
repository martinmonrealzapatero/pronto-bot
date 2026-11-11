# Privacy notice: changes needed for the Tavola app (draft for Martin's approval)

Drafted 11 November 2026 by Claude. Nothing here is live: the notice in
`privacy-notice.md` stays as it is until Martin approves. The app must not be offered to
participants before then. Items marked **[check]** are facts to confirm with the provider's
current documentation before publishing.

## Summary of what changes

| | Before (Telegram) | With the app |
|---|---|---|
| How we know who you are | Telegram ID and username | Your email address (for the sign-in code), held by Supabase Auth in Frankfurt |
| Pronto's messages to you | Kept by Telegram | Kept by us, encrypted, for 7 days, then deleted |
| Receipt photo | A reference to it in Telegram, up to 48 h | The photo itself, encrypted, at most 48 h, then deleted |
| Evening nudge | A Telegram message | A notification through your browser's push service (Apple, Google or Mozilla), saying only that something is waiting |
| Providers | Telegram, Tally, Supabase, Anthropic | Tally, Supabase, Anthropic, and your browser's push service. Telegram only for Martin's own admin messages, which can contain your participant code |

## Proposed text, section by section

**What the pilot does** (replace the first sentence):
> You use the Tavola app (a website you can add to your phone's home screen) to send photos or PDFs of your supermarket receipts to Pronto, the assistant inside it.

**What we collect** (replace the Telegram bullet; add two bullets):
> - **Your sign-in details:** your email address, so we can send you a one-time sign-in code. Supabase, our database provider, keeps it in its sign-in service and records sign-in times and the device and IP address used, for security. **[check: Supabase Auth audit-log retention]**
> - **Pronto's messages to you:** what Pronto wrote to you (ideas, recipes, answers), encrypted, so the app can show them. Never what you wrote.
> - **Notifications (only if you turn them on):** the address your browser gives us for notifications. It identifies your browser for notifications only.

(Replace "What you write to the bot" with:)
> - **What you write to Pronto:** the AI service reads it, with the names of the foods on your list, so Pronto can reply. For our analysis we keep only the type of request (for example, a change in servings), never your words.

**Receipts and your privacy** (replace the Telegram sentences):
> In our own systems we keep your receipt photo or PDF, encrypted, only until you confirm the list is right or for at most 48 hours, so we can read it again if you tell us something is wrong. Then it is deleted.

**Who can see it** (replace the list of services):
> Martin Monreal Zapatero only, plus the services that make the pilot work: Tally (our sign-up form), Supabase (our database, the app's sign-in and hosting of the app itself), Anthropic (the Claude AI service) and, if you turn on notifications, your browser's push service (Apple, Google or Mozilla). Notifications contain no food or personal information: only that something new is waiting. Martin receives sign-up approvals and problem reports through Telegram, which can include your participant code.

**Where data is processed** (replace the Telegram sentence):
> Push services are run by your browser's maker and may process the notification outside the EU; the notification contains no personal content. **[check: Apple/Google/Mozilla web push terms]**

**How long we keep it** (replace the receipt bullet; add two):
> - Receipt photos and PDFs: kept encrypted until you confirm the list, or for at most 48 hours, then deleted.
> - Pronto's messages to you: 7 days.
> - Your sign-in account: deleted when you leave, together with everything else. **[check: Supabase Auth backup window]**

**How to leave and delete your data** (replace "Tell Pronto…" and the Telegram copies sentence):
> Tell Pronto in your own words (in Ask, or Settings → Leave and delete my data). …
> Your sign-in account and email address are deleted together with your data, usually within minutes.

**Changes**: add the date of this version, and tell existing participants before the switch.

## Also needed

- The sign-up form (Tally) and its consent text mention Telegram: update them to match.
- `docs/scripts.md`: welcome and help texts that mention Telegram, or "only this chat".
- Prompts that say "There is no app, only this chat" (`free-text.ts`, `freezer.ts`): change when the app goes live.
