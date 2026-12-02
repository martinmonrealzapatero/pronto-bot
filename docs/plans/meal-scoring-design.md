# How Pronto chooses ideas: weighted scores with a memory of the week (design, 2 Dec 2026)

Status: **proposal, waiting for Martin's yes** (questions at the end). Nothing is built yet.
Written by Claude (project lead) from Martin's brief of 2 Dec.

## In one paragraph
Hard rules decide which ideas are allowed at all: safety, allergies, diet, the food whitelist, refusals, and the request. Among the allowed ideas, code gives each one a total out of 100. The total adds up 7 factors. Each factor has a **fixed weight**, stored in the settings table. Each factor also has a **need for this meal** (0 to 10, worked out by code from the kitchen, the week and the mood) and the idea's **fit** (0 to 10, how well this idea delivers it). The formula:

**total = sum over factors of weight × need/10 × fit/10**

The best 4 ideas that differ from each other are shown, in order. New factors are just new rows: a name, a weight, a need function and a fit function. Adding one needs no rewrite.

## 1. The factors

| Factor | Type | In or out, and why |
|---|---|---|
| Safety: meat and eggs cooked, raw-dish words | Hard rule | Already in code; never traded. |
| Allergies and diet | Hard rule | Already in code; never traded. |
| Food whitelist: only foods they have | Hard rule | Honesty; never traded. |
| Refusals ("not pasta") | Hard rule | Already in code. |
| Matching the request (My way, Quick, Light) | Hard rule | The primary goal. Scores only order ideas that already meet it. |
| Enough of each food for the servings | Hard rule | An idea that needs 400 g of chicken when 150 g is left isn't honest. Code checks it where amounts are known; otherwise the idea says "if you have enough". |
| **Using food before it goes off** | Weighted, **35** | Martin's large weight. Also one hard rule: when a food expires today, at least 2 of the 4 ideas use it, where that fits the request. |
| **Balanced and fairly healthy, with the week's memory** | Weighted, **20** | Martin's factor 1. It only ever counts in an idea's favour. |
| **Variety over the week** (dish kind, cuisine, main food) | Weighted, **15** | Repetition is the pilot's top complaint. This replaces the fixed "4 different kinds" rule. "No repeats" is merged in here, not a separate factor. |
| **Discovery** (a cuisine or dish they haven't seen lately) | Weighted, **10** | The "exciting" half of the pitch. It's separate from variety: variety avoids repeats, discovery rewards something new. |
| **Favourites and past choices** | Weighted, **8** | People notice when Pronto remembers. Kept small, so it doesn't fight variety. |
| **Fit with time and effort** | Weighted, **7** | When they ask for "quick" or a time, it's already a hard rule (step 1). Otherwise it is soft, measured against their usual cooking time (a Profile setting). |
| **Fewer foods to buy** (only when buying is switched on) | Weighted, **5** | Its need is 0 when buying is off, so it changes nothing then. |
| Cost, calories, nutrients | Out | Not Tavola's job. Martin's wording rules out calorie or diet talk. |
| Seasonality | Out for now | It overlaps with the use-up and kitchen factors (people buy what's in season). It can be added later as a new row. |

**How the weights were set (they add up to 100).** Each factor got a score from 1 to 5 on three questions:
- the pilot's goal (no effort, excitement, honest and safe);
- how much the person would notice it;
- how reliably code can measure it.

The scores were turned into weights, then use-up was lifted to 35, as Martin asked. Use-up scores highest on reliability (dates are data) and on the goal (less waste, an obvious choice). Health is next: it's important, but measured from tags, so 20. Variety and discovery together get 25, because "repetitive" is the main complaint. Favourites, time and buying are smaller, because the hard rules or other factors already cover most of them.

## 2. Needs and fits: how each score out of 10 is worked out (all in plain code)

| Factor | Need for this meal (0 to 10) | Fit of one idea (0 to 10) | Data it uses |
|---|---|---|---|
| Use-up | The highest urgency in the kitchen. Days left: today 10, 1 day 8, 2 days 6, 3 days 4, 4 to 5 days 2, more 0. | The urgency of the most urgent food it uses, plus half of each other urgent food it uses, capped at 10. | items.est_use_by (already there) |
| Health | 2 + 8 × min(1, (target − share) / 0.4), where share = balanced meals out of the last 7 days' meals and target = 60%. So a share at or above the target gives 2 (never below), 40% gives 6, and 20% or less gives 10. **Halved when there's a typed request, Quick or Light**: the request stays the brief. | The idea's balance score, 0 to 10 (section 3). It's never negative, so health can only add points, never push towards a less healthy meal. | meal_log and suggestions, plus the tags |
| Variety | 6 by default. 8 if the last 7 days repeat a kind or main food 3 or more times. | Starts at 10. Minus 4 if a meal this week had the same dish kind; minus 3 if 2 or more meals this week had the same cuisine; minus 3 if the same main food was eaten in the last 2 days. Never below 0. | meal_log, suggestions |
| Discovery | 6 for Anything; 2 with a typed request; 4 for Quick or Light. | 10 for a cuisine not shown in 14 days, 5 for one not shown in 7 days, otherwise 0. Plus 0 to 3 for a dish they've never been shown (capped at 10). | suggestions |
| Favourites | 4. Set to 0 for a favourite shown in the last 2 days. | 10 for a saved favourite; 5 for a dish they cooked and didn't refuse; 0 otherwise. | meal_log.favourite |
| Time | 5 (an evening dinner); 3 at weekends. | 10 when within their usual time; minus 2 for every 5 minutes over. | settings and Profile |
| Buying | 10 when buying is on; 0 when it's off. | 10 minus 3 for each item to buy. | the to_buy list |

Weights and these small tables live in a new `scoring` JSON field in the settings table, so they can be tuned without a deploy.

## 3. What "balanced and fairly healthy" means, in tags code can check
**Sources:**
- CREA, *Linee guida per una sana alimentazione*, 2018 revision (Italy's dietary guidelines): plenty of vegetables and fruit, whole grains preferred, legumes and fish often, red meat moderate, processed meat rarely, few fried foods and little added fat, salt and sugar.
- Harvard T.H. Chan School of Public Health, *Healthy Eating Plate* (the balanced-plate model): half the plate vegetables, a quarter whole grains, a quarter healthy protein.

**Tags on every recipe and every idea:**
- `veg`: 0 none, 1 some (a side or part), 2 at least half the plate.
- `protein`: plant (legumes, tofu), fish, poultry, egg, dairy, red, processed or none.
- `carb`: whole, refined, potato or none.
- `fried`: true or false (deep or shallow fried, breaded and fried).
- `rich`: true or false (cream, butter or cheese sauce as the base, or pastry).

**Balance score (0 to 10):**
- veg 0/1/2 gives 0/2/4 points;
- protein: plant, fish, poultry or egg 2; dairy or red 1; processed or none 0;
- carb: whole 2; refined, potato or none 1;
- not fried 1; not rich 1.

**Balanced = a score of 7 or more.** For example, prawns in tomato with salad scores 9, and a burger with fried egg on white bread scores 5.

**Where the tags come from:**
- Base recipes: written and checked in code.
- Ideas invented on the spot: code works out `veg` and `protein` from the foods' groups. The model adds only `fried`, `rich` and `carb` (about 15 tokens per idea). Code cross-checks them against the title and method words ("fried", "crispy", "cream", "béchamel").

**What people see:** nothing about health, ever. No "healthy" labels, calories, scores or judgement. If a reason line mentions it at all, it's a food fact: "Lots of veg tonight", "With chickpeas and greens". Pronto's existing rule stays: no medical or nutrition advice. Healthiness is quiet steering, not a message.

## 4. Memory of the week
**What counts as a meal this week:** the dishes they confirmed they cooked (meal_log), plus ideas they tapped and didn't say they skipped (suggestions.tapped_option). An idea that was only shown doesn't count for health, because they didn't eat it. It does count for variety and discovery, because they saw it.

**Where it's stored:** nowhere new. The weekly share is worked out on each request from meal_log and suggestions, which are already kept and already deleted with the account. No health score is stored about anyone. The tags are attached to dishes, not to people.

**How long it's kept:** the same as today. Scoring reads only the last 7 days (14 for discovery).

**Privacy notice:** the data is the same, but there is one new use, so one sentence is added (wording for Martin, question 5): *"Pronto also uses the meals you log and the ideas you pick in the last two weeks to keep your ideas varied and balanced; it doesn't store any judgement about your eating."*

## 5. How it plugs into the idea call: options and cost
Today the call costs about $0.012 per request: one Sonnet call, about 2,500 tokens in and 700 out.

| Option | How | Cost per request | Pros and cons |
|---|---|---|---|
| A. Needs as priorities | Code works out the needs and adds 3 short lines to the prompt ("Use the milk today: at least 2 ideas", "Lean balanced tonight", "Avoid Mexican and burgers: shown this week"). The model still writes 4 ideas; code checks the rules. | About +$0.0005 (about 150 more tokens in). No new spending. | Cheap. But the model does the weighing, so the scores can't be enforced and the "2 ideas use it" rule can only be checked, not guaranteed. |
| **B. More candidates, scored by code** | The call returns 8 candidates with their tags (and the needs lines from A). Code scores them, enforces "at least 2 use the food that expires today", and picks the best 4 that differ. | About +$0.006: about 550 more tokens out, so roughly $0.018 per request. For the pilot (15 people, about 2 requests a day, 30 days) that's about +$5 a month. | The same pattern as the safety rules: code decides, testable, tunable from settings. The extra candidates also give spares when the code checks drop one. **It costs money, so it needs Martin's yes.** |
| C. A second, smaller call to score | Haiku scores the ideas. | +1 call per request | Slower, and the model judging the model. Rejected. |

**Recommendation: B**, with A's needs lines included. Base recipes come in as inspiration: code picks up to 10 base recipes that fit the request and kitchen, already tagged, and lists them in the prompt by id. That way most candidates arrive with known tags.

## 6. Worked examples (the real snapshot kitchen; milk added for example 2)
The snapshot kitchen has the burger, chicken slices, chicken wings, minced beef and prawns at 1 day left. Weights: use-up 35, health 20, variety 15, discovery 10, favourites 8, time 7, buying 5 (buying off). The "Shown" column is the best 4 that differ.


### 1. Ordinary weekday dinner, mood Anything (week: 55% balanced meals; burger, prawns, chicken, mince all 1 day left)

Needs this meal (0-10): use 8, health 3.0, variety 6, discovery 6, favourite 4, time 5, buy 0

| Idea | Use-up | Balance | Variety | Discovery | Favourite | Time | Total | Shown |
|---|---|---|---|---|---|---|---|---|
| Greek-style prawns in tomato with taralli | 8 | 7 | 8 | 10 | 0 | 10 | 43.3 | yes |
| Spanish potato tortilla with chicken | 8 | 7 | 8 | 6 | 0 | 10 | 40.9 | yes |
| Mexican-style beef tacos with avocado | 10 | 6 | 4 | 0 | 0 | 10 | 38.7 | yes |
| Smash burger with fried egg on protein bread | 8 | 5 | 6 | 0 | 5 | 10 | 35.9 | yes |
| Chicken wings with crispy potatoes | 8 | 4 | 8 | 0 | 0 | 7 | 34.4 | no |
| Tortellini in vegetable soup | 6 | 4 | 8 | 0 | 0 | 10 | 29.9 | no |

### 2. Few balanced meals this week (20%), milk expires today, mood Anything

Needs this meal (0-10): use 10, health 10.0, variety 6, discovery 6, favourite 4, time 5, buy 0

| Idea | Use-up | Balance | Variety | Discovery | Favourite | Time | Total | Shown |
|---|---|---|---|---|---|---|---|---|
| Chicken, spinach and potato chowder (milk) | 10 | 9 | 8 | 10 | 0 | 7 | 68.7 | yes, uses milk |
| Spinach and pea frittata (milk in the eggs), with rocket | 10 | 9 | 8 | 5 | 0 | 10 | 66.7 | yes, uses milk |
| Greek-style prawns in tomato with salad | 8 | 9 | 8 | 10 | 0 | 10 | 62.7 | yes |
| Beef and pea pasta bake with béchamel (milk) | 10 | 5 | 6 | 0 | 0 | 4 | 51.8 | yes, uses milk |
| Smash burger with fried egg | 8 | 5 | 6 | 0 | 5 | 10 | 48.5 | no |
| Chicken wings with crispy potatoes | 8 | 4 | 8 | 0 | 0 | 7 | 45.6 | no |

### 3. Balanced week (80%), typed request "comfort food"

Needs this meal (0-10): use 8, health 1.0, variety 6, discovery 2, favourite 4, time 5, buy 0

| Idea | Use-up | Balance | Variety | Discovery | Favourite | Time | Total | Shown |
|---|---|---|---|---|---|---|---|---|
| Chicken and spinach shakshuka with piadina | 10 | 9 | 8 | 5 | 0 | 10 | 41.5 | yes |
| Prawn curry onigiri fried rice | 10 | 6 | 8 | 5 | 0 | 10 | 40.9 | yes |
| Burger and mash with peas and onions | 8 | 5 | 8 | 0 | 5 | 10 | 35.7 | yes |
| Cheesy beef quesadilla | 8 | 4 | 6 | 5 | 0 | 10 | 33.1 | yes |
| Tortellini in vegetable soup with Grana | 6 | 4 | 8 | 0 | 0 | 10 | 28.3 | no |


**What the examples show:**
- **Example 1:** with health need low (3), the order is driven by use-up, variety and discovery. The fried burger still makes the list on its use-up points. Health didn't push anything down; it just added a little to the balanced ideas.
- **Example 2:** health need 10 lifts the balanced ideas (9/10) to the top, and the milk rule is met (3 of 4 ideas use the milk). The less balanced ideas lose only the points they didn't earn, never more.
- **Example 3:** after a balanced week, health need drops to 1 and the request decides: every candidate is comfort food, because the request is a hard rule, and the richer dishes still make the list. A week of healthy meals never adds points to an unhealthy dish: health's points are proportional to balance, so the least balanced idea always gets the fewest.

## 7. Knock-on effects on the plan
- **Recipe table and checker:** add `veg`, `protein`, `carb`, `fried`, `rich` and a computed `balance` field.
  - The checker fails a recipe whose tags contradict its foods: `veg` must match its produce foods, `protein` must match its food groups, `fried` must match its technique and words.
  - The 100 live recipes (200 written) get tagged in one batch, mostly by code from the foods, then checked by hand.
- **Coverage targets:**
  - for every common request (each major cuisine, quick, light, comfort, spicy), at least 4 balanced recipes and at least 2 comfort or rich ones;
  - at least 40% of the base balanced.
  - The coverage table gets a "balanced" column.
- **Step 1 and step 6 checks gain three measures:**
  - the share of balanced ideas, by request type;
  - the use-it-today rule: in a test kitchen with milk expiring today, 2 or more of 4 ideas use it;
  - a "never worse" test: the same kitchen and request with a bad week vs a good week; the good week must not show a less balanced set.
  - Re-running the paid check needs Martin's yes (parked at the moment).
- **The idea card (this changes how the app looks):**
  - a small amber badge "Use today", on ideas that use a food expiring today;
  - the reason line "Uses your milk, which expires today".
  - Mockup sent with this design.

## 8. Questions for Martin (recommended answer in brackets)
1. **Healthy-share target:** 60% of the week's meals balanced? (Yes, 60%.)
2. **Weights:** use-up 35, health 20, variety 15, discovery 10, favourites 8, time 7, buying 5? (Yes.)
3. **Meals that count for health:** cooked dishes plus ideas tapped? (Yes, both.)
4. **Option B,** 8 scored candidates, about +$0.006 per request (about +$5 a month for the pilot)? (Yes.)
5. **Privacy notice sentence** as in section 4? (Yes; Claude updates both copies.)
6. **Badge wording:** "Use today" on the card, and "Uses your milk, which expires today" in the reason? (Yes.)
7. **Health is never shown** to people: no labels, scores or "healthy" wording, only food facts like "Lots of veg tonight"? (Yes.)
