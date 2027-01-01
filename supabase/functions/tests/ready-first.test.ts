// Finished dishes first, and the night run (Martin, 30 Dec 2026).
import { assertEquals } from "jsr:@std/assert@1.0.13";
import { atHome, cantWords, fitsWish, readAs, usable, type Wish } from "../_shared/wish.ts";
import { isBlocked } from "../_shared/safety.ts";
import { freePhotos, ideaOk, keepDish, readIdea, roomFor, sameFoods, toWrite } from "../_shared/night.ts";

const none: Wish = { cuisines: [], kinds: [], moods: [], foods: [], without: [], max_minutes: 0, name: "", fit: "all", home: false, cant: [], cant_unclear: false, need: "none" };
const dish = (x: Record<string, unknown> = {}) => ({ id: "a", title: "Chicken and pepper curry", cuisine: "indian", kind: "curry", minutes: 25, moods: ["warm", "spicy"], foods: ["chicken_breast", "bell_pepper", "rice"], extras: ["coconut milk"], allergens: [], steps: [], ...x }) as any;

Deno.test("a typed request becomes filters; what they can't hold goes to the main model", () => {
  assertEquals(usable({ ...none, fit: "no", foods: ["chicken"] }), false);
  assertEquals(usable(none), false);
  assertEquals(usable({ ...none, kinds: ["curry"] }), true);
  assertEquals(usable(null), false);
});
Deno.test("a guest's allergy, in any words, becomes words the ingredient filter takes out", () => {
  const out = (cant: string[], food: string) => isBlocked(food, cantWords(cant));
  assertEquals([out(["nuts"], "walnuts"), out(["dairy"], "parmesan"), out(["shellfish"], "prawns"), out(["pork"], "cooked ham"), out(["alcohol"], "white wine"), out(["vegan"], "eggs"), out(["kiwi"], "kiwi")], Array(7).fill(true));
  assertEquals([out(["nuts"], "rice"), out(["pork"], "chicken breast"), out(["alcohol"], "potatoes"), out([], "walnuts")], Array(4).fill(false));
  assertEquals(usable({ ...none, cant: ["nuts"] }), true);
});
Deno.test("like my grandmother's: their own country, read in code; a vague sentence says how it was taken", () => {
  const w = atHome({ ...none, home: true, fit: "guess" }, "Spain");
  assertEquals([w.cuisines, readAs(w, (c) => c)], [["spanish"], "spanish"]);
  assertEquals(atHome({ ...none, home: true, fit: "guess" }, null).fit, "no");
  assertEquals(readAs({ ...none, cuisines: ["spanish"] }, (c) => c), "");
  assertEquals(usable({ ...none, need: "gentle" }), true);
});
Deno.test("filters: foods, foods refused, time, kind, mood, name", () => {
  assertEquals(fitsWish(dish(), { ...none, foods: ["chicken", "peppers"] }), true);
  assertEquals(fitsWish(dish(), { ...none, foods: ["salmon"] }), false);
  assertEquals(fitsWish(dish(), { ...none, without: ["rice"] }), false);
  assertEquals(fitsWish(dish(), { ...none, without: ["coconut"] }), false);
  assertEquals(fitsWish(dish(), { ...none, max_minutes: 20 }), false);
  assertEquals(fitsWish(dish(), { ...none, kinds: ["soup"] }), false);
  assertEquals(fitsWish(dish(), { ...none, moods: ["spicy"] }), true);
  assertEquals(fitsWish(dish(), { ...none, moods: ["quick"] }), false);
  assertEquals(fitsWish(dish({ title: "Spaghetti alla carbonara" }), { ...none, name: "carbonara" }), true);
  assertEquals(fitsWish(dish(), { ...none, name: "carbonara" }), false);
});
Deno.test("how many dishes Claude writes: all that are missing, unless the foods don't allow that many (31 Dec)", () => {
  assertEquals(toWrite({ quick: 3, light: 3, anything: 7 }, 3), { quick: 3, light: 3, anything: 7 });
  assertEquals(toWrite({ quick: 0, light: 1, anything: 2 }, 12), { quick: 0, light: 1, anything: 2 });
  assertEquals(toWrite({ quick: 3, light: 3, anything: 6 }, 2, 1), { quick: 3, light: 3, anything: 2 }); // pasta and tuna: 9 at most, 1 there already
  assertEquals(toWrite({ quick: 3, light: 3, anything: 6 }, 1, 1), { quick: 1, light: 1, anything: 0 });
  assertEquals(toWrite({ quick: 3, light: 3, anything: 6 }, 0), { quick: 0, light: 0, anything: 0 });
});
Deno.test("at most 3 dishes from exactly the same foods, each of a different kind", () => {
  const tuna = (kind: string, ...more: string[]) => ({ kind, foods: ["dry_pasta", "tuna_tin", ...more] });
  assertEquals(roomFor(tuna("salad"), [tuna("pasta")]), true);
  assertEquals(roomFor(tuna("pasta", "garlic", "lemon"), [tuna("pasta")]), false); // flavourings don't make it another dish
  assertEquals(roomFor(tuna("gratin"), [tuna("pasta"), tuna("salad"), tuna("soup")]), false);
  assertEquals(roomFor(tuna("pasta", "olives"), [tuna("pasta"), tuna("salad"), tuna("soup")]), true); // another combination
});
Deno.test("the same dish is not written twice", () => {
  assertEquals(sameFoods({ kind: "omelette", foods: ["eggs", "leek"] }, { kind: "omelette", foods: ["leek", "eggs", "onion"] }), true);
  assertEquals(sameFoods({ kind: "wrap", foods: ["tuna_tin", "cucumber", "flatbread"] }, { kind: "wrap", foods: ["chicken_breast", "cucumber", "flatbread"] }), false);
  assertEquals(sameFoods({ kind: "soup", foods: ["leek"] }, { kind: "stew", foods: ["leek"] }), false);
});
Deno.test("free photos: only with foods they have, never one a dish already uses", () => {
  const l = freePhotos(new Set(["potato", "sausage", "eggs"]), new Set(), new Set(["sausage"]));
  assertEquals(l.length > 0 && l.every((p) => p.see.every((f) => ["potato", "sausage", "eggs"].includes(f))), true);
  assertEquals(freePhotos(new Set(["potato", "sausage", "eggs"]), new Set(l.map((p) => p.key)), new Set()).some((p) => l.some((x) => x.key === p.key)), false);
});
Deno.test("an idea is only written for foods at home, and never with a food they avoid", () => {
  const x = readIdea("leek-tofu-pan | Tofu with leeks | quick | stir_fry | chinese | 15 | tofu leek garlic | ginger |")!;
  assertEquals([x.veg, x.protein, x.carb, x.extras], [1, "plant", "none", ["ginger"]]);
  const k = { tools: ["hob"], servings: 1, isOut: (t: string) => /peanut/.test(t) };
  assertEquals(ideaOk(x, new Set(["tofu", "leek"]), k), true);
  assertEquals(ideaOk(x, new Set(["tofu"]), k), false);
  assertEquals(ideaOk({ ...x, extras: ["peanuts"] }, new Set(["tofu", "leek"]), k), false);
  assertEquals(readIdea("no foods"), null);
});
Deno.test("a dish the AI made is kept without the person: no reason, no ids, no request", () => {
  const names = new Map([["i1", { name: "Salmon fillet", food_group: "raw_meat" }], ["i2", { name: "Leek", food_group: "fruit_veg_hardy" }]]);
  const o = { title: "Salmon with leeks", kind: "fish_plate", cuisine: "french", minutes: 20, item_ids: ["i1", "i2"], reason: "Because you said you feel tired", note: "x", asked: true, recipe: { ingredients: [{ name: "Salmon", amount: "300 g" }], steps: ["Cook."], doneness: "Flakes." }, recipe_servings: 2 };
  const d = keepDish(o, names, { servings: 2, tapped_option: 1, outcome: "cooked" }, 0, new Map());
  assertEquals(Object.keys(d!).sort(), ["cooked", "cuisine", "foods", "keys", "kind", "minutes", "people", "recipe", "title"]);
  assertEquals([d!.cooked, d!.people, d!.keys], [true, 2, ["salmon", "leek"]]);
  assertEquals(keepDish({ ...o, base: "b" }, names, { servings: 2, tapped_option: null, outcome: null }, 0, new Map([["b", "Salmon with leeks"]])), null);
});
