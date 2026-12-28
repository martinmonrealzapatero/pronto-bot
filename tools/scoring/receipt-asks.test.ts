// Run: node --experimental-strip-types tools/scoring/receipt-asks.test.ts
import { fillers, randomFood, receiptAsks } from "../../supabase/functions/_shared/receipt-asks.ts";
let failed = 0; const ok = (c: boolean, w: string) => { console.log(`${c ? "PASS" : "FAIL"}  ${w}`); if (!c) failed++; };
const it = (n: number, belief = "unsure", o = {}) => ({ id: `i${n}`, name: `food ${n}`, storage: "fridge", days_left: 3, belief, ask_ok: true, group: "x", icon: null, use_by: null, ...o });
const D = (...n: number[]) => n.map((x) => ({ id: `i${x}` })); const none = new Set<string>();
const n = (r: any) => `${r.have.length}+${r.date.length}`;
ok(n(receiptAsks([], D(1, 2, 3, 4, 5), none)) === "0+3", "only dates: 3 at most");
ok(n(receiptAsks([1, 2, 3, 4, 5, 6, 7].map((x) => it(x)), [], none)) === "3+0", "only fridge: 3 at most");
ok(n(receiptAsks([1, 2, 3, 4, 5].map((x) => it(x)), D(6, 7, 8, 9), none)) === "2+1", "both: two about the fridge, one date");
ok(n(receiptAsks([it(1)], D(1), none)) === "1+0", "one food, one question");
ok(n(receiptAsks([], [], none)) === "0+0", "empty kitchen: nothing");
ok(n(receiptAsks([it(1, "sure"), it(2, "unsure", { ask_ok: false }), it(3, "unsure", { storage: "freezer" })], [], none)) === "0+0", "sure, frozen or checked foods aren't asked about");
ok(n(receiptAsks([it(1), it(2)], [], new Set(["i1"]))) === "1+0", "not the same food twice in a day");
ok(receiptAsks([it(1, "probably"), it(2, "probably_gone")], [], none).have[0].id === "i2", "the most doubtful first");
const kitchen = [it(1, "sure"), it(2, "sure"), it(3), it(4, "sure", { storage: "freezer" }), it(5, "sure", { group: "pantry" }), it(6, "sure", { ask_ok: false })];
ok([0, 0.4, 0.99].map((r) => randomFood(kitchen, none, r)?.id).join() === "i1,i2,i3", "the random food: any fresh one, also when Pronto is sure");
ok(randomFood([], none) === null, "nothing to pick from");
const w = receiptAsks(kitchen, D(1, 7), none, kitchen[0]);
ok(w.have.map((i) => i.id).join() === "i1,i3" && w.date.map((d) => d.id).join() === "i7", "the random food takes a place, never an extra question");
ok(receiptAsks(kitchen, [], none, kitchen[2]).have.length === 1, "never the same food twice");
// The dish wait (Martin, 28 Dec): never empty while there is food not asked about lately.
const sure = [it(1, "sure", { days_left: 6 }), it(2, "sure", { days_left: 1, ask_ok: false }), it(3, "sure", { group: "pantry", storage: "pantry", days_left: null }), it(4, "sure", { storage: "freezer" }), it(5, "sure", { days_left: 2 })];
ok(n(receiptAsks(sure, [], none)) === "0+0" && fillers(sure, none, 3).map((i) => i.id).join() === "i2,i5,i1", "nothing in doubt: fresh food, soonest first");
ok(fillers(sure, new Set(["i2", "i5", "i1"]), 3).map((i) => i.id).join() === "i3", "asked lately stays out; then the cupboard, never the freezer");
if (failed) process.exit(1);
