// 48 hours in 10 made-up kitchens (Martin, 30 Dec 2026): how many dishes the nightly run finds in the cookbook,
// how many Claude must write, and what is ready when someone asks. Uses the app's own matching (pickBase) and
// scoring (choose). No real people, no AI, no database. Run:
//   python3 -I tools/night/recipes_json.py /tmp/r.json && node --experimental-strip-types tools/night/kitchens.ts /tmp/r.json [new]
// "new": the dishes in supabase/recipes/new count as ready too.
import { readFileSync } from "node:fs";
import { type BaseAsk, type BaseRecipe, foodKeys, foodLabel, pickBase } from "../../supabase/functions/_shared/base-recipes.ts";
import { type Candidate, type Context, choose, DEFAULT_SCORING, lovedCuisines, timeLimit, withGoals } from "../../supabase/functions/_shared/scoring.ts";
import { canCook } from "../../supabase/functions/_shared/equipment.ts";
const NEW = process.argv[3] === "new";
type R = BaseRecipe & { new?: boolean };
const all: R[] = JSON.parse(readFileSync(process.argv[2], "utf8")).filter((r: R) => NEW || !r.new);
// food key: days left. Two uses each, except meat, fish and ready things (one).
type K = { name: string; foods: string; shop?: string; basics: string; no: string[]; tools: string[]; minutes: number; loves: string[]; goals?: string[]; asks: [string, string][] };
const H = "hob", O = "oven", A = "air_fryer", M = "microwave", B = "blender";
export const KITCHENS: K[] = [
  { name: "1 Full family fridge", foods: "chicken_breast:1 minced_beef:2 salmon:1 eggs:14 milk:5 mozzarella:4 parmesan:30 yogurt:9 butter:30 courgette:4 bell_pepper:5 carrot:14 tomato:4 spinach:2 broccoli:4 potato:20 onion:20 garlic:30 lemon:14 mushroom:3 salad_leaves:2 apple:15 ham:4 rice:300 dry_pasta:300 passata:200 beans:300 chickpeas:300 bread:2", basics: "garlic onions lemons rice pasta passata eggs flour stock spices soy_sauce", no: [], tools: [H, O, M, B], minutes: 40, loves: ["italian", "asian"], goals: ["healthier"], asks: [["d1", "salmon"], ["d2", "curry"]] },
  { name: "2 Nearly empty", foods: "eggs:6 dry_pasta:300 onion:9", basics: "garlic pasta", no: [], tools: [H], minutes: 20, loves: ["italian"], asks: [["d1", "soup"], ["d2", "quick"]] },
  { name: "3 Student, 7 foods", foods: "chicken_breast:1 courgette:3 eggs:10 tomato:3 mozzarella:3 bread:2 yogurt:6", shop: "tuna_tin:300 spinach:3 beans:300", basics: "garlic onions rice pasta passata", no: [], tools: [H, M], minutes: 25, loves: ["italian", "mediterranean"], asks: [["d1", "chicken"], ["d2", "light"]] },
  { name: "4 Vegan", foods: "tofu:6 chickpeas:300 lentils:300 kale:3 carrot:10 cabbage:12 avocado:1 bell_pepper:4 tomato:3 hummus:4 flatbread:3 broccoli:3", shop: "mushroom:4 aubergine:5", basics: "garlic onions lemons rice pasta passata spices soy_sauce", no: ["meat", "fish", "crustaceans", "molluscs", "eggs", "milk", "honey"], tools: [H, O, B], minutes: 30, loves: ["asian", "middle_east_africa"], goals: ["healthier"], asks: [["d1", "asian"], ["d2", "wrap"]] },
  { name: "5 No pork, no alcohol", foods: "minced_beef:1 chicken_thighs:2 aubergine:4 cucumber:4 yogurt:7 feta:12 couscous:300 chickpeas:300 tomato:4 parsley:3 flatbread:3 lemon:10", basics: "garlic onions rice passata spices", no: ["pork", "alcohol"], tools: [H, O], minutes: 45, loves: ["middle_east_africa"], asks: [["d1", "lamb"], ["d2", "couscous"]] },
  { name: "6 Only a microwave and an air fryer", foods: "potato:15 sausage:2 broccoli:3 salmon:1 eggs:12 hard_cheese:20 cherry_tomato:4 bread:3 tuna_tin:300 sweetcorn:300", basics: "garlic", no: [], tools: [A, M], minutes: 25, loves: ["northern_us"], asks: [["d1", "potato"], ["d2", "quick"]] },
  { name: "7 Fish lover, big shop", foods: "white_fish:1 prawns:1 mussels:0 salmon:2 squid:1 fennel:6 leek:7 asparagus:3 cherry_tomato:4 potato:20 rocket:2 orange:12 lemon:14 cream:8 dry_pasta:300 rice:300 olives:30 greek_yogurt:10", basics: "garlic onions lemons rice pasta white_wine stock chilli_flakes", no: [], tools: [H, O, M, B], minutes: 45, loves: ["mediterranean", "italian"], asks: [["d1", "prawns"], ["d2", "risotto"]] },
  { name: "8 After the holidays, all expiring", foods: "turkey:0 brussels_sprouts:0 potato:3 ham:0 brie:1 cream:0 bread:0 carrot:2 leek:1 apple:2 mushroom:0 eggs:3 smoked_salmon:0 gorgonzola:1", basics: "garlic onions flour stock butter", no: [], tools: [H, O], minutes: 40, loves: ["northern_us", "mediterranean"], goals: ["less_waste"], asks: [["d1", "soup"], ["d2", "pie"]] },
  { name: "9 No milk, no nuts", foods: "pork_loin:1 white_fish:1 green_beans:3 courgette:5 cauliflower:4 pumpkin:9 eggs:10 lentils:300 spinach:1 banana:3", shop: "chicken_breast:2 bell_pepper:6 cucumber:5", basics: "garlic onions lemons rice pasta passata", no: ["milk", "tree_nuts"], tools: [H, O], minutes: 30, loves: ["italian", "latin_american"], asks: [["d1", "light"], ["d2", "taco"]] },
  { name: "10 Tins and cupboard only", foods: "tuna_tin:300 beans:300 chickpeas:300 lentils:300 sweetcorn:300 passata:300 rice:300 dry_pasta:300 peas:90 olives:60", basics: "garlic onions rice pasta passata spices", no: [], tools: [H], minutes: 20, loves: ["latin_american"], asks: [["d1", "salad"], ["d2", "spicy"]] },
];
const ONE_USE = /chicken|beef|burger|pork|sausage|turkey|salmon|fish|prawns|mussels|squid|ham|lamb|tofu|tuna|hummus|brie|gorgonzola|avocado|flatbread|mozzarella|feta/;
const NAMES: Record<string, string> = { hard_cheese: "Cheddar", white_fish: "Cod", tuna_tin: "Tuna", dry_pasta: "Pasta", salad_leaves: "Salad leaves", sweetcorn: "Sweetcorn" };
const nameOf = (k: string) => [NAMES[k], foodLabel(k), k.replace(/_/g, " ")].find((n) => n && foodKeys(n, "other").includes(k)) ?? k;
const TICK: Record<string, string> = { onions: "onion", lemons: "lemon", pasta: "dry_pasta" };
const MEAT = new Set("chicken_breast chicken_thighs minced_beef beef_steak burger pork_loin sausage turkey ham prosciutto salami pancetta speck bresaola mortadella filled_pasta whole_chicken veal lamb rabbit pork_ribs meatballs meat_skewers frankfurter".split(" "));
const PORK = new Set("pork_loin sausage ham prosciutto salami pancetta speck mortadella pork_ribs meatballs meat_skewers frankfurter".split(" "));
const outOf = (k: K) => (r: BaseRecipe) => k.no.some((x) => x === "meat" ? r.foods.some((f) => MEAT.has(f)) : x === "pork" ? r.foods.some((f) => PORK.has(f)) : x === "alcohol" ? r.foods.includes("white_wine") : x === "honey" ? r.foods.includes("honey") : r.allergens.includes(x));
type State = { k: K; stock: Map<string, { days: number; uses: number }>; shown: string[]; ate: { title: string; r: R }[] };
const load = (s: string) => s.split(" ").map((x) => x.split(":")).map(([f, d]) => [f, { days: +d, uses: ONE_USE.test(f) ? 1 : 2 }] as const);
const HOLDS = new Set(["flour", "stock", "butter", "cream", "milk", "soy_sauce", "white_wine", "breadcrumbs", "mayonnaise", "tomato_paste"]);
function kitchen(s: State) {
  const list = [...s.stock].map(([key, v]) => ({ name: nameOf(key), food_group: "other", days: v.days, staple: false }));
  for (const b of s.k.basics.split(" ")) { const key = TICK[b] ?? b; if (!s.stock.has(key)) { const n = nameOf(key); if (foodKeys(n, "other").length) list.push({ name: n, food_group: "other", days: null as any, staple: true }); } }
  return list;
}
const ticked = (s: State) => new Set([...s.stock.keys(), ...s.k.basics.split(" ").map((b) => TICK[b] ?? b)]);
export function fitting(s: State, mood: "anything" | "quick" | "light", day: string, request = ""): (Candidate & { r: R })[] {
  const list = kitchen(s), limit = timeLimit({ quick: mood === "quick", usual: s.k.minutes }), has = ticked(s), out = outOf(s.k);
  const ask: BaseAsk = { slot: "dinner", minutes: limit, request, mood, allowBuying: false, avoidTitles: s.ate.map((x) => x.title), isOut: () => false, allergenWord: (t) => t, day, exact: true, wide: true, skip: (r) => out(r) || !canCook(r.needs, s.k.tools, 1) };
  return pickBase(all, list, ask, 999).filter((p) => p.recipe.foods.every((f) => has.has(f) || !HOLDS.has(f)) && (mood !== "light" || p.recipe.moods.some((m) => m === "light" || m === "fresh")))
    .map((p) => { const r = p.recipe as R; return { r, title: r.title, minutes: r.minutes, kind: r.kind, cuisine: r.cuisine, main: r.foods[0], base: r.id, pictured: true, difficulty: r.difficulty,
      tags: { veg: r.veg, protein: r.protein, carb: r.carb, fried: r.fried, rich: r.rich } as any, foodsDays: p.have.map((h) => list[h.index].days) }; });
}
export function night(s: State, day: string) {
  const G = withGoals(DEFAULT_SCORING, s.k.goals), got: (Candidate & { r: R })[] = [], short: Record<string, number> = {}; let total = 0;
  for (const [mood, n] of [["quick", 3], ["light", 3], ["anything", 4]] as const) {
    const free = fitting(s, mood, day).filter((x) => !got.some((g) => g.r.id === x.r.id)); total = Math.max(total, free.length);
    const ctx: Context = { urgentDays: [...s.stock.values()].map((v) => v.days), week: s.ate.map(({ r }, i) => ({ kind: r.kind, cuisine: r.cuisine, main: r.foods[0], protein: r.protein, daysAgo: 0, eaten: true })), mood, typedRequest: false, weekend: false, lazy: false, favourites: [], cooked: [], limit: timeLimit({ quick: mood === "quick", usual: s.k.minutes }), loved: lovedCuisines(s.k.loves) };
    const pick = choose(free, ctx, n, G).picked as any[]; got.push(...pick); if (pick.length < n) short[mood] = n - pick.length;
  }
  return { got, short };
}
function eat(s: State, r: R) { s.ate.push({ title: r.title, r }); for (const f of r.foods) { const v = s.stock.get(f); if (v && --v.uses <= 0) s.stock.delete(f); } }
function tomorrow(s: State) { let lost = 0; for (const [f, v] of s.stock) { v.days--; if (v.days < 0) { s.stock.delete(f); lost++; } } return lost; }
const want = (x: Candidate & { r: R }, w: string) => w === "quick" ? x.minutes <= 15 : w === "light" ? x.r.moods.some((m) => m === "light" || m === "fresh") : w === "asian" ? lovedCuisines(["asian"]).includes(x.cuisine)
  : w === "spicy" ? x.r.moods.includes("spicy") : [x.kind, x.title.toLowerCase(), ...x.r.foods, ...x.r.extras].some((t) => t.includes(w));
