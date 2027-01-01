// Base recipes as inspiration for meal ideas (meal-scoring design, section 5, Martin 2 Dec).
// Code picks up to 10 recipes from the cookbook (the recipes table) that fit the
// request and the kitchen, and lists them in the idea prompt. The model may build
// on one (and says which) or invent its own. Pure: no database, tested in
// tools/recipes/base.test.ts. Safety stays in code: a recipe that names anything
// on the person's blocklist is never listed, and every idea is checked again after.
//
// Recipes are SKELETONS, not fixed lists (Martin, 18 Dec): each food plays a part (a quick
// veg, a white fish, something creamy) and any food of theirs that plays the same part can
// take its place, soonest to expire first. What must stay is the shape of the dish: its
// method, seasoning and the result it aims for.
import { fromTheBook } from "./dislikes.ts";
import { FOOD_KEYS } from "./food-keys.ts";
import { type Need, skeletonFits, standInFits } from "./feeling.ts";

export type BaseRecipe = {
  id: string; title: string; cuisine: string; kind: string; minutes: number;
  moods: string[]; foods: string[]; extras: string[]; allergens: string[]; steps: string[];
  needs?: string[][] | null; // what it takes to cook it (equipment.ts)
  difficulty?: string; veg?: number; protein?: string; carb?: string; fried?: boolean; rich?: boolean;
};
export type KitchenFood = { name: string; food_group: string; days: number | null; staple: boolean };
export type BaseAsk = {
  slot: "breakfast" | "lunch" | "dinner";
  minutes: number;
  request: string;
  mood: string;
  allowBuying: boolean;
  avoidTitles: string[]; // recent dishes and ideas already shown
  isOut: (text: string) => boolean; // blocklist and refusals, in code
  allergenWord: (tag: string) => string; // a word the blocklist uses for this allergen
  day: string; // YYYY-MM-DD, so ties rotate from day to day
  skip?: (r: BaseRecipe) => boolean; // dishes they gave 1 star (taste.ts), or can't cook in their kitchen (equipment.ts)
  boost?: (r: BaseRecipe) => number; // how they rated it and dishes like it (taste.ts)
  exact?: boolean; // only dishes they have the real foods for: no stand-ins, nothing missing
  wide?: boolean; // no cap per cuisine or kind: the notification picks one dish, and a pasta-only cupboard has only pasta
  need?: Need | null; // how they feel, as a style of food (feeling.ts)
};
export type StandIn = { key: string; index: number; by: string };
export type BasePick = { recipe: BaseRecipe; have: { key: string; index: number }[]; standIns: StandIn[]; missing: string[]; score: number };

