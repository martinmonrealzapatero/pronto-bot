# Engagement review: making Pronto simpler, and worth coming back to

Written 12 November 2026 by Claude (design partner), for Martin and the project lead.
Branch `principles-and-app`. Nothing here is deployed or pushed.

Martin asked: analyse the whole project, simplify it, and help people come back, for example
with a streak for keeping the fridge up to date. This page says what I found, what I built,
what I chose not to build, and what needs Martin's decision.

## The short version

People will not come back for a streak. They come back when opening the app answers a real
question ("what do I cook tonight, and what is about to go off?") faster than opening the
fridge does. So the work went into three things, in this order:

1. **Remove the places where people silently fall out** (no answer, a dead end, a wrong label).
2. **Make keeping the kitchen list true take one tap**, with no waiting and no AI call.
3. **Show people what they got out of it each week**, in their own numbers, and count weeks in a
   row as a quiet fact. This is the "streak", built so it cannot be used to pressure anyone.

Everything is code and data Pronto already holds. No new tables, no new services, no new AI
calls. Two changes remove AI calls.

## How I looked at it

I read the code, the scripts, the plan and both privacy notices, then followed one participant
through four weeks: sign-up, first receipt, daily use, the evening nudge, a week away, coming
back, and leaving. I ran the app against a private local database with fake data (no real
people, no real API) and tapped through each state.

## What the research says

