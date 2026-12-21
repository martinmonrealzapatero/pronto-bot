# Tavola shelf-life handoff for Claude

21 December 2026

## Prompto implementation instruction

Read `PROMPTO_INGREDIENT_QUESTIONS.md` before integrating the catalog into meal planning. It defines how to join provisional estimates to the user’s actual inventory, prioritize the question that most affects viable meal options, and distinguish confirmed urgency from unresolved safety. Use its acceptance examples to verify the integration.

Use the current `shelf_life.csv`, `sources.csv` and `fallback_rules.csv`. Read `PRECISION_REVIEW.md` before using the numbers, and consult `estimate_audit.csv` for the appropriate clock, label role and caveats for each row. This ZIP supersedes the earlier handoff.

| Catalog measure | Total |
|---|---:|
| Product and storage scenarios | 663 |
| Evidence sources | 269 |
| Fallback rules | 197 |
| Grade A | 118 |
| Grade B | 311 |
| Grade C | 234 |

Of the 234 provisional rows, 163 concern quality and 71 concern safety. All 663 were screened against their supplied notes, sources and scenario metadata. Selected high-impact source claims were independently checked. No measured precision or new local field observations resulted from this pass.

The final check revised 27 catalog rows relative to the preceding handoff. One numeric estimate and grade changed. Row 333 (opened ricotta) now prompts a same-day label and opening-time check and carries grade C. Other changes clarify timing, evidence or applicability. Across the two most recent reviews, 53 catalog rows were revised, including 24 with numeric changes and six with grade changes. Use the actual variant and label, and retain the original cut, opening, cooking or thawing clock. A same-day review with an unknown clock assigns no extra time. Run `python3 -I validate_handoff.py` from the extracted ZIP to reproduce the current `validation.txt`.

The validator also exercises seven elapsed-hour reference cases, including a change from summer to standard time. The 12 meal-planning cases in the Prompto instructions are acceptance criteria for the future integration. The catalog has no physical pack observations or measured grade calibration.

---

## Earlier handoff and research history

Everything below this heading records earlier revisions. Use the totals above and the packaged validation.txt for the current release.

### Earlier targeted handoff

21 December 2026

Use the attached `shelf_life.csv`, `sources.csv` and `fallback_rules.csv` as the current dataset. The 663 catalog rows now cite a registry of 266 sources. All 197 fallback rules and all numeric reminders and ranges were carried forward.

| Grade | Count |
|---|---:|
| A | 119 |
| B | 316 |
| C | 228 |

The 228 provisional rows include 163 quality rows and 65 safety rows. This pass updated 12 rows and raised only row 80 to B. Treat that grade as conditional on a matching fresh sliced champignon pack, a known opening time and compliance with its refrigeration instructions. For an unidentified pack or an uncertain history, treat it as provisional. An earlier use-by date or opening limit takes precedence.

Read `TARGETED_PASS.md` for context and `targeted_grade_audit.csv` for all 12 row decisions and source IDs. Run `python3 -I validate_handoff.py` from the extracted folder to reproduce the current `validation.txt`.

The earlier handoff below records the prior audit and rationale. Its totals predate this update.

---

# Tavola shelf-life handoff

19 December 2026

Use the three CSVs in this ZIP as the working dataset. The current catalog contains 663 scenarios, 255 evidence sources and 197 fallback rules. The 663 product row IDs and original CSV schemas are stable. The fallback table is the project’s existing category default table.

| File | Purpose |
|---|---|
| shelf_life.csv | Current scenario estimates and evidence by stable row ID |
| sources.csv | Source registry for each semicolon-delimited source ID |
| fallback_rules.csv | Defaults keyed by category, sale format, storage and state |
| grade_audit.csv | 33 row-level decisions from the final audit, including prior and final grades |
| delivery_floor_stress_inputs.csv | 12 published statements used as boundary-case inputs |
| validate_handoff.py and validation.txt | Reproducible data checks and scheduling prototype results |
| retail_observations_template.csv | Empty intake sheet for dated label and seller observations |

## What the evidence supports

| Grade | Earlier checkpoint 06 | Final | Interpretation |
|---|---:|---:|---|
| A | 119 | 119 | Existing high-confidence entries. The final pass did not revalidate the entire legacy A population. |
| B | 319 | 315 | A condition-matched quantitative anchor plus a documented conservative planning adjustment. |
| C | 225 | 229 | A material gap in duration, clock, format or real-world transfer. Includes 163 quality and 66 safety scenarios. |

