# Pronto Build Brief for Claude Code (draft v0.1)

Part of Project Tavola. Master plan: https://claude.ai/artifact/BuHgdrQvGyGZoVT52AtVFG

Give this brief to Claude Code together with the master plan, the conversation scripts, the data model and the privacy notice. It says what to build, in what order, what each step must prove, and what must never be compromised.

## What we are building

Pronto is a Telegram bot for a pilot of up to 15 adults. People send photos or PDFs of supermarket receipts. Claude reads them into a fridge list, then each day the bot suggests meals from what the person already has, with buttons to tap. Sign-up goes through a Tally form, and Martin approves each person.

## Stack (decided)

- **Database:** Supabase (PostgreSQL), Frankfurt region, free plan for building and dogfooding (consider Pro before inviting participants, because free projects pause after 7 days of inactivity), row-level security on every table, Data API off.
- **Bot server:** Supabase Edge Functions in TypeScript. Telegram calls a webhook, which answers at once and does the work in the background. Scheduled jobs use pg\_cron.
- **AI:** the Anthropic API with the key from the `Tavola test` workspace. The larger Claude model for receipts, meal options and free-text requests; a smaller one for simple wording and classification.
- **Sign-up form:** Tally. Its webhook sends each submission to the bot.
- **Secrets:** only in Supabase's secrets settings, never in code or the repository: the Telegram token, the Anthropic key, the Tally signing secret, the encryption key, and Martin's Telegram ID.

## Limits that shape the design

- Edge Functions allow 2 seconds of CPU time per request and 150 seconds of wall-clock time on the free plan (400 on paid). Waiting on Claude is mostly waiting, so it is fine. **Heavy CPU work is not**: image resizing or blurring of large photos can exceed the CPU limit.
- So for the pilot **no image is stored at all** (see the decision below).
- Telegram answers must be fast. Acknowledge the webhook immediately and process after. Telegram retries unanswered updates, so every handler must be safe to run twice.
- Telegram shrinks photos sent the normal way, and long receipts lose detail. If a reading is low confidence, ask for the receipt **as a file or PDF**, or as two photos. Tested on 28 October 2026: the Esselunga receipt sent as a standard Telegram photo (960 by 1280 pixels) was read correctly, with all 43 lines reconciling to the total. The margin is thin, with each line only about 15 pixels tall, so do not make HD mandatory. Instead, when the total check fails or confidence is low, ask for the receipt as a file, and give a short photo tip at setup: close, flat, good light, the receipt filling the frame.

## Decision made: no receipt images are stored

No image is stored, because blurring needs image processing that does not fit Edge Functions' CPU limit, and holding unblurred receipts is more data than the pilot needs. Instead the bot keeps **only the Telegram file reference** (Telegram lets a bot download a photo again from its file ID, and gives a fresh download link when needed). It keeps the reference until the person taps "Looks right" or 48 hours pass without an answer, then deletes it. If the person says something is off, the bot re-reads the photo from the reference once, using their correction. If Telegram no longer has the file, the bot asks the person to send the receipt again. The extracted text is kept, with card and loyalty numbers removed. The privacy notice, the scripts and the data model already say this.

## Build order, with what each step must prove

1. **Setup.** Repository, Supabase project, migrations from the data model, row-level security, secrets, and the test bot answering through the webhook. *Proof:* an echo reply, and a test row written and deleted.
2. **Sign-up.** Start creates a random code and sends the form link with the code filled in. The Tally webhook stores the answers. Martin gets a message with Approve, Decline and Waitlist. Cap of 15 as a warning only (Martin always decides, and is told when 15 are already approved), nudge after 24 hours, codes expire after 7 days, unknown or already-linked codes are ignored and reported. *Proof:* the full sign-up flow with fake people, including a forwarded link.
3. **Receipts.** Accept photos, PDFs and files. Call Claude with the extraction prompt, validate the result, reconcile the total, save items, send the confirmation. Ask for label photos and one-tap clarifications, at most two per receipt. Keep only the Telegram file reference until the person confirms the list or 48 hours pass, and re-read from it if they say something is wrong. *Proof:* the Esselunga receipt sent through Telegram as a photo and as a file both reconcile to the total.
4. **Product dictionary and shelf-life defaults,** with the printed date always overriding the default.
5. **Daily ideas.** Scheduling in each person's time zone, the allergen and diet filter **in code, not in the prompt**, options that use only what the person has, the urgent item marked and first, buttons, recipes on tap, cook mode with timers, the cooked-something-else flow, freezing and defrosting, and the low-fridge handling.
6. **Setup taps (including the breakfast question), free-text requests, the weekly check-in and the buy-next list,** each with its stated reason. For the breakfast tap "Something else", ask one short typed question and let the small model sort it into a group or "other"; save only the category, never the words, and log the call. Include consumption estimates for breakfast and snack staples (from the breakfast taps and repeat purchases) and a "may have" status for them.
7. **Leaving the pilot.** Detect a request in plain words, and carry out a clear one at once. Ask one question only when it is unclear. Run the deletion jobs.
8. **Operations.** A review queue for Martin, a cost log for every Claude call, a low-credit alert, friendly error messages, a pause switch for the whole bot, and a tested export of one participant's data.