// Foods a recipe uses in small amounts: not counted as missing (the model leaves them out if absent).
export const BASICS = new Set([
  "garlic", "onion", "lemon", "basil", "parsley", "butter", "stock", "flour", "sugar", "soy_sauce", "mayonnaise",
  "mustard", "honey", "tomato_paste", "vinegar", "white_wine", "breadcrumbs",
]);
// The parts foods play. Two foods in the same group can stand in for each other.
export const PARTS: Record<string, string[]> = {
  "quick veg": ["courgette", "bell_pepper", "mushroom", "green_beans", "broccoli", "cauliflower", "peas", "aubergine", "fennel", "leek", "asparagus", "artichoke", "sweetcorn"],
  "cooking greens": ["spinach", "cabbage", "rocket", "chard", "kale", "endive"],
  "hearty greens": ["cabbage", "kale", "brussels_sprouts"],
  "salad leaves": ["salad_leaves", "rocket", "spinach", "radicchio", "endive"],
  "root veg": ["potato", "carrot", "pumpkin", "beetroot"],
  "soup base veg": ["carrot", "celery", "fennel", "leek"],
  "crisp salad veg": ["cucumber", "fennel", "celery", "bell_pepper", "carrot", "radish"],
  "fresh tomato": ["tomato", "cherry_tomato"],
  "tomato sauce": ["passata", "chopped_tomatoes", "tomato", "cherry_tomato"],
  "fruit": ["apple", "orange", "strawberries", "kiwi", "banana"],
  "white meat": ["chicken_breast", "chicken_thighs", "turkey", "pork_loin", "veal"],
  "white meat on the bone": ["chicken_thighs", "rabbit"],
  "red meat": ["beef_steak", "lamb"],
  "sausages": ["sausage", "frankfurter"],
  "ready plant protein": ["tofu", "tempeh", "seitan"],
  "mince": ["minced_beef", "burger", "sausage", "meatballs"],
  "beef": ["beef_steak", "minced_beef"],
  "fish": ["salmon", "white_fish", "prawns", "swordfish", "tuna_steak"],
  "shells": ["mussels", "clams"],
  "tender seafood": ["squid", "cuttlefish", "prawns"],
  "ready fish": ["tuna_tin", "smoked_salmon"],
  "pulses": ["chickpeas", "beans", "lentils"],
  "cold cuts": ["ham", "prosciutto", "speck", "salami", "mortadella", "bresaola"],
  "cooking ham": ["pancetta", "speck", "ham", "sausage"],
  "something creamy": ["ricotta", "soft_cheese", "mascarpone", "greek_yogurt", "yogurt", "cream", "cottage_cheese"],
  "breakfast dairy": ["milk", "yogurt", "greek_yogurt"],
  "melting cheese": ["mozzarella", "hard_cheese", "brie", "gorgonzola", "soft_cheese", "scamorza"],
  "cheese on top": ["parmesan", "pecorino", "hard_cheese", "feta"],
  "fresh cheese": ["feta", "mozzarella", "ricotta", "brie", "primo_sale"],
  "pasta": ["dry_pasta", "fresh_pasta", "gnocchi"],
  "grain": ["rice", "couscous"],
  "bread": ["bread", "sliced_bread", "flatbread"],
};
// In these kinds most veg is eaten raw, so cooking veg can't stand in.
const RAW_KINDS = new Set(["salad", "sandwich", "wrap", "toast", "dip"]);
const COOKED_PARTS = new Set(["quick veg", "cooking greens", "root veg", "soup base veg", "tomato sauce"]);
// Tofu, tempeh and seitan can take the place of small pieces of meat or prawns, but only in dishes
// where the sauce carries the flavour (Martin, 24 Dec: more dishes for tofu).
const PLANT_FOR = new Set(["chicken_breast", "chicken_thighs", "turkey", "pork_loin", "beef_steak", "prawns"]);
const PLANT_KINDS = new Set(["stir_fry", "curry", "noodles", "rice", "bowl", "skewers", "tacos"]);
// Sauce can't stand in for a fresh tomato (the other way round is fine).
const NEVER: Record<string, string[]> = { tomato: ["passata", "chopped_tomatoes"], cherry_tomato: ["passata", "chopped_tomatoes"] };
export function standsFor(key: string, kind = ""): string[] {
  const out = new Set<string>();
  for (const [part, keys] of Object.entries(PARTS)) {
    if (!keys.includes(key) || (RAW_KINDS.has(kind) && COOKED_PARTS.has(part))) continue;
    for (const k of keys) if (k !== key && !NEVER[key]?.includes(k)) out.add(k);
  }
  if (PLANT_FOR.has(key) && PLANT_KINDS.has(kind)) ["tofu", "tempeh", "seitan"].forEach((k) => out.add(k));
  return [...out];
}

const FILLED = /tortellini|ravioli|cappelletti|mezzelune|agnolotti|margherite|girasoli|fagottini/i;
const BREAKFAST_KINDS = new Set(["porridge", "pancakes", "toast", "eggs", "omelette"]);
const NOT_INGREDIENTS = new Set(["chilled_ready"]); // ready dishes are meals, not ingredients

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const TERMS = FOOD_KEYS.flatMap((f) => f.terms.map((t) => ({ key: f.key, re: new RegExp(`(^|[^a-zà-ù])${esc(t)}(e?s)?(?=$|[^a-zà-ù])`, "i"), len: t.length })));

// The recipe food key for one kitchen food, or null. The head noun wins: in
// "Apple Greek yoghurt" the match that ends last (greek yoghurt) is the food;
// ties go to the longer term ("parma ham" beats "ham").
function keyOf(part: string): { key: string; end: number } | null {
  // Veal kidneys aren't veal slices, and a pâté isn't liver to fry. Kidney beans are beans.
  if (/\b(kidneys?(?! beans?)|tripe|tongue|sweetbreads?|rognon\w*|trippa|animelle|liver oil|liverwurst|water chestnuts?|pineapple juice|kimchi (?:noodles?|ramen|soup))\b|p[aâ]t[eé]s?(?![a-z])/i.test(part)) return null;
  let best: { key: string; end: number; len: number } | null = null;
  for (const t of TERMS) {
    const m = t.re.exec(part);
    if (!m) continue;
    const end = m.index + m[0].length;
    if (!best || end > best.end || (end === best.end && t.len > best.len)) best = { key: t.key, end, len: t.len };
  }
  return best && { key: best.key, end: best.end };
}

