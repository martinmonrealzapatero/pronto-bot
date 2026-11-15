# Ideas that use food people no longer have: problem, options, build brief

Written 14 Nov 2026 after the random, impatient 40-person month. Part A is the
problem, Part B weighs the fixes, Part C is the brief Claude builds from.
Nothing here changes the privacy notice: every fix uses data Pronto already
keeps (receipts, the fridge list, taps), and no message text is stored.

---

## Part A. The problem

### What it is

Pronto suggests a meal, and one of its foods is no longer in the kitchen. The
person knows it at a glance ("I ate that days ago"). Pronto doesn't, because
nobody told it.

### How often (simulation, current code, 3 random months of 40 people)

- 260 times an idea used a food that wasn't there: about 2 per person per month.
- 34% of those misses were already hedged ("if you still have the …"). The rest
  were stated as if certain.
- Median time since the food really ran out: 1 day (quarter of cases: 3+ days).
  So Pronto is rarely weeks behind. It is usually one meal behind.
- People with no misses kept using Pronto 53% of the time, with 1 to 4 misses
  49%, with 5 or more misses 25%. (Correlation, not proof: some people are
  both chaotic and impatient.)

### Where the misses come from

How the food really left the kitchen, out of 260 misses:

| Cause | Share | Pronto's blind spot |
|---|---|---|
| Many foods used at once and never mentioned (guests, a big cook, a flatmate) | 37% | Nothing tells Pronto. One miss is usually the tip: the other foods bought then went too. |
| Used in the person's own dinner, not reported | 20% | Pasta, veg and dairy used in meals Pronto didn't suggest. |
| Fridge broke or moved house, and the person never said | 25% | Rare events with a huge effect. Everything fresh is gone at once. |
| Thrown away before the date, not reported | 12% | Opened dairy and veg going off early. |
| Reported as finished, still suggested | 5% | Same food bought twice: the person finished one pack, Pronto still has the other. |
| Never in the kitchen (receipt read wrong) | 4% | Receipt reading errors. |

By food group: dairy 33%, fruit and veg 26%, cupboard (pasta, rice) 16%,
eggs 12%.

Honest caveat: the 37% from "guests" and the 25% from broken fridges and moves
come from events I wrote into the simulation, with frequencies I guessed. Real
people may have fewer of these, or more. So the fixes below must work for
every cause, not just the biggest one in my simulation, and the test includes a
run with those events halved (Part C, step 6).

### Why it costs people

1. **One visible mistake costs more than many quiet successes.** Research on
   "algorithm aversion" (Dietvorst, Simmons and Massey, 2015) found people lose
   confidence in an algorithm faster than in a person after seeing it make the
   same mistake. Pronto's ideas are a visible prediction every evening. A wrong
   one is noticed. A right one is taken for granted.
2. **The fix asks for the exact work people avoid.** Studies of food journals
   find most people stop within the first weeks because logging takes too much
   effort. Every pantry app runs into the same wall: adding food is easy (we
   read receipts), recording what was used is not, so lists drift within weeks.
   Asking people to report more is not the answer.
3. **It breaks the promise.** Pronto's value is "I know your fridge so you
   don't have to think". An idea using finished food shows Pronto doesn't know,
   so the person has to think anyway, and then the question is why use Pronto.
4. **In the simulation**, every idea set where nothing fits costs 1.5 points of
   patience (a set where some fit costs 0.4). Patience running out is what makes
   most people leave (34 of 42 quits).

### What Pronto does today, and what it ignores

Today: each food has its own "still there?" estimate that fades with age, at a
speed learned per person (round 3). Unsure foods are used only when little else
is left, with "if you still have". Four ideas are asked for and the first three
that pass the safety checks are sent.

Signals Pronto has but ignores:
- **Buying the same food again** usually means the old one is (nearly) gone.
- **One missing food predicts others.** If the yogurt from Monday's shop is
  gone after guests, the rest of Monday's fresh food is less likely to be there.
- **The three ideas are judged one by one.** If all three use the same doubtful
  food, one miss kills all three ("nothing fits"), the expensive case.
- **"Cooked something else" and "Ate out" taps** say a meal happened, but not
  what it used.

