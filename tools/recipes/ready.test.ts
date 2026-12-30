// The saved full steps, used when a cookbook dish is opened (Martin, 30 Dec 2026). Run:
// node --experimental-strip-types tools/recipes/ready.test.ts
import { readFileSync, readdirSync } from "node:fs";
import { type BaseRecipe, foodKeys, foodLabel } from "../../supabase/functions/_shared/base-recipes.ts";
import { amountFor, readyRecipe } from "../../supabase/functions/_shared/ready-recipe.ts";
import { stepsFit } from "../../supabase/functions/_shared/equipment.ts";
let failed = 0;
const ok = (c: boolean, what: string, more: unknown = "") => { if (!c) failed++; console.log(`${c ? "PASS" : "FAIL"}  ${what}`, c ? "" : more); };
const root = new URL("../../supabase/recipes/", import.meta.url);
const read = (f: string) => JSON.parse(readFileSync(new URL(f, root), "utf8"));
const full = read("full.json");
const recipes: BaseRecipe[] = readdirSync(new URL("batches/", root)).filter((f) => f.endsWith(".json")).flatMap((f) => read(`batches/${f}`).recipes).concat(readdirSync(new URL("new/", root)).filter((f) => f.endsWith(".json")).flatMap((f) => read(`new/${f}`).recipes));
const by = (id: string) => recipes.find((r) => r.id === id)!;
// The same wording checks as writeRecipe in meals.ts, read from there so they can't drift apart.
const src = readFileSync(new URL("../../supabase/functions/_shared/meals.ts", import.meta.url), "utf8");
const rx = (name: string) => { const m = src.match(new RegExp(`const ${name} =\\s*\\n?\\s*/(.+)/(\\w*);`))!; return new RegExp(m[1], m[2]); };
const UNDER = rx("UNDERCOOKED"), NEG = rx("NEGATED"), RAW = rx("SERVED_RAW");

// Names people's foods can have, for each key.
const names: Record<string, string> = { hard_cheese: "Cheddar", fresh_pasta: "Fresh tagliatelle", filled_pasta: "Ravioli", dry_pasta: "Penne", white_fish: "Cod", tuna_tin: "Tuna", tuna_steak: "Tuna steak", sliced_bread: "Sliced bread", chilled_ready: "Pesto" };
const item = (k: string) => {
  for (const name of [names[k], foodLabel(k), foodLabel(k).split(/ \/ |,| or /)[0], k.replace(/_/g, " ")]) if (name && foodKeys(name, k === "fresh_pasta" || k === "filled_pasta" ? "fresh_pasta" : "other").includes(k)) return { name, food_group: k === "fresh_pasta" || k === "filled_pasta" ? "fresh_pasta" : "other" };
  return null;
};
const TOOLS = ["hob", "oven", "air_fryer", "microwave", "blender"];
const noName: string[] = [], none: string[] = [], bad: string[] = [], zero: string[] = [];
let made = 0;
for (const r of recipes) {
  const items = r.foods.map(item);
  if (items.some((i) => !i)) { noName.push(`${r.id}: ${r.foods[items.findIndex((i) => !i)]}`); continue; }
  const must = full[r.id].ingredients.some((i: any) => !r.foods.includes(i.key) && !i.optional);
  for (const v of full[r.id].versions) for (const people of v.tools.includes("air_fryer") ? [1, 2] : [1, 2, 5]) {
    const x = readyRecipe(r, full[r.id], { title: r.title, items: items as any, buy: [], tools: v.tools, people, basics: [] });
    if (!x) { if (!must) none.push(`${r.id} ${v.tools}`); continue; }
    made++;
    const text = [...x.ingredients.map((i) => i.name), ...x.steps, x.doneness].join(" ").replace(/\bprosciutto crudo\b/gi, "prosciutto");
    if (UNDER.test(text.replace(NEG, " ")) || RAW.test(text)) bad.push(`${r.id}: ${(text.replace(NEG, " ").match(UNDER) ?? text.match(RAW))![0]}`);
    if (!stepsFit(x, v.tools, people)) bad.push(`${r.id}: a tool they don't have (${v.tools})`);
    if (x.cards.some((c) => c.uses.some((u) => !x.ingredients.some((i) => i.name === u)))) bad.push(`${r.id}: a step uses a food that isn't in the list`);
    if (new Set(x.ingredients.map((i) => i.name)).size !== x.ingredients.length) bad.push(`${r.id}: the same name twice`);
    if (x.ingredients.some((i) => !i.amount || /NaN|undefined|^0/.test(i.amount))) zero.push(r.id);
  }
}
ok(recipes.length === Object.keys(full).length && recipes.every((r) => full[r.id]), `all ${recipes.length} recipes have full steps`);
ok(!noName.length, "every food has a name to test with", [...new Set(noName)].slice(0, 12));
ok(!none.length, `a kitchen with its foods gets the saved steps (${made} made)`, none.slice(0, 12));
ok(!bad.length, "every one passes the checks of writeRecipe", [...new Set(bad)].slice(0, 20));
ok(!zero.length, "every amount can be read", zero.slice(0, 10));

