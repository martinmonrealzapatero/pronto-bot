# Pilot Data Model (draft v0.1)

Part of Project Tavola. Master plan: https://claude.ai/artifact/BuHgdrQvGyGZoVT52AtVFG

The Supabase (PostgreSQL, Frankfurt) tables behind Pronto. They follow the conversation scripts, the receipt-extraction spec and the privacy notice. Claude Code turns this into migrations; this page is the agreement on what is stored, for how long, and how it is deleted.

## Principles

- **Collect only what the pilot needs.** No message text is stored. Free-text requests are logged as a category only (for example servings\_change).
- **Everything personal hangs off one participant row,** so deleting that row removes everything about the person.
- **Row-level security on every table,** with the Data API switched off. Only the bot's server connects, using a secret held in the server's settings, never in code.
- **Extra protection for sensitive answers:** allergies, dietary pattern and foods disliked are encrypted by the bot before they are saved, with a key kept in the server's secrets and never in the database. That also meets Telegram's rule that data is encrypted at rest with the key stored separately.
- **Shared knowledge holds no personal data.** The product dictionary has no participant reference, so it survives when someone leaves.

* **Receipt text is stored masked only.** The columns raw\_text (items) and extracted\_text (receipts) hold the text after anything that looks like a card or loyalty number has been masked. The text before masking is never saved or logged.

## Tables

### participants