export function foodKeys(name: string, foodGroup: string): string[] {
  const keys: string[] = [];
  // "Peas and onions" is two foods.
  for (const part of name.toLowerCase().split(/\s+(?:and|e|&)\s+/)) {
    const m = keyOf(part.trim());
    if (!m) continue;
    // A ready dish counts only when its head noun is a food ("Genovese pesto"),
    // never through a word inside it ("Prawn curry onigiri").
    if (NOT_INGREDIENTS.has(foodGroup) && m.end < part.trim().length) continue;
    let key = m.key;
    if (foodGroup === "fresh_pasta" && ["dry_pasta", "fresh_pasta", "filled_pasta"].includes(key)) {
      key = FILLED.test(name) ? "filled_pasta" : "fresh_pasta";
    }
    if (!keys.includes(key)) keys.push(key);
  }
  return keys;
}

const LABEL = new Map(FOOD_KEYS.map((f) => [f.key, f.label.replace(/\s*\(.*?\)/, "")]));
export const foodLabel = (key: string) => LABEL.get(key) ?? key.replace(/_/g, " ");

// All the words a recipe could be blocked by: title, foods, extras, steps and
// one word per allergen it lists (so a gluten allergy blocks a recipe tagged gluten).
// Written once per recipe: every request reads all of them several times (31 Dec).
const texts = new WeakMap<BaseRecipe, { tags: string; text: string }>();
export function recipeText(r: BaseRecipe, allergenWord: (tag: string) => string): string {
  const words = r.allergens.map(allergenWord), tags = words.join("|"), kept = texts.get(r);
  if (kept?.tags === tags) return kept.text;
  const text = [r.title, ...r.foods.map(foodLabel), ...r.foods.map((f) => f.replace(/_/g, " ")), ...r.extras, ...r.steps,
    ...words,
    // Tagged spicy in the cookbook: out for people who don't eat spicy food, whatever its name (24 Dec).
    ...(r.moods?.includes("spicy") ? ["spicy"] : [])].join(" ; ");
  texts.set(r, { tags, text });
  fromTheBook(text);
  return text;
}

// "something Thai", "Middle Eastern", "Asian": cuisines named in the request.
const GROUPS: Record<string, string[]> = {
  asian: ["thai", "vietnamese", "chinese", "japanese", "korean", "indonesian", "filipino", "indian"],
  "east asian": ["chinese", "japanese", "korean"],
  "south east asian|southeast asian": ["thai", "vietnamese", "indonesian", "filipino"],
  "latin american|latin|south american": ["mexican", "peruvian", "brazilian", "argentinian", "caribbean"],
  mediterranean: ["italian", "greek", "spanish", "turkish", "middle_eastern", "north_african", "french", "portuguese"],
  african: ["north_african", "west_african", "ethiopian"],
  arab: ["middle_eastern", "north_african"],
  european: ["italian", "spanish", "portuguese", "french", "greek", "british", "irish", "german", "central_european", "scandinavian", "eastern_european"],
  nordic: ["scandinavian"],
  levantine: ["middle_eastern"],
};
const COUNTRY: Record<string, string> = {
  italy: "italian", italiano: "italian", spain: "spanish", france: "french", greece: "greek", india: "indian",
  thailand: "thai", china: "chinese", japan: "japanese", korea: "korean", mexico: "mexican", peru: "peruvian",
  vietnam: "vietnamese", persia: "persian", iran: "persian", germany: "german", ethiopia: "ethiopian", brazil: "brazilian",
};
// The country they chose when they joined (any of its names), as a cuisine of the cookbook; null = none fits.
const HOME: [RegExp, string][] = [[/ital/i, "italian"], [/spa(in|nish)|espa|catal/i, "spanish"], [/portug/i, "portuguese"], [/fran[cç]/i, "french"], [/gree|grec/i, "greek"], [/turk|türk/i, "turkish"],
  [/leban|syria|jordan|palestin|israel|iraq|emirat|saudi|qatar|kuwait|oman|bahrain|yemen|egypt/i, "middle_eastern"], [/morocc|tunis|alger|libya/i, "north_african"], [/nigeria|ghana|senegal|ivory|mali\b|cameroon|gambia/i, "west_african"],
  [/\bindia|pakistan|bangladesh|sri lanka/i, "indian"], [/thai/i, "thai"], [/viet/i, "vietnamese"], [/china|hong kong|taiwan/i, "chinese"], [/japan/i, "japanese"], [/korea/i, "korean"], [/indonesia|malaysia/i, "indonesian"], [/philippin/i, "filipino"],
  [/mexic|m[eé]xico/i, "mexican"], [/peru/i, "peruvian"], [/jamaica|cuba|dominican rep|haiti|trinidad|barbados|puerto rico/i, "caribbean"], [/united states|\busa?\b|canada/i, "american"], [/united kingdom|england|scotland|wales|\buk\b|britain/i, "british"], [/ireland/i, "irish"],
  [/german/i, "german"], [/austria|hungar|czech|slovak|switzerland|slovenia/i, "central_european"], [/swed|norw|denmark|finland|iceland/i, "scandinavian"], [/poland|ukrain|russia|roman|bulgar|lithuan|latvia|estonia|belarus|moldova/i, "eastern_european"],
  [/^georgia/i, "georgian"], [/\biran|persia/i, "persian"], [/ethiop|eritre/i, "ethiopian"], [/brazil|brasil/i, "brazilian"], [/argentin|uruguay/i, "argentinian"]];
