// A request named something someone at the table can't have ("my guest is allergic to nuts"). The dishes
// already leave it out, but nothing typed is stored, so the recipe step can't know what it was. It
// doesn't need to: for those dishes a recipe may hold only the dish's own foods, plus salt, pepper, oil
// and water (Martin, 28 Dec). Anything else and it is written again. Pure: tests/recipe-only.test.ts.
import { ALLERGEN_KEYS, allergenWords, isBlocked } from "./safety.ts";
import { ANY_FOOD, keyOf } from "./typed-foods.ts";

const BASIC = /^(?:(?:sea|table|fine|coarse|kosher|cooking|olive|extra virgin|extra-virgin|vegetable|sunflower|freshly|ground|black|white|cold|warm|hot|boiling|tap|pasta) )*(?:salt|pepper|oil|water)(?: and (?:black )?(?:salt|pepper))?$/i;
// Words for food in general, or for what is in the pan, not a food of their own.
const GENERAL = /^(?:meat|fish|sauce|soup|stew|salad|dish|topping|food|vegetables?|veg|veggies?|cheese|oil|pasta water|mince)s?$/i; // a cheese the dish doesn't have is caught as milk
const words = (x: string) => x.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/[^\p{L}]+/u).filter((w) => w.length > 2).map((w) => w.replace(/oes$/, "o").replace(/ss$/, "ss ").replace(/s$/, "").trim().replace(/e$/, "").replace(/^broth$/, "stock"));
// Words that say what form a food has: sharing only these makes no match ("fresh basil", "fresh pasta").
const FORM = new Set(words("fresh frozen dried ground chopped sliced grated whole large small medium baby red green yellow white brown black tinned canned smoked cooked raw organic extra virgin of the and with in or"));
const core = (x: string) => words(x).filter((w) => !FORM.has(w));
const same = (a: string, b: string) => { const y = new Set(core(b)); return core(a).some((w) => y.has(w)); };

export type OnlyRecipe = { ingredients: { name: string; amount?: string }[]; steps: string[]; doneness: string; cards?: { title: string }[] };

// Cooking words that are also foods: "mash a few beans", "toast 1 minute", "crumble over the feta",
// "until it crisps", "muffin moulds". What is mashed or toasted is still named next to it and still checked.
const VERBS = /\b(?:mash(?:ed|ing)?(?! potato)|toast(?:ed|ing)?(?= (?:\d|about|for|the|them|it|until|in|on|over|gently|lightly|briefly|a |one|two|stirring|wholemeal|bread))|wrap(?:ped|ping)?(?= (?:with|in|it|them|the|up|each))|crumbl(?:e|ed|ing)(?= (?:over|the|in|on|it|them|half|some))|crisps?(?= (?:up|at|and|on|in)\b)|crisps?(?=[.;,]|$)|(?:muffin|cake|bread|pie|loaf) (?:moulds?|tins?|trays?|cases?|knife)|stews?|broth|until (?:golden|crisp|crispy)|butter(?:ed|ing)(?= (?:tin|tray|dish|mould)))\b/gi;

// The first food in the recipe that isn't one of the dish's own; null when there is none.
export function extraFood(r: OnlyRecipe, dish: string, foods: string[]): string | null {
  const own = [...foods, dish];
  const mine = (f: string) => BASIC.test(f.trim()) || foods.some((x) => same(f, x)) || (keyOf(f) >= 0 && foods.some((x) => words(x).some((w) => keyOf(w) === keyOf(f)) || keyOf(x) === keyOf(f)));
  for (const i of r.ingredients) if (!mine(i.name.replace(/\(.*?\)/g, " ").split(",")[0].trim())) return i.name;
  const text = [...r.ingredients.flatMap((i) => [i.name, i.amount ?? ""]), ...(r.cards ?? []).map((c) => c.title), ...r.steps, r.doneness].join(" ; ")
    .replace(VERBS, " ").replace(/\b(?:extra[- ]virgin )?(?:olive|vegetable|sunflower|rapeseed|cooking) oil\b/gi, "oil");
  // One of the 14 allergens that none of the dish's foods brings.
  for (const k of ALLERGEN_KEYS) {
    const list = allergenWords(k);
    if (isBlocked(text, list) && !isBlocked(own.join(" ; "), list)) return k;
  }
  // Any other food named in the steps ("top with kiwi").
  for (const m of text.matchAll(ANY_FOOD)) {
    const f = m[0];
    if (core(f).length && !/^wrap/i.test(f) && !GENERAL.test(f) && !mine(f) && !same(f, dish)) return f;
  }
  return null;
}
