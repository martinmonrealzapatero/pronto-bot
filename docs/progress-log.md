# Pronto progress log

Newest entry on top. Plain language, no secrets.

## 29 October 2026 – Quiet hours changed

Quiet hours are now 21:30 to 10:00 in each person's time zone (decided by Martin). Changed in scripts.md and in the hourly job (redeployed by Martin). Time zones are stored by name (for example Europe/London), so clock changes are handled automatically.

## 29 October 2026 – Step 2 (sign-up): done

Checked by Martin and Claude in the test bot and Table Editor:
- Start, the form link, "Thanks, I got your sign-up" with [That wasn't me], and the approval message with Approve, Decline and Waitlist all work.
- Decline deletes the person's rows.
- "Other" allergy "kiwi" gives a short list, English only in the message.
- The setup taps end with "You're in!" and the photo tip.
- `habits` keeps yoghurt or skyr, bread, fruit and the typed "prosciutto" (cured meat). `consumption_estimates` has one row per food, with its specific name and broad group.
- The hourly job runs.

Not yet tested, to do before inviting anyone:
- the 24-hour nudge and the 7-day expiry (they need time to pass);
- the reviewer's two payload tests;
- a second person with a forwarded link;
- the time-zone city question.

Open: you can't undo a decision from Telegram once you've tapped a button (noted for Release 2). And the code isn't saved in git yet.

## 29 October 2026 – Step 2 (sign-up): first test and fixes

**What happened:** Start, the form and "Thanks, I got your sign-up" worked, and so did [That wasn't me]. The "Other" check failed with `AuthenticationError 401`: Anthropic refused the API key. The first version also reported that failure as "unclear" and stopped before Martin's message.

**What I changed**
- Errors in the log now show their type and status (still no message text or secrets).
- A failed "Other" check can no longer block Martin's approval message.
- Allergy "Other" and diet "Other" are checked separately: Claude is told which question the words answer, and Martin's message shows each list on its own line.
- If the check fails, the typed words are still saved as a backup, Martin is told it failed (not "unclear"), and the bot tries again when Martin approves. Only an answer the AI could read but not understand leads to the follow-up question.
- Spaces around the API key are ignored.

- Second test: the key works (the project ID had been pasted instead of the key). But for "kiwi", Claude added cross-reactive foods (banana, avocado, wheat, hazelnut…). That's a medical judgement, so the instructions now say: only the named food, its products and its Italian name, group words expanded into their members, never foods the person didn't name. Each item now comes back as an English and an Italian name.

- Third test: the list for "kiwi" is now right (kiwi and its products only). The approval message now shows English names only. The Italian names are still kept, out of sight, so receipt lines like "SUCCO DI KIWI" match.

- Breakfast detail, decided with Martin: "yoghurt or skyr" was saved only as "dairy", which would mix it up with milk or cheese. A typed "prosciutto" was lost as "other". Now each estimate names the specific food (`product_key`, for example `yoghurt_or_skyr` or `prosciutto`) plus its broad group. A typed answer is turned into short food names with a category (cured meat, cheese, milk, spreads and others), and only those names are kept, never the message. New database update `20261029160000_breakfast_detail.sql` (not pushed yet), which also adds `staple_kind` to fridge items for step 3. data-model.md updated.

**Questions for you**
- Re-enter `ANTHROPIC_API_KEY` in Supabase secrets. Done.
- Approve the new message to you when the check fails: "I couldn't check their 'Other' allergy or intolerance answer with the AI just now, so for now I'm avoiding only what they typed. I'll try again when you approve."

## 29 October 2026 – Step 2 (sign-up): built, not deployed or tested yet

**What I built**
- **Start:** a new 4-character code (no look-alikes, never reused: issued codes are remembered in a new `used_codes` table, with no link to anyone) and the welcome with the form link. Pressing Start again resends the link or says "You're already signed up." An expired code is replaced quietly.
- **Tally webhook (`tally-webhook`):** checks Tally's signature, answers at once, handles each submission once, saves the answers (dislikes, allergies, diet and the typed "Other" answers encrypted), and sends "Thanks, I got your sign-up" with [That wasn't me]. Unknown or already-used codes go to the review queue and you get a message.
- **"Other" answers:** only the typed words go to Sonnet, and only if the matching consent box was ticked. The list plus the typed phrases is saved encrypted, and you see it in the approval message. If Sonnet can't understand it, the bot asks the person one question after approval.
- **Your buttons:** Approve, Decline and Waitlist. With 15 approved you get a "Heads up" line, and still decide. Decline deletes the person straight away.
- **Setup taps after approval:** time zone (with a city question), meals, cooking time, breakfast (tick several, then Done), mornings a week, then "You're in!" and the photo tip. A typed city is matched in code first, and Haiku is only asked if that fails. A typed breakfast "Something else" is sorted by Haiku into a category. Only categories are saved.
- **Hourly job (`jobs`, run by the database scheduler):** one nudge after 24 hours, never in quiet hours; unused codes deleted after 7 days; technical rows cleared.
- **Every event** is logged, and also counted anonymously in `metrics_daily`, so the counts survive deletion. **Every Claude call** is logged in `llm_calls`, with tokens and cost and no content.
- **privacy-notice.md:** the reviewer's wording, with your shorter Anthropic deletion sentence.

**How you can check it** (after deploying): see the test list in chat.

**Questions for you**
- The new short messages to you, after you tap a button (for example "Declined K7P2 and deleted their answers. Please delete their Tally submission…"), are in `supabase/functions/_shared/texts.ts`. Tell me if you want different wording.
- Paste the reviewer's new consent-box sentence and the field hint into Tally (texts in chat).

**Decisions that change the plan**
- A small new table, `used_codes`, holds only issued codes, so a code is never reused.
- Sonnet calls use Anthropic's automatic fallback: if a request is declined, it is retried on another model, and the model actually used is logged.
- Anthropic's written confirmation: Martin decided it isn't required for this pilot (the reviewer listed it as a launch condition).

## 29 October 2026 – Step 2 (sign-up): preparation, not built yet

**What changed**
- New database update (`20261029130000_signup_other_answers.sql`): three encrypted columns in signups, for the typed allergy "Other" answer, the typed diet "Other" answer, and the list of ingredients to exclude worked out from them. Not pushed yet.
- data-model.md: signups now lists those three columns.
- privacy-notice.md: "Telegram account details" now says we store your ID and username only, not your display name. "Last updated" is now 29 October 2026. The public Google Doc copy needs the same change.

**How you can check it**
- After `supabase db push --linked`, Table Editor → signups shows `allergies_other`, `diet_other` and `exclusions_other`.

- Pushed by Martin: the three new signups columns are in the database.
- Automated "Other" answers, approved by Martin: privacy-notice.md ("Who can see it" and the transfers sentence), build-brief.md (decisions list), data-model.md and scripts.md (sign-up section, with one new draft question for the person) now describe it. New database update (`20261029140000_llm_purpose_exclusions.sql`) adds the cost-log category "exclusions". Pushed by Martin.

- Tally draft (not published): new "What we collect" paragraph; all 14 EU allergens with "Crustaceans (shellfish)"; the AI sentence in both explicit-consent boxes; a hidden, required "Which other allergies or intolerances?" box shown only when allergy "Other" is ticked. Claude stopped before finishing the diet part, because the editor kept misbehaving. Left for Martin: re-add the diet "Other" option, delete two stray text lines ("Which other dietary pattern?" and "/short"), add the hidden "Which other dietary pattern?" box with its condition, and optionally restore the blank line before "Who sees it". Then preview and publish.

- Martin finished the diet part and published form v0.4. Read-only check by Claude: all changes are live, but "Vegan" appears twice, and the "Your choices" paragraph no longer has the sentence about the right to see, correct or delete data and to complain to the Garante.
- Approved step 2 wording is now in scripts.md (nudge, time zone city, photo tip, expired code, unknown-code report, waiting list). The form takes "about 4 minutes", not 2.
- Cap of 15 is a warning only: Martin always decides, and is told once 15 are approved (scripts.md and build-brief.md updated).

- Martin fixed the duplicate "Vegan" and restored the rights sentence. The Tally form refuses a second submission with the same code, so a forwarded link is blocked at the form. The one remaining case (a friend submits first) is handled by a new [That wasn't me] button, approved and added to scripts.md.
- Reviewer's focused review received (29 October 2026): consent-based approach viable, with launch conditions and wording repairs. Summary and actions in chat.

**Questions for you**
- Approve applying the reviewer's wording to privacy-notice.md and scripts.md.
- Launch conditions to resolve with Anthropic before anyone else signs up: written confirmation that the contract covers special-category data, the erasure-request route, which Anthropic entity your account is with, and a transfer assessment.
- Approve the wording of the new follow-up question in scripts.md.

**Decisions that change the plan**
- Tally form v0.4, approved: new "What we collect" paragraph (no receipt image stored, display name not stored), all 14 EU allergens, and a short required text box after "Other" for allergies and for dietary pattern.
- Before launch, only the value of `ANTHROPIC_API_KEY` changes (to the Tavola live key). The name stays the same.

## 29 October 2026 – Step 1 (setup): done

Checked by Martin: all tables visible in Table Editor with no RLS warnings, the settings row shows both model names, the bot echoes "hello", and `/testwrite` and `/testdelete` added and removed the test row in events.

## 29 October 2026 – Step 1 (setup): built, waiting for your check

**What I built**
- A git repository on your Mac only (no GitHub), with a `.gitignore` that keeps secrets, local settings and real receipts out of it. Nothing is committed yet.
- The Supabase command-line tool, version 2.122.0, installed with Homebrew from Supabase's official source.
- All the tables from the data model in one setup file (`supabase/migrations/`), including habits, consumption estimates, the two technical tables, the model names in settings (Sonnet 5.5 and Haiku 5.5), and an extra small table for the anonymous leaver rows. Row-level security is on for every table with no way in through the public API.
- Deleting a participant deletes everything about them. Cost-log rows stay, but lose the link to the person.
- The bot (`telegram` function): it checks that each message really comes from Telegram, answers at once, handles each message only once, and for now talks only to you. It echoes your messages, and `/testwrite` and `/testdelete` add and remove a test row. Message text is never stored or logged.
- A one-off helper (`set-webhook`) that connects the bot to Telegram using the secrets in Supabase, so the token never goes into a browser.

**How you can check it**
1. Send "hello" to the test bot. It answers "Echo: hello".
2. Send `/testwrite`, open Table Editor → events, and see the test row.
3. Send `/testdelete` and see it disappear.
4. In Table Editor, no table shows an "RLS disabled" warning.

**Questions for you**
- None blocking. The code hasn't been run yet; the first real check is when you deploy it.

**Decisions that change the plan**
- The anonymous leaver rows go in their own small table (`metrics_leavers`), because they don't fit the date, event and count shape of `metrics_daily`.
- Until `OWNER_TELEGRAM_ID` is set, the bot answers `/myid` with the sender's own Telegram ID, so you can find yours without a third-party bot. After that it ignores everyone but you, until sign-up is built in step 2.
- Step 2 now includes a small Claude call (Haiku): sorting the breakfast "Something else" answer. So the Anthropic key is needed in step 2, not step 3.
