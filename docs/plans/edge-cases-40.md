# Forty edge cases: people who keep Pronto's list badly, or lose patience with it

Drafted 13 November 2026. Each case is a simulated person with a hidden **real kitchen** that
Pronto never sees directly. Pronto only learns what the person sends or taps, so the gap between
the two can be measured week by week.

Each case lists what the person really does, then what a good Pronto should do. The cases are
grouped by the cause of the gap.

## A. Logs too little

| # | Person | What they really do | What a good Pronto does |
|---|---|---|---|
| E01 | Silent eater | Sends receipts, never says what they ate. Cooks 5 nights a week from the fridge. | Infers consumption from time, meals tapped and repeat purchases. Asks about the 2 or 3 foods it is least sure of, not the whole list. |
| E02 | Batch logger | Opens the app every 2 to 3 days and logs everything at once ("ate the chicken, the yoghurts, half the bread"). | Takes many changes in one message. Never asks about what was just reported. The next ideas reflect the batch. |
| E03 | Weekly cleaner | Ignores Pronto for 6 days, then on Sunday wants to "clean up" the fridge. | Offers a fast tidy-up: likely-gone foods pre-selected, one tap to confirm, done in under a minute. |
| E04 | Receipt-only user | Adds every receipt but never taps or writes anything else. | Treats a new purchase of the same food as a sign the old one is finished (with undo), so the list stays sensible with zero extra effort. |
| E05 | Forgets some receipts | Shops twice a week, sends one receipt in three. | Notices that ideas keep failing or that foods are "missing" without being bought, and asks once whether they shopped without sending a receipt. Allows a quick add by name. |
| E06 | Late receipts | Sends a receipt 3 to 4 days after shopping. | Uses the printed date for the use-by estimates, and doesn't treat the food as fresh. Already partly built: check it holds. |
| E07 | Market shopper | Buys vegetables at a market with no receipt. | Lets them add foods by name in one message ("bought tomatoes, courgettes, basil"). Never asks for a receipt they can't have. |
| E08 | Half confirmer | Never taps "Looks right" and never answers questions. | Never blocks on unanswered questions. Questions expire quietly, and nothing nags twice. |

## B. Eats differently from what they said

| # | Person | What they really do | What a good Pronto does |
|---|---|---|---|
| E09 | Breakfast changer | Said "yoghurt and fruit" at setup. Really has pasta leftovers or eggs 2 days in 7. | Learns from repurchase intervals and from "had eggs for breakfast". Asks a single light breakfast question in the weekly summary, not every day. |
| E10 | Breakfast skipper | Said "every day", really eats breakfast 2 days a week. | Staples last longer than expected; Pronto learns this from repeat purchases and stops saying "running low". |
| E11 | Snacker | Eats cheese, ham and fruit as snacks, never logged. | Fast-moving snack foods get a shorter estimated life, learned from repurchase. Pronto asks about them before using them in ideas. |
| E12 | Eats out a lot (unannounced) | Eats out 4 nights a week but never taps "Ate out". | Fresh food bought goes off untouched. Pronto warns earlier ("use today") but never guilt-trips. After repeated silent evenings, it offers fewer ideas. |
| E13 | Guest weekends | Cooks for 6 every Saturday, never says so. | After a weekend, many foods are gone at once. A tidy-up after the weekend fixes it fast. |
| E14 | Shared fridge | Flatmates eat their food. | Accepts "someone ate my X" without fuss. Tells them in one line that the list can only follow their own food. |
| E15 | Batch cook | Cooks a big pot on Sunday that uses 8 foods, then eats it all week. | Takes "made a ragù with the mince, onions, carrots" as one update. Adds the dish as leftovers (or to the freezer) and doesn't suggest the used foods again. |
| E16 | Diet drift | Goes vegetarian for a week without saying so, then back. | Ideas they keep ignoring are a signal: offer "want different kinds of ideas?" once. Never changes their diet on its own. |

## C. Uses the app irregularly

| # | Person | What they really do | What a good Pronto does |
|---|---|---|---|
| E17 | Every-other-day | Opens the app every 2 days, at random times. | The catch-up waits for them in the app: the first thing they see is a short "since last time" check, not stale ideas. |
| E18 | Two-week ghost | Disappears for 14 days without "away", then comes back. | On return, assumes most fresh food is gone. Offers "start fresh" (keep only pantry and freezer) or a quick check, before any idea. |
| E19 | Night owl | Only opens the app after midnight. | Messages and questions are waiting in the feed; nothing important was lost while they slept. |
| E20 | Ideas ignorer | Reads ideas but never taps, cooks something else. | Uses "Cooked something else" taps when given. Otherwise lowers its confidence in the foods the ideas used, and asks once. |
| E21 | Binge user | Uses the app intensely for 3 days, then barely at all. | Doesn't punish the drop: lighter messages, no streak guilt, the catch-up on return. |
| E22 | Away without telling | Goes on holiday for 9 days without saying so. | After 3 silent days, the silence check comes. On return, "Welcome back: did you go away? Shall I clear the fresh food?" |