export const cuisineOfCountry = (country: string): string | null => HOME.find(([re]) => re.test(country))?.[1] ?? null;
export function cuisinesAsked(request: string, all: string[]): { list: string[]; group: boolean } {
  const t = request.toLowerCase();
  const has = (w: string) => new RegExp(`\\b(?:${w.replace(/_/g, "[ -]?")})\\b`).test(t);
  const out = new Set(all.filter((c) => has(c)));
  for (const [c, cuisine] of Object.entries(COUNTRY)) if (has(c)) out.add(cuisine);
  let group = false;
  for (const [g, cs] of Object.entries(GROUPS)) {
    if (has(g)) { group = true; cs.filter((c) => all.includes(c)).forEach((c) => out.add(c)); }
  }
  return { list: [...out], group: group || out.size > 1 };
}

function jitter(id: string, day: string): number {
  let h = 2166136261;
  for (const ch of id + day) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return ((h >>> 0) % 1000) / 2000; // 0 to 0.5: only breaks near-ties
}

export function pickBase(recipes: BaseRecipe[], kitchen: KitchenFood[], ask: BaseAsk, max = 10): BasePick[] {
  // Where each recipe food key sits in the numbered food list, most urgent first.
  const where = new Map<string, number[]>();
  kitchen.forEach((k, i) => {
    for (const key of foodKeys(k.name, k.food_group)) where.set(key, [...(where.get(key) ?? []), i]);
  });
  const avoid = ask.avoidTitles.map((t) => t.toLowerCase().trim()).filter(Boolean);
  const req = ask.request.toLowerCase();
  const { list: asked, group } = cuisinesAsked(req, [...new Set(recipes.map((r) => r.cuisine))]);
  const quick = ask.mood === "quick" || /\bquick|fast|veloce|\d+\s*min/.test(req);
  const light = ask.mood === "light" || /\blight|fresh|leggero/.test(req);

  const scored: BasePick[] = [];
  for (const r of recipes) {
    if (r.minutes > ask.minutes) continue; // the time limit is a hard rule
    const breakfast = BREAKFAST_KINDS.has(r.kind);
    if (ask.slot === "breakfast" ? !breakfast : r.kind === "porridge" || r.kind === "pancakes") continue;
    if (r.kind === "dessert") continue;
    const title = r.title.toLowerCase();
    if (avoid.some((a) => a === title || a.includes(title) || title.includes(a))) continue;
    if (ask.isOut(recipeText(r, ask.allergenWord))) continue;
    if (ask.skip?.(r)) continue;
    if (asked.length && !asked.includes(r.cuisine)) continue;

    if (ask.need && !skeletonFits(ask.need, r)) continue;
    const have: { key: string; index: number }[] = [];
    const open: string[] = []; // parts of the skeleton they don't have the named food for
    for (const f of r.foods) {
      const at = where.get(f);
      if (at?.length) have.push({ key: f, index: at[0] });
      else if (!BASICS.has(f)) open.push(f);
    }
    // At least one real food of theirs (not a basic, not a may-have staple).
    const real = have.filter((h) => !BASICS.has(h.key) && !kitchen[h.index].staple);
    if (!real.length) continue;
    // Fill the open parts from their kitchen: a food that plays the same part, the one
    // that expires first. Each food is used once, and at most half the parts change, so
    // it is still that dish.
    const used = new Set(have.map((h) => h.index));
    const named = r.foods.filter((f) => !BASICS.has(f)).length;
    const mayChange = Math.max(1, Math.floor(named / 2));
    const standIns: StandIn[] = [];
    const missing: string[] = [];
    for (const f of open) {
      const at = standIns.length >= mayChange ? [] : standsFor(f, r.kind).flatMap((k) => (where.get(k) ?? []).map((index) => ({ by: k, index })))
        .filter((x) => !used.has(x.index) && !r.foods.includes(x.by) && (!ask.need || standInFits(ask.need, x.by)))
        .sort((x, y) => (kitchen[x.index].days ?? 999) - (kitchen[y.index].days ?? 999));
      if (at.length) { standIns.push({ key: f, ...at[0] }); used.add(at[0].index); } else missing.push(f);
    }
    if (missing.length > (ask.allowBuying ? 2 : 1)) continue;
    if (ask.exact && (missing.length || standIns.length)) continue;

    let score = 0;
    for (const h of real) {
      const d = kitchen[h.index].days;
      // Using food up leads (weight 35 of 100 in scoring): a food due today or tomorrow outweighs several that keep.
      score += d === null ? 0.25 : d <= 0 ? 5 : d <= 1 ? 4 : d <= 3 ? 2 : 0.5;
    }
    // A stand-in that needs using up counts too, a little less than the dish's own food.
    for (const x of standIns) {
      const d = kitchen[x.index].days;
      score += (d === null ? 0 : d <= 0 ? 4 : d <= 1 ? 3 : d <= 3 ? 1.5 : 0.25) - 0.75;
    }
    score -= 2 * missing.length;
    if (ask.need && ["soup", "rice", "porridge", "risotto"].includes(r.kind)) score += 2;
    if (quick && r.moods.includes("quick")) score += 1.5;
    if (light && (r.moods.includes("light") || r.moods.includes("fresh"))) score += 1.5;
    for (const m of ["warm", "comfort", "hearty", "spicy", "crunchy", "creamy", "zesty", "cosy", "fresh", "cold"]) {
      if (req.includes(m) && r.moods.includes(m)) score += 1;
    }
    if (req && req.split(/\W+/).filter((w) => w.length > 3).some((w) => title.includes(w))) score += 2;
    score += ask.boost?.(r) ?? 0;
    scored.push({ recipe: r, have, standIns, missing, score: score + jitter(r.id, ask.day) });
  }
  scored.sort((a, b) => b.score - a.score);

  // Spread: at most 2 per cuisine (unless one cuisine was asked for) and 2 per kind.
  const picked: BasePick[] = [];
  const perCuisine = new Map<string, number>();
  const perKind = new Map<string, number>();
  for (const s of scored) {
    if (picked.length >= max) break;
    const c = perCuisine.get(s.recipe.cuisine) ?? 0;
    const k = perKind.get(s.recipe.kind) ?? 0;
    if (!ask.wide && ((group || !asked.length) && c >= 2 || k >= 2)) continue;
    picked.push(s);
    perCuisine.set(s.recipe.cuisine, c + 1);
    perKind.set(s.recipe.kind, k + 1);
  }
  return picked;
}

