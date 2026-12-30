// Instant kitchen changes in the app (tavola-app/src/lib/instant.ts, 30 Dec).
import { assertEquals } from "jsr:@std/assert@1.0.13";
import { doneText, failText, onePack, Op, Patch, shown, stillThere, wasDone, withCount, withDate } from "../../../tavola-app/src/lib/instant.ts";

const milk = { id: "a", name: "Milk", packs: 1 }, eggs = { id: "b", name: "Eggs", packs: 3 }, rice = { id: "c", name: "Rice", packs: 1 };
const list = [milk, eggs, rice];
const op = (o: Partial<Op> = {}): Op => ({ key: 1, food: milk, at: 0, what: "finished", pack: false, sent: false, undone: false, held: false, ...o });
const ids = (xs: { id: string }[]) => xs.map((x) => x.id).join("");

Deno.test("a finished food is gone before the server answers", () => assertEquals(ids(shown(list, [op()])), "bc"));
Deno.test("while its row slides away it is still in the list", () => assertEquals(ids(shown(list, [op({ held: true })])), "abc"));
Deno.test("undone before the server did it: it simply stays", () => assertEquals(ids(shown(list, [op({ undone: true })])), "abc"));
Deno.test("undone after the server did it: back in its own place", () => {
  assertEquals(ids(shown([eggs, rice], [op({ sent: true, undone: true })])), "abc");
  assertEquals(ids(shown([milk, eggs], [op({ food: rice, at: 2, sent: true, undone: true })])), "abc");
});
Deno.test("already back on the server's list: not shown twice", () => assertEquals(ids(shown(list, [op({ sent: true, undone: true })])), "abc"));
Deno.test("one pack of several: one fewer, the food stays", () => {
  assertEquals(onePack(eggs, "finished"), true);
  assertEquals(onePack(eggs, "binned"), false);
  const p = op({ food: eggs, pack: true });
  assertEquals(shown(list, [p])[1].packs, 2);
  assertEquals(shown(list, [p, op({ key: 2, food: eggs, pack: true })])[1].packs, 1);
  assertEquals(shown([milk, { ...eggs, packs: 2 }, rice], [{ ...p, sent: true, undone: true }])[1].packs, 3);
});
Deno.test("several foods in a row, one already saved", () => assertEquals(ids(shown([eggs, rice], [op({ sent: true }), op({ key: 2, food: rice })])), "b"));
Deno.test("nothing on its way: the very same list, so the screen isn't redrawn", () => assertEquals(shown(list, []) === list, true));
Deno.test("a lost answer: a fresh list says whether it was done", () => {
  assertEquals(wasDone(op(), 1, [eggs, rice]), true);
  assertEquals(wasDone(op(), 1, list), false);
  assertEquals(wasDone(op({ food: eggs, pack: true }), 3, [{ ...eggs, packs: 2 }]), true);
  assertEquals(wasDone(op({ food: eggs, pack: true }), 3, list), false);
});
Deno.test("words", () => {
  assertEquals(doneText(op()), "Got it: milk finished.");
  assertEquals(doneText(op({ food: eggs, pack: true })), "Got it, one pack of eggs finished. 2 left.");
  assertEquals(failText([{ op: op(), offline: true }]), "No connection, so the milk is still in your kitchen.");
  assertEquals(failText([{ op: op(), offline: false }, { op: op({ food: rice }), offline: false }]), "That didn't save, so the milk and rice are still in your kitchen.");
  assertEquals(failText([{ op: op({ undone: true }), offline: false }]), "That didn't save, so the milk couldn't be brought back.");
  assertEquals(failText([]), "");
});

// The other changes (30 Dec, second part).
const full = (o = {}) => ({ id: "a", name: "Milk", packs: 1, group: "dairy", storage: "fridge", status: "full", use_by: "2027-01-01", days_left: 2, from_label: false, near_date: true, faded: false, belief: "unsure", ask_ok: true, units: null as number | null, ...o });
const patch = (change: Patch["change"], o: Partial<Patch> = {}): Patch => ({ key: 9, ids: ["b"], change, rev: 0, sent: false, undone: false, held: false, ...o });
Deno.test("a count, then one pack finished, then a count: in the order tapped", () => {
  const to = (n: number) => patch((f) => ({ ...f, packs: n }));
  const one = op({ food: eggs, pack: true });
  assertEquals(shown(list, [to(5), one])[1].packs, 4);
  assertEquals(shown(list, [one, to(5)])[1].packs, 5);
});
Deno.test("foods answered as gone leave the list at once", () => assertEquals(ids(shown(list, [patch(null, { ids: ["a", "c"] })])), "b"));
Deno.test("a new date: from the pack, no longer near date or folded away", () => {
  const f = withDate(full({ faded: true, days_left: -9 }), "2027-01-05", 6);
  assertEquals([f.use_by, f.days_left, f.from_label, f.near_date, f.faded], ["2027-01-05", 6, true, false, false]);
  assertEquals(withDate(full({ group: "pantry", days_left: null }), "2027-03-01", 60).days_left, null); // cupboard food has no countdown
  assertEquals(withDate(full({ faded: true }), "2026-12-01", -29).faded, true);
});
Deno.test("how many are left: eggs one by one, the rest in packs", () => {
  assertEquals([withCount(full({ units: 6 }), 5).units, withCount(full({ units: 6 }), 5).status], [5, "partly"]);
  assertEquals([withCount(full({ packs: 3 }), 2).packs, withCount(full({ packs: 3 }), 2).status], [2, "full"]);
});
Deno.test("still have it: Pronto is sure, and doesn't ask again", () => { const f = stillThere(full({ faded: true })); assertEquals([f.belief, f.ask_ok, f.faded], ["sure", false, false]); });
Deno.test("words for a change that wasn't saved", () => {
  assertEquals(failText([{ name: "Milk", offline: true }]), "No connection, so the change to the milk wasn't saved.");
  assertEquals(failText([{ name: "Milk", offline: false }, { op: op({ food: rice }), offline: false }]), "That didn't save, so the rice is still in your kitchen. That didn't save, so the change to the milk wasn't saved.");
});
