# Pronto Conversation Scripts (draft v0.1)

Part of Project Tavola. Master plan: https://claude.ai/artifact/BuHgdrQvGyGZoVT52AtVFG Extraction rules and spec: see the master plan. Privacy notice (what participants read; consent is given in the sign-up form): https://claude.ai/artifact/Pd3bHX8iCH9jg96Hh4DYf5

Every message Pronto sends, in English, with its trigger, buttons, rules and the events to log. Buttons are shown in \[square brackets\]. Copy is a draft: read it aloud and change anything that doesn't sound like you.

## Principles

- **Short and friendly.** One idea per message, a few emojis at most.
- **At most one scheduled message a day, or two if the person chose lunch and dinner** (the meal ideas), plus the weekly check-in on Sundays and replies to what the person sends.
- **Quiet hours:** nothing is sent between 21:30 and 10:00 in the person's own time zone.
- **Never repeat a question the person ignored.** Use the cautious default and say so.
- **At most 2 prompts per receipt.** Rank by risk, default the rest.
- **Every suggestion shows its reason in one line.**
- **Tap, don't type** wherever possible.
- **No code, no processing:** the bot does nothing until a valid participant code has been given.

## 1. Sign-up, approval and participant code

**Trigger:** the person presses Start on the public Pronto link, which Martin shares and friends can forward. Sign-up is open to friends of friends, and Martin approves each one.

> Hi, I'm Pronto, part of Project Tavola, a small food experiment run by Martin. To join, please fill in this short sign-up (about 4 minutes). It includes the privacy notice and your consent. \[Open the sign-up form\]

The link opens the sign-up form with the person's code already filled in. The bot creates the code, so nobody types it and nobody can reuse someone else's.

**Form received** (the bot sees the form for that code):

