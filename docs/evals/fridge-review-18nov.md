# My fridge: usability review (18 Nov 2026)

Screen: `tavola-app/src/app/fridge.tsx`, with Martin's real fridge (35 foods) on a 390 px phone.
Before: 3,700 px tall, about 4.4 phone screens. Method: ui-ux-behaves review (newcomer look, required
states, Nielsen H1-H10, Norman, Gestalt, UX writing, respect).
Owner's goal (Martin): condense it, make it cleaner and easier, and add a short use-up plan.

## Newcomer look

The first screen shows a badge, a big title, a sentence, two boxed numbers, a sideways "Jump to" row,
the search, and only then the first foods. Everything after that is 100 px tiles: 9 boxed areas
(Use first, Freezer, a fridge with 6 shelves, counter, cupboard). Tapping a tile opens a sheet;
that part works well. What the screen doesn't answer: what should I cook, and in what order?

## Containers and required states

| Container | loading | empty | ready | error | warning |
|---|---|---|---|---|---|
| Page | Busy line (feed.busy) | "Your fridge is empty for now" + Go to the chat | yes | red line (feed.error) | "Check these first" (past date) |
| Food sheet | Save buttons disabled while busy | n/a | yes | shown on the page, not in the sheet | "Pronto's estimate. The date on the pack comes first." |
| Search | none while typing (250 ms) | "No … in your kitchen" + add it | yes | treated as no results | n/a |

## Findings

| Severity | Principle | Place | Fix |
|---|---|---|---|
| High | H8 Aesthetic and minimalist design, Similarity | 7 foods appear twice: in "Use first" and again on their shelf (rocket, passata, pesto, spinach, burgers, broccoli, mince) | A food shows once. Use first takes it out of the list below |
| High | H8, Contrast | Long-life food (7 cupboard items, juice, speck, piadina, 29-day potatoes) gets the same big tile as food going off this week, and takes half the page | Big tiles only for food due in 3 days. Everything else becomes compact rows; the cupboard folds shut by default |
| High | H6 Recognition rather than recall; owner's goal | No plan: the screen lists dates but you work out the order yourself | A "Plan so nothing goes off" card at the top: Tonight / Thu / Fri…, and what to freeze today, with a Freeze button |
| Medium | Figure and ground, H8 | Before any food: badge, title, sentence, 2 boxed numbers, jump row, search (about 40 % of the first screen) | One title and one summary line ("35 foods · 2 by tomorrow"), then the search |
| Medium | Signifier | "35 foods" and "2 use by tomorrow" are boxes that look like buttons but do nothing | Plain text, not boxes |
| Medium | H2 Match with the real world, H8 | Shelf words ("top shelf", "middle shelf" twice, "door", "drawer") double the length; Martin asked for "what's in it" first | Groups named by kind only (Meat and fish, Ready meals and pasta…); no shelf words |
| Medium | Conceptual model | Page says "Tap a food to mark it finished, or see its date"; Use first says "Tap one for ideas"; both open the same sheet | One rule, said once: tap a food for its date and what to do with it |
| Medium | Signifier, H6 | The jump row is cut off at the screen edge ("Ready meal…") with no sign it scrolls | Remove it: with compact groups the whole fridge is under 2.5 screens |
| Low | H4 Consistency | "Fruit, bread and veg · on the counter", while bread sits in the fridge under "Bread and wraps" | Name groups by what is in them now |
| Low | H10 Help | No "how dates work" in context beyond the sheet | Keep the sheet line; nothing more needed now |
| Low | H9 | Errors show a generic red line far from the sheet that caused them | Later: show the error in the sheet |

Heuristics, one by one: H1 busy line, no finding. H2 shelf words (above). H3 Undo in the reply toast,
no finding. H4 bread naming (above). H5 no finding (no destructive action without Undo). H6 no plan
(above). H7 search and remembered storage, no finding. H8 duplicates and tile weight (above). H9
generic error (low). H10 no finding beyond low. Respect: no false urgency; date colours are real
dates. Copy check: "middle shelf" twice in a row, "Tap" sentence twice with different promises.

## What already works well

The food sheet (date, what's left, Edit date, Undo); colour plus words for dates (never colour
alone); search with "add it"; "Check these first" for past dates; the toast with Undo above the tabs.

## Acceptance criteria

1. Given Martin's 35 foods, when My fridge opens on a 390 px phone, then the page is at most 2.5
   screens tall with the cupboard folded.
2. Given a food due in 3 days or fewer, then it appears once, in Use first, and not again below.
3. Given foods with dates in the next week, then the plan card shows tonight and at least the next
   2 home meals by day name, each with its main food.
4. Given a food the plan can't fit before its date, when the card shows "Freeze today", then tapping
   Freeze moves it to the freezer and the plan updates without leaving the page.
5. Given the cupboard group, when it is folded, then its header says how many foods are in it, and
   one tap opens it.
6. A screen reader announces each row as "<food>, <date words>" and each group header with its count.
7. With the keyboard alone, one can reach every food, open its sheet and close it.

## Result and simulated panel (18 Nov, evening)

Built and published. Page height with Martin's 35 foods: 3,700 px before, 2,826 px after (about
4.4 to 3.3 phone screens; 2,420 px before every food went back into its group, see below).

Panel: 4 simulated pilot users (student 22, father 47, international student 25, retiree 68), the
same 4 tasks on both versions from screenshots. Tasks: what to cook tonight and the next days; how long
the eggs have; anything to freeze or use soon; do I have tuna.

| | Old overall | New overall | Prefer |
|---|---|---|---|
| Giulia, 22 | 2 | 4 | new |
| Roberto, 47 | 3 | 4 | new |
| Arjun, 25 | 2.5 | 4 | new |
| Franca, 68 | 2 | 4 | new |

"What to cook" went from 2-3 to 5 for all four. Tuna (folded cupboard) stayed the weakest: 2-3.
Fixed after the panel, all four or three of four raised it:
- Foods in Use first were missing from their groups ("I looked for the beef under Meat"): every
  food is in its group again; Use first only picks out the urgent ones on top.
- "Tap a food to mark it finished" was gone and rows didn't look tappable: hint line back, › on rows.
- Folded groups hid what's inside: "Show 7 ▸" / "Hide ▾" in words, and a one-line preview of the
  names when folded.
- "It changes as you cook" was unclear and the plan felt like an order: now "A suggestion, soonest
  date first…"; side pairings ("burgers with passata") removed from the card.
- Nothing said whether to freeze: "Everything fits before its date: nothing to freeze."
- Couldn't tell which day "Friday" was: "Tomorrow (Thu)".
Not changed: two beef dinners in a row (both dated Saturday; swapping would push one to its last
day). Caveat: simulated people judging screenshots, not real participants tapping.