One row per person. id; code (4 random characters, unique); telegram\_user\_id and telegram\_chat\_id (unique, empty until they press Start); telegram\_username (kept so an emailed request to leave can be matched; the Telegram display name is not stored); status (code\_issued, form\_received, approved, waitlisted, declined, paused, left); time\_zone; meal\_slots (dinner\_only or lunch\_and\_dinner); weekday\_cook\_minutes; default\_servings; created\_at; form\_received\_at; approved\_at; last\_seen\_at; code\_expires\_at; is\_test (true for Martin's own test accounts, which are deleted before launch).

### signups

The Tally answers, one row per participant. participant\_id; tally\_submission\_id; submitted\_at; form\_version (which text they saw, for consent evidence); consent\_adult, consent\_processing, consent\_understand (true or false); household\_type; household\_size; age\_range; main\_supermarket; shopping\_style; cooking\_nights; help\_wanted (list); waste\_last\_week; dislikes (encrypted); consent\_allergy and allergies (encrypted, empty without consent); allergies\_other (the typed answer after "Other", encrypted, empty without consent); consent\_diet and diet\_pattern (encrypted, empty without consent); diet\_other (the typed answer after "Other", encrypted, empty without consent); exclusions\_other (the ingredients to exclude, worked out by the main model from the two typed answers at sign-up and from allergy or diet changes told to Pronto later, plus each typed word itself as a backup; kept as one entry per thing named, so each can be removed on its own; encrypted; the allergen and diet filter in code uses it together with the ticked options).

### receipts

One row per receipt. participant\_id; received\_at; store; purchased\_at; total\_eur; lines\_total\_eur; discounts\_eur; total\_check (true or false); status (received, read, tentative, needs\_review, confirmed); extracted\_text (lines with card and loyalty numbers removed); telegram\_file\_id (a reference to the photo in Telegram, never an image); file\_ref\_delete\_at (set when the person confirms the list, or received\_at plus 48 hours); model\_used.

### items

One row per product in the fridge, linked to its receipt. receipt\_id; participant\_id; raw\_text; name; food\_group (raw\_meat, cured\_meat, fresh\_pasta, chilled\_ready, steam\_veg, leafy, fruit\_veg\_hardy, dairy, eggs, bread, pantry, drink); pack\_count; pack\_size; size\_source (printed, dictionary, photo, user, unknown); storage (fridge, freezer, pantry, counter); est\_use\_by; shelf\_life\_source (category\_default, pack\_date, dictionary); price\_eur; discount\_eur; status (full, partly, low, gone, may\_have); stock\_basis (known, from a receipt or confirmed by the person, or estimated); is\_staple (true for breakfast and snack foods, whose stock is estimated); staple\_kind (which breakfast food it is, matching consumption\_estimates.product\_key, for example yoghurt\_or\_skyr for skyr but not for milk); confidence; frozen\_at; thawed\_at; opened\_at; used\_at.

### habits

One row per participant, deleted with them. participant\_id; breakfast\_items (any of yoghurt\_or\_skyr, bread\_or\_toast, eggs, cereal\_or\_oats, fruit, coffee\_only, none from the taps, plus cured\_meat, cheese, milk, spreads or other from a typed "Something else" answer); breakfast\_foods (up to 10 short food names pulled out of that typed answer by a small model, each with its category, for example prosciutto as cured\_meat; only these names are kept, never the message); breakfast\_days\_per\_week (1\_to\_3, 4\_to\_6, every\_day); updated\_at.

### consumption\_estimates

Estimated daily use of staples that breakfast and snacks consume. participant\_id; product\_key (the specific breakfast food, for example yoghurt\_or\_skyr or prosciutto) and food\_group (its broad fridge group, for example dairy); units\_per\_day; source (habits, purchase\_interval, person\_correction); samples (how many purchase intervals the estimate rests on); updated\_at. Deleted with the participant.

### product\_dictionary (shared, no personal data)

key (store plus normalised receipt text); name; food\_group; pack\_size; shelf\_life\_unopened\_days; shelf\_life\_after\_opening\_days; times\_confirmed; source; updated\_at.

### questions

Every prompt Pronto asked about a receipt. participant\_id; receipt\_id; kind (label\_photo, one\_tap, quantity); reason; asked\_at; answered\_at; answer; ignored.

### suggestions

The daily ideas. participant\_id; slot (lunch, dinner); sent\_at; servings; options (up to three, each with its reason, whether it uses the most urgent item, and its recipe); tapped\_option; tapped\_at; outcome (cooked, ate\_out, skipped, other, no\_response).

### meal\_log

What was cooked. participant\_id; logged\_at; dish\_name; servings; ingredients\_deducted; assumed (true if Pronto estimated it); confirmed (sounds right, corrected, or not asked).

### buy\_suggestions

The weekly "worth buying next" list. participant\_id; week\_start; item; rule (meal\_gap, running\_out, balance, constraint); reason\_text; response (bought, already\_have, ignored).

### shopping\_list\_items (week 3)

participant\_id; item; quantity; from\_recipe; ticked; added\_at.

### review\_queue (for Martin)

kind (total\_mismatch, low\_confidence, correction, photo\_mismatch, email\_withdrawal, duplicate\_code, unknown\_code); participant\_id; receipt\_id; created\_at; resolved\_at; note.

### events

Every event in the scripts' log list. participant\_id; event; at; props (category only, never message text).

Since 12 November (engagement review) these events also hold: kitchen\_item (the kind of change tapped in the app), item\_binned (which item was thrown away, and its food group), bin\_answer (nothing, a little or quite a bit), week\_off and week\_on (the "Your week" switch), and the sent and answered markers for the silence, low-fridge and weekly messages. "Your week" in the app is worked out from these and from meal\_log, items and receipts each time it is shown; nothing is stored for it.

### llm\_calls

Cost monitoring, no content. at; purpose (receipt\_read, daily\_ideas, free\_text, weekly, classify, exclusions); model; input\_tokens; output\_tokens; cached\_tokens; cost\_usd; participant\_id (empty for system jobs).

### metrics\_daily (anonymous)

date; event; count. Updated as events happen, so people who leave still count, without any participant reference. When someone leaves, one anonymous leaver row is also added: weeks\_active and receipts\_sent only, with no segment, no dates beyond the week and no identifiers.

### settings

One row. pilot\_cap (15); pilot\_end\_date; main\_model and small\_model (the Claude model names, changeable without code); paused (true or false). No secrets in this table, and Martin's Telegram ID is kept in the server's secrets only.

### processed\_updates

Technical, holds no message text. telegram\_update\_id; received\_at. Lets the bot skip an update Telegram sends twice. Rows older than 7 days are purged.

### conversation\_state

Technical, holds no message text. participant\_id; waiting\_for (for example city, breakfast\_days, label\_photo); related\_receipt\_id; expires\_at. Remembers what the bot is waiting for. Deleted when answered or expired, and with the participant.

### pronto\_replies
Pronto's own last replies to each person (up to 3, encrypted), kept 24 hours only, so a problem report can show Martin what Pronto said. Never what the person wrote. One row per participant, deleted with them; the background job deletes rows older than 24 hours. (Martin, 3 November.)

## Deletion and retention jobs

- **Receipt photo references:** clear telegram\_file\_id when the person confirms the list, or 48 hours after receipt. No image is ever stored.
- **Unused codes:** after 7 days with no form, delete the participant row.
- **Declined or not taken in:** delete the participant, their sign-up and their Telegram details within 7 days. Delete the Tally submission and empty Tally's Trash.
- **Someone leaves:** delete the participant row, which removes sign-up, habits, consumption estimates, receipts, items, questions, suggestions, meal log, buy suggestions, list and events. Add one anonymous count to the leavers tally. Confirm to the person. Then delete their Tally row and empty the Trash.
- **After the pilot:** at the end date plus 60 days, fill metrics\_daily, check that every reported group has at least 5 people, then delete all participant data.
- **Nothing in llm\_calls or metrics\_daily** carries a participant reference after deletion.

## Open points for the build

- How the Tally answers reach the database: the Tally webhook, confirmed free on all plans. Set a signing secret and verify it, answer within 10 seconds, and de-duplicate by submission id, because Tally retries failed deliveries. The hidden field code arrives in the payload.
- Whether the bot's server runs on Supabase's own functions or a small EU server.
- Exactly which key encrypts the sensitive columns, and how it is rotated.
- A tested export of one participant's rows, for the portability right.