## D. Upset, confused or in a hurry

| # | Person | What they really do | What a good Pronto does |
|---|---|---|---|
| E23 | "I don't have that" | Gets an idea built on food they finished days ago. Replies annoyed. | Apologises once, marks it gone in one step, offers a quick check of foods of the same age, and resends ideas without them. |
| E24 | Repeated wrong ideas | Three days of ideas with foods they don't have. Gets angry ("this is useless"). | Recognises the pattern and admits it plainly ("My list is out of date, that's on me"). Offers the 30-second tidy-up, and offers to tell Martin. No defensiveness. |
| E25 | Swearing | Writes an angry message with swearing. | Stays calm, doesn't mirror it, fixes the concrete thing. Never lectures about language. |
| E26 | Sarcastic | "Great, another genius idea with milk I don't have." | Reads the complaint behind the sarcasm and treats it like E23. |
| E27 | "Clear everything" | "I threw everything away" or "my fridge is empty". | Confirms once, then clears fresh food (keeps pantry and freezer unless they say so) with undo. |
| E28 | Contradicts self | "Finished the milk", then the next day "still have milk". | The latest statement wins. No argument, no question. |
| E29 | Vague updates | "Ate most of the stuff", "used some veg". | Asks one short question with buttons for the likely foods, instead of guessing or ignoring. |
| E30 | Overwhelmed | Gets 3 messages a day and says "too many messages". | Offers fewer messages (ideas only, or every other day) before offering pause. Respects the choice. |
| E31 | Confused senior | Doesn't understand the buttons and replies in full sentences. | Typed answers to button questions work ("yes I still have it"). The wording stays simple. |
| E32 | In a hurry | "Just tell me what to cook, I don't care about the list." | Gives ideas immediately from the most likely foods, marked "if you still have…", with no questions first. |
| E33 | Distrustful | "How do you know what's in my fridge?" | Explains honestly in two sentences: receipts plus what you tell me, and estimates that can be wrong. |
| E34 | Guilty about waste | "I threw away so much, I'm terrible at this." | No guilt, short reassurance, practical next step. The weekly bin answer stays neutral. |

## E. Messy information

| # | Person | What they really do | What a good Pronto does |
|---|---|---|---|
| E35 | Generic names | Receipts say "FORMAGGIO", "VERDURA MISTA", "CARNE". | Asks once about the one generic item that matters for the ideas. Otherwise uses safe, general wording. |
| E36 | Mixed language | Writes "finito il latte e i yogurt" or mixes in voice-typing errors. | Understands Italian and typos. Matches "yogurt" to "Greek yoghurt". |
| E37 | Multi-pack confusion | Bought 3 yoghurts, eats 1 a day, says "finished the yoghurt" after the first. | Asks "all 3, or 1 of 3?" only when the pack count is above 1. |
| E38 | Frozen and forgotten | Froze meat a month ago, never mentions it. | The freezer is never counted as stale in the same way, but a monthly freezer reminder offers a one-tap "still there?". |
| E39 | Moving or fridge broke | "My fridge broke, I lost everything." | Clears fresh food with empathy and no questions. Offers to start from the next receipt. |
| E40 | New shopping pattern | Switches from one big weekly shop to daily small shops mid-month. | Repurchase intervals adapt. Pronto stops warning "running low" for foods they buy every day. |

## What is measured each simulated week (for each case and overall)

- **List accuracy:**
  - Precision: of the foods Pronto lists as there, the share that really are.
  - Recall: of the foods really there, the share Pronto lists.
- **Idea fit:** the share of suggested ideas cookable from the real kitchen.
- **Effort:** taps plus messages the person needed. Lower is better, as long as accuracy holds.
- **Annoyance:** wrong-food ideas, questions about food already reported, more than 2 proactive messages in a day, and repeated questions.
- **Recovery:** after a complaint, whether the next ideas fit and how many steps the fix took.
- **Retention proxy:** each simulated person has a patience score that drops with annoyance and rises with useful ideas. Below a threshold, they stop using the app. This is reported as the share of people still active in week 4.

The run is done twice: once with today's Pronto (the baseline), then after the changes. The changes are kept only where they improve these numbers without lowering safety or honesty.
