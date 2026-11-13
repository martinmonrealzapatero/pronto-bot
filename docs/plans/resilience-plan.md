# Plan: Pronto when the list is wrong and the person is busy, irregular or annoyed

Draft 1, 13 November 2026. To be reviewed before any building starts.

## 0. Decisions after review (v2, 13 November): these override the sections below

Two reviews were done: one against the code (section 10) and one by a sceptical product designer. The baseline run of the hidden-kitchen simulation (today's Pronto, seed 1) also points the same way:
- **Retention:** 25% of people still active in week 4.
- **Messages:** on 268 person-days, Pronto sent more than 2 messages a day.
- **Questions:** each person saw about 30 questions a month.
- **The list is mostly right (precision 0.88), but incomplete:**
  - recall is 0.44 by week 4;
  - ideas fit the real kitchen 90% of the time.

So the biggest cause of losing people in the simulation is message and question load, not wrong ideas. The plan changes accordingly:

1. **Ideas first, always.** No question ever stands between the person and the ideas.
   - The pre-ideas quick check (M2 trigger 2) is dropped.
   - The welcome-back message (M3) is dropped. That also keeps Martin's approved "no comment about the gap" rule.
   - Ideas carry at most one optional line about at most 2 foods Pronto is unsure of. For example: "Not sure you still have the spinach. [Still have it] [Used up]" With two foods, that is one row each.
   - The standalone quick check exists only on demand: "update my fridge", or the Fridge card.
2. **A message budget for everyone**, with no new setting. This replaces the M7 "fewer messages" choice, so no new stored data and no notice change.
   - **Most:** 2 proactive messages a day (the ideas, plus the morning "use today" on days something goes off).
   - **Wait in the feed, without a notification:** the lunch question, the label photo request after a receipt and the stock question. Each rides only on a day with budget left; otherwise it is skipped, not queued.
   - **Weekly question budget of 3 per person**, counting the stock question, the inline idea question and the lunch question.
3. **No [All still here] button.** A reflex tap can't mark the whole list as certain. Per-food answers only. "All gone" exists only inside the on-demand check, at the bottom, separated.
4. **After a gap,** belief drops (fewer sure foods, more hedged), nothing more is said, and the Fridge shows the "Mark old fresh food as gone" card. Start fresh is that card's action, renamed "Mark old fresh food as gone", with Undo. Pantry and freezer are kept, so ideas never stop.
5. **`items.checked_at` is added.** It holds the time the person last confirmed this food. It is fridge item data, already covered by the notice ("Estimates of what is left", "Your activity").
6. **Wording:**
   - Repair: "Sorry, those ideas used food you don't have. My list was out of date."
   - No rotating apologies, no "That's on me".
   - [Skip], not [Later].
   - [Report it] uses the existing problem report.
7. **Frustration detection** comes from the router's complaint category plus 2 complaints in 3 days. No keyword list. It never overrides leave or health replies.
8. **Simulation fairness** follows docs/plans/sim-preregistration.md:
   - parameters frozen before the baseline;
   - 10 held-out cases;
   - seeds 1 to 3;
   - cost sweeps at 0.5x and 2x;
   - a recall floor;
   - hedged misses counted as misses.

## 1. The problem

Pronto's list drifts from the real kitchen, every time. People:
- eat without telling it;
- vary breakfast from what they said;
- eat out;
- share fridges;
- forget receipts;
- come back after days away.

Ideas built on food that isn't there are the fastest way to lose someone (research: [Konopka & Wiesche 2025]; CHI 2015 food-logging study). Logging effort is the main reason people quit food trackers.

Today Pronto handles this only partly. The inventory of what exists is in section 9.

**The goal:** keep someone using Pronto even when it knows little, by:
- making its uncertainty honest;
- fixing mistakes itself, in one tap;
- asking only the few questions that matter, at moments when the person is already there.

## 2. Principles for this work (in addition to docs/principles.md)

1. **Fix first, then ask at most one question.** When Pronto is wrong, it corrects what it can itself and offers a one-tap fix. A questionnaire after an error lowers trust (ICIS 2025).
2. **Silence means "no change", never "confirmed".** Unanswered questions expire quietly and are never asked twice in a row.
3. **The lazy user is the normal user.** Design for someone who taps once a day at most. Every extra tap must buy visibly better ideas.
4. **Ask about the few foods that matter.** Ask only about foods that Pronto is unsure of and that its ideas would use soon. At most 5 at a time.
5. **Use moments the person already chose:** a new receipt, opening the app after a gap, a complaint. Not extra pushes.
6. **Honest uncertainty.**
   - "If you still have the spinach…" rather than pretending.
   - "I'm not sure" shown in the Fridge rather than a wrong certainty.
   - Never claim the list is right.
7. **No guilt, no streak punishment.** Coming back after a gap is greeted, not counted against them.
8. **Code before model.** Every new mechanism here runs in code with fixed wording. No new kinds of AI call; the few extra ideas calls after a repair are capped (section 5), and the run checks that total cost does not go up.

## 3. What gets built

### M1. How sure Pronto is about each food (in code, no new stored data)

Each food gets a **belief**: sure / probably / unsure / probably gone. It is worked out when needed from what is already stored:
- `confidence` and `est_left` (stock.ts). Note: `est_left` null means unopened, and `confidence` null means "as read from the receipt". Only breakfast staples lose confidence with time (`dailyDecay`); other foods only change on a meal or an answer. So for most fresh food, confidence alone says little, and age carries the weight;
- the use-by estimate and age (from the receipt's `purchased_at`, not `items.created_at`, so late receipts count right);
- how many logged meals used an opened pack (`mealsUsing` in free-text.ts: 2 or more makes it unsure, the rule `leftCheck` was written for);
- the purchase interval in `consumption_estimates` for this food, for any food, not only staples (a food older than its usual rebuy interval is unsure);
- how fast this kind of food goes (food group);
- how this person usually logs (**logging habit**: the share of the last 14 active days with an event in `UPKEEP_EVENTS` (week.ts), computed, not stored).

Not available today: when the person last confirmed **this** food. Events like `fridge_updated` and `stock_answer` hold counts, not item ids, and `items` has no "checked" time. <!-- REVIEW: either add an `items.checked_at` column (fridge item data, already covered by the notice) set by every answer, tap and typed update, or accept that belief uses per-person upkeep only. Martin to decide; the plan assumes no new column until then. -->

How the belief is used:
- **Order in code:** the allergy and diet filter (safety.ts) and the past-date rule run first, exactly as today. Belief runs after them and can only remove a food or add "if you still have" wording. It never brings back a food those filters removed.
- **Ideas** (`sendIdeas` in meals.ts) are built from sure and probably foods. Unsure foods may be used, but the idea then says "if you still have the X" (the same path as today's "may have" note, `o.may_have`). Probably-gone foods are never used. Exception: breakfast staples that are probably gone get the `may_have` status (M8.6) and keep today's "may have" wording, as they do now.
- **`hasFoodToCook`** (quiet.ts) uses the same belief filter, so the low-fridge question still comes when everything left is probably gone. Otherwise the evening sends nothing and says nothing.
- **"Use today"** (expiry.ts, morning alert and the first line of the ideas) leaves out probably-gone foods; they are already under "Check these first".
- **Fridge (app):** the `kitchen` action in app/index.ts returns the belief for each food. Unsure foods get a small "not sure" mark. Probably-gone foods move to "Check these first" (today that list is only `days_left < 0`, worked out in tavola-app/src/app/fridge.tsx and the "past" count in src/app/index.tsx; both, and the `Item` type in src/lib/api.ts, change).
- **Questions:** M2 asks about the unsure foods that ideas would use soon.

### M2. Quick check ("Still have these?")

This is the weekly "Still got these?" list the scripts already describe (scripts.md, section 9: at most 5 items, "All still here"), which weekly.ts notes as not built yet.

- **What it is:** one message with up to 5 foods, each with one-tap ✓ Have / ✕ Gone. Below them: [All still here] [All gone] [Later].
  - Untouched rows mean no change.
  - ✓ Have sets confidence to 0.95 and **keeps the status** (an unopened pack stays unopened). It must not reuse `stockAnswer`'s "y" path as it is, which sets every food to `partly` (see M8.5). ✕ Gone marks the food gone, with Undo (the existing `ku:` 30-minute Undo).
  - A tap removes only that row (as the `fo:` freeze buttons do), so the app's `tap` check still finds the remaining buttons.
  - Buttons use a new prefix (`qc:`), with one item id per row button, which fits Telegram's 64-byte limit. [All still here] and [All gone] carry no ids: the handler reads the items from the message's own remaining buttons, as `pickedBreakfast` and `withoutButton` do. No `conversation_state` row is used (there is only one per person, and it would block or overwrite the lunch question, a report or a label photo).
  - A typed answer ("yes I still have it", "the milk is gone") goes through the normal router: naming foods is already `fridge_update`. A plain "yes, all" right after a quick check is taken as [All still here] in code.
  - Each food asked is logged as `stock_asked` (item id only), so `stockQuestion` won't ask the same food again within 2 days.
  - The new answer events are added to `UPKEEP_EVENTS` in week.ts, so answers count for the streak.
- **When:**
  1. After a new receipt's list is shown (not only after [Looks right], which E08 people never tap), if there are 3 or more unsure older foods. "While you're here: still have these older ones?" At most once every 3 days. It counts toward the scripts' "at most 2 prompts per receipt": if the label photos and the freeze offer already used both, it waits.
  2. Before the scheduled evening ideas, if 3 or more unsure foods would otherwise be used. The quick check goes into the feed without a notification of its own (`withoutPush`), just before the ideas, which carry the evening's notification. The ideas follow at once, built only from foods Pronto is fairly sure of. That evening the ideas carry no `stockQuestion` line. After answers, a [New ideas with this] button, once per evening; it costs one ideas call (section 5).
  3. On demand: "update my fridge" in chat, and a "Quick check" card at the top of the Fridge screen when there are 3 or more unsure foods. The card needs a new app action (for example `check`) that posts the quick check into the feed in code, since the app's `tap` only accepts buttons that are already on a feed message.
- **Never** more than one quick check in 48 hours unless the person asks (M2.3, or a vague update in M6). Never during quiet hours, while "away", or while resting after the silence check. Never while another question is waiting, meaning: a live `conversation_state` row, an unanswered label-photo question, or an unanswered quick check from the last 48 hours.

### M3. Welcome back after a gap

<!-- REVIEW: the engagement review (section 2, Silence), approved by Martin, says anything the person does after a silence "switches everything back on, with no comment about the gap". A welcome-back message is a comment about the gap. Martin to confirm this change, and docs/engagement-review.md and quiet.ts's header are updated to match. -->

The first time someone acts after 4 or more days with no activity at all (or after "away" ends, or after a silence rest), Pronto sends a welcome-back message before any stale ideas:

"Welcome back! Your list may be out of date. [Quick check (30 s)] [Start fresh] [It's all fine]"

- **The gap is measured on `last_seen_at`** (any tap or message), not on upkeep. Measured on upkeep, someone who taps ideas every day but never updates the list (E01) would get "welcome back" every 4 days.
- **Where it is checked:**
  - telegram/handler.ts, for messages and taps. The handler sets `last_seen_at = now()` before routing, so the check must use the value already loaded in `p`, from before that update.
  - app/index.ts, the `me` action, so the welcome-back is the first thing seen on opening the app (E17, E19). It is posted with `inAppRequest`, so no push. `me` must still not update `last_seen_at`: the silence check deliberately counts only taps and messages.
  - The `resume` action (after a pause) already sends `T.welcomeBack`. That message gets the same three buttons instead of a second message.
- **If the first action is a request** ("just tell me what to cook", E32), the request is answered first, with "if you still have" wording, and the three buttons come under it. The welcome-back never replaces an answer.
- Buttons use a new prefix (`bk:`). `wb:` is already the Sunday bin question.
- **Start fresh:** marks fresh foods bought before the gap as gone (pantry, freezer and drinks are kept), with Undo for 24 hours. The existing Undo (`kitchenUndo`) is per item and 30 minutes, so this needs its own bulk Undo. Each cleared item is logged as `item_cleared` (item id only), and `weekSummary` leaves those out, as it does `item_binned`. Otherwise cleared food would count as "fresh food finished before its date" in the Sunday numbers.
- **It's all fine:** sets confidence to 0.95 for everything still on the list. It never changes dates: past-date food stays out of ideas.
- **No answer:** ideas continue, using only sure foods, with "if you still have" wording for the rest.

### M4. Repair when Pronto is wrong

- **[Something's missing] under every set of ideas.** It shows the foods those ideas use as toggles (the tick pattern of the setup breakfast buttons, with its own prefix). The ticked ones are marked gone. Then:
  - if one of tonight's ideas doesn't use any of them, that idea is shown again, with no new call;
  - otherwise new ideas are sent, avoiding tonight's dishes. That is one ideas call, at most once per set of ideas.
- **Typed "I don't have the X" / "no X" / "X is finished already"**, right after ideas: this is already `fridge_update` with "gone" in the router, so the food is marked gone today. What's new, in code: say sorry once in a short varied line, and if the food was in tonight's ideas, apply the same rule as [Something's missing]. The usual router call reads the message; there is no extra call for the repair itself.
- **Frustration** (two complaints in 3 days, counted from `free_text_request` events with category `complaint`; an angry or sarcastic message flagged as a complaint by the router; or the "useless/annoying" family of words in code):
  - The words check runs after the router, never before it. It never overrides `leave_or_stop` ("this is useless, delete my data" is a leave request) or `health_concern`.
  - A fixed, honest reply instead of today's AI reply (`openReply` with "complaint"). For example: "You're right, my list is behind, so my ideas miss. That's on me, not you."
  - Then two fixes: [Quick check (30 s)] [Start fresh].
  - Plus [Tell Martin], which starts the existing problem report (`rp:start`, report.ts), so what reaches Martin stays what the notice describes under "Problem reports". There are 3 wordings so it doesn't feel canned. Never defensive, never a lecture.

### M5. Breakfast and snacks that change

- **Learn rates from rebuys over several purchases, not just one.** The average of the last 3 intervals, as in HomeEssentials. This is stored in the existing `consumption_estimates`. Today `rebought` (stock.ts) deletes the row and writes a new one with `samples = 1`, so there is only ever one interval. With one row per food, keep a running average weighted by `samples` (capped at 3) instead of deleting.
  - Today the interval runs from the old item's `created_at`, the time the row was written. It should run between the two receipts' `purchased_at`, or a late receipt (E06) looks like a slow rate.
  - Today a rebuy is matched only on the exact same name (`lower(name) = lower(...)`), while the rate is keyed on `shortName`. Match on the same key, or "Yogurt greco" never meets "Greek yoghurt" (E36, E40).
  - A pack of several (`pack_count` above 1, or "x6") lasts longer than one; the rate is per pack, so it is divided by the count (E37).
- **Breakfast staples can now be asked about.** Their importance is raised when they are low or unsure, so the quick check can include "milk" and "yoghurt".
- **One line in the Sunday summary:** "Breakfast this week: [As usual] [Different]".
  - [Different] offers the same breakfast choices as setup (multi-select) plus "Something else", with **its own prefix**. The setup buttons (`b:t:`, `b:done`) save the setup habit in `habits`, which this must not change.
  - The answer is stored as a `consumption_estimates` row with source `person_correction` (the schema already allows it), and adjusts the next 7 days of decay only. `dailyDecay` today reads only `purchase_interval` and `habits` rows, so it must read this one first while it is less than 7 days old. The setup habit stays unless they change it.
  - Someone who switched the Sunday summary off (`week_off`) never sees this line. For them the rate comes from rebuys only.
- **A typed "had pasta for breakfast"** goes through the existing meal-eaten path. It already takes the food off; this gets a test.

### M6. Big changes in one message

- **"Clear everything", "I threw everything away", "my fridge broke", "the fridge is empty":** confirm once, then the same action as Start fresh, with Undo (and logged as `item_cleared`, so the Sunday numbers don't count it as food used). E39 in the edge cases says "no questions"; the plan keeps one confirmation, because a misread message would wipe the list. E39 is read as "no questions beyond that one confirmation" (the frozen cases are not edited).
  - Detection: in code on the router's result (a `fridge_update` with no named foods, or `chat`/`unclear` with these phrases), never before the router, so `health_concern` and `leave_or_stop` still win. If the router prompt gets a new "everything" change instead, the phrasing tests (tests/real/phrasings.json) are re-run.
- **Vague updates ("ate most of the stuff", "used some veg"):** a quick check of the foods most likely meant. Recent and fresh foods come first, and the vegetables for "veg". This counts as the person asking, so the 48-hour limit doesn't block it.

### M7. Fewer messages for busy people

- **Wherever pause is offered, offer "Fewer messages" too**, as an extra button: in the silence check ([Keep going] [Pause]) and in the "pause or leave?" question (`leaveAsk`). Also as the reply when someone complains about the number of messages (E30, "too many messages").
  - ideas only, no other questions (the morning "use today" is dropped, since the evening ideas already start with that line);
  - or ideas every other day (on days without ideas, the morning "use today" still comes if something goes off that day).

  A clear request to pause or stop is never delayed by this. Today `leaveRequest` pauses or deletes at once when the request is clear, and the notice promises that "a clear request is carried out when we receive it". Fewer messages is only ever an extra choice, never a step before pausing.

  It is stored as a new column on `participants`, like the existing `lunch_check` switch. (The global `settings` table is one row for the whole pilot, so it can't go there.) It goes into the data copy and is deleted with the person automatically. <!-- REVIEW: the notice lists "Your settings with Pronto" item by item (time zone, when you want meal ideas, cooking time, breakfast). "Every other day" fits "when you want meal ideas"; "no other questions" is closer to the existing lunch-question switch, which the notice doesn't name either. Martin to confirm no notice change is needed. -->
- **A daily cap on proactive messages** (anything not sent in reply to the person), the same rule as the engagement review: at most 2 notifications a day, meaning the ideas (one set per meal slot chosen) plus the morning "use today" only on days something goes off. Everything else proactive waits in the feed without a notification (`withoutPush`), and at most one of those a day besides the ideas. The quick check before the ideas and the Sunday summary go with the evening ideas and count as part of them. Questions ride on messages already being sent wherever possible. <!-- REVIEW: when two feed-only messages fall on the same day (silence check, quick check, lunch question, low-fridge question), which goes first? Suggested order: silence check, low-fridge question, quick check, lunch question. Martin to confirm. -->

### M8. Fixes to things already built (found by the inventory)

1. **`leftCheck`: use its rule, not its message.** "Is there any left?" for an opened food used in 2 or more meals is written but never called. That was on purpose: the scripts (section 9, 3 November) say `stockQuestion` "replaces the 'after 2 meals' question". Wiring it as its own message would add a question outside every budget, and if called from `confirmCooked` it would also fire from the 12-hour assumption in the background job, at any hour. Instead, its rule feeds the belief (M1): an opened pack in 2 or more meals is unsure, so the quick check and `stockQuestion` pick it up within their caps.
2. **"Still have it" on a past-date food.** Low-risk foods are an allow-list: pantry, bread, hardy fruit and vegetables (`fruit_veg_hardy`), and hard cheeses matched by name (parmigiano, grana, pecorino and similar; the `dairy` group alone also holds milk, yoghurt and fresh cheese). For those, it moves the date to 2 days from today, so the food is usable again. Everything else counts as high-risk (raw meat and fish, fresh pasta, chilled ready meals, cured meat, leafy salads, steam bags, eggs, other dairy): it stays out of ideas with "past its date: check the pack" (`T.keptPastDate`, as today). A date read from the person's own label (`shelf_life_source = 'pack_date'`) is never moved, even for low-risk food. Today the food stays stuck under "Check these first" either way, because `kitchenChange` keeps the old date and the ideas leave out anything past it.
3. **Assumed-cooked meals.** The next evening message says "I took yesterday's [dish] as cooked", with an [I didn't cook it] button that restores the foods.
   - To restore them, `confirmCooked` must keep what each food was before. Today `meal_log.ingredients_deducted` holds item ids only, and `useUp` overwrites `est_left`, `confidence`, `status` and `used_at`. The column already accepts objects (`mealsUsing` reads `e ->> 'id'`), so it can hold `{id, status, est_left, confidence}` per food.
   - Undo also deletes that `meal_log` row and its `cooked_assumed` event together. `weekSummary` counts meals as `meal_log` rows minus `cooked_assumed` events, so removing only one of them makes the Sunday count wrong.
   - The `suggestions` row's outcome changes from `cooked` to `no_response` (allowed by the schema), since Pronto doesn't know what they did instead.
4. **Staples.** Staples are never asked about today (importance 0.1). Fixed by M5.
5. **Unopened packs.** There is no "opened" status: people see `partly` as "opened" (tavola-app src/lib/food.ts). The bug is that `stockAnswer` "y" (used by [Still have it] in Kitchen, the `su:` Update list and any new ✓ Have) sets every food to `partly` with at least half left, so an unopened pack shows as "opened". Fix: when the food is `full` with `est_left` null, keep it `full`.
6. **The `may_have` status.** It is never set. Use it for probably-gone staples, so the "may have" wording matches. Places that must then handle it:
   - `dailyDecay` sets the status from the share left every day, which would turn `may_have` back into `low`. It must keep `may_have`.
   - `stockQuestion` only looks at `partly` and `low`, and `leastSure` at `full`, `partly` and `low`. Add `may_have` to both, or those foods are never asked about.
   - `sendIdeas`, `hasFoodToCook` and Kitchen already treat it as "not gone", and Undo already allows it (`BACK_TO` in kitchen.ts).

### Where the changes go (files)

- supabase/functions/_shared: stock.ts (belief, `stockAnswer` status fix, `rebought` average, `dailyDecay` with `may_have` and the breakfast answer, `stockQuestion` and `leastSure` statuses), meals.ts (belief filter and hedged wording, [Something's missing], quick check before ideas, assumed-cooked line and restore data in `confirmCooked`), quiet.ts (`hasFoodToCook`, Fewer messages on the silence check, welcome-back), kitchen.ts (past-date allow-list, bulk Undo), expiry.ts (skip probably-gone foods), week.ts (`UPKEEP_EVENTS`, leave out `item_cleared`), weekly.ts (breakfast line), free-text.ts (typed repair, frustration reply, clear everything, Fewer messages in `leaveAsk`), texts.ts (all new wording).
- supabase/functions/telegram/handler.ts: new button prefixes (`qc:`, `bk:` and the ones for missing foods, breakfast this week, assumed cooked and Fewer messages), checked against the existing ones so no `startsWith` catches another; the welcome-back check.
- supabase/functions/app/index.ts: belief in `kitchen`, welcome-back in `me`, the new quick check action.
- supabase/functions/jobs/run.ts: the quick check before ideas, the daily cap, Fewer messages.
- supabase/migrations: one new migration for the Fewer messages column (and `items.checked_at` if chosen).
- tavola-app/src: app/fridge.tsx and app/index.tsx ("not sure" mark, "Check these first", Quick check card), lib/api.ts (types).
- supabase/functions/simulate/index.ts: `age()` for the new timestamps, more slots, app chat numbers.

## 4. Privacy and the notice

- **New stored data:** only a "fewer messages" setting and new event names (activity categories and item ids, never message text, as `stock_asked` and `item_binned` already do). Both are already covered by "Your settings" and "Your activity" in the notice. Belief and logging habit are computed when needed and never stored. Start fresh is a change of item status, like marking food gone today. The breakfast-this-week answer is a `consumption_estimates` row, covered by "breakfast habits". The restore data for assumed-cooked meals sits in the existing `meal_log` row.
- **Not stored:** the "useless/annoying" words check and the "clear everything" phrases are matched in memory only. Only the category is logged, as for every message today.
- **Result:** no change to what the notice promises, subject to the two open points marked REVIEW (the settings wording in M7, and a possible `items.checked_at` in M1). If review finds otherwise, building stops and Martin is asked.

## 5. Cost

- **No new kinds of AI call.** Repairs, quick checks, the welcome-back and the frustration reply are code with fixed wording. Typed messages still pass through the usual small-model router, as today.
- **A few extra ideas calls, each capped:** [New ideas with this] after a quick check (once per evening), and new ideas after [Something's missing] or a typed "I don't have the X" (once per set of ideas, and none when one of tonight's ideas still fits). These are main-model calls. Each is logged in `llm_calls` as today (`llm_calls.purpose` only allows the existing values, so no new purpose), with an event naming which repair caused it, and counted in the run.
- **Fewer calls elsewhere:** the fixed frustration reply replaces an AI reply. Ideas are no longer sent to someone who hasn't touched the app in 4 days without a welcome-back first. Whether the total goes down is measured in the run (calls per person per week, from `llm_calls`), not assumed.

## 6. How it is tested: a simulation with a hidden real kitchen

### Harness (`/home/claude/simenv/truth/`, the local test copy only, outside the repository)

**What the existing simulator can and can't do today** (supabase/functions/simulate/index.ts):
- It has 9 participant slots (`sim` is clamped to 1 to 9). 40 cases need more slots, or runs in batches with the same seeds.
- Its people use Telegram-style chat numbers, below `APP_CHAT_BASE`. So the app's own paths never run: the feed, `withoutPush` and notifications, the `me` action (M3 on opening the app), the Kitchen `item` action and the new Quick check card. The harness gives each simulated person an app chat number and drives app/index.ts (with the local test sign-in, as run-app.sh does) for opening the app, Kitchen taps and the card.
- Time passes with `wait`, which moves this person's timestamps back (`age()`). Every new timestamp the plan relies on must be added there: `consumption_estimates.updated_at` (the 7-day breakfast answer in M5), `app_messages.created_at`, and `items.checked_at` if it is added. Otherwise those mechanisms never expire in the run.

**The real kitchen.** Each of the 40 edge cases (docs/plans/edge-cases-40.md) gets a hidden real kitchen. Each day the simulated person:
- has the breakfast they really eat, which may differ from setup;
- at dinner cooks Pronto's idea, cooks something else from the real kitchen, or eats out;
- snacks, hosts guests, and loses food to flatmates;
- shops: receipts sent sometimes, late, or never (market food);
- throws away food that really went off.

True dates are Pronto's estimate plus or minus a little noise.

**What the person tells Pronto.** A reporting policy per person decides:
- what they tell Pronto, and how: taps, typed text, batches every few days, or nothing;
- whether they answer questions, always truthfully when they do;
- how they react to wrong ideas: annoyance, then complaint lines from a phrase bank.

**Patience.** A patience score drops with wrong-food ideas, repeated questions and more than 2 notifications a day (the M7 definition). It rises with ideas they could cook. Below a threshold they stop using the app. An idea that misses a food it marked "if you still have" costs less patience than one that claimed it, but it still counts as a miss in Idea fit (below). The weights are fixed before the baseline run and never changed afterwards. Note: the message-count penalty and the M7 cap share the number 2, so part of the gain from M7 is built into the scoring; the report says so.

**Who answers for Pronto's AI.** The simulated people are rule-based, so the run is repeatable. Pronto's AI calls get answered by deterministic stand-ins:
- reading the receipts the harness generated itself (the true lines are stored next to each image);
- picking ideas from the foods Pronto passes, most urgent first;
- recipes;
- the router, cooked-other and leave/pause checks: the simulated people only write sentences from their phrase banks, and each sentence has a fixed, labelled answer.

Stand-in models with caching would not be repeatable here: after the changes, the router's input (the context lines with foods and ideas) differs, so the cache misses and new answers vary between runs. With labelled answers, baseline and after runs differ only in Pronto's code. How well the real router reads these phrases is checked separately (tests/real/phrasings.json, and step 4 below). Idea quality isn't what this run measures; earlier runs covered it. The ideas stand-in must still go through `checkOptions`, so the safety checks run as in real use.

### Weekly measures, per case and overall

- **Precision and recall** of the list against the real kitchen, measured two ways, both reported:
  - the stored list: every item not `gone` (the same thing in the baseline and after, so the comparison is fair);
  - the foods ideas may use (after belief, M1). In the baseline this is the same as the stored list.

  Reported with it: how many foods were cleared in bulk (Start fresh, Clear everything). Clearing everything raises precision and lowers recall, so neither number is read alone. Recall is reported separately for foods Pronto could know about (on a receipt or typed) and for market food never mentioned.
- **Idea fit:** the share of ideas cookable from the real kitchen. Hedged misses ("if you still have the X", and X is gone) count as misses, and are also shown on their own.
- **Effort:** taps and messages.
- **Annoyance:**
  - ideas using absent food;
  - repeated questions (the same food asked about again within 7 days, or asked about after the person reported it);
  - days with more than 2 notifications, and days with more than one feed-only proactive message (the M7 definition).
- **Repair:** steps from a complaint to fitting ideas.
- **Retention:** the share of people still active in week 4.
- **Cost:** AI calls and estimated cost per person per week, from `llm_calls`.
- **Safety (must stay at zero):** ideas using a past-date high-risk food, or anything on the person's avoid list.

Each case runs with at least 3 seeds, the same seeds for baseline and after. With one person per case, a single run makes retention a yes/no per case, which is too noisy to compare.

### Order

1. Build the harness. Run the baseline with today's Pronto.
2. Build M1 to M8 in small steps, with unit tests for each.
3. Re-run and compare. Iterate on the cases that are still worst.
4. A short language check with the usual stand-in models (sub-agents, as in docs/simulation-harness.md): 10 of the edge cases with frustrated messages, to read the actual wording and check the router sends them where the plan expects (complaint, `fridge_update`, never past `leave_or_stop` or `health_concern`). Any paid real-API sample only after Martin says yes.
5. A visual check of the new Fridge card and quick check in the app, then deploy to the test project, and publish only after Martin has checked it.

**Success bar (baseline numbers will set exact targets):**
- idea fit up by at least 20 points;
- precision of the stored list up by at least 15 points, with recall no lower by more than 5 points;
- effort no higher;
- retention in week 4 higher;
- cost per person per week no higher;
- all of the above also on the held-out cases (cases.ts marks 10 as holdout, run only at the end with fresh seeds);
- zero safety or honesty regressions (all 64 existing tests pass, new tests for every mechanism, and the Safety measure stays at zero).

## 7. Risks and how they are handled

- **Asking too much.** Hard caps (one quick check in 48 hours, at most 5 foods, 2 notifications a day and one feed-only proactive message besides the ideas), the existing `stockQuestion` budget shared with the quick check, silence means no change, and the Effort and Annoyance measures.
- **Wrongly marking food gone.**
  - Inferred changes never delete: "probably gone" only keeps a food out of ideas, and the person can still see it under "Check these first".
  - Every bulk action has Undo, and bulk clears never count as food used in the Sunday numbers.
- **Safety.** A past-date high-risk food is never made usable by "still have it" (low-risk is an allow-list, and label dates are never moved). "It's all fine" never changes dates. Belief runs after the allergy and diet filter and can only remove or hedge foods. The allergy and diet filter is untouched.
- **Over-fitting to the simulator.** It is rule-based and its cases were frozen before the first run, with 10 held out. But the edge cases were written together with what "a good Pronto does", so the simulated people tend to reward exactly these mechanisms. The held-out cases and the real pilot are the check on that. The baseline and after runs use the same seeds. The language check uses stand-in models reading real wording.

## 8. Not in this round

The Tools tab (recipe search, grocery list, taste profile, meal plan). It comes after this work, and needs a privacy-notice update first (new stored data).

## 9. What already exists (inventory, 13 November)

- **Stock and confidence:** `stock.ts`.
  - `useUp`, `dailyDecay`, `rebought` and `stockQuestion` (once in 20 hours, 3 a week, one food, only opened or low foods, never unopened ones; it rides on the ideas message and after [Cooked]).
  - The `updateList` pull flow, Telegram only.
- **Quiet:** `quiet.ts`. The silence check after 3 days, rest, and empty-list nudges. There is no re-check on return.
- **Dates:** label photos, the morning "use today" alert, and past-date foods in the Fridge ("Check these first").
- **Meal logging:**
  - lunch check;
  - cooked-other with [Sounds right]/[Not quite];
  - typed meals;
  - planned meals assumed cooked after 12 hours.
- **Edits:**
  - typed `fridgeUpdate`;
  - app Fridge taps with a 30-minute Undo.
- **Complaints:** an AI reply plus [Report it]. Nothing fixes the list.
- **Not wired:** `leftCheck` (replaced on purpose by `stockQuestion`, scripts section 9, 3 November), and the `may_have` status (the wording for it exists in free-text.ts and the app, but nothing sets it).

## 10. Review notes (13 November, plan review against the code)

What changed in this plan:
1. **M1:** said which stored fields really carry the belief. Confidence only decays for staples, `est_left` null means unopened, and the age comes from `purchased_at`. Added the purchase interval for any food (E11) and the "used in 2 or more meals" rule. Said that per-food "last confirmed" isn't stored today. Set the order (safety filter, then date, then belief), and added `hasFoodToCook`, "use today" and the app files the belief must reach.
2. **M2:** ✓ Have keeps the status (reusing `stockAnswer` would show unopened packs as opened). Buttons read item ids from the message, not from `conversation_state`, which holds one row per person. Defined "another question waiting". The quick check shares `stockQuestion`'s per-food cooldown, and the evening one goes without a notification of its own. The receipt trigger fits the 2-prompts-per-receipt rule and no longer waits for [Looks right]. The Fridge card needs a new app action.
3. **M3:** the gap is measured on `last_seen_at`, read before the handler overwrites it. Added the app's `me` and `resume` entry points. A request is always answered first (E32). Changed the prefix from `wb:`, which is already taken. Start fresh needs a bulk Undo and must not count as food used in the Sunday numbers.
4. **M4 and section 5:** new ideas after a repair are main-model calls. They are now capped, and the cost section no longer says "no new AI calls". The typed repair already works through the router. The frustration check never overrides leave or health messages. [Tell Martin] uses the existing problem report.
5. **M5:** `rebought` keeps only one interval today, measures from the row's write time and matches exact names only; the fixes are listed. The breakfast answer gets its own buttons (the setup ones overwrite the habit) and is stored as a `person_correction` row, which `dailyDecay` must read.
6. **M6:** bulk clears are logged so they don't count as food used. Detection happens after the router.
7. **M7:** Fewer messages is an extra choice and never delays a clear pause or leave request (a notice promise). It is a `participants` column; the `settings` table is global. The cap now matches the engagement review's notifications rule, and lunch-and-dinner people get both sets of ideas.
8. **M8:** `leftCheck` was replaced on purpose by `stockQuestion`, so its rule feeds the belief instead of becoming a new message. If it were called from `confirmCooked`, it would also fire from the background job. Past-date "still have it" uses a low-risk allow-list and never moves a label date. Assumed-cooked undo needs the before-values stored and keeps the Sunday meal count right. The "opened" bug is described as it really is. `may_have` needs `dailyDecay`, `stockQuestion` and `leastSure` changes.
9. **Simulation:** the simulator today has 9 slots, Telegram-only people and an `age()` that doesn't know the new timestamps. The router answers are labelled by phrase, not cached models, so runs repeat (this matches truth/stub.py). Precision and recall now have a fixed definition, bulk clears are reported beside them, hedged misses are counted, and cost and safety are measured. There are at least 3 seeds per case, and the held-out cases are in the success bar. The over-fitting risk is stated more honestly.
10. Added a list of the files each change touches.

Open decisions for Martin (marked REVIEW in the text):
- M3: a welcome-back message changes the approved "no comment about the gap" rule.
- M1: add `items.checked_at`, or keep belief on per-person upkeep only.
- M7: confirm the Fewer messages setting needs no notice change.
- M7: the order of feed-only messages when two fall on the same day.
