// "Surprise me" (Martin, 1 Jan 2027): code only, different and honest.
import { assertEquals } from "jsr:@std/assert@1.0.13";
import { surprises, type SurpriseDish } from "../_shared/surprise.ts";
import { CUISINES, LABELS } from "../_shared/cuisines.ts";
const d = (title: string, cuisine: string, kind: string, foods: string[] = [], urgent = false): SurpriseDish => ({ base: title, title, cuisine, kind, urgent, foods: foods.map((k) => ({ key: k, name: k })) });
const none = () => 0;
Deno.test("three cuisines and kinds they don't cook, never a dish they cooked", () => {
  const got = surprises([d("Pesto pasta", "italian", "pasta"), d("Carbonara", "italian", "pasta"), d("Pkhali", "georgian", "salad"), d("Lobio", "georgian", "stew"), d("Miso soup", "japanese", "soup"), d("Jollof", "west_african", "rice")],
    { cooked: [{ title: "Jollof", cuisine: "west_african" }, { title: "Tuna pasta" }], shown: [] }, none);
  assertEquals(got.map((x) => x.dish.title), ["Pkhali", "Miso soup", "Pesto pasta"]);
  assertEquals(got[0].why, "Your first Georgian dish with Pronto.");
  assertEquals(got[2].why, "You haven't cooked this one yet.");
});
Deno.test("says 'first' only when every cooked dish's cuisine is known", () => {
  const why = (cooked: any[]) => surprises([d("Tagine", "north_african", "stew")], { cooked, shown: [] }, none)[0].why;
  assertEquals([why([{ title: "Nan's special" }]), why([])], ["Something North African for a change.", "Something North African for a change."]);
});
Deno.test("fruit in a savoury dish counts as daring, and nothing else does", () => {
  const why = (kind: string, foods: string[]) => surprises([d("X", "italian", kind, foods)], { cooked: [], shown: [] }, none)[0].why;
  assertEquals(why("salad", ["orange", "fennel"]), "Sweet meets savoury: fennel with orange.");
  for (const [k, f] of [["porridge", ["banana", "carrot"]], ["bowl", ["banana", "yogurt"]], ["omelette", ["courgette", "feta"]], ["salad", ["orange", "onion"]]] as [string, string[]][]) assertEquals(why(k, f), "Something Italian for a change.");
});
Deno.test("rarer cuisines first, and not the same words twice", () => {
  const got = surprises([d("A", "italian", "pasta"), d("B", "georgian", "salad"), d("C", "greek", "soup")], { cooked: [], shown: [] }, (c) => ({ italian: 299, georgian: 8, greek: 28 })[c] ?? 0);
  assertEquals(got.map((x) => x.why), ["Something Georgian for a change.", "A taste of Greek cooking.", "Something Italian for a change."]);
});
Deno.test("one list of cuisines: the app's and the cookbook's are the same", async () => {
  const py = await Deno.readTextFile(new URL("../../recipes/check.py", import.meta.url)), list = py.match(/^CUISINES = \{([^}]*)\}/m)![1].match(/[a-z_]+/g)!;
  assertEquals([...CUISINES].sort(), [...list].sort());
});
Deno.test("a meal in no cuisine in particular is known, so 'first' can still be said", () => {
  assertEquals(LABELS.includes("everyday"), true);
  assertEquals(surprises([d("Tagine", "north_african", "stew")], { cooked: [{ title: "Chicken and potatoes", cuisine: "everyday" }], shown: [] }, none)[0].why, "Your first North African dish with Pronto.");
});
Deno.test("filling: a protein with a carb, or a dish that says so", async () => {
  const { isLean } = await import("../_shared/meals.ts");
  const r = (moods: string[], protein: string, carb: string) => isLean({ moods, protein, carb }, "filling");
  assertEquals([r([], "poultry", "potato"), r(["comfort"], "none", "none"), r(["light"], "poultry", "none"), r([], "none", "refined")], [true, true, false, false]);
  assertEquals(isLean({ moods: [], protein: "poultry", carb: "potato" }, "light"), false);
});
Deno.test("a real surprise: a cuisine never cooked or fruit in a savoury dish, and it goes first", () => {
  const book = (c: string) => c === "italian" ? 299 : 20;
  const got = surprises([d("Ragu", "italian", "pasta"), d("Omelette", "greek", "omelette"), d("Borek", "turkish", "pie")], { cooked: [{ title: "Gyros", cuisine: "greek" }], shown: [] }, book);
  assertEquals([got[0].dish.title, got.map((x) => x.real)], ["Borek", [true, false, false]]);
  assertEquals(surprises([d("Salad", "italian", "salad", ["orange", "fennel"])], { cooked: [], shown: [] }, book)[0].real, true);
});
