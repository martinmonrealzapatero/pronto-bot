# Tavola: Pronto • complete catalog handoff

23 December 2026 • Milan household planning • For Claude and the Pronto team

## When Pronto needs the actual date

A receipt can rank stock for review. **For a meal that depends on a sealed perishable, establish whether this specific pack’s actual date covers the meal.** A legible label already on file or the person’s confirmation that the date covers tonight can resolve tonight’s decision. Ask for the exact date when its value would change another planned use. Never promote “covers tonight” into a calendar date. Use-by concerns safety. Best-before concerns quality. Tavola’s owner requires both to cap a dated plan.

**For opened food, a printed date alone is incomplete.** Check the first opening of this portion, the current pack’s instruction, the applicable temperature, and the original date. Use the earliest applicable limit. For live shellfish, a deli purchase, a cake collected from a pastry shop, or a previously thawed item, the seller’s information or another event can be decisive. For dry goods and continuously frozen food, defer the date question while the task is simply stock rotation.

## What this release contains

The full catalog has **1,000 scenarios, 507 source IDs and 247 fallback rules**. Groups 2–9 add 241 scenarios (rows 760–1000), 165 source IDs (S343–S507), and 32 fallbacks. Each of the 241 additions has a product-level evidence review, date decision and source join. Of these, **44 receive B and 197 receive C**. No new numeric estimate qualified for A. This grades the number in the row. A C on checkout days can coexist with an explicit instruction for a matched pack.

| Group | Catalog rows | Scenarios | B | C |
|---|---:|---:|---:|---:|
| 2. Dairy and desserts | 760–813 | 54 | 17 | 37 |
| 3. Fish and seafood | 814–867 | 54 | 3 | 51 |
| 4. Meat | 868–902 | 35 | 2 | 33 |
| 5. Plant alternatives | 903–923 | 21 | 7 | 14 |
| 6. Drinks | 924–933 | 10 | 5 | 5 |
| 7. Bakery and sweets | 934–964 | 31 | 7 | 24 |
| 8. Frozen ready foods | 965–978 | 14 | 0 | 14 |
| 9. Jars and condiments | 979–1000 | 22 | 3 | 19 |

Round 1 entries 341–342 already cover ordinary cream cheese spread. Rows 570–574 cover loose plain cornetti/brioche and row 577 covers the fresh cream pastry. This continuation adds light spread, wrapped bakery and fresh pastry-shop cakes. The vegetables-in-oil, pickle and nut rows use named representative foods. Generic receipt terms such as *stracciatella*, *burger*, *tonno*, *latte*, *tahina* or *crostata* need enough context to identify format, filling, processing and state. A chilled shelf display alone cannot distinguish UHT from genuinely chilled-before-opening stock.

## What the numbers establish

Italian producer instructions and retailer copies were checked against national/EU handling guidance, with UK/US household guidance as comparators. Every added safety row cites at least two publishers. In many cases the second source establishes a handling principle, while only one label supports the actual number. Copies of the same label are one underlying instruction. Web listings, older technical sheets and delivery guarantees are weaker than the label on the household pack. The source-check CSV records the claim, publisher, URL and access level for each added reference. Some evidence was available through indexed excerpts; a separate page fetch did not confirm full-page access for every source.

Day zero is purchase for a stock reminder. Where there is a matching retailer delivery minimum, the model uses half the floor rounded down, at least one day. A chilled reminder is limited to five days and its upper review bound to ten. Where numerical purchase evidence is absent, most chilled cases are flagged for immediate review. Seven days for dry stock and fourteen for frozen stock are inventory cadences. Specific exceptions are documented by row. A zero value can encode “check now,” “use immediately” or a same-day label. Read the audit entry to tell which. Ranges are operational or label intervals. **There is no measured Milan till-to-date distribution, household shelf-life experiment or calibrated probability in this handoff.**

Confirm actual storage if a meal depends on it. A product requiring 0–4°C has no validated time conversion for a 5–7°C fridge. Raw meat packs retain the owner’s two-day review default, with shorter reviews for raw fish based on Italian guidance or a clearly identified seafood comparator. Confirm freshness versus prior thawing, seller deadline and cooking instructions. Smell and appearance cannot establish compliance with use-by, cold storage or cooking. Suitable unfilled bakery, dry snacks and plain chocolate can be ranked for quality without interrupting at entry.

## Examples that change a meal decision