const R = (id: string, foods: string[], more: any = {}) => readyRecipe(by(id), full[id], { title: by(id).title, items: foods.map((name) => ({ name, food_group: "other", short: name.replace("Esselunga lamb", "Lamb") })), buy: [], tools: null, people: 1, basics: [], ...more });
const lamb = R("lamb-pepper-rice-pan", ["Esselunga lamb leg", "Peppers", "Rice", "Onions"]);
ok(!!lamb && lamb.ingredients.some((i) => i.name === "Lamb leg") && lamb.cards.some((c) => c.uses.includes("Lamb leg")), "their own food names, in the list and in the steps", lamb?.ingredients);
ok(!!lamb && /if you have it/.test(lamb.ingredients.find((i) => /cumin/i.test(i.name))!.amount), "a spice that isn't ticked: if you have it");
ok(!/if you have it/.test(R("lamb-pepper-rice-pan", ["Lamb", "Peppers", "Rice", "Onions"], { basics: ["spices"] })!.ingredients.find((i) => /cumin/i.test(i.name))!.amount), "ticked spices count as at home");
ok(R("lamb-pepper-rice-pan", ["Beef steak", "Peppers", "Rice", "Onions"]) === null, "a swap is written by the AI");
ok(R("lamb-pepper-rice-pan", ["Lamb", "Peppers", "Rice", "Onions", "Mushrooms"]) === null, "an extra food too");
ok(R("lamb-pepper-rice-pan", ["Lamb", "Peppers"]) === null && !!R("lamb-pepper-rice-pan", ["Lamb", "Peppers", "Onions"], { basics: ["rice"] }), "a missing main food too, unless it is a ticked basic");
ok(!!R("lamb-pepper-rice-pan", ["Lamb", "Peppers", "Onions"], { buy: ["Rice"] }), "a food to buy counts");
ok(R("lamb-pepper-rice-pan", ["Lamb", "Peppers", "Microwave rice", "Onions"]) === null, "ready rice needs other steps");
ok(R("veal-lemon-scaloppine", ["Veal", "Flour", "Green beans", "Butter"]) === null, "lemon veal without a lemon isn't lemon veal");
ok(R("tofu-aubergine-miso-bowl", ["Tofu", "Aubergine", "Rice", "Honey"]) === null, "miso bowl: Pronto doesn't know there is miso");
ok(R("anchovies-potato-tray", ["Fresh anchovies", "Potatoes", "Tomatoes", "Garlic"], { tools: ["hob"] }) === null, "no oven, no oven dish");
ok(amountFor(0.5, "", 1) === "½" && amountFor(0.75, "", 2) === "1½" && amountFor(75, "g", 3) === "225 g" && amountFor(1, "clove", 2) === "2 cloves" && amountFor(1, "tbsp", 1) === "1 tbsp" && amountFor(0.25, "", 5) === "1¼", "amounts for more people");
ok(/2 tbsp hot oil/.test(R("lamb-pepper-rice-pan", ["Lamb", "Peppers", "Rice", "Onions"], { people: 4 })!.steps.join(" ")) , "more oil for four");
ok(!!R("lentil-tomato-soup-quick", ["Tinned lentils", "Tomato passata", "Garlic", "Onions"]) && R("lentil-carrot-tomato-soup", ["Tinned lentils", "Carrots", "Tomato passata", "Onions"]) === null, "tinned lentils only in the dishes made for them");
console.log(failed ? `${failed} FAILED` : "all passed"); process.exit(failed ? 1 : 0);
