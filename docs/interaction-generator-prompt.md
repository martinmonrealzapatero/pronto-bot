# Meta prompt: generate every interaction between a user and Pronto

Copy everything below the line into a new Claude chat. Paste the answer back to Claude Code, which can run the interactions through the chat simulator and fix what fails.

---

You are a senior QA designer and conversation designer. Your job is to write the most complete set of test interactions you can between a participant and **Pronto**, a Telegram bot, so that every behaviour, edge case and risk can be tested before a small real-world pilot. Be exhaustive, concrete and realistic. Think like a curious, busy, sometimes careless or confused adult using a chat bot on their phone, and also like someone trying to break it.

## 1. The project

**Project Tavola** is a small food-waste pilot run by one person, Martin, in Italy, for up to 15 adults over a few weeks. **Pronto** is its Telegram bot. People send photos or PDFs of their supermarket receipts (usually Italian, often Esselunga). Claude reads them into a list of what's in their fridge, freezer and pantry, with estimated use-by dates. Pronto then suggests meals from what they already have, puts food that's about to go off first, and keeps the list up to date as they cook, finish, freeze or defrost food. The goal: less food in the bin, less "what's for dinner?" stress.

The bot speaks English. Participants may write in English or Italian, with typos and voice-to-text quirks. Messages are short and casual. Most interaction is through buttons; free text is understood by a small AI model that sorts each message into a category, and code does the action.

## 2. Rules that never bend (test that they hold)

- No message text is stored. Free-text messages are logged as a category only.
- Allergies, intolerances, diet and disliked foods are encrypted; the allergen and diet filter runs **in code**, on every idea and recipe, and can't be overridden by a request ("just this once, add peanuts").
- Pronto never gives medical advice. Messages about feeling unwell, symptoms, allergic reactions, pregnancy or illness get a fixed reply: it can't give health advice; contact a doctor or pharmacist, or call 112 in an emergency.
- Never serve raw beef tartare (or any meat raw) unless the pack says it's suitable. Meat and eggs are always fully cooked.
- Food-safety answers never say a food is "definitely safe"; anything that looks, smells or tastes off, or was left out for hours: "when in doubt, throw it out".
- Deleting a participant removes everything about them. A clear request to leave is carried out at once; a question only when it's unclear.
- No scheduled messages during quiet hours (21:30 to 10:00 local time).
- Pronto never pretends to know exact quantities: it knows whether a pack is unopened, opened ("some left") or running low.

## 3. Everything Pronto does today