---

## Part B. Possible fixes, weighed

Scored on: share of misses it can reach, build effort, extra work for the
person (lower is better), risk.

| # | Fix | Reaches | Build | Person's effort | Risk |
|---|---|---|---|---|---|
| 1 | **Spread the risk across the three ideas.** Choose the 3 of 4 ideas that make "at least one fits" most likely, using each food's "still there?" chance. At least one idea built only from foods Pronto is sure of (cupboard, freezer, just bought, just confirmed). | All causes, and especially the costly "nothing fits" | Small (code, meals.ts) | None | Ideas slightly less focused on the most urgent food. Keep the urgent one first when it is likely there. |
| 2 | **Buying it again means the old one is going.** A new receipt with a food already on the list: older packs of it become "low", or "probably gone" if older than their typical finish time. | Own dinners and silent use of foods bought weekly (pasta, eggs, milk, yogurt) | Small (receipt flow) | None | Stocking up (two packs on purpose). Only applies to older packs, never to ones confirmed in the last 2 days. |
| 3 | **One miss lowers its neighbours.** When the person says a food is missing (picker, "don't have that", a "gone" check answer), other fresh foods bought on or before that day lose some certainty. Two or more misses at once count as a "big change" and lower them more. | Guests, big cooks, broken fridge, moves | Small (belief.ts) | None | More foods become unsure, so more hedging and checks. Bounded: never below "unsure" from this alone. |
| 4 | **"Used any of these?" after "Cooked something else".** One message with the 3 most likely foods as tap buttons, plus "None". At most once a day, counted in the question budget. | Own dinners (20%) | Medium (meals.ts, handler, texts) | One optional tap | One more message. Skipped when the day's budget is used. |
| 5 | **Ask before ideas when it really matters.** Before sending ideas, if the best idea set still has a high chance that nothing fits, ask one quick "still have X?" first. Uses the existing budget, but goes to the food whose answer changes the ideas most. | All | Medium (belief.ts, meals.ts) | One tap, sometimes | Feels like a quiz if too frequent. Budget unchanged. |
| 6 | **Opened fresh food fades faster.** Opened dairy and veg fade faster than unopened. | Thrown away early (12%) | Small | None | Little. |
| 7 | **Wording when unsure.** When an idea leans on unsure foods, say so up front ("Two ideas, one if the yogurt's still there"). | Softens the cost, doesn't prevent | Small (texts) | None | None. Hedges are already counted as misses in the simulation, so this won't show there. |
| 8 | Ask people to log more | — | — | High | Rejected: the research says this is what makes people quit. |
| 9 | Smart-fridge cameras, bank data, store loyalty data | — | — | — | Rejected for the pilot: new data, privacy notice change, cost. |
| 10 | Fix duplicate packs ("told but still suggested") | 5% | Small | None | When someone finishes a food with two packs, ask which, or finish the older one first. |

**Choice:** build 1, 2, 3, 6 and 10 first: all code, nothing new for the
person to do, together they reach every cause. Then 4 and 5, which add a tap,
only if the first batch falls short of the bar. 7 is a small wording change
alongside. 8 and 9 are rejected.

---

## Part C. Build brief (prompt for Claude)

