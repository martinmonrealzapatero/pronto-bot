// Tests for _shared/base-recipes.ts: matching kitchen foods to recipe food keys,
// and picking base recipes for the idea prompt, on the real snapshot kitchen and
// the 200 checked recipes. Run: node --experimental-strip-types tools/recipes/base.test.ts
// Optional: add a request as the first argument to print the picks for it.
import { readFileSync, readdirSync } from "node:fs";
import { baseLines, foodKeys, pickBase, type BaseAsk, type BaseRecipe, type KitchenFood } from "../../supabase/functions/_shared/base-recipes.ts";

let failed = 0;
const ok = (cond: boolean, what: string) => { console.log(`${cond ? "PASS" : "FAIL"}  ${what}`); if (!cond) failed++; };

const root = new URL("../../supabase/", import.meta.url);
const recipes: BaseRecipe[] = readdirSync(new URL("recipes/batches/", root)).filter((f) => f.endsWith(".json"))
  .flatMap((f) => JSON.parse(readFileSync(new URL(`recipes/batches/${f}`, root), "utf8")).recipes);
const snap = JSON.parse(readFileSync(new URL("functions/tests/real/snapshot.json", root), "utf8")) as any[];
const kitchen: KitchenFood[] = snap.map((i) => ({ name: i.name, food_group: i.food_group, days: i.use_by_days ?? null, staple: !!i.is_staple }))
  .sort((a, b) => (a.days ?? 99) - (b.days ?? 99));

// A blocklist like safety.ts builds, in miniature (allergen word lists' first words).
const FIRST: Record<string, string> = { gluten: "wheat", eggs: "egg", fish: "fish", crustaceans: "shrimp", peanuts: "peanut", tree_nuts: "almond", soy: "soy", milk: "milk", sesame: "sesame", celery: "celery", mustard: "mustard", sulphites: "wine", lupin: "lupin", molluscs: "mussel" };
const outFor = (words: string[]) => (text: string) => words.some((w) => text.toLowerCase().includes(w));
const ask = (o: Partial<BaseAsk> = {}): BaseAsk => ({ slot: "dinner", minutes: 30, request: "", mood: "anything", allowBuying: false, avoidTitles: [], isOut: () => false, allergenWord: (t) => FIRST[t] ?? t, day: "2026-12-02", ...o });

// 1. Matching names to food keys.
const cases: [string, string, string[]][] = [
  ["Apple Greek yoghurt", "dairy", ["greek_yogurt"]], ["Parma ham", "cured_meat", ["prosciutto"]],
  ["Meat tortellini", "fresh_pasta", ["filled_pasta"]], ["Artichoke margherite pasta", "fresh_pasta", ["filled_pasta"]],
  ["Prosciutto cappelletti", "fresh_pasta", ["filled_pasta"]], ["Zitone pasta", "pantry", ["dry_pasta"]],
  ["Chicken wings", "raw_meat", ["chicken_thighs"]], ["Chicken slices", "raw_meat", ["chicken_breast"]],
  ["Steam peas and onions", "steam_veg", ["peas", "onion"]], ["Prawn curry onigiri", "chilled_ready", []],
  ["Genovese pesto", "chilled_ready", ["pesto"]], ["Grana Padano", "dairy", ["parmesan"]], ["Cherry tomatoes", "fruit_veg_hardy", ["cherry_tomato"]],
  ["Organic tomato passata", "pantry", ["passata"]], ["Clementines", "fruit_veg_hardy", ["orange"]], ["Wholemeal taralli", "pantry", []],
  ["Petto di pollo", "raw_meat", ["chicken_breast"]], ["Mozzarella di bufala", "dairy", ["mozzarella"]],
];
for (const [name, group, want] of cases) {
  const got = foodKeys(name, group);
  ok(JSON.stringify(got) === JSON.stringify(want), `"${name}" → ${JSON.stringify(got)}`);
}

