# Final estimate precision review

21 December 2026

## What the review can establish

The audit screened each catalog row using its name and variant, sale format, state, storage, risk, source IDs, note and numeric values. It includes a row-by-row register of clock assumptions, handling conditions, lookup ambiguities and remaining uncertainty. Selected high-impact claims were checked directly against primary sources and exact labels. A retained row passed the catalog screening. The full set of source claims was not independently revalidated, and neither a safety limit nor a real-world confidence interval can be inferred from these checks.

Every row’s `days_low` equals its `days_estimate`. Those columns represent one reminder, not two independent estimates. The higher value is a planning review, with the conditions in the note. Treat seasonal timing and ripening stages as scheduling assumptions where there are no matched observations.

## Findings from the final check

The cross-row check found 27 catalog records needing a change relative to the preceding handoff. It changed one numeric reminder and one grade. The other changes clarify the clock, evidence or product state.

| Rows | Change |
|---|---|
| 333, opened ricotta | The former A and day 2–3 review could miss the 24-hour limit on an Italian Coop 250 g tub (S267). A Bennet 250 g tub specifies 48 hours (S268). The generic row now has grade C, a same-day check and a day-one outer review. For a meal, ask for the actual tub’s instruction and opening time when those facts decide eligibility. |
| 281 and 294 | Applied the Coop mixed-fruit-cup evidence to its opened row. Restricted the egg-shell opening clock to a known event with appropriate handling and added a USDA reference about already-cracked eggs. |
| 321–322, 328–329, 350–351 | Carry the original seller cut through wrapping and trimming for counter cheese wedges. |
| 457/463, 464/469, 470/475, 476/484, 485/490, 491/496, 497/503 | Preserve the slice time or verified seller deadline for loose deli slices. A purchase timestamp can represent slicing when the item was sliced to order. |
| 491, 493, 496 | Mark the bresaola consortium’s 24-hour preference as quality guidance and retain a separate check of the actual handling and date instructions. |
| 515, 522, 529 | Make the counter pasta checks conditional on a verified preparation time or applicable seller instruction. Check immediately if the decision remains unresolved. |

The category fallback notes now carry the relevant checks for counter produce, cheese, sliced deli meats, pasta and fish. The final validation includes seven reference cases for elapsed-hour instructions. The meal-planning acceptance examples cover question priority, fallback use and state changes. Testing a future application on those examples requires the integrated app.

The exact ricotta products and storage instructions are documented by their retailers. [Coop 250 g](https://www.coop.it/il-prodotto-coop/coop/formaggi/alimenti-freschi/formaggi-freschi-libero-servizio/ricotta-250-g) · [Bennet 250 g](https://www.bennet.com/Categories/SALUMI-E-FORMAGGI/FORMAGGI-CONFEZIONATI/RICOTTA-CAPRINI-E-ALTRI-FRESCHISSIMI/RICOTTA-BENNET/p/P_0266221)

## Earlier corrections that matter for reminders

| Issue | Final decision |
|---|---|
| A generic range exceeded the shorter opening instruction the row already relied on | Shortened generic reviews for cooked vacuum beetroot (265), opened mortadella slices (499), chilled gnocchi (528), ambient piadina after opening (568), chopped tomatoes (587) and ambient pesto after opening (600). Apply the actual pack’s instructions. |
| A seller’s opening, cutting or thawing clock could be mistaken for a new purchase clock | Set same-day review with no inferred duration for the affected cut produce, counter cheese, thawed seafood, deli items and selected bakery items. Moved two counter cheeses and three already-thawed seafood scenarios from B to C. |
| Counter butter had a one-day upper value despite being a serving-only entry | Rows 307 and 308 now encode a same-day return-to-fridge action with no counter holding period. |
| Exact labels were only linked on the unopened rows | Linked Italian julienne carrot and melon cube labels to the relevant opened rows 48 and 283. Updated row 80 to state its conditional B and known-opening requirement directly. |
| The same lookup key can represent different items | The tuple `key + sold_as + storage + state` returns multiple variants for 64 groups covering 132 rows. Fifty-four groups have different numeric reminders or ranges. Resolve the product or state using verified variant cues and stable `row_id`. If ambiguity remains, ask rather than picking the first match. |
| A label field can carry over from the original ingredients | Thirty-five cooked-leftover rows carry an expected ingredient date field. Verify original eligibility before cooking, then use the actual cooking and cooling history for leftovers. For home freezing, use the label to check eligibility and thawing instructions before a frozen-quality review. For bought-frozen goods, retain the original package date through opening and resealing. |

Direct checks included the [Selex beetroot label](https://www.prodottiselex.it/prodotto/8003100831262), [Coop mortadella label](https://www.coop.it/il-prodotto-coop/gli-spesotti/salumi-e-wurstel/alimenti-freschi/salumi-libero-servizio/mortadella), [Granoro chopped-tomato label](https://shop.granoro.it/product/polpa-in-pezzi-400g-dedicato/), [Decò pesto label](https://www.supermercatideco.it/product-detail/productidn/2022083/deco-pesto-alla-genovese-190g), and [Pinton’s gnocchi product page](https://www.pastapinton.com/portfolio-item/gnocchi-di-patate-fresche-in-fiocchi-500-g/). Pinton’s product page and linked technical sheet for the same article code differ in the listed recipe. The product page specifies two days after opening, while the sheet describes sealed storage without an opened period. Follow the actual label when the source descriptions differ.

EFSA’s date guidance gives priority to the actual use-by date and specified storage. Its post-opening opinion explains why opening can shorten the applicable period. For already-thawed food, the cited FSA guidance counts from full defrosting. For freezer durations in the catalog, the forecast is about quality under continuous storage, while handling and package directions still govern. [EFSA date guidance](https://www.efsa.europa.eu/en/safe2eat/food-date-labelling) · [EFSA opening and thawing opinion](https://doi.org/10.2903/j.efsa.2021.6510) · [FSA thawing guidance](https://www.gov.uk/government/publications/how-to-chill-freeze-and-defrost-food-safely/how-to-chill-freeze-and-defrost-food-safely) · [FoodSafety.gov freezer chart](https://www.foodsafety.gov/food-safety-charts/cold-food-storage-charts)

## Handoff rules

- For safety-sensitive rows with missing or doubtful history, show a review action. Neither grade nor a day-zero value grants time to consume a product. For use-by labels and shorter opening instructions, preserve the earlier applicable deadline.
- Use the evidence and caveats in `estimate_audit.csv`. Its source types describe the registered evidence linked to a row. A source link does not imply the evidence independently validates both numeric endpoints.
- The 197 fallback keys, grades in the notes and numeric values carry forward. The retailer stress tests use stated delivery examples and hypothetical lags, and the synthetic label cases test scheduling behavior. These checks do not estimate how often users would miss a date.
- The next material precision gain requires dated Milan purchase observations for sealed stock, verified seller times for cut or already-thawed items, and matched household observations for quality scenarios.

The validator reconciles the full row audit with the catalog, verifies existing historical audits and source links by ID, checks the numeric ranges and variant groups, and reproduces the reminder stress tests. See `validation.txt` for the result.