- **Burrata and stracciatella.** The burrata instructions reviewed include immediate use, 24 hours and two days. The physical unit resolves the difference. Similarly, CRAI and Gioiella stracciatella carry different opening windows. Do not copy one maker’s duration to a different tub.
- **Fresh cream cake.** Perbellini’s Millefrutti calls for four hours from pickup at 4°C. A noon pickup does not cover 19:00. Neither a date-only answer nor a zero-day catalog value can represent those hours.
- **Live clams and mussels.** The product may bear a packing date and a live-at-purchase statement under Regulation 853/2004, Annex III, Section VII, Chapter VII (S50, the same legal document already used for eggs). Capture the original tag, actual seller guidance, vitality and cold handling. Never interpret a packing date as a use-by. A problem with vitality or storage cannot be cleared by a later date. Cook as instructed.
- **Thawed tuna, frankfurters and plant burgers.** Realmar’s thawed tuna requires cooking and has its own 24-hour opened instruction. AIA Wudy requires thorough cooking and immediate use after opening. Primia’s plant burger requires cooking and prohibits refreezing. Identify the actual pack before offering cold service or freezing.
- **Jars.** Salt-packed caper labels reviewed span seven days to six months after opening. Some tahini specifies a cool cupboard; another requires refrigeration at 0–4°C. Confirm the jar, opening and storage. Commercial opened vegetables in oil follow the maker’s conditions. Submersion alone does not establish safety. Exclude home preserves from these commercial rows.
- **Freezer and multipacks.** Opening a fish-finger bag while its contents stay frozen preserves the original TMC clock. Bennet ice cream also has a one-calendar-month purchase instruction. Home freezing needs actual eligibility, time of freezing and continuous storage. Previously thawed food requires its own instructions. Opening the cardboard box of individually sealed snacks or dairy portions leaves the other inner seals intact.

## Which keys need the pack date first

These keys have a sealed chilled scenario where a meal depends on actual pack-date coverage. The same key can also have a dry, frozen, counter or opened scenario. Select the variant and state before applying this list.

- Group 2 — burrata, cottage_cheese, dairy_pudding, kefir, panna_cotta, plant_yogurt, primo_sale, provola, provolone, scamorza, skyr, soft_cheese, stracciatella, taleggio, tiramisu, yogurt, yogurt_drink.
- Group 3 — anchovies, cuttlefish, marinated_anchovies, octopus, prawns, sea_bass, sea_bream, squid, surimi, swordfish, tuna_steak.
- Group 4 — frankfurters, lamb, pork_ribs, rabbit, raw_chicken_wings, sliced_roast_meat, veal, whole_chicken.
- Group 5 — almond_drink, oat_drink, plant_burger, seitan, soy_drink, tempeh, tofu.
- Group 6 — fresh_juice, milk_drink, smoothie.

For live mussels and clams, read the tag and seller instructions. For fresh pastry-shop cakes, establish pickup time and the seller’s limit. For thawed tuna, retain the seller or pack thaw deadline. For the other opened, counter and cooked scenarios, the row decision identifies which original date, event or seller fact changes the meal.

**What the stress test shows.** Among 49 new sealed-pack scenarios, a hypothetical use-by on purchase day would precede 29 uncapped reminders. A next-day use-by would precede 17. These examples demonstrate why the actual pack must override a generic reminder. They do not measure shopping frequencies.

## Files for Claude

Choose exactly one import path. Each CSV has a header. Import data records only.

| Starting point | Files to ingest | Result |
|---|---|---|
| Fresh installation | All three files in **catalog/** | Complete catalog |
| Exactly Round 1 through row 663 / S269 | All three files in **round2/** | Cumulative Group 1 and Groups 2–9 |
| Verified Group 1 handoff through row 759 / S342, 215 fallbacks | All three files in **continuation/** | Only Groups 2–9 |
| Older, unverified or partly imported catalog | Rebuild from **catalog/** or reconcile by stable product/source ID and the four-field fallback key | Preserves prior Group 1 corrections |

For decision support, join **pronto/round1_row_routes.csv** and **pronto/round2_row_audit.csv** to product rows by row_id. Read **pronto/groups_2_9_date_decisions.csv** for the decision on each new row, **pronto/groups_2_9_index.csv** for group membership and **pronto/groups_2_9_weak_spots.csv** for each C row and what data would improve it. **pronto/source_claims.csv** joins by source ID and **pronto/fallback_routes.csv** by category, sale format, storage and state. Fallbacks are review-only. **GROUP_1_REVIEW.md** and **pronto/round2_changes.csv** preserve the historical Group 1 review. Its counts and next-row notice describe the earlier checkpoint. The first 759 catalog scenarios were preserved and regression-checked. This continuation did not conduct a fresh literature review of each historical reference.

Run Python 3 with the Europe/Rome time zone database using **python3 -I verify.py** from the extracted archive. See **validation.txt** for the recorded results. The verifier checks imports, IDs, enum values, joins, independence by publisher, preserved historical prefixes, conflicts and representative decision boundaries. These tests exercise reference logic. The deployed Pronto application and its receipt matcher were unavailable for integration testing.
