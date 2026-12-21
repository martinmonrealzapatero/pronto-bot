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
let bad = 0; for (const r of SHELF_ROWS) { const d = rowDays(r); if (!(d >= 1)) bad++; if (r[10]==="safety" && r[6]==="fridge" && d>10) bad++; }
eq(bad, 0, "all rows sane");