| Finding | Source | What it means for Pronto |
|---|---|---|
| A habit took 66 days on average to form, and missing one opportunity did not materially affect it. People who were very inconsistent did not form the habit. | [UCL, on Lally et al. 2009](https://www.ucl.ac.uk/news/2009/aug/how-long-does-it-take-form-habit) | A four-week pilot will not finish a habit. Missing a day must cost nothing; a regular rhythm matters more than an unbroken chain. |
| When a streak breaks, people often abandon the activity instead of starting again. Messages that point at the failure do not bring them back. Paying to "repair" a streak monetises a badge. | [Silverman and Barasch, Journal of Consumer Research 2023 (CU Boulder summary)](https://www.colorado.edu/business/news/2023/04/20/research-streaks-marketing-tech-barasch) | A daily streak would give every participant a moment to quit. Never show a broken run, never send "you're about to lose it". |
| Long daily streaks turn from pride into obligation; suggested fixes are grace periods built in from day one, rest days, weekly goals instead of a growing daily counter, and keeping what was earned. (A practitioner's view, not a study.) | [Yu-kai Chou, streak design](https://yukaichou.com/gamification-analysis/streak-design-gamification-motivation-burnout/) | Count weeks, forgive a missed week from the start, no purchases or penalties. |
| A marked "use it up" shelf and a weekly use-it-up meal: 40% less food waste among the 75 households that answered both surveys, and almost 50% less for fresh fruit, vegetables and meat. | [BehaviourWorks Australia and OzHarvest](https://www.behaviourworksaustralia.org/major-project/reducing-food-waste-the-use-it-up-tape-impact-study) | "Use first" at the top of Today is the right centre for the app. Keep it truthful. |
| One "Use-Up Day" a week in over 1,000 Canadian families: food waste down by a third; eight weeks later, eight in ten were still making a use-up meal. (Run by Hellmann's with BEworks, so read it as industry research.) | [Unilever](https://www.unilever.com/news/news-search/2021/one-use-up-day-a-week-cuts-food-waste-by-third/) | A weekly rhythm sticks. A weekly moment is the right size for Pronto too. |
| In a small trial of two food-waste apps (six students), people valued the stock overview and recipes from what they had, and dropped off because of manual work: typing in food, dates and every change. They asked for automation, reminders for food about to go off, and a simple weekly overview. The trial was sponsored by one app's maker and found no measurable drop in waste. | [JMIR Formative Research 2022](https://formative.jmir.org/2022/9/e38520) | Receipts already solve the typing-in problem, which is Pronto's real advantage. The remaining manual work is saying what was used. That must be one tap. A weekly overview is what users of these apps ask for. |
| People switch notifications off when they are irrelevant or too many. What brings them back is proof of value first, and control over how often. (Braze's own figures and a small staff survey.) | [Braze](https://www.braze.com/resources/articles/opt-out-of-push-notifications-why-users-do-it) | At most two notifications a day, each about something that matters today. Everything else waits in the app. |

Two cautions on the evidence. The food-waste trials are short and rely on what people report.
And nothing shows that streaks cut food waste. So the weekly run is the smallest part of this
work, and the part to remove first if anyone finds it annoying.

## Top findings, ranked by how many people they would lose

1. **Pronto went silent when the food ran out.** When the list had nothing to cook from, the
   evening job sent nothing, with no explanation. The person stops hearing from Pronto, assumes
   it is over, and never sends the next receipt. This is the pilot's key number ("receipts
   still coming in week 3"). The scripts (section 5c) already had the answer; it was not built.
2. **Pronto never stopped talking to people who had gone.** Every approved person got an AI
   call and a notification every evening for ever, answered or not. That is nagging (against
   principle 5), and it is the largest avoidable cost. The scripts (section 5) had the answer here too.
3. **Keeping the kitchen true was slow and could go wrong.** Each tap in Kitchen ("Finished")
   was turned into a sentence and sent through the message router: an AI call, a few seconds'
   wait, and a chance of marking the wrong food. A tap already says exactly which pack.
4. **Leaving ended with an error.** After "Leave and delete my data", the app showed "Pronto
   didn't answer. Check your connection." The notice promises to confirm the deletion.
5. **A food five days past its date was labelled "today" under "Use first".** The app worked out
   days on the phone and treated anything past as today. That is untrue and unsafe.
6. **The app spoke Telegram.** "Tap 📎", "use the buttons below", "tap ❓ Help", "swipe left
   on the message", "send /start". None of these exist in the app, so several messages ended
   in a dead end.
7. **A paused person was told to sign up.** Today showed "Start with the short sign-up below"
   for anyone not approved, including people who had only paused.
8. **Setup could swallow messages, or get lost.** Until the setup taps are done, anything typed
   is read as a setup answer (so "Get ideas now" could be saved as a breakfast food). And the
   questions leave the feed after 7 days, with no way to get them back.
9. **Settings led nowhere.** Each Settings row asked Pronto a question, but follow-up questions
   needed typing and Settings has no text box. Settings itself was a small link at the bottom of Today.
10. **Up to three scheduled notifications a day** (use today, the lunch question, the ideas),
    against the scripts' "at most one scheduled message a day, or two".
11. **Nothing ever showed people what they got out of it,** and the pilot was not collecting its
    own outcome: the sign-up form asks about last week's waste, but nothing asked again.
12. **A new person saw "Get ideas now" before adding any food,** and got "your fridge list is empty".

Not user-facing, but found on the way:

- **A copy of your data cannot reach an app user.** `/export` sends the file through Telegram
  to the person's chat, which an app user does not have. Needs a decision (below).
- **The short privacy answer is wrong for the app.** It says "we don't store the receipt
  image"; the app keeps it encrypted for up to 48 hours. Needs a decision (below).
- **Opening the app does not count as being active.** Only taps and messages do.

## What I built

### 1. Your week, and weeks in a row (the honest "streak")

`_shared/week.ts`, `_shared/weekly.ts`, the Today screen, Settings.

- **Today shows "Your week":** meals cooked from your kitchen, fresh foods finished before their
  date, and roughly what those foods cost on the receipt. Lines with nothing in them are left out.
- **"Kitchen kept up to date 3 weeks in a row."** A week counts if the person did any one thing
  that keeps the list true: added a receipt, logged a meal, said they ate out, or updated a food.
- **The rules that keep it kind:**
  - Weeks, not days. One action a week is enough, so a night out, a busy week or being ill never costs anything.
  - One missed week in a row is forgiven, from the start. Two end the run.
  - An unfinished week is never a miss.
  - A run that ended is not mentioned. There is no "you lost it", and nothing is ever sent to protect it.
  - It appears from the second week only, as a plain fact, with no badges, points or levels.
  - It is about the kitchen list, never about what or how much anyone eats. "Ate out" and "Skipped" count as keeping it up to date.
  - One switch in Settings turns off both the card and the Sunday summary.
- **Honest numbers.** Food thrown away is never counted as used (see "Threw it away" below). A
  meal Pronto only assumed was cooked is not counted. The card says "From what you've told me.
  It's a rough count, not an exact one." It says food was *finished*, never that money was *saved*:
  Pronto cannot know what would have happened otherwise.
- **The Sunday summary** (scripts section 9, the summary and the bin question only): one message
  in the feed on Sunday evening with the same numbers and "Did anything go in the bin this
  week? [Nothing] [A little] [Quite a bit]", plus [Stop these summaries]. It has no notification
  of its own. This gives the pilot its outcome measure, which was missing.

### 2. Pronto says why it is quiet, and stops when nobody is there

`_shared/quiet.ts`, `jobs/run.ts`.

- **Empty list:** the first evening there is nothing to cook from, Pronto asks once, in the
  scripts' words: "Your fridge looks nearly empty on my side. Did you shop since your last
  receipt?" It is asked again only after a new receipt has come and been used up. No AI call is
  made on those evenings.
- **First receipt:** approved two days ago and no receipt yet: one reminder, never a second.
- **Silence:** after 3 days without a tap or message, Pronto asks once, in the scripts' words:
  "Still want these ideas? [Keep going] [Pause]". With no answer it rests: no ideas, warnings or
  questions, and no AI calls. Anything the person does switches everything back on, with no
  comment about the gap. After [Keep going], someone who reads without tapping is not asked
  again for a week.
- **Martin is told once** when someone goes quiet, because a word from a person helps more than
  another automatic message. Nothing about the person is kept outside their own rows.

### 3. Kitchen changes by tap, in code

`_shared/kitchen.ts`, the app's `item` action, the Kitchen screen.

- Finished, Threw it away, Opened, Froze it, Took it out and Still have it are done at once, in
  code, for exactly the pack that was tapped. No AI call, no wait. Each "gone" has an [Undo] for 30 minutes.
- **"Threw it away" is separate from "Finished".** The reply is neutral ("Got it. The spinach is
  off your list."). Only the item and its food group are logged, so the weekly numbers stay
  honest and the pilot can see what kind of food gets binned.
- **"Check these first":** foods whose date has passed are listed at the top with the usual
  caution, and three answers. This is the 30-second tidy-up for someone coming back after a week.
- Freezing and defrosting still go through the existing freezer rules and wording.

### 4. The app, one next step at a time

`tavola-app/src/app/*`, `src/lib/*`.

- **Today** shows one thing first, depending on where the person is: the sign-up, the setup
  questions, "Add your first receipt", "foods to check", or "Use first". "Use first" now appears
  only for food due within 3 days.
- **Dates are worked out by Pronto** in the person's time zone and sent to the app. A passed
  date says "past its date".
- **Setup comes first** and shows only the current question; [Continue] brings it back if it has left the feed.
- **Paused** has its own state with [Start again] (done in code).
- **Settings is a tab.** Each row answers in Ask, where there is a text box. Report a problem,
  What Pronto can do, and the Your week switch are there.
- **Leaving** shows Pronto's confirmation on its own page and signs out.
- **"Get ideas now"** uses the shortcut, which saves one router call each time.

### 5. App wording, and fewer notifications

`_shared/texts.ts` (`APP_T`), `_shared/app-channel.ts`.

- Thirteen messages or button labels that pointed to Telegram's buttons or commands have app versions, swapped in
  only for app users. Telegram users see no change.
- The lunch question and the Sunday summary wait in the feed without a notification. A phone
  now gets at most the morning "use today" (only on days something goes off) and the evening ideas.

## Checks

- Unit tests: **63 pass** (53 before, 10 new: week boundaries, the run and its forgiveness,
  wording with no guilt or pressure words, quiet mode, the empty-list rules, kitchen taps, app wording).
- App type check (`npx tsc --noEmit`): clean. Functions type check (`deno check`): clean.
- A private local database with fake data: 35 checks of the new flows passed, including that one
  person cannot change another's food and that deleting a participant removes every new record.
  The script was a throwaway and is not in the repository.
- The app was built and opened locally: Today (new, set up, with food, paused), Kitchen and
  Settings, with no console errors.
- No real API call was made, and the live bot was not touched.

## How Martin can check it himself (after the lead deploys to the test project)

1. Open the app. Today shows one thing first. With food on the list you see "Use first" or "foods to check".
2. Open Kitchen, tap a food, tap Finished. The reply appears at once, with Undo. Tap Undo and the food is back.
3. Tap a food, then "Threw it away". Today's "Your week" does not count it as finished.
4. In Settings, turn "Your week" off. The card on Today is gone. Turn it on again.
5. In Settings, tap "Pause messages" and confirm in Ask. Today says "Paused" with Start again.
6. On a Sunday evening, the summary appears above the ideas, with the bin question.
7. In Supabase, Table Editor, events: the taps above show as kitchen\_item, item\_binned, week\_off, with no text you typed.

## What needs a simulator run

No prompt changed, and no model-facing behaviour changed. These flows should still be run in
the simulator, because their timing or route changed:

1. **A full week with the background job**: evening ideas still arrive for an active person;
   the Sunday summary arrives once, before the ideas.
2. **Empty list**: a person whose food runs out gets the low-fridge question once and no AI call.
3. **Silence**: no taps for 3 days gives the one question; no answer gives rest; any tap resumes.
   Any existing scenario that leaves a person silent for more than 3 days will now see ideas stop.
4. **Kitchen taps in the app** (`item`): each of the seven changes, and [Undo].
5. **Leaving from the app**: the reply carries `status: "left"` and Pronto's confirmation.
6. **Setup from the app**, including [Continue].
7. **Round 2 safety regression**, unchanged, to confirm the fixed replies (health, leaving,
   allergies) still come out word for word for app users after the wording swap.

## Ideas I did not build, ranked

| # | Idea | Why it matters | Effort |
|---|---|---|---|
| 1 | Ideas as cards on Today (dish, minutes, reason), with the recipe opening in place | The spec's first screen; today it is a text message with buttons 1, 2, 3 | Medium: needs the app to receive ideas as data |
| 2 | "Still got these?" in the Sunday summary (scripts 9) | Five doubtful foods, one tap each; keeps the list true without opening Kitchen | Small |
| 3 | Count opening the app as being active | Quiet mode would not question people who read and cook without tapping | Small, but needs a privacy decision |
| 4 | A use-up day the person chooses ("Thursdays I clear the fridge") | The best-evidenced habit in the research | Medium |
| 5 | "Worth buying next" and the shopping list (scripts 9 and 13) | Brings people back before shopping, which is when the next receipt is made | Large |
| 6 | Receipt reading in the background, with a notification when done | Today the person waits about a minute on one screen | Medium |
| 7 | A copy of your data inside the app | Closes the export gap | Small, needs a decision |
| 8 | Settings as real controls (a stepper for servings, and so on) | Removes several AI calls and the jump to Ask | Medium |
| 9 | Stronger outline on the quiet buttons | Their border is fainter than accessibility guidance asks for | Small |
| 10 | Count away weeks as kept | A two-week holiday ends a run today | Small |

Not recommended: daily streaks, badges, points, comparing participants, streak freezes or
repairs, "don't lose it" notifications, and any message timed to pull back someone who chose to stop.

## Decisions needed from Martin

1. **Approve the new wording?** It is in `texts.ts` under "Engagement review", marked as waiting.
   Recommendation: read it aloud and change anything that does not sound like you. The two
   questions quoted from the scripts are unchanged.
2. **Keep the weeks-in-a-row line?** Recommendation: keep it for the pilot and ask about it in
   the interviews. It can be removed in one line without touching the weekly numbers.
3. **Three days of silence, then rest: right for a four-week pilot?** It follows the scripts and
   saves an AI call a day per person who has stopped. The risk is losing someone a reminder
   would have brought back. Recommendation: keep it, and message quiet people yourself.
4. **Should opening the app count as being active?** It would mean recording when the app was
   last opened. Recommendation: yes, and add to the notice's activity line: "and when you last
   opened the app".
5. **The settings line in the notice.** It lists time zone, meal times, cooking time and
   breakfast. The Your week switch, the lunch question switch and away dates are settings too.
   Recommendation: add "and which summaries and reminders you want". I built the switch using
   the record of the tap, which the notice already covers under "buttons you tap".
6. **"Threw it away" is recorded per food** (which item, and its food group). I read this as
   covered by "buttons you tap" and "answers to check-in questions". Recommendation: confirm,
   and consider adding "including when you tell Pronto food was thrown away".
7. **The short privacy answer in the app.** It says no receipt image is stored. Proposed app
   wording: "Short version: we read your receipts with an AI service, keep the list of items
   until 60 days after the pilot ends, and keep the receipt photo, encrypted, for at most 48
   hours. Full notice: [link]. To leave and delete everything, just tell me." This must be fixed
   before participants move to the app. I did not change it, because it is notice wording.
8. **How does an app user receive a copy of their data?** Options: Martin emails the file from
   the pilot address (simple, and the notice already names Gmail), or a download inside the app.
   Recommendation: email for the pilot. The app now says "He'll get it to you himself."
9. **Notifications.** The lunch question and the Sunday summary now arrive without one.
   Recommendation: keep it that way.

## Privacy check of what was built

- No new table, column, provider or kind of data. New records are events of the person's own
  taps (`kitchen_item`, `item_binned`, `bin_answer`, `week_off`, `week_on`, and the sent and
  answered markers for the questions above). They sit in `events`, are deleted with the
  participant, and feed the anonymous daily counts like every other event.
- No message text is stored. Nothing new goes to the AI service.
- Allergies and diet are untouched: no new code reads them, and no AI call was added.
- The note to Martin about a quiet person names their participant code, as his other messages do.
- Checked on the local database: deleting a participant leaves none of the new records, and no
  participant code in system events.
