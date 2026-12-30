// A cookbook dish opens with its own full steps, already written and checked (Martin, 30 Dec 2026):
// supabase/recipes/full holds amounts for one person and one version per set of kitchen tools.
// Used only when the dish really is that recipe, made from the person's own foods. Anything else
// (a swap, an extra food, a food it can't do without) gives null, and the AI writes the steps as
// before. meals.ts runs every safety check on the result, as on a written one.
// Pure: tests in tools/recipes/ready.test.ts.
import { type BaseRecipe, foodKeys, foodLabel } from "./base-recipes.ts";
import { AF_MAX } from "./equipment.ts";

type Part = { place: string; heat: string; text: string };
export type FullRecipe = {
  ingredients: { key: string; name: string; qty: number | null; unit: string; optional?: boolean }[]; // for one person
  versions: { tools: string[]; cards: { title: string; uses: string[]; parts: Part[] }[] }[];
  doneness: string;
};
export type Ready = { ingredients: { name: string; amount: string }[]; steps: string[]; doneness: string; cards: { title: string; uses: string[]; parts: Part[] }[] };

// Flavour the dish still works without. Flour, stock, butter and the like hold a dish together.
const SPARE = new Set(["garlic", "onion", "lemon", "basil", "parsley", "honey", "mustard", "sugar", "vinegar"]);
const DRY_SPICES = /^(cumin|oregano|paprika|smoked paprika|sweet paprika|cinnamon|turmeric|curry powder|thyme|garam masala)$/i;
// Sold ready to eat as well as raw or dry: the steps are for the usual form, so the other one is left to the AI.
const OTHER_FORM: [RegExp, RegExp][] = [
  [/^(rice|couscous|dry_pasta|potato|oats)$/, /pre-?cooked|precott|ready|microwave|pouch|\btin|\bcan\b|canned|scatola/i],
  [/^lentils$/, /pre-?cooked|precott|ready|microwave|pouch|\btin|\bcan\b|canned|scatola|lessat/i],
  [/^(beans|chickpeas)$/, /\bdried\b|\bdry\b|secch/i],
  [/^(chicken_breast|chicken_thighs|turkey|beef_steak|pork_loin|salmon|white_fish)$/, /bread(ed|crumb)|impanat|cooked|smoked|affumicat|nugget|fingers|bastoncini|milanes/i],
];

const nice = (n: number) => String(Math.round(n * 100) / 100);
export function amountFor(qty: number | null, unit: string, people: number): string {
  if (qty === null || qty === undefined) return "a little";
  const n = qty * people;
  if (unit === "g" || unit === "ml") return `${n >= 20 ? Math.round(n / 5) * 5 : Math.max(1, Math.round(n))} ${unit}`;
  // Spoons and pieces in halves and quarters, never "0.37".
  const q = Math.max(0.25, Math.round(n * 4) / 4), whole = Math.floor(q), rest = q - whole;
  const shown = `${whole || ""}${rest === 0.25 ? "¼" : rest === 0.5 ? "½" : rest === 0.75 ? "¾" : ""}` || nice(q);
  const many = q > 1 ? { clove: "cloves", slice: "slices", stick: "sticks", pinch: "pinches", cube: "cubes", sheet: "sheets", sprig: "sprigs", handful: "handfuls", "cm piece": "cm piece" }[unit] ?? unit : unit;
  return `${shown}${many ? ` ${many}` : ""}`;
}
// Oil in the pan: one spoon does for two, more people need more.
const moreOil = (t: string, people: number) => people < 3 ? t
  : t.replace(/\b(\d+(?:\.\d+)?) (tsp|tbsp) ((?:very )?(?:hot |olive )?oil)\b/g, (_m, n, u, o) => `${nice(Number(n) * Math.ceil(people / 2))} ${u} ${o}`);

export function readyRecipe(base: BaseRecipe, full: FullRecipe | null | undefined, o: {
  title: string; items: { name: string; food_group: string; short?: string }[]; buy: string[]; tools: string[] | null; people: number;
  basics: string[]; // the basics they ticked at setup ("garlic", "onions", "spices"): at home without being on the list
}): Ready | null {
  if (!full?.versions?.length || !full.ingredients?.length) return null;
  const tinned = /tinned or cooked lentils/i.test(JSON.stringify(full.versions[0].cards));
  const has = new Map<string, string>(); // recipe key → the name of their food
  for (const i of [...o.items, ...o.buy.map((name) => ({ name, food_group: "", short: name }))]) {
    const key = foodKeys(i.name, i.food_group).find((k) => base.foods.includes(k) && !has.has(k));
    // A food of the dish that isn't in the recipe: it is another dish.
    if (!key) return null;
    // Some dishes are made for tinned or cooked lentils and say so.
    if (!(key === "lentils" && tinned) && OTHER_FORM.some(([k, form]) => k.test(key) && form.test(i.name))) return null;
    has.set(key, i.short ?? i.name);
  }
  const title = o.title.toLowerCase();
  const ticked = (k: string) => o.basics.includes(k) || o.basics.includes(`${k}s`) || (k === "dry_pasta" && o.basics.includes("pasta"));
  const spice = (k: string) => (DRY_SPICES.test(k) && o.basics.includes("spices")) || (/^chilli( flakes)?$/i.test(k) && o.basics.includes("chilli_flakes"));
  const names = new Map<string, string>(), notes = new Map<string, string>(), taken = new Set<string>();
  let without = 0;
  for (const i of full.ingredients) {
    const food = base.foods.includes(i.key), label = foodLabel(i.key).toLowerCase();
    const mine = has.get(i.key);
    if (food && !mine && !ticked(i.key)) {
      // Not in their kitchen as far as Pronto knows: only flavour can be left out, and never what the dish is named after.
      if (!SPARE.has(i.key) || title.includes(label) || base.title.toLowerCase().includes(label) || ++without > 2) return null;
      notes.set(i.key, "if you have it");
    }
    if (!food) {
      if (!i.optional) return null; // coconut milk, noodles: the dish can't do without them, and Pronto doesn't know they're there
      if (!spice(i.key)) notes.set(i.key, "if you have it");
    }
    const n = mine && !taken.has(mine) ? mine : i.name;
    taken.add(n); names.set(i.name, n);
  }
  const usable = o.tools && new Set(o.tools.filter((t) => t !== "air_fryer" || o.people <= AF_MAX));
  const version = usable ? full.versions.find((v) => v.tools.every((t) => usable.has(t))) : full.versions[0];
  if (!version) return null;
  const cards = version.cards.map((c) => ({
    title: c.title, uses: c.uses.map((u) => names.get(u) ?? u),
    parts: c.parts.map((p) => ({ place: p.place, heat: p.heat, text: moreOil(p.text, o.people) })),
  }));
  return {
    ingredients: full.ingredients.map((i) => ({ name: names.get(i.name)!, amount: [amountFor(i.qty, i.unit, o.people), notes.get(i.key)].filter(Boolean).join(", ") })),
    steps: cards.map((c) => c.parts.map((p) => p.text).join(" ")), doneness: full.doneness, cards,
  };
}