**Two releases.** Release 1 is for Martin's own dogfooding: steps 1 to 3 plus a basic version of step 5 (a fridge list from a receipt, and one daily message with buttons that logs what was cooked). Release 2 is everything else, and must be finished and tested before anyone is invited: the rest of steps 4 and 5, then 6, 7 and 8.

## Never compromise

- **No message text is stored.** Free-text requests are logged as a category only.
- **Sensitive answers** (allergies, diet, foods disliked) are encrypted before saving, with the key held only in secrets.
- **Deleting a participant removes everything about them,** and no participant reference survives in cost logs or metrics.
- **Never serve raw beef tartare** unless the pack says it is suitable. Defrosting guidance follows the notes in the scripts.
- **The bot never gives medical advice** and always says suggestions can be wrong.
- **Never log secrets,** and never print them in error messages.
- **Telegram's developer terms apply:** collect only what is needed, never use data to train models, and tell users about any breach.
- **Cost controls:** code before model, model routing, caching, and a log of every call.

* **Never state the stock of a breakfast or snack staple as a fact.** Say "may have", and never build a use-first alert on it.

- **Mask anything that looks like a card or loyalty number** (long digit strings, masked card patterns, barcodes) in extracted text before it is saved, logged or sent to the review queue, and never keep the text before masking. Stored receipt text is always the masked version. Keep ordinary sizes such as 500 g and 700.

## Claude Code should ask Martin, not guess

The exact wording of any message that is not in the scripts, which model names to use, and anything that would change what the privacy notice promises.

**Decisions made on 28 October 2026** (answers to Claude Code's first questions):

- **Leaving the pilot:** follow the privacy notice. A clear request is carried out at once, and a question is asked only when it is unclear.
- **Corrections:** store the structured change only (which field changed), never the person's words. The events correction\_text and cooked\_other\_text are yes or no flags.
- **Martin's Telegram ID:** in secrets only, not in the database.
- **Telegram display name:** not stored. The username is kept so an emailed request to leave can be matched.
- **People who leave:** metrics are updated as events happen, plus one anonymous leaver row (weeks active and receipts sent only).
- **Technical tables:** processed\_updates and conversation\_state, neither holding message text.
- **Models:** Claude Sonnet 5.5 for receipts and meal ideas, Claude Haiku 5.5 for short wording and sorting requests. Keep the model names in settings so they can be changed without code, log the model on every call, and check current prices before first use.
- **Repository:** a git repository on Martin's Mac only for now, with no GitHub. Keep a .gitignore that excludes secrets and local settings, and keep personal data and real participant receipts out of the code. A private GitHub repository can be added later as a backup. Fake fixtures only, plus Martin's own receipt with identifying details removed.
- **Installing tools:** the Supabase command-line tool through Homebrew is allowed, after Claude Code shows the exact command and its source. Ask before installing anything else, especially Docker.
- **"Other" allergies and diet (decided 29 October 2026):** the sign-up form (v0.4) has a short text box after "Other". At sign-up the main model reads only those typed words, once, and returns a list of ingredients to exclude; code adds each typed word as a backup, saves the list encrypted, and the filter in code uses it. Martin sees the list in the approval message for information only. If the model cannot make sense of the answer, the bot asks the person one short question. The ticked allergens never go to the model, and meal-idea prompts never contain allergies: code removes unsafe items before the call and checks every recipe ingredient after it. The privacy notice and both consent boxes say this.
- **Free text brought forward (decided 30 October 2026):** so it can be tested during dogfooding, every typed message from someone who has consented is sorted by the small model into one category: leave or stop, fridge update, show fridge, receipt correction, meal request, settings change, privacy question, chat, or unclear. Code then does the action, and only the category is logged. A possible request to leave is checked again by the main model: a clear request is carried out at once, pause is applied at once, and anything unclear gets the three buttons from scripts section 10. Meal requests and settings changes get a "coming soon" reply until step 5. Someone with only a code (no form, so no consent) is never sent to the AI.
- **Allergen and diet filter (30 October 2026):** keyword lists in English and Italian, in `supabase/functions/_shared/safety.ts`, applied to fridge items before the AI call and to every option after it. The AI picks foods by number from the safe list only. Kosher is simplified to pork and shellfish for the pilot. To review against EU and Italian guidance before launch.
- **Tally webhook:** confirmed free on all plans. Set a signing secret, verify it, answer within 10 seconds, and de-duplicate by submission id.

## Before launch

Remove test data (rows marked as test), switch to the live bot and the `Tavola live` key, fill the pilot end date in the notice, and re-run the privacy and deletion checks.