> You are continuing Project Tavola (Pronto). Read CLAUDE.md and this file
> first. Goal: cut the ideas that use food the person no longer has, without
> asking people to do more, and see whether that keeps more of them.
>
> **Rules that cannot bend:** CLAUDE.md's rules (no message text stored,
> allergy and diet filter in code, test bot only, privacy notice unchanged).
> No paid API calls: test with the stub model in /home/claude/simenv/truth.
> Work in small, committed steps; run the tests (69 now) after each.
>
> **Before building, write the success bar into docs/plans/sim-preregistration.md:**
> on fresh seeds 201 to 203 (never used before), against the current code:
> (a) foods-not-there in ideas per person down by at least 50%;
> (b) idea sets where nothing fits down by at least 50%;
> (c) people still using Pronto after a month up by at least 5 points;
> (d) questions per person not up by more than 10%.
> A fix that doesn't help is undone, as in round 2.
>
> **Steps, in order:**
> 1. *Fix 1, spread the risk* (meals.ts). Keep all checked options (up to 4).
>    For each, P(fits) = product of its foods' "still there?" chances (belief.ts
>    `p`). Choose the set of 3 that maximises P(at least one fits), assuming
>    foods are independent; break ties by using the urgent food. Keep the
>    urgent-food idea first only if its P(fits) ≥ 0.6. Add to the model prompt:
>    list foods with a confidence word (sure / likely / not sure) and ask that
>    one idea uses only "sure" foods. Unit test the chooser.
> 2. *Fix 2, buying again* (receipt-flow.ts or receipts.ts, on confirm). Same
>    name or same product, older pack, not checked in 2 days: older than its
>    finish time → status gone (used_at null, logged `repurchase_cleared` with
>    ids so it can be undone); else → status low. Unit test.
> 3. *Fix 3, neighbours* (belief.ts). Read recent "missing" signals from
>    events (`missing_marked`, `check_answer` gone, NOT_HAVE complaints): store
>    the item ids and the day in the event props (ids only, no text). In
>    `beliefs()`, fresh foods bought on or before a missed food's purchase day,
>    within 7 days of the signal, get p × 0.7 (× 0.5 if 2+ misses that day),
>    never pushed below "unsure" by this alone. Unit test.
> 4. *Fix 6, opened food* (belief.ts): status partly/low on dairy, leafy and
>    fruit_veg_hardy: finish time × 0.7.
> 5. *Fix 10, duplicates*: finishing a food that has two packs finishes the
>    older one; the idea's "missing" picker lists each pack once by name.
> 6. *Measure.* `round.sh c4base 200 <current-code worktree>` and
>    `round.sh c4 200`; `compare.py`; the diagnostic script in this file's
>    commit (misses by cause). Then a sensitivity run with guests, fridge-broke
>    and move rates halved (people.ts copy), to check the gain doesn't depend on
>    my guessed event rates.
> 7. If (a) to (c) are not met, add Fix 4, then Fix 5, measuring after each.
> 8. *Then* the 3-month bug check agreed with Martin (DAYS=90, one seed each,
>    look only for breakage: list growing, pace drift, repeated messages).
> 9. Commit, push, deploy to the test project, publish the app if it changed.
>    Write docs/evals/idea-misses.md: what changed, numbers before and after,
>    what didn't work, honest limits. Tell Martin in plain words, short, with
>    how he can check it himself.
>
> **Stop and ask Martin** only if a fix would need new data, a new kind of
> message, or a change to the privacy notice.

---

## Part D. What Martin and Claude agreed (14 Nov, evening): replaces Part B's choice

Martin's steer: focus only on what Pronto can control. Broken fridges and
moving house are dropped from the simulation and the plan. The causes left:
food used without a word (guests, flatmates, big cooks), own dinners,
duplicate packs, receipt misreads.

Ideas weighed and dropped, with the reason:
- Fridge photo: misses food behind other food, in drawers, in tubs; would mark
  hidden food as gone. Needs a privacy-notice change and a paid call per photo.
- Plate photo: can't tell how much was used or which cheese.
- Scanning the empty pack: accurate, but a habit few keep; misses loose veg.
- QR magnet: a gimmick.
- "Pronto guesses what you used, you confirm": the guesses would often be
  wrong, and confirming wrong guesses is annoying (Martin).
- "Had people over? Tap what's left": after a big shop that can be 40 taps
  (Martin).

The shortlist, in build order:
1. **Ingredient checks on each idea.** Under the ideas, ✓ / ✕ for the one or
   two foods in them Pronto is least sure of. ✕ marks the food used up and
   sends new ideas without it straight away. Not counted in the weekly
   question budget: it is optional, next to the ideas, about food the person
   is already looking at. The simulation still charges it like any question.
2. **Small fixes:** finishing a food that has several packs finishes the
   oldest first; a new receipt with a food already listed makes older packs of
   it "low" (or "probably gone" if older than their usual finish time).