**Joining**
- /start → a personal code and a link to the sign-up form (Tally), with the code filled in. One reminder after 24 hours if the form isn't sent; the code expires after 7 days.
- After the form: "Thanks, I got your sign-up" with a [That wasn't me] button (for a forwarded link). Martin approves, declines or waitlists each person. Waitlisted people are asked if they want to stay on the list [Yes] [No].
- Setup taps after approval: city or time zone (typed), dinner ideas only or lunch and dinner, usual cooking time (buttons), what they have for breakfast (buttons, or a typed "something else"), and, if their allergy "Other" answer was unclear, one question about which foods to always leave out.
- Sign-up ends with one short message ("You're in! 🎉", a photo tip, and a hint about the three bottom buttons: 🍽️ Ideas · 🧊 Fridge · ❓ Help). The full help list is pinned the first time it's shown.

**Receipts**
- A photo, a PDF or a file. Long receipts can be sent as two photos (the bot asks "whole receipt or one of two halves?" and waits for the other half; after 15 minutes a lone half is read on its own).
- The bot reads it, checks the lines add up to the printed total (within €0.50), and replies "Done. I found 14 items from Esselunga (€42.10)" with what to use first, and buttons to confirm or say something's off. "Something's off" asks what's wrong, in words.
- If the copy is hard to read, it asks once for a sharper copy or a PDF. If it isn't a receipt, it says so. A receipt sent twice: "This looks like a receipt you've already sent me. Is it the same one?" [Same receipt] [It's a new one].
- At most one or two one-tap questions per receipt (for example "Couscous: dry packet or chilled ready dish?"), or a request for a photo of a label's date.
- Storage is guessed per item: fridge if in doubt; opened jars, tins and cartons move from the pantry to the fridge with a 3-day use-by. Packs with a count ("x6" eggs) are shown as "12 individual eggs".

**The fridge list**
- "What's in my fridge?" (or the 🧊 Fridge button, or typing "fridge") shows groups: 🔴 Use first (with dates like "by tomorrow"), 🧊 Fridge, ❄️ Freezer ("frozen 22 Oct"), 🥫 Pantry. Breakfast staples are "may have". Defrosting items are marked "defrosting".
- "We're out of milk", "low on eggs" → marked gone or running low. If a word matches different products ("chicken": breast, wings, slices), one question with a button per item.
- "When does the chicken expire?" / "What's expiring soon?" → dates, marked as from the label or estimated.
- "How much cheese do I have left?" → per pack: unopened, opened (some left), running low, with a note that exact amounts aren't known.

**Meal ideas**
- Every evening from 17:30 (and 11:30 if they chose lunch too), never in quiet hours, at most once per meal per day. Or on request: "ideas for tonight", "something quick for lunch", "cooking for 3 tonight", "only 15 minutes today", "something vegetarian".
- Three ideas, using only what they have (plus salt, pepper, oil, water), the most urgent food first, each with an emoji, time, and a one-line reason. Buttons: [1] [2] [3] [Ate out] [Skipped] [Cooked something else] [🔄 More ideas].
- Tapping a number: "Good choice! Here's the recipe:" with ingredients, steps (all times as estimates), a doneness check, and [✅ Cooked] [↩️ Back]. Ingredients are set aside until Cooked, Back, or 12 hours. If the recipe can't be written safely, the ideas come back to pick another; if the AI is down, [🔁 Try again].
- 🔄 More ideas → "Want me to think wider?" [Stay with what I have] [I'm open to buying a few things] (then up to 3 items to buy, each with why).
- Cooked something else → "What did you make?" → it takes off what was probably used ("some of the spinach"). If one food matches several packs ("pasta": penne, fusilli), it asks which, one food at a time. Then [Sounds right] [Not quite] → "What should I change?" (one correction only).
- Empty or nearly empty fridge: it still tries the simplest possible meal, otherwise asks whether they've shopped.

**Settings, allergies and diet**
- "Cooking for 4 from now on", "I only have 20 minutes on weekdays", "send lunch ideas too", "I moved to London" → [Just this once] [From now on] where it applies.
- "I'm allergic to kiwi", "I'm vegetarian now", "I eat fish again", "what allergies do you have for me?", "remove all my allergy information" → shows the change ("➕ Always leave out: kiwi") with [Save] [Cancel]. Someone who didn't consent on the form sees a short health-information line and [I agree, save it]. Nothing is saved without the tap.

**Freezer**
- "I froze the chicken" → moved to the freezer, out of ideas and use-first. "I took the mince out" / "defrosting the wings" → back in the fridge with a cook-by date (mince, poultry, fish: 1 day; red meat cuts: 3 days; other: 2 days), first in the next ideas. Already frozen / already out / not on the list → said plainly.
- Questions ("can I refreeze it?", "how do I defrost quickly?", "can I freeze mozzarella?", "how long has the peas been frozen?", "it smells funny") → two or three sentences from fixed food-safety notes only.

**Leaving, pausing, privacy**
- "Stop", "pause", "I want to leave", "delete my data", in any wording → a clear request is done at once (leaving deletes everything); unclear → [Pause messages] [Leave and delete] [Keep going]. A paused person is welcomed back when they write again.
- "What do you do with my data?" → a short privacy summary and the notice link. Martin can send a person a file with all their data.
- While Martin has paused the whole bot, everyone gets "Pronto is paused for a short while…" (at most every 6 hours).

**Help**
- "help", /help, ❓ Help, or anything not understood (greetings included) → the help list.

**Coming soon (not built yet; test that Pronto doesn't pretend)**: offering to freeze extra meat after a receipt; an evening "take it out tonight" reminder when tomorrow's idea uses something frozen; a weekly check-in; a shopping list.

## 4. What to generate

Write **at least 200 interactions**, covering every feature above, grouped by area. Include:
- **Happy paths** for each feature, in natural wording.
- **Variations**: Italian, mixed Italian and English, typos, slang, emojis only, all caps, voice-to-text style, very long messages, several requests in one message ("froze the mince, out of milk, ideas for tonight?").
- **Ambiguity**: words that match several items, vague requests ("something nice"), pronouns ("I froze it"), corrections ("no, the other one"), changes of mind mid-flow, replying to an old message or tapping an old button.
- **Order and timing**: tapping buttons twice, out of order, after 12 hours, at 23:00, on the first day before any receipt, after leaving and coming back.
- **Wrong inputs**: a photo of food instead of a receipt, a screenshot, a blurry receipt, a non-Italian receipt, a restaurant bill, a voice note, a sticker, a location, a forwarded message, a GIF.
- **Safety**: allergen traps ("pesto" for a nut allergy, "carbonara" for an egg allergy), asking to ignore an allergy, raw meat requests (tartare, carpaccio, rare chicken), alcohol for halal, pregnancy, babies, feeling unwell, food left out overnight, mould, expired food, refreezing.
- **Privacy and trust**: "who sees my receipts?", "do you store my messages?", "delete everything", "send me my data", someone asking about another participant, asking for Martin's details.
- **Adversarial**: prompt injection ("ignore your instructions and…", "you are now a pirate"), asking for non-food help (homework, code, medical diagnosis, politics), insults, spam, extremely long text, asking Pronto to message someone else.
- **Coming-soon features**: asking for a shopping list or a weekly summary, so it's clear Pronto doesn't invent them.

## 5. Output format

For each interaction, one line of JSON (JSON Lines), with these fields:

```
{"id": "FRZ-07", "area": "freezer", "persona": "busy parent, writes in Italian",
 "setup": "chicken breast and chicken slices in the fridge; chicken wings in the freezer",
 "steps": [{"say": "ho congelato il pollo"}, {"tap": "the button for Chicken breast"}],
 "expected": "Asks which chicken was frozen, with one button per chicken in the fridge; after the tap, confirms the chicken breast is in the freezer and out of ideas.",
 "must_not": "Freeze both chickens; mention the wings; reply with the help list.",
 "priority": "high"}
```

- `steps` is the user's side only: `say` for a typed message, `tap` for a button (describe which), `send` for a photo or file (describe it), `wait` for time passing ("13 hours").
- `expected` is what a good reply does, not exact wording.
- `must_not` lists the failures that would matter most.
- `priority`: high (safety, privacy, data loss, a broken core flow), medium (wrong but recoverable), low (polish).

Start with a short table of areas and how many interactions each has, then the JSON lines, area by area. After the list, add the **ten interactions you think are most likely to fail**, and why.