let sum = { ready: 0, need: 0, meals: 0, met: 0, asks: 0, asksMet: 0, lost: 0 };
for (const k of KITCHENS) {
  const s: State = { k, stock: new Map(load(k.foods)), shown: [], ate: [] }; const line: string[] = [], gaps: string[] = [];
  for (const [i, day] of ["2026-12-30", "2026-12-31"].entries()) {
    const n = night(s, day); sum.ready += n.got.length; sum.need += 10 - n.got.length;
    line.push(`night ${i + 1}: ${n.got.length}/10 ready${Object.keys(n.short).length ? " (missing " + Object.entries(n.short).map(([a, b]) => `${b} ${a}`).join(", ") + ")" : ""}`);
    if (n.got.length < 10) gaps.push(`   night ${i + 1} foods: ${[...s.stock].map(([f, v]) => f + (v.days <= 2 ? "!" + v.days : "")).join(" ")}`);
    if (process.env.SHOW) gaps.push(`   list: ${n.got.map((x) => x.title + (x.r.new ? "*" : "")).join(" | ")}`);
    if (i === 0) { const d = [...fitting(s, "anything", day)].filter((x) => want(x, k.asks[0][1])); sum.asks++; if (d.length) sum.asksMet++; line.push(`asks "${k.asks[0][1]}": ${d.length}`); }
    for (const mood of ["quick", "anything"] as const) { // lunch, dinner: the first dish of their list that still fits
      const fits = new Set(fitting(s, "anything", day).map((x) => x.r.id)); sum.meals++;
      const d = n.got.filter((x) => fits.has(x.r.id) && (mood !== "quick" || x.minutes <= 25))[0] ?? fitting(s, "anything", day)[0];
      if (d) { sum.met++; eat(s, d.r); }
    }
    if (i === 1) { const d = [...fitting(s, "anything", day)].filter((x) => want(x, k.asks[1][1])); sum.asks++; if (d.length) sum.asksMet++; line.push(`asks "${k.asks[1][1]}": ${d.length}`); }
    sum.lost += tomorrow(s); if (i === 0 && k.shop) { for (const [f, v] of load(k.shop)) s.stock.set(f, v); line.push("shops"); }
  }
  console.log(`${k.name}: ${line.join("; ")}`); gaps.forEach((g) => console.log(g));
}
console.log(JSON.stringify(sum));
