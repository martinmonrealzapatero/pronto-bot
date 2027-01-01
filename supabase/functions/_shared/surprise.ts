// "Surprise me" under Tweak (Martin, 1 Jan 2027): three ready cookbook dishes unlike what someone cooks, picked in
// code with no AI. Different cuisines and kinds of dish, never a dish they cooked, and cuisines the cookbook has
// little of and fruit in a savoury dish come first. Each says why it is there, and only what is known to be true.
// Pure: tests in tests/surprise.test.ts.
import { BASICS } from "./base-recipes.ts";

export type SurpriseDish = { base: string; title: string; cuisine: string; kind: string; foods: { key: string; name: string }[]; urgent: boolean };
export type Habits = { cooked: { title: string; cuisine?: string; kind?: string }[]; shown: { cuisine?: string; kind?: string }[] };

// A dish the AI made up long ago, or typed by hand, has no cuisine on file: these names give it away.
const GUESS: [RegExp, string][] = [[/\b(pasta|spaghetti|penne|fusilli|rigatoni|tagliatelle|gnocchi|risotto|piadina|lasagn|pesto|tortellini|ravioli|frittata|bruschetta|parmigiana)/i, "italian"],
  [/\b(curry|dal|masala|tikka)\b/i, "indian"], [/\b(stir[- ]fry|fried rice|chow)\b/i, "chinese"], [/\b(taco|quesadilla|burrito|fajita)/i, "mexican"], [/\b(tortilla|paella)\b/i, "spanish"]];
export const cuisineOf = (title: string, known?: string) => known || GUESS.find(([re]) => re.test(title))?.[1];

// Fruit in a savoury dish: the one kind of daring pairing code can be sure of. (How rarely two foods meet in the
// cookbook said "unusual" about courgette and feta.) Lemon, tomato and avocado don't count: nobody is surprised.
const FRUIT = new Set(["apple", "pear", "orange", "banana", "berries", "strawberries", "grapes", "fig", "melon", "peach", "mango", "pineapple", "pomegranate", "kiwi", "persimmon", "plum", "apricot"]);
const SWEET = new Set(["porridge", "pancakes", "dessert"]);
const MILD = new Set(["eggs", "milk", "yogurt", "greek_yogurt", "oats", "sliced_bread", "bread", "rice", "pasta", "couscous", "flatbread", "nuts", "pastry", "ricotta", "cream"]);
export function daring(d: SurpriseDish): [string, string] | null {
  if (SWEET.has(d.kind)) return null;
  const fruit = d.foods.find((f) => FRUIT.has(f.key)), other = d.foods.find((f) => !FRUIT.has(f.key) && !MILD.has(f.key) && !BASICS.has(f.key));
  return fruit && other ? [other.name.toLowerCase(), fruit.name.toLowerCase()] : null;
}

export const proper = (c: string) => c.split("_").map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");

export function surprises(dishes: SurpriseDish[], h: Habits, inBook: (cuisine: string) => number, n = 3): { dish: SurpriseDish; why: string; real: boolean }[] {
  const done = new Set(h.cooked.map((c) => c.title.toLowerCase()));
  const cuisines = h.cooked.map((c) => cuisineOf(c.title, c.cuisine)), allKnown = cuisines.every(Boolean);
  const times = (l: (string | undefined)[], x: string) => l.filter((y) => y === x).length;
  const scored = dishes.filter((d) => !done.has(d.title.toLowerCase())).map((d) => {
    const pair = daring(d), rare = inBook(d.cuisine);
    const cooked = times(cuisines, d.cuisine), shown = times(h.shown.map((s) => s.cuisine), d.cuisine);
    const score = (cooked ? -3 * Math.min(3, cooked) : 4) + (shown ? -Math.min(2, shown / 3) : 2)
      + (h.cooked.some((c) => c.kind === d.kind) ? 0 : 1) + (h.shown.some((s) => s.kind === d.kind) ? 0 : 1)
      + (pair ? 3 : 0) + (rare <= 10 ? 2 : rare <= 30 ? 1 : rare >= 100 ? -1 : 0) + (d.urgent ? 1 : 0);
    const why = pair ? `Sweet meets savoury: ${pair.join(" with ")}.` : cooked ? "You haven't cooked this one yet."
      : allKnown && h.cooked.length ? `Your first ${proper(d.cuisine)} dish with Pronto.` : `Something ${proper(d.cuisine)} for a change.`;
    // A real surprise: fruit in a savoury dish, or a cuisine they have never cooked that isn't a third of the cookbook.
    const real = !!pair || !cooked && rare < 100;
    return { dish: d, why, score, real };
  }).sort((a, b) => Number(b.real) - Number(a.real) || b.score - a.score);
  // Three cuisines and three kinds of dish; then three cuisines; then whatever is left, most surprising first.
  const out: typeof scored = [];
  const rules = [(x: SurpriseDish) => out.every((o) => o.dish.cuisine !== x.cuisine && o.dish.kind !== x.kind), (x: SurpriseDish) => out.every((o) => o.dish.cuisine !== x.cuisine),
    (x: SurpriseDish) => out.every((o) => o.dish.kind !== x.kind), () => true];
  for (const fits of rules) for (const s of scored) if (out.length < n && !out.includes(s) && fits(s.dish)) out.push(s);
  // Not the same words twice.
  let said = 0;
  return out.map(({ dish, why, real }) => ({ dish, real, why: why.startsWith("Something ") && said++ % 2 ? `A taste of ${proper(dish.cuisine)} cooking.` : why }));
}