Checkpoint 05 contained 119 A, 299 B and 245 C. The final audit examined every one of checkpoint 06’s 20 promotions, revisited rows that used an EU comparator and looked for direct produce and pantry references. It moved five additional quality rows to B and returned nine recent promotions to C. All safety grades and numeric ranges carry forward unchanged from checkpoint 06. Grade counts describe evidence strength within this dataset, not statistical calibration.

- **Direct hit.** The Nebraska household table explicitly lists ripe pears, peaches, nectarines and plums at approximately 10–21°C. Its 1–2 days supports a first-day quality check and a two-day outer review. Apricot remains C because the timed entry omits it. Whole chilled pineapple moves to B at a three-day review, the conservative overlap between Canadian and Ohio State household references under differing wrap conditions. [Nebraska table, S3](https://food.unl.edu/free-resource/food-storage/) · [Canadian guide, S2](https://www.halfyourplate.ca/wp-content/uploads/2022/08/cpma_fruits_and_vegetables_storage_guide-final2.pdf) · [Ohio State guide, S252](https://fcs.osu.edu/sites/fcs/files/imce/PDFs/SNAP_Ed_newsletter_pineapples.pdf)
- **A delivery minimum is narrow evidence.** The exact-format anchors for grated Parmigiano, aged pecorino, brined olive jars, canned chopped tomatoes and tomato paste tubes substantiate the specific listing. They do not validate the generic purchase-to-use range across brands and shops. These five catalog grades returned to C. The item’s actual printed date supplies a stronger personal anchor.
- **Evidence must match the opening state.** Two cut-roll scenarios and two opened dry-pulse scenarios returned to C. The two-day ordinary bread guidance supports a cool-room check for intact plain rolls but did not isolate cut roll texture. The one-year general dry-pulse guidance does not establish a fresh interval after opening an already-aged pack. Direct resealed-bean guidance supports the dry bean stock check with the original age retained. [Altroconsumo, S229](https://www.altroconsumo.it/alimentazione/fare-la-spesa/consigli/organizzazione-frigo) · [USA Pulses, S238](https://usapulses.org/recipes/meal-planning-and-tips/) · [University of Maine, S239](https://extension.umaine.edu/food-health/2021/09/02/how-to-store-and-cook-dried-beans/)
- **Broad surveys make good comparators.** The European Commission mystery shops bought 2,296 products in eight countries, excluding Italy. Its sliced dry-cured ham data are a category comparator for prosciutto, while its flavored yogurt and chilled pasta figures also carry product and market transfer limits. The Italian salad study describes lots collected in 2006–2008 and reports a five-day mode. A mode does not estimate the short tail, and those samples do not establish contemporary purchase age for individual cut-produce SKUs. [Commission report, S57, sections 3.1 and 3.5](https://food.ec.europa.eu/system/files/2018-07/fw_lib_srp_date-marking.pdf) · [Italian salad study, S20](https://doi.org/10.1016/j.fm.2010.07.011)
- **Conflicting product labels should remain visible.** One Italian opened jam says a few days; a different strawberry extra jam specifies seven days at 0–4°C. Keep the generic range provisional and use the exact jar instruction. Frozen ginger sources distinguish unpeeled ginger and appliances from chopped portions. They inform the handling but leave the chopped-ginger window provisional. [Zuegg, S178](https://www.zuegg.it/i-nostri-prodotti/confettura-extra-di-fichi-classiche/) · [Valgio, S253](https://valgioshop.it/prodotto/confettura-extra-di-fragole/) · [Texas A&M, S254](https://agrilifeextension.tamu.edu/wp-content/uploads/2023/08/how-to-grow-ginger.pdf) · [Liebherr, S255](https://www.liebherr.com/en-gb/fridges-freezers/freshmag/food-a-z/ginger-7813839)

## What was tested

Run `python3 -I validate_handoff.py` from the extracted folder. The validator checks the catalog and fallback structure, source references, numeric ordering, and that audited grades match the catalog.

The scheduling prototype compares the ordinary reminder with the earlier confirmed label date or applicable opening instruction. A due date already passed, a high-risk scenario with unknown opening time, a date that needs confirmation, or a temperature excursion returns a review action. It never outputs a new safety deadline. An earlier review also stays in place if a later label date is known. Twelve targeted cases exercise these rules, including a repackage with a retained opening clock. EFSA distinguishes the initial date from a potentially shorter post-opening period. [EFSA BIOHAZ opinion, S251](https://doi.org/10.2903/j.efsa.2021.6510)

| Test | Result | Interpretation |
|---|---|---|
| Four hypothetical label days applied to 314 catalog rows that expect a date | Raw reminder later than the date in 798 of 1,256 scenarios. Capped reminder later in zero. | This is a designed stress test. It demonstrates deadline precedence and supplies no estimate of real-world collision rates. |
| 12 observed delivery-floor statements, treated as exact boundaries solely for the test | At the published boundary, 0 of 12 raw reminders were later. After a hypothetical one-day lag, 1 of 12 was later. After seven days, 3 of 11 eligible cases were later. Capped reminders were later in zero. | These are listing statements with simulated lags. Scenarios in which the lag exceeds the floor are excluded from that lag’s comparison, so the denominators can change. |
| Original-clock and exceptional-input cases | 12 of 12 passed. | The prototype verifies scheduling behavior with supplied inputs. It does not evaluate OCR, storage compliance or safety. |

The old fallback range remains useful for planning when better information is absent. It is often possible to improve user-level accuracy without changing it. The next ceiling is empirical: neither this test nor the sources give a contemporary Milan checkout distribution, true household condition measurements, or verified elapsed holding time for deli items.

## Next steps that could actually improve accuracy

1. **Ask for the label where the answer is consequential.** Match receipt text and barcode to the candidate row, then capture or transcribe the physical package. Extract actual date type, date and precision, refrigeration instruction, and any opening interval. A month-only best-before value has different precision from a day-level use-by date. Keep the captured text and request confirmation when the date type, date or matching SKU is ambiguous. Evaluate OCR first on a held-out set of confirmed pack photos, including faint embossing, Italian wording, multipacks and month-only dates. Track date-type mix-ups separately from date errors. For age-sensitive counter items, ask whether the seller can verify the original preparation or opening clock.
2. **Measure purchase-to-label time directly.** Start with packaged cut produce, cultured dairy and chilled filled pasta. Use the template to record several shops and visits, including discounter, supermarket and online delivery where feasible. Stratify markdowns and ordinary stock, log promotion and lot, and avoid counting multiple packages from the same shelf lot as independent observations. A short pilot diagnoses product and capture errors. Reserve whole retailer and lot groups as a holdout before tuning generic reminders. Report the sample size, residual-date distribution and fraction of reminders arriving after the label, with uncertainty. A lower-tail estimate needs more evidence than a median. For perspective, even zero late reminders among 59 independent held-out packs would give an approximately 5% one-sided 95% upper bound under a simple binomial model; clustered observations weaken that conclusion. Measurements validate dates and scheduling, not microbiological life.
3. **Pair safe quality observations from the same lot.** For whole apples, ripe stone fruit and plain unfilled bread, pair items from the same purchase and stratify level of ripeness, room temperature and packaging. Define the quality outcome in advance, such as a softness score for fruit or loss of crust crispness for bread. Record whether each item was still acceptable at the last observation, and record the time interval between last acceptable and first unacceptable observation. Compare reminders with these outcomes on a second set of lots. This tests household conditions where shopper-facing quality matters without making a safety inference. No home spoilage or tasting trial should be used to extend use-by dates.
4. **Increase conditional accuracy before touching generic grades.** Test cues such as ripe versus firm, whole versus factory-sliced, opened versus seller-portioned, ordinary versus marked-down stock, and indoor temperature for the handful of rows where each cue changes a decision. A trustworthy item-specific label may justify higher confidence for that item. Keep the broad row at C when the missing condition is common. Record quality forecasts, reminder policy and safety restrictions separately in product logic, even if the transfer CSV retains its original interface.

## Instructions to continue this handoff

Treat `days_estimate` as a reminder, `days_low/high` as provisional planning bounds under the row conditions, and `warm_season_days` as an earlier review where modelled. They are not percentiles, confidence intervals, or verified deadlines. Row `date_label` records the expected category label; substitute the actual wording on the item. The original source IDs are stable and `grade_audit.csv` records every changed confidence grade from the final pass. Filter the catalog on `confidence=C` and `risk` to recreate the queues.

Carry original dates and opening or cut times through storage changes. Recognize distinct preparation and home-freezing events only when their actual conditions are known and permitted. On eligible stock, use a matched label’s opening and temperature instructions before falling back to a category guess. Treat use-by and best-before differently in user-facing messages. If current evidence does not establish a missing high-risk clock, ask for it or show uncertainty. A reminder, the absence of a spoilage sign, or a general stock review cannot validate consumption beyond a use-by date. [EFSA consumer date labelling, S132](https://www.efsa.europa.eu/en/safe2eat/food-date-labelling) · [EFSA opening and thawing opinion, S251](https://doi.org/10.2903/j.efsa.2021.6510)
