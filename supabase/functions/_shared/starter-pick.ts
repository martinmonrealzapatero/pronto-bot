// Which cookbook dish a lunch or dinner notification may name, and what to say when there is
// none (Martin, 26 Dec 2026: with little food left it only sent general lines). In order: a dish
// they have everything for, one where a food of theirs stands in, one that is a single food away.
// Pure and without AI. Tests: tools/scoring/meal-push.test.ts.
import { foodKeys, foodLabel, type BasePick } from "./base-recipes.ts";
import { FOOD_KEYS } from "./food-keys.ts";

const TERMS = new Map(FOOD_KEYS.map((f) => [f.key, f.terms]));
const SAID: Record<string, string> = { hard_cheese: "cheese", chopped_tomatoes: "tinned tomatoes", pastry: "puff pastry", filled_pasta: "tortellini", carrot: "carrots", courgette: "courgettes",
  potato: "potatoes", onion: "onions", tomato: "tomatoes", bell_pepper: "peppers", aubergine: "an aubergine", cauliflower: "a cauliflower", cucumber: "a cucumber", lemon: "a lemon", avocado: "an avocado", leek: "leeks",
  sausage: "sausages", burger: "a beef burger", flatbread: "a piadina" };
// A food as it reads in a sentence: "Beef steak or slices" → "beef steak".
export function plainFood(key: string): string {
  if (SAID[key]) return SAID[key];
  const t = foodLabel(key).split(/ \/ | or /)[0].trim();
  return /^(Brussels|Greek)/.test(t) ? t : t.charAt(0).toLowerCase() + t.slice(1);
}
// The dish's name promises that food ("Prawn curry"), so another can't stand in for it there.
const named = (title: string, key: string) => {
  const t = title.toLowerCase();
  return [...(TERMS.get(key) ?? []), ...key.split("_")].some((w) => w.length > 2 && t.includes(w.toLowerCase().replace(/s$/, "")));
};
// Things that go on a dish: having only these doesn't make it theirs.
const TOPPINGS = new Set(["parmesan", "pecorino", "olives", "jam", "honey", "sugar", "flour", "stock", "butter", "lemon", "garlic", "onion", "basil", "parsley", "mustard", "mayonnaise", "vinegar", "soy_sauce", "tomato_paste", "white_wine", "breadcrumbs"]);

// Swaps worth naming on a lock screen: the dish is still that dish. The wider groups in
// base-recipes.ts are for the AI, which renames the dish (a caprese with gorgonzola isn't one).
const CLOSE = [["parmesan", "pecorino"], ["passata", "chopped_tomatoes"], ["pancetta", "speck"], ["chicken_breast", "turkey"], ["tomato", "cherry_tomato"], ["bread", "sliced_bread"],
  ["spinach", "chard"], ["cream", "mascarpone"], ["beans", "chickpeas"], ["rocket", "salad_leaves"], ["yogurt", "greek_yogurt"], ["fresh_pasta", "dry_pasta"]];

export type Tier = "exact" | "swap" | "need";
export function tierOf(p: BasePick): Tier | null {
  if (!p.missing.length && !p.standIns.length) return "exact";
  if (!p.missing.length) return p.standIns.length === 1 && CLOSE.some((c) => c.includes(p.standIns[0].key) && c.includes(p.standIns[0].by)) && !named(p.recipe.title, p.standIns[0].key) ? "swap" : null;
  return p.missing.length === 1 && !p.standIns.length && p.have.some((h) => !TOPPINGS.has(h.key)) ? "need" : null;
}

// The closest dishes. offered: dishes a notification named in the last 10 days. A food to buy is
// only named when mayBuy (not again within 3 days: Tavola is about what's at home, not a shopping
// nag). With nothing new, a dish they can make now comes back; a shopping one never does.
export function closest(picks: BasePick[], offered: Set<string>, mayBuy: boolean): BasePick[] {
  const [exact, swap, need] = (["exact", "swap", "need"] as Tier[]).map((t) => picks.filter((p) => tierOf(p) === t));
  const fresh = (l: BasePick[]) => l.filter((p) => !offered.has(p.recipe.id));
  return [fresh(exact), fresh(swap), mayBuy ? fresh(need) : [], exact, swap].find((l) => l.length) ?? [];
}

// One or two foods of theirs that make sense in the same pan, for when no dish fits.
const BASE = ["dry_pasta", "gnocchi", "fresh_pasta", "rice", "couscous", "potato", "bread", "sliced_bread", "flatbread"];
const WITH = new Set(["tuna_tin", "eggs", "chicken_breast", "chicken_thighs", "minced_beef", "sausage", "turkey", "salmon", "prawns", "ham", "prosciutto", "speck", "pancetta", "tofu", "chickpeas", "beans", "lentils",
  "passata", "chopped_tomatoes", "tomato", "cherry_tomato", "pesto", "courgette", "bell_pepper", "aubergine", "mushroom", "spinach", "broccoli", "rocket", "peas", "mozzarella", "ricotta", "gorgonzola", "feta", "parmesan"]);
export function pairOf<T extends { name: string; food_group: string }>(foods: T[], turn: number): T[] {
  const keyed = foods.map((f) => ({ f, keys: foodKeys(f.name, f.food_group) }));
  const filled = keyed.filter((k) => k.keys.includes("filled_pasta"));
  if (filled.length) return [filled[0].f]; // a meal of its own
  const bases = keyed.filter((k) => k.keys.some((x) => BASE.includes(x)));
  const others = keyed.filter((k) => !bases.includes(k) && k.keys.some((x) => WITH.has(x)));
  const at = <X>(xs: X[]) => xs[turn % xs.length];
  if (bases.length && others.length) return [at(bases).f, at(others).f];
  const one = bases.length ? at(bases) : others.find((o) => !o.keys.includes("parmesan"));
  return one ? [one.f] : [];
}