// The prompt lines. Their foods are given by number from the food list.
export function baseLines(picks: BasePick[]): string {
  if (!picks.length) return "";
  const lines = picks.map((p) => {
    const r = p.recipe;
    const nums = [...new Set(p.have.map((h) => h.index))].join(", ");
    const swaps = p.standIns.length ? `; ${p.standIns.map((x) => `food ${x.index} in place of ${foodLabel(x.key).toLowerCase()}`).join(", ")}` : "";
    const miss = p.missing.length ? `; not in their kitchen: ${p.missing.map(foodLabel).join(", ").toLowerCase()}` : "";
    return `- ${r.id}: ${r.title} (${r.cuisine.replace(/_/g, " ")}, ${r.kind.replace(/_/g, " ")}, ${r.minutes} min; their foods: ${nums}${swaps}${miss})`;
  });
  return [
    "Pronto's cookbook: tested home recipes, to use as skeletons. Keep the shape of the dish (its method, seasoning and the result it aims for) and fill its parts from their kitchen: use the swaps given, or better ones of the same part that need using up sooner, and leave out what they don't have. Build every meal you can on one of these (Pronto prefers its tested recipes), each on a different one, and set base to its id; make a meal of your own only when none of these fits the request. Name the meal after what is really in it, not the original's foods. For a meal of your own, base is \"\".",
    ...lines,
  ].join("\n");
}

// For the recipe itself: the tested method behind the idea, as a shape to follow.
export function skeletonLines(r: BaseRecipe): string {
  return [
    `Skeleton (a tested recipe this dish is built on: "${r.title}", about ${r.minutes} minutes). Follow its method, order and timing, and aim for the same kind of result. Its own foods are only examples: use the person's foods listed above for each part, adjust times to them (a soft veg cooks faster than a hard one), and skip any step whose food isn't listed. Never bring in a food from the skeleton that isn't listed above.`,
    ...r.steps.map((st, i) => `${i + 1}. ${st}`),
  ].join("\n");
}
