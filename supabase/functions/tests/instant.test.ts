// Instant kitchen changes in the app (tavola-app/src/lib/instant.ts, 30 Dec).
import { assertEquals } from "jsr:@std/assert@1.0.13";
import { doneText, failText, onePack, Op, shown, wasDone } from "../../../tavola-app/src/lib/instant.ts";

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