// 2. Picks for an ordinary dinner.
const all = pickBase(recipes, kitchen, ask());
ok(all.length >= 6 && all.length <= 10, `ordinary dinner: ${all.length} recipes listed`);
ok(all.every((p) => p.recipe.minutes <= 30), "all within 30 minutes");
ok(all.every((p) => p.missing.length <= 1), "at most 1 missing food each");
const cuis = new Map<string, number>(); all.forEach((p) => cuis.set(p.recipe.cuisine, (cuis.get(p.recipe.cuisine) ?? 0) + 1));
ok(Math.max(...cuis.values()) <= 2, `at most 2 per cuisine (${[...cuis].map(([c, n]) => `${c} ${n}`).join(", ")})`);
const urgentKeys = new Set(kitchen.filter((k) => k.days !== null && k.days <= 1).flatMap((k) => foodKeys(k.name, k.food_group)));
ok(all.slice(0, 3).every((p) => p.have.some((h) => urgentKeys.has(h.key))), "top 3 use a food with 1 day left");

// 3. Safety: blocked words keep recipes out.
const veg = pickBase(recipes, kitchen, ask({ isOut: outFor(["chicken", "beef", "prawn", "shrimp", "ham", "prosciutto", "burger", "fish", "salmon", "tuna", "meat"]) }));
ok(veg.every((p) => !/chicken|beef|prawn|ham|burger|fish|salmon|tuna|steak|sausage|pancetta/i.test(p.recipe.title + p.recipe.foods.join(" "))), `vegetarian: ${veg.length} listed, none with meat or fish`);
const gf = pickBase(recipes, kitchen, ask({ isOut: outFor(["wheat", "pasta", "bread", "flour"]) }));
ok(gf.every((p) => !p.recipe.allergens.includes("gluten")), `gluten allergy: ${gf.length} listed, none tagged gluten`);
const milk = pickBase(recipes, kitchen, ask({ isOut: outFor(["milk", "cheese", "yogurt", "parmesan", "mozzarella"]) }));
ok(milk.every((p) => !p.recipe.allergens.includes("milk")), `milk allergy: ${milk.length} listed, none tagged milk`);

// 4. Request, time, slot, rotation.
const thai = pickBase(recipes, kitchen, ask({ request: "something Thai" }));
ok(thai.length > 0 && thai.every((p) => p.recipe.cuisine === "thai"), `"something Thai": ${thai.length}, all Thai`);
const asian = pickBase(recipes, kitchen, ask({ request: "Asian" }));
ok(asian.length >= 4 && asian.every((p) => ["thai", "vietnamese", "chinese", "japanese", "korean", "indonesian", "filipino", "indian"].includes(p.recipe.cuisine)), `"Asian": ${asian.length}, all Asian cuisines`);
const q = pickBase(recipes, kitchen, ask({ minutes: 15, mood: "quick" }));
ok(q.every((p) => p.recipe.minutes <= 15), `15-minute limit: ${q.length}, all within 15`);
const bf = pickBase(recipes, kitchen, ask({ slot: "breakfast", minutes: 15 }));
ok(bf.every((p) => ["porridge", "pancakes", "toast", "eggs", "omelette"].includes(p.recipe.kind)), `breakfast: ${bf.length}, breakfast kinds only`);
const again = pickBase(recipes, kitchen, ask({ avoidTitles: all.slice(0, 3).map((p) => p.recipe.title) }));
ok(!again.some((p) => all.slice(0, 3).some((a) => a.recipe.id === p.recipe.id)), "titles already shown are not listed again");

const lines = baseLines(all);
ok(lines.split("\n").length === all.length + 1 && lines.length < 2500, `prompt block: ${lines.split("\n").length} lines, ${lines.length} characters`);

const req = process.argv[2];
if (req !== undefined) console.log("\n" + baseLines(pickBase(recipes, kitchen, ask({ request: req }))));
else console.log("\n" + lines);
console.log(failed ? `\n${failed} FAILED` : "\nAll passed");
process.exit(failed ? 1 : 0);
