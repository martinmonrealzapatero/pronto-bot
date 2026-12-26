// Run: node --experimental-strip-types tools/scoring/receipt-asks.test.ts
import { receiptAsks } from "../../supabase/functions/_shared/receipt-asks.ts";
let failed = 0; const ok = (c: boolean, w: string) => { console.log(`${c ? "PASS" : "FAIL"}  ${w}`); if (!c) failed++; };
const it = (n: number, belief = "unsure", o = {}) => ({ id: `i${n}`, name: `food ${n}`, storage: "fridge", days_left: 3, belief, ask_ok: true, group: "x", icon: null, use_by: null, ...o });
const D = (...n: number[]) => n.map((x) => ({ id: `i${x}` })); const none = new Set<string>();
const n = (r: any) => `${r.have.length}+${r.date.length}`;
ok(n(receiptAsks([], D(1, 2, 3, 4, 5), none)) === "0+2", "only dates: 2 at most");
ok(n(receiptAsks([1, 2, 3, 4, 5, 6, 7].map((x) => it(x)), [], none)) === "2+0", "only fridge: 2 at most");
ok(n(receiptAsks([1, 2, 3, 4, 5].map((x) => it(x)), D(6, 7, 8, 9), none)) === "1+1", "both: one of each");
ok(n(receiptAsks([it(1)], D(1), none)) === "1+0", "one food, one question");
ok(n(receiptAsks([], [], none)) === "0+0", "empty kitchen: nothing");
ok(n(receiptAsks([it(1, "sure"), it(2, "unsure", { ask_ok: false }), it(3, "unsure", { storage: "freezer" })], [], none)) === "0+0", "sure, frozen or checked foods aren't asked about");
ok(n(receiptAsks([it(1), it(2)], [], new Set(["i1"]))) === "1+0", "not the same food twice in a day");
ok(receiptAsks([it(1, "probably"), it(2, "probably_gone")], [], none).have[0].id === "i2", "the most doubtful first");
if (failed) process.exit(1);