> Thanks, I got your sign-up. Martin approves each one to keep the group small, and I'll message you as soon as you're in. \[That wasn't me\]

**That wasn't me** (catches a friend who used a forwarded link first, since the form refuses a second submission with the same code): Pronto deletes those answers, issues a new code with a new form link, and tells Martin so he can delete the Tally submission and empty Tally's Trash.

**Message to Martin:** "New sign-up K7P2: \[household type\], shops at \[supermarket\], cooks \[N\] nights a week. \[Approve\] \[Decline\] \[Waitlist\]"

**Approved:**

> You're in! Send me a photo or PDF of your latest supermarket receipt whenever you're ready. No need to hide anything: I remove card digits and loyalty numbers from what I keep. You can still cover them if you'd rather.

**Quick setup** (a few taps, asked once, right after approval and before the welcome message above):

- **Time zone:** "Are you on Rome time? \[Yes\] \[Somewhere else\]". If somewhere else, ask for the city. All send times follow this.
- **When to send ideas:** "When would you like meal ideas? \[Dinner only\] \[Lunch and dinner\]"
- **Cooking time:** "On a normal weekday, how long do you usually spend cooking? \[Under 15 min\] \[15–30 min\] \[30–45 min\] \[More than 45 min\]". Every recipe stays within this time unless the person asks for something longer.

**One more tap: breakfast and snacks.** Pronto only sees what people cook and buy, so it cannot know what breakfast and snacks use up. At setup it asks: "What do you usually have for breakfast? Tap all that apply. \[Yoghurt or skyr\] \[Bread or toast\] \[Eggs\] \[Cereal or oats\] \[Fruit\] \[Just coffee\] \[Something else\] \[Nothing\] \[Done\]". If they chose anything but coffee or nothing, it asks "How many mornings a week? \[1 to 3\] \[4 to 6\] \[Every day\]". These two taps give Pronto a rough daily use for those staples, which it refines later from how often the person buys them again. If they tap \[Something else\], Pronto asks one short question: "What else do you have? A few words is fine." A small model sorts the reply into one of the groups above or "other", and only that category is saved, never their words. If it cannot tell, it saves "other" and does not ask again. Skipping the question is fine: Pronto then relies on repeat purchases and the weekly check alone.

**Log:** setup\_timezone, setup\_meals, setup\_cook\_time, setup\_breakfast.

**Declined or pilot full:**

> Thanks for your interest in Project Tavola. I can't take you into the pilot right now, so I've deleted your sign-up answers. You're welcome to try again later.

**"Other" allergy or diet on the form:** the main model turns the typed words into a list of ingredients to avoid, once, at sign-up. If it cannot make sense of them, Pronto asks one short question after approval: "To keep your meal ideas safe, which foods should I always leave out? A few words is fine." Only the resulting list is saved, encrypted. The message to Martin adds: "Avoids (from 'Other'): [list]".

**Log:** start, code\_issued, form\_link\_sent, form\_received, owner\_notified, approved, declined, waitlisted, nudge\_sent, code\_expired, duplicate\_code\_flag.

**Sign-up rules:**

- One code per Telegram account. Pressing Start again resends the same form link, or says "you're already signed up".
- Codes are random, 4 characters, with no look-alike letters, and never reused.
- The cap is 15, but Martin always decides. Once 15 people are approved, the message to Martin for each new sign-up starts with "Heads up: 15 people are already approved." and still shows \[Approve\] \[Decline\] \[Waitlist\]. If Martin taps \[Waitlist\], the person gets: "The pilot is full right now. Want to be on the waiting list? \[Yes\] \[No\]". \[Yes\]: "You're on the waiting list. I'll message you if a place opens." \[No\]: the declined message below, and their answers are deleted.
- **Nudge** (once, 24 hours after the form link if no form has arrived): "Just a reminder: your Project Tavola sign-up is still open. It takes about 4 minutes. \[Open the sign-up form\]"
- **Time zone, after \[Somewhere else\]:** "Which city are you in? I'll use its time zone."
- **Photo tip,** sent with the "You're in!" message: "Tip for photos: close up, flat, in good light, with the receipt filling the frame. Long receipts work best as a file or PDF."
- **Start pressed after the code expired:** a new code is made quietly and the normal welcome is sent.
- **To Martin, for an unknown or already-linked code:** "A sign-up arrived for code K7P2, which is \[unknown / already linked to another account\]. I ignored it. It may be a forwarded link."
- No receipts or suggestions until the person is approved.
- One nudge if the form isn't completed after 24 hours. The code expires after 7 days and unused records are deleted.
- If a form arrives for a code already linked to a different Telegram account, or for an unknown code, ignore it and tell Martin. This catches forwarded form links: the second person is asked to start from the bot instead.
- If someone is declined or not taken in, delete their form answers and Telegram details within 7 days.

## 2. Receipt received

**Trigger:** a photo or PDF arrives.

Immediately:

> Got it. Reading it now. (Martin, 3 November: also fits a photo that turns out not to be a receipt.)

Within about a minute:

> Done. I found 41 items from Esselunga (€101.21). **Use first:** chicken wings, chicken slices, minced beef. **Fresh pasta, veg and dairy** are fine for several days. **Pantry** items are noted too. \[Looks right\] \[Something's off\]

**Something's off:**

> Thanks for catching that. Tell me which item and what it should be, and I'll fix it.

**Rules:** show the item count and total so the person can see it matched. The total must reconcile; if not, see Errors. Only list use-first items that are actually urgent.

**Log:** receipt\_received, extraction\_done, total\_check\_pass or fail, confirm\_ok, confirm\_off, correction\_text.

**Privacy handling (people are not asked to cover anything):** Pronto never stores the image. It keeps only a reference to the photo in Telegram, until the person confirms the list or 48 hours pass, so it can read the photo again if they say something is wrong, and then deletes the reference. It keeps the extracted text with card digits and loyalty numbers removed. The AI service still sees the whole receipt while it reads it, and the privacy notice says so. Build note: mask anything that looks like a card or loyalty number first, then send uncertain items to the review queue, masked. Never keep the text before masking. If the file is no longer available from Telegram, ask the person to send the receipt again.

## 3. Label photo request (high-risk items only)

**Trigger:** the receipt has raw meat or fresh filled pasta with no known pack date.

> Quick favour: could you send one photo showing the labels on the meat and fresh pasta? I'll read the use-by dates so I don't have to guess. \[Skip\]

**Skip:**

> No problem. I'll use cautious dates, so some alerts may come earlier than needed.

**Photo received:**

> Thanks, that helps. I've updated the dates.

**Rules:** ask once per receipt, in one message for all items. If ignored, do not ask again for that receipt. Packs from products already in the dictionary are not asked about.

**Log:** photo\_requested, photo\_received, photo\_skipped, photo\_ignored.

## 4. One-tap clarification

**Trigger:** an item is ambiguous and the answer changes its shelf life or a recipe.

> Is the couscous with vegetables a ready-made chilled dish, or a dry packet? \[Chilled dish\] \[Dry packet\]

**Rules:** only for items where a wrong guess matters. The answer goes into the product dictionary, so nobody is asked again.

**Log:** clarify\_asked, clarify\_answered, clarify\_ignored.

## 5. Daily suggestion

**Trigger:** every day at 18:30 (moved from 17:30 by Martin, 2 November) in the person's time zone, and at 11:30 as well if they chose lunch and dinner, if the fridge has enough for at least one meal.

> Tonight (1 serving)
>
> 1. Chicken wings with steamed potatoes and green beans, about 40 min. *⚠ Uses your most urgent item: the chicken wings (cook by tomorrow).*
> 2. Ravioli with pesto, 10 min. *Fresh pasta, good for about a week.*
> 3. Courgette frittata, 20 min. *Uses eggs and courgette.* \[1\] \[2\] \[3\] \[Ate out\] \[Skipped\] \[Cooked something else\] \[More ideas\]

For households of 2 or more, add \[Cooking for 3 ▾\] so the headcount can be changed. Hide it for one person.

**Rules:**

- Maximum 3 options. Every option uses only what the person already has (plus salt, pepper, oil and water) and fits their usual cooking time. At least one uses the most urgent item. That option comes first and is clearly marked (⚠ Uses your most urgent item), so the item with the shortest life is hard to miss.
- Run the allergen and diet filter before sending.
- Each option has a one-line reason.
- Do not repeat the same dish within 3 days unless the person asked to re-cook it.
- A tap logs the plan and sends the recipe, which ends with \[✅ Cooked\] \[↩️ Back\]. While planned, the meal's ingredients are reserved (left out of the next ideas). Cooked, or no answer within 12 hours: the meal is logged and its ingredients deducted. Back: the same ideas are shown again.
- If there is no reply, do not nag. After 3 days of silence, send once: "Still want these ideas? \[Keep going\] \[Pause\]".

**Log:** daily\_sent, option\_tapped (1, 2 or 3), ate\_out, skipped, cooked\_other, headcount\_changed, no\_response, silence\_check\_sent, silence\_check\_answer.

## 5a. More ideas (open to buying a few things)

**Trigger:** the person taps \[More ideas\] under the daily message, or says they don't like the options.

> Want me to think wider? \[Stay with what I have\] \[I'm open to buying a few things\] \[⏱️ I have more time\] \[⚡ Something quicker\]

- **Stay with what I have:** three different options that use only what is already in the fridge.
- **⏱️ I have more time** (Martin, 2 November): new ideas with at least 30 minutes more than their usual cooking time (double it, up to 90 minutes); slower dishes (oven, slow-cooked, homemade) are welcome.
- **⚡ Something quicker:** new ideas within 15 minutes (10 if their usual time is 15 or less).
- **I'm open to buying a few things:** up to 3 options that need at most 3 new items. Each shows what to buy and why it makes the meal better (for example, "Add a lemon and this chicken becomes a proper dinner"). In the first weeks the items are simply listed in the message; the shopping list comes in week 3 (section 13).

**Rules:** the default message never asks the person to buy anything. Any shopping need is opt-in. Track how often the second path is chosen, since it shows demand for recipe-driven shopping.

**Log:** more\_ideas\_tapped, stay\_with\_fridge, open\_to\_buying, add\_to\_list\_tapped (from week 3).

## 5b. Free-text requests (ask Pronto anything)

**Trigger:** the person writes something that is not a button tap or a receipt, such as "cooking for 3 tonight", "I want to use the spinach", "something quick, I only have 15 minutes" or "no meat today".

Pronto answers like a chat assistant that already has the full context: fridge, use-by dates, profile, usual cooking time and time zone. It replies in the same format as the daily message (up to 3 options, each with a reason and the urgent item marked), tailored to the request.

**Rules:**

- The request overrides the defaults for that message only. When a request changes a setting (servings, cooking time, number of daily messages, diet), the reply ends with two buttons: \[Just this once\] \[From now on\]. Nothing is saved unless the person taps \[From now on\] or says "always". A request that changes no setting (for example "use the spinach") needs no buttons. A change to allergies or diet (adding, removing, or "what's saved for me?") is always permanent, never "just this once". Pronto shows the change ("➕ Always leave out: kiwi" / "➖ Stop leaving out: fish") with \[Save\] \[Cancel\], and saves nothing until the tap. Someone who didn't give allergy or diet consent on the form sees "🔒 This is health information. I keep it encrypted, use it only to leave these foods out of your ideas, and you can remove it any time." and the button \[I agree, save it\]; the tap is recorded with its time as their explicit consent. "Remove all my allergy information" asks once, then deletes the answers and the ingredient list (a withdrawal of that consent). Only the message goes to the AI, never the saved list. Log: diet\_change\_asked, diet\_change\_saved, diet\_change\_cancelled, consent\_given, diet\_withdrawn.
- Allergen and diet filters still apply and cannot be overridden by a request.
- If the request is unclear, ask one short question, never more than one.
- If the request needs items the person doesn't have, say so and offer the buy-a-few-things path (section 5a).
- A request to leave the pilot goes to the withdrawal flow (section 10).

**Log:** free\_text\_request (the category only, for example servings\_change, specific\_ingredient, time\_limit or diet\_change), reply\_sent, scope\_once, scope\_from\_now\_on.

## 5c. When the fridge is nearly empty

**Trigger:** at the usual send time, Pronto cannot build even one complete meal from what is in the fridge (plus salt, pepper, oil and water).

A low fridge often means a missing receipt, not an empty kitchen. So the first message checks that, instead of just announcing there is nothing to cook.

> Your fridge looks nearly empty on my side. Did you shop since your last receipt? \[Yes, I'll send it\] \[No, I'm running low\]

- **Yes, I'll send it:** "Great, send it whenever you're ready." No more messages today.
- **No, I'm running low:** Pronto offers the simplest meal it can make from what is there, with a short line suggesting a shop, and a button \[I'm open to buying a few things\] (section 5a) for an idea that includes a few new items. Also offer \[Ate out\] and \[Skipped\] so the day can still be logged.

**Rules:**

- Meal ideas never stop because the fridge is low. Pronto keeps offering the simplest meals it can make. If that means repeating a dish, it says so plainly and suggests shopping: "Same idea as yesterday, because this is all your fridge can make right now. It might be a good time to shop." From week 3, when the shopping list exists, an \[Add to my list\] button is added here. Ask "Did you shop since your last receipt?" on the first low day, and once more after 3 days in a row, since a missing receipt is then likely. After that, do not ask again until a new receipt arrives.
- If only one thing is missing for a good meal, say so: "You're one item away from a proper dinner: add X."
- Never describe the fridge as empty as a fact. Phrase it as what Pronto can see.
- If this happens often for the same person, treat it as a signal that receipts are not arriving, and count it in the metrics.

**Log:** low\_fridge\_detected, low\_fridge\_message\_sent, low\_fridge\_shopped\_yes, low\_fridge\_running\_low, low\_fridge\_idea\_shown, low\_fridge\_repeat\_shown.

## 6. Recipe on tap

**Trigger:** the person taps an option.

> **Chicken wings with steamed potatoes and green beans** 40 min · 1 serving **You have:** chicken wings, small potatoes, green beans, olive oil **You need to buy:** nothing **Steps:** 1. Heat the oven to 200°C. 2. ... (up to 8 short steps) \[Start cooking ▶\] \[Swap this\] \[Not cooking this\]

**If something is missing:** Default options only use what the person already has, so this should not happen. If something turns out to be missing, offer a swap from the fridge. The "You need to buy" line appears only when the person has chosen "I'm open to buying a few things" (section 5a).

**Rules:**

- Quantities scale to the household's servings.
- Beef tartare is only served raw if the pack says it is suitable for that. Otherwise offer a cooked alternative.
- Meat and eggs always include doneness guidance.
- Generate all options' recipes in advance so the tap feels instant.

**Log:** recipe\_sent, start\_cooking, swap, not\_cooking.

## 7. Cook mode

**Trigger:** \[Start cooking ▶\].

> Step 1 of 6: Heat the oven to 200°C. About 10 minutes to preheat. \[Start ▶\] \[Next ▶\] \[Stop\]

**Timer:** each step has an estimated time. Tapping \[Start ▶\] starts a countdown that stays visible on the message while it runs. When it reaches zero, Pronto sends a new message ("⏰ Time's up for step 1. \[Next ▶\]") so the phone plays its normal notification sound. \[Next ▶\] shows the next step, and \[Stop\] ends cook mode.

Build notes: Telegram limits how often a message can be edited, so the countdown will update every few seconds rather than every second (to be tested). A bot cannot play a custom alarm; the sound is the phone's standard Telegram notification, which only works if notifications are on.

**Log:** timer\_started, timer\_finished, cook\_stopped.

After the last step:

> Enjoy! Is there anything left over? \[Nothing\] \[Some left\]

**Cooked something else:**

> What did you make? A few words is fine.

The bot reads the answer, deducts a sensible estimate from the fridge, and says what it assumed, for example "I took off 2 eggs and a handful of spinach. \[Sounds right\] \[Not quite\]". If the person taps \[Not quite\], Pronto asks one short question (for example "What should I change?") and corrects the fridge. It never asks more than one question. If one food the person names matches several packs ("pasta" with penne, fusilli and farfalle in the fridge), Pronto first asks which one, with a button per pack and \[None of these\], for example "Which pasta did you use?" (added at Martin's request, November 2026). Each such food gets its own question, one after the other, up to 3 (for example pasta, then cheese); a correction never asks them, and takes the pack that goes off soonest. Log: cooked\_other\_text, cooked\_other\_pick\_asked, cooked\_other\_picked, cooked\_other\_confirmed, cooked\_other\_corrected.

**Log:** step\_next, cook\_finished, leftovers\_yes\_no, cooked\_other\_text.

## 8. Freeze it

**Trigger:** after a receipt, if there is more raw meat than the person is likely to cook before its date.

> You have more meat than you'll probably cook by Sunday. Freeze any of it? \[Freeze the mince\] \[Freeze the chicken\] \[Not now\]

**Rules:** frozen items stop triggering use-first alerts and are marked as frozen in the fridge. Only offer for items where freezing is sensible.

**Defrosting:** frozen items are tracked with the date they were frozen. When a suggestion or recipe uses a frozen item, Pronto reminds the person to take it out in good time (for example, the evening before for meat). Tonight's options include a frozen item only if the person says they have already taken it out. Otherwise Pronto adds a heads-up to the usual evening message (so there is still only one scheduled message), for example: "Tomorrow's idea uses the frozen chicken wings. Take them out tonight so they defrost in the fridge overnight? \[Done\] \[Not tomorrow\]". There is no second reminder. If the person doesn't tap \[Done\], tomorrow's options leave the frozen item out. With lunch and dinner ideas, the heads-up goes with the dinner message. Defrosting rules, from US food-safety guidance (USDA FSIS, "The Big Thaw"), to be rechecked against EU and Italian guidance before launch: thaw in the fridge, never on the counter. Small packs of mince or poultry pieces need about 24 hours, so the heads-up goes out the evening before. Large items need about 24 hours per 5 lb (about 2.3 kg). After thawing in the fridge, mince, poultry and seafood must be cooked within 1 to 2 days, and red meat cuts within 3 to 5 days. Food thawed in the fridge can be refrozen without cooking, and cooking from frozen is also safe but takes about 50% longer. Pronto remembers when an item was taken out and only suggests it inside that safe window; if the window passes, it offers to freeze it again or cook it right away.

**By message (built 1 November 2026):** "I froze the chicken" moves it to the freezer: it leaves use-first alerts and meal ideas, and the fridge list shows "frozen 1 Nov". "I took the chicken out" (or "defrosting the mince") moves it back to the fridge with a cook-by date from the windows above, at the cautious end (mince, poultry and seafood 1 day; red meat cuts 3 days; other foods 2 days), so it comes first in ideas and shows "defrosting". If a word matches several items ("chicken": breast and slices), one question with a button per item. If it's already frozen or already out, or not on the list, Pronto says so. Questions ("can I refreeze it?", "how do I defrost quickly?", "it smells funny") are answered by the main model from the defrosting notes above and the person's list only, in two or three sentences: never "definitely safe", "when in doubt, throw it out" for anything off, and no health advice. Messages about feeling unwell get: "I can't give health advice, so I'm not the right one to ask about this. Please check with a doctor or pharmacist, or call 112 in an emergency."

**As built (1 November 2026):** the freeze offer comes after a receipt, only if fewer than two other prompts were asked, counting one fresh meat or fish a day from tonight: whatever won't be cooked before its date is offered (at most 3, each as its own button, plus \[Not now\]); each tap freezes that item and removes its button. The heads-up goes on the scheduled dinner message only, as a last line ("❄️ For tomorrow: take the frozen chicken wings out tonight, so they defrost in the fridge overnight?") with \[Done\] \[Not tomorrow\]; only when the fridge has fewer than two fresh meat or fish items, nothing is already defrosting, there was no heads-up in the last 2 days, and the item wasn't turned down in the last 3 days; the allergen and diet filter applies. \[Done\] moves it to the fridge, ready tomorrow, with the usual cook-by window after that.

**Log:** defrost\_reminder\_sent, defrost\_done, defrost\_declined, freeze\_done, freezer\_update, freezer\_question, freeze\_declined.

**Log:** freeze\_offered, freeze\_tapped.

## 9. Weekly check-in and "buy this next"

**Trigger:** Sundays at 18:00 in the person's time zone.

> Your week with Pronto Meals cooked: 4 · Spent: €38 · Items used before their date: 9 Did anything go in the bin this week? \[None\] \[A little\] \[Some\] \[A lot\] (the sign-up form's scale) Still got these? I think they're still in your fridge. Tap any that are gone. \[Chicken wings\] \[Ravioli erbette\] \[Spinach\] \[All still here\]

Then the shopping suggestions, each with a reason:

> **Worth buying next:**
>
> - Eggs: you used 5 this week and have 1 left.
> - Fresh vegetables: none left for the week. \[Looks good\] \[I already have some\]

**Rules:** every item has a one-line reason. Suggestions come from the rules in the pilot spec (meal gaps, running-out staples, balance, constraints, no duplicates). Phrase uncertain items as a check ("You may be out of milk. Worth checking.").

**What is sent, and why:**

- The weekly message never sends the whole fridge. It sends a short "Still got these?" list of at most 5 items, the ones the bot is least sure about: older perishables, items not used in any logged meal, anything that should have run out. Tapping an item marks it as gone, and "All still here" confirms the list. Seeing an item acts as a reminder ("oh, I forgot to update this"), so the fridge stays accurate without a separate chore.
- The full fridge is shown only when the person asks (for example "what's in my fridge?"), grouped as Use first, Fridge, Freezer and Pantry.
- "Worth buying next" is not recommending for its own sake. Each item comes from a rule and shows its reason. It has three jobs: help the person shop, test whether the rules are right ("I already have some" taps measure precision), and, with the next receipt, show whether the item was bought. It never promotes a product or a supermarket offer.
- **Log:** replace fridge\_ok with stale\_check\_sent, stale\_item\_cleared, stale\_all\_here and staple\_gone\_tapped.

**Breakfast and snacks:** Pronto does not track them meal by meal, so the stock of the foods they use up is only an estimate.

- **Where the estimate comes from:** the breakfast tap at setup, then how often the person buys the same staple again (this needs 3 to 4 weeks of receipts), and any correction the person makes.
- **Wording:** these items carry a "may have" status. Pronto says "you may still have eggs, worth checking", never states their stock as a fact, and never builds a "use first" alert or an urgent-item claim on them.
- **Weekly check:** the "Still got these?" list puts these staples first, since they drift most. A tap on one that is gone updates the estimate.
- **In suggestions:** a dinner that needs a "may have" item shows a check, for example "This needs bread, and I think you may have some."
- **Fixing it any time:** plain words such as "we're out of milk" update the list.
- **Learn from drift:** during dogfooding, compare the list with the real fridge every few days and note which food groups drift most.

**Log:** weekly\_sent, bin\_answer, fridge\_ok, buy\_list\_sent, already\_have\_tapped.

## 10. Leaving the pilot

**Trigger:** any clear sign the person wants to stop, in any wording ("I want out", "delete my data", "stop", "I don't want to do this any more").

> It sounds like you'd like to leave the pilot. What would you like to do? \[Pause messages\] \[Leave and delete my data\] \[Keep going\]

- **Pause messages:** "Paused. Message me any time to start again."
- **Leave and delete my data:** delete everything immediately, then send: "Done. I've permanently deleted everything we held about you: receipts, fridge items, logs, settings and sign-up answers. This can't be undone. Thank you for trying Pronto." Send nothing afterwards.
- **Keep going:** "Great, carry on."

**Rules:** carry out a clear request to leave at once. Ask one question, with buttons, only when it is unclear, because "stop" can also mean "pause". If unsure what the person means, ask. Email requests follow the same deletion. Keep only an anonymous count that a withdrawal happened.

**Log:** withdrawal\_detected, withdrawal\_choice (anonymous count only after deletion).

## 11. Privacy question

**Trigger:** the person asks about their data, privacy or deletion.

> Short version: we read your receipts with an AI service, keep the extracted items until 60 days after the pilot ends, and we don't store the receipt image. Full notice: https://docs.google.com/document/d/17C6XPpp8Dcy\_BtVXnA43Zf122FfDXGzcKK2NIJejsbw/edit?usp=sharing. To leave and delete everything, just tell me.

## 12. Errors and edge cases

- **Not a receipt:** "That doesn't look like a receipt. Try a clearer photo of the whole receipt, or a PDF."
- **Part unreadable:** "I couldn't read the bottom part. Could you send a second photo of the lower half?"
- **Totals don't add up:** first, one automatic re-check asks the AI to find the misread price. If the gap is still within the small-difference limit set by Martin (`settings.total_tolerance_eur`), the list is accepted normally and the gap goes to the review queue only. Otherwise: "I might have missed something. Martin will check it and I'll confirm shortly." The receipt goes to the review queue, and the fridge list is shown and marked tentative. A sharper copy is asked for at most once, and only after a normal photo, never after a file.
- **Service problem:** "I'm having trouble right now. I'll try again soon, so no need to resend."
- **Something unrelated:** "I can help with receipts, tonight's ideas and your fridge. What do you need?"
- **Reading uncertain** (low confidence, or the total check fails on a photo): "Some lines were hard to read. Could you send the receipt as a file or PDF instead, or as two photos, one of each half? That keeps more detail." Two photos sent within a few minutes of each other are read together as one receipt.
- **After a correction:** "Thanks, I've fixed it. Here's the updated list:" followed by the confirmation message.
- **Message or receipt from someone who has sent the form but isn't approved yet:** "Your sign-up is waiting for Martin's approval. I'll message you as soon as you're in." (Martin, 2 November.) A health message still gets the fixed health reply. People with only a code, on the waiting list or declined get no reply.
- **Label photos** (Martin, 3 November): Pronto waits until every food it asked about has a label date, replying per photo "📅 Chicken breast · use by Thursday (from the label)" and "Still to check: …". Any photo is first sorted (receipt, food label, symptom or medicine, other); a label sent at any time updates that food.
- **Estimates from a similar label** (Martin, 3 November): same receipt only; fresh pasta from fresh pasta, meat only from the same animal, never fish or seafood; the earliest label date in the group, a day earlier for meat; a food's own label always wins. "📅 Beef burgers · use by Thursday (estimated from the minced beef label)" and "Estimates are kept on the early side, to be safe. Send their own labels if you'd like exact dates."
- **Pack counts by message:** "I have 4 packs of Parma ham" → "Got it: Parma ham · 4 packs."
- **What is left (3 November):** recipe amounts and standard portions against pack size; breakfast staples by rate (running low by time, never gone by time alone); "Still got the mince?" [Some left] [Running low] [All gone] only when unsure about something that matters soon, on a message already being sent, at most once a day and 3 times a week. [✏️ Update] under the fridge list. Replaces the "after 2 meals" question below.
- **Opened packs:** "how much is left" says "opened, used in 2 meals so far", never the pack size. After a meal, if an opened pack has now been in 2 or more meals: "You've used the parmesan in 2 meals now. Is there any left?" \[Some left\] \[Running low\] \[All gone\]. One item per meal, the same item at most every 2 days.
- **Setup answer naming only part of a group** ("some fruits make my mouth itch"): no health reply (Martin, 2 November); "Which fruits should I always leave out? A few words is fine." once. If still unclear, the whole group is left out.
- **Settings by message:** servings up to 8 ("I can plan meals for up to 8 people."); breakfast by message sends the setup breakfast question again, then "Got it, I've updated that." Idea times are fixed: dinner 18:30, lunch 11:30.
- **Something Pronto can't do:** "I can't do that yet. For now I read receipts, keep your fridge list and suggest meals from it." \[📨 Suggest it to Martin\]. Martin gets a short label only ("💡 Someone asked for something Pronto can't do yet: shopping list."), never the person's words, name or code.
- **Same receipt sent twice** (same shop and total, and the same printed date, or arriving within 7 days when no date could be read): "This looks like a receipt you've already sent me (Esselunga, €101.21). Is it the same one?" \[Same receipt\] \[It's a new one\]. Same receipt: "OK, I've kept just one copy." The better reading is kept (one that adds up beats one that doesn't). It's a new one: the normal confirmation follows.
- **To Martin, if the "Other" check can't reach the AI** (for example an outage, a wrong API key or no credit left): "I couldn't check their 'Other' \[allergy or intolerance / dietary pattern\] answer with the AI just now, so for now I'm avoiding only what they typed. I'll try again when you approve." This affects only that sign-up check; later meal ideas are filtered in code.

**Log:** error\_not\_receipt, error\_unreadable, error\_total\_mismatch, error\_service.

## 13. Shopping list (week 3 feature)

**Trigger:** the person says which recipe they want to cook ("I want to make carbonara on Friday") or taps \[Add to my list\] on a recipe.

> Added to your list: guanciale, pecorino. You already have eggs and pasta. \[View my list\]

**Getting the list in the shop:** the person opens the Pronto chat and taps \[Shopping list\] (always in the bot's menu), or types "list". Pronto sends the list in one message, grouped by area of the shop. Each item is a button: tap to tick it off. \[Share as text\] sends a plain-text version they can paste into Notes or Reminders.

Other options to consider later: sending the list into the supermarket app's own list (needs a partnership or an integration that isn't available yet), or a reminder when they arrive at the shop (needs location, which we don't collect).

**Rules:** only add what is missing from the fridge. Ticked items are not added to the fridge until the next receipt arrives. The list lives in the bot only.

**Log:** list\_item\_added, list\_viewed, list\_item\_ticked, list\_shared.

**Announcing the feature:** when the shopping list goes live, every active participant gets a one-time message.

> New in Pronto: shopping lists. Tell me a recipe you want to cook and I'll add what you're missing to a list. In the shop, tap \[Shopping list\] to see it and tick things off. \[Show me\] \[Maybe later\]

- Sent once, at the start of week 3, at a time inside each person's own daily window (never in quiet hours).
- Not sent to people who have paused or left.
- &#91;Show me\] walks through one example list. \[Maybe later\] is not asked again.
- If a new feature ever uses a new kind of data or a new provider, the privacy notice is updated and people are told before it applies to them.

**Log:** feature\_announced, announce\_show\_me, announce\_later.

## Review queue (for the founder)

Items that need a human look: total mismatch, any item with confidence below 0.8, any correction from a user (shown as which field changed, never the person's words; the events correction\_text and cooked\_other\_text are yes or no flags only), any photo that disagrees with the estimate, and any withdrawal request that email received instead of the bot.

## All events to log from day 1

Receipts and extraction: receipt\_received, extraction\_done, total\_check, confirm\_ok, confirm\_off, correction\_text. Questions: photo\_requested, photo\_received, photo\_skipped, photo\_ignored, clarify\_asked, clarify\_answered, clarify\_ignored. Daily loop: daily\_sent, option\_tapped, ate\_out, skipped, cooked\_other, headcount\_changed, no\_response, silence\_check\_sent, silence\_check\_answer, recipe\_sent, start\_cooking, swap, not\_cooking, step\_next, cook\_finished, leftovers\_yes\_no. Fridge: freeze\_offered, freeze\_tapped. Weekly: weekly\_sent, bin\_answer, fridge\_ok, buy\_list\_sent, already\_have\_tapped. System: start, code\_ok, code\_fail, withdrawal\_detected, error events. These feed the metrics in the pilot spec (receipts per week, meal taps per week, questions per receipt, corrections per receipt).

**Added after review:** setup\_timezone, setup\_meals, setup\_cook\_time, more\_ideas\_tapped, stay\_with\_fridge, open\_to\_buying, add\_to\_list\_tapped, free\_text\_request, reply\_sent, timer\_started, timer\_finished, cook\_stopped, cooked\_other\_confirmed, cooked\_other\_corrected, defrost\_reminder\_sent, defrost\_done, stale\_check\_sent, stale\_item\_cleared, stale\_all\_here, list\_item\_added, list\_viewed, list\_item\_ticked, list\_shared.

## 14. As built on 12 November 2026 (engagement review)

Full reasoning: `docs/engagement-review.md`. New wording is in `texts.ts` and waits for Martin's approval.

- **Section 5, silence.** After 3 days without a tap or message, once, at the evening send time: "Still want these ideas? \[Keep going\] \[Pause\]". With no answer Pronto rests (no ideas, warnings or questions, and no AI calls) until the person does anything. After \[Keep going\] the wait is 7 days for the next two weeks. Martin gets one note. **Log:** silence\_check\_sent, silence\_check\_answer.
- **Section 5c, low fridge.** The first evening there is nothing to cook from: "Your fridge looks nearly empty on my side. Did you shop since your last receipt? \[Yes, I'll send it\] \[No, I'm running low\]", once per receipt. The "once more after 3 days" repeat and the simplest-meal offer are not built. Approved two days ago with no receipt: one reminder. **Log:** low\_fridge\_message\_sent, low\_fridge\_shopped\_yes, low\_fridge\_running\_low, first\_receipt\_nudge\_sent.
- **Section 9, weekly.** Sunday, with the evening ideas and without its own notification: meals cooked, fresh foods finished before their date, days in a row the kitchen was kept up to date (from the second day), then "Did anything go in the bin this week? \[None\] \[A little\] \[Some\] \[A lot\] (the sign-up form's scale)" and \[Stop these summaries\]. "Spent", "Still got these?" and "Worth buying next" are not built. **Log:** weekly\_sent, bin\_answer, week\_off, week\_on.
- **Kitchen taps in the app.** Finished, Threw it away, Opened, Froze it, Took it out, Still have it: done in code, with \[Undo\] for 30 minutes after a food is marked gone. **Log:** kitchen\_item (the kind of change), item\_binned (the item and its food group).
- **App wording.** Messages that point to Telegram's buttons or commands have an app version (`APP_T` in `texts.ts`).
- **Notifications in the app.** The lunch question and the Sunday summary wait in the feed without one.