3. **Voice.** Research (Nov 2026): the browser's built-in speech recognition
   sends the audio to Google (Chrome) or Apple (Safari), a third party Pronto
   would be choosing, which the privacy notice doesn't cover. Telegram voice
   notes would need an outside transcription service, same problem. The
   phone keyboard's own dictation mic is the person's own setting and sends
   Pronto only text. So: no recording in Pronto. Instead (a) a visible hint by
   the message box ("Tap 🎤 on your keyboard and just say it") and (b) make
   sure Pronto understands long, spoken-style sentences that name several
   foods ("we had friends over and finished the cheese, the eggs and most of
   the veg"), in English and Italian.
4. **Quick swipe** in the Fridge tab: at most 6 foods Pronto doubts most,
   swipe right "still here", left "gone", with buttons for the same thing
   (swipes alone fail people who can't swipe), skippable, ends with a short
   "fridge up to date" line. Offered, never pushed.

## Part E. What testing showed (14 to 15 Nov), by cause

Strict rules: bar written before testing, paired comparisons on the same
random people, 95% intervals, and anything without a clear gain undone.

**A simulation bug, found and fixed first.** The daily clock moved every date
back except "last checked", so a food confirmed once looked just-checked for
the rest of the month. Every belief experiment before 14 Nov carried it.
Results below use the fixed simulation.

**What the wrong ideas really are** (fixed simulation, 120 person-months):
about 1.8 wrong foods per person per month. Foods in ideas are really there
95% of the time. About two thirds of the "repeats" I first counted were the
same food in two ideas of one message, not Pronto insisting day after day
(my earlier "half are repeats" was a counting error).

| Cause | What Pronto tried | Result |
|---|---|---|
| Eaten without a word (guests, flatmates): 42% | Ingredient checks on ideas | Worse: people still had 75 of 76 foods asked about. Removed. |
| | "Passed over" (food in ideas, not chosen, loses certainty) | No clear difference (misses −6%, interval −27% to +14%). Removed. |
| Own dinners: 41% | Learning each person's pace (round 3) | No change. Kept (harmless). |
| | Buying again makes older packs doubtful | Misses +10%. Removed. |
| All causes | Calibrating "still there?" to what was really seen | Questions −5% (clear), but misses +19% and nothing-fits +64%. Switched off. |
| Thrown away early: 14% | (none) | Pronto can't see it. |
| Duplicate packs (earlier count): 5% | One pack finished at a time | A real bug fix; too rare to show in the numbers. Kept. |

**Conclusion.** Five prediction changes, none clearly better. The foods that
go missing look exactly like foods still in the fridge, so guessing harder
does not find them. The remaining lever is the person telling Pronto, as
cheaply as possible, at the moment they notice:
- [Something's missing] under every set of ideas (already there; replaces the
  ideas straight away);
- the quick swipe in the Fridge tab (new, live);
- saying it in one sentence with the keyboard mic (hint live; Pronto already
  understands sentences that name several foods).

The simulation cannot tell how much people will use these. The pilot can:
every answer is counted, with the chance Pronto gave the food beforehand,
so after two weeks we can (a) see how often each path is used, (b) refit the
"still there?" fade on real answers, and (c) decide the next fix from real
numbers rather than my simulation.

## Sources

- Dietvorst, Simmons and Massey (2015), *Algorithm aversion: people erroneously
  avoid algorithms after seeing them err*, Journal of Experimental Psychology:
  General. https://repository.upenn.edu/handle/20.500.14332/34552
- Cordeiro et al., *Barriers and negative nudges: exploring challenges in food
  journaling* (survey of 141 journalers, 5,526 forum posts).
  https://pmc.ncbi.nlm.nih.gov/articles/PMC4755274
- Overview of pantry apps and why their lists drift out of date:
  https://signal-djl.pages.dev/s/pantry-inventory-app-that-stays-accurate-without-manual-decr/
- Web Speech API sends audio to Google or Apple:
  https://developer.mozilla.org/docs/Web/API/Web_Speech_API/Using_the_Web_Speech_API
  and https://assemblyai.com/blog/speech-recognition-javascript-web-speech-api
- Simulation data: tools/truth-sim (chaos.ts `missDetail`), run `cdiag2`,
  seeds 101 to 103.
