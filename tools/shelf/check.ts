// Checks the shelf-life rules (no database). Run: node --experimental-strip-types tools/shelf/check.ts
import { findRow, rowDays, openedDays, uncertainty, daysIfKept } from "../../supabase/functions/_shared/shelf-match.ts";
const eq = (a: any, b: any, m: string) => { if (a !== b) { console.log("FAIL", m, a, b); process.exitCode = 1; } else console.log("ok", m, a); };
const chick = findRow("chicken_breast", "prepacked_whole", "fridge", "PETTO POLLO AIA 400G")!;
eq(rowDays(chick), 2, "prepacked chicken 2 days");
const mince = findRow("minced_beef", "deli_counter", "fridge", "MACINATO BOVINO")!;
eq(rowDays(mince), 1, "counter mince 1 day");
const eggs = findRow("eggs", "prepacked_whole", "fridge", "UOVA BIO 6")!;
console.log("eggs", rowDays(eggs), eggs[10]);
const parm = findRow("parmesan", "prepacked_whole", "fridge", "GRANA PADANO")!;
console.log("parmesan", parm && rowDays(parm), parm?.[10]);
const passata = findRow("passata", "long_life", "pantry", "PASSATA MUTTI")!;
console.log("passata", rowDays(passata), "opened fridge", openedDays(passata, "fridge"));
const rocket = findRow("rocket", "prepacked_ready_to_eat", "fridge", "RUCOLA 125G")!;
console.log("rocket", rowDays(rocket), rocket[0]);
const apple = findRow("apple", "loose", "counter", "MELE GALA AL KG")!;
console.log("apple counter", rowDays(apple), "fridge", daysIfKept(apple, "fridge"));
eq(findRow("none", "loose", "fridge", "X"), null, "no key");
console.log("unc chicken", uncertainty(chick, "raw_meat"), "rocket", uncertainty(rocket, "leafy"), "apple", uncertainty(apple, "fruit_veg_hardy"), "eggs", uncertainty(eggs, "eggs"));
// every row resolves to positive days
import { SHELF_ROWS } from "../../supabase/functions/_shared/shelf-table.ts";
let bad = 0; for (const r of SHELF_ROWS) { const d = rowDays(r); if (d === null) continue; if (!(d >= 0)) bad++; if (r[10]==="safety" && r[6]==="fridge" && d>10) bad++; }
eq(bad, 0, "all rows sane");
// Round 2 (24 Dec)
const fr = findRow("yogurt", "prepacked_ready_to_eat", "fridge", "YOGURT FRAGOLA 2X125G")!;
console.log("yogurt fragola row", fr[0], "days", rowDays(fr));
const plain = findRow("yogurt", "prepacked_ready_to_eat", "fridge", "YOGURT BIANCO 500G")!;
console.log("yogurt bianco row", plain[0], "days", rowDays(plain));
const skyr = findRow("skyr", "prepacked_ready_to_eat", "fridge", "SKYR NATURALE")!;
eq(rowDays(skyr), 10, "skyr 10 days (Claude correction, safety cap)");
const squid = findRow("squid", "prepacked_whole", "fridge", "CALAMARI VASCHETTA");
console.log("squid packed", squid && rowDays(squid));
const sushi = findRow("sushi", "prepacked_ready_to_eat", "fridge", "SUSHI BOX");
console.log("sushi", sushi && rowDays(sushi));
const lasagne = findRow("lasagne", "prepacked_ready_to_eat", "fridge", "LASAGNE ALLA BOLOGNESE");
console.log("lasagne", lasagne && rowDays(lasagne), "opened", lasagne && openedDays(lasagne));
// Category rules for foods with no row (24 Dec)
import { categoryRule, categoryDays, openedCategoryDays } from "../../supabase/functions/_shared/shelf-match.ts";
const meal = categoryRule("chilled_ready_meals", "prepacked_ready_to_eat", "fridge")!;
eq(categoryDays(meal, null), 4, "unknown ready meal: category 4 days");
eq(categoryDays(meal, 2), 2, "reading says 2 for this exact meal: 2");
console.log("ready meal, reading says 30 ->", categoryDays(meal, 30), "(capped by the category's upper bound)");
const poultry = categoryRule("raw_poultry", "prepacked_whole", "fridge")!;
eq(categoryDays(poultry, 5), 2, "unknown prepacked poultry: never above 2");
eq(categoryRule("none", "loose", "fridge"), null, "no category");
console.log("opened ready meal", openedCategoryDays("chilled_ready_meals", "fridge"), "opened jarred sauce", openedCategoryDays("jarred_sauces", "fridge"));
// Look questions for loose fruit and veg (24 Dec)
import { lookFor, hasLook } from "../../supabase/functions/_shared/shelf-look.ts";
import { lookUncertainty } from "../../supabase/functions/_shared/shelf-match.ts";
const lk = lookFor("spinach", "Spinach")!;
eq(lk.options.length, 3, "spinach look has 3 answers");
console.log(lk.question, "|", lk.options.map((o) => o.label).join(" / "));
console.log(lookFor("banana", "Bananas")!.options.map((o) => o.label).join(" / "));
let missing = 0; for (const r of SHELF_ROWS) if (r[5] === "none" && r[0] <= 290 && r[7] === "whole_unopened" && !hasLook(r[1])) missing++;
eq(missing, 0, "every loose produce row has a look question");
const sp = findRow("spinach", "loose", "fridge", "SPINACI AL KG")!;
console.log("look score spinach", lookUncertainty(sp), "vs prepacked chicken", uncertainty(chick, "raw_meat"));
