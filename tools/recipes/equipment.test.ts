// Dishes only from the tools a kitchen has (Martin, 28 Dec 2026). Run:
// node --experimental-strip-types tools/recipes/equipment.test.ts
import { readFileSync, readdirSync } from "node:fs";
import { pickBase, type BaseAsk, type BaseRecipe, type KitchenFood } from "../../supabase/functions/_shared/base-recipes.ts";
import { canCook, dishFits, kitchenLine, stepsFit, stepsLine, toolsOf } from "../../supabase/functions/_shared/equipment.ts";
let failed = 0;
const ok = (c: boolean, what: string) => { if (!c) failed++; console.log(`${c ? "PASS" : "FAIL"}  ${what}`); };
const root = new URL("../../supabase/recipes/", import.meta.url);
const needs = JSON.parse(readFileSync(new URL("equipment.json", root), "utf8"));
const recipes: BaseRecipe[] = readdirSync(new URL("batches/", root)).filter((f) => f.endsWith(".json"))
  .flatMap((f) => JSON.parse(readFileSync(new URL(`batches/${f}`, root), "utf8")).recipes).map((r: any) => ({ ...r, needs: needs[r.id] }));
ok(recipes.every((r) => Array.isArray(r.needs)), `every recipe (${recipes.length}) says what it needs`);
const TOOLS = ["hob", "oven", "air_fryer", "microwave", "blender"];
ok(recipes.every((r) => r.needs!.every((g) => g.length && g.every((t) => TOOLS.includes(t)))), "only known tools, no empty group");
ok(recipes.every((r) => canCook(r.needs, TOOLS)), "a full kitchen cooks everything");

ok(toolsOf(null) === null && toolsOf({}) === null && toolsOf({ tools: [] }) === null && toolsOf({ tools: ["big_freezer"] }) === null, "not said: nothing is left out");
ok(toolsOf({ tools: ["oven", "grill_pan"] })!.includes("hob") && !toolsOf({ tools: ["oven"] })!.includes("hob"), "a grill pan means there is a stovetop");
ok(canCook([["oven"]], null) && canCook(undefined, ["hob"]) && canCook(null, ["hob"]), "no answer or no data never hides a dish");
const by = (id: string) => recipes.find((r) => r.id === id)!;
ok(!canCook(by("pizza-margherita").needs, ["hob", "air_fryer"]), "a full pizza needs an oven");
ok(canCook(by("american-bbq-chicken-tray").needs, ["hob", "air_fryer"], 2) && !canCook(by("american-bbq-chicken-tray").needs, ["hob", "air_fryer"], 3), "a tray bake goes in an air fryer for 2, not for 3");
ok(canCook(by("jacket-potato-tuna").needs, ["microwave"]) && !canCook(by("thai-basil-chicken").needs, ["microwave"]), "microwave: jacket potato yes, stir-fried chicken no");

const foods = ["Chicken breast", "Potatoes", "Courgettes", "Peppers", "Cherry tomatoes", "Mozzarella", "Pizza dough", "Eggs", "Salmon", "Bread", "Tuna", "Rice", "Cauliflower", "Feta"];
const kitchen: KitchenFood[] = foods.map((name, i) => ({ name, food_group: /Chicken|Salmon/.test(name) ? "raw_meat" : "other", days: i % 5, staple: false }));
const ask = (tools: string[] | null, people = 1): BaseAsk => ({ slot: "dinner", minutes: 60, request: "", mood: "anything", allowBuying: false, avoidTitles: [], isOut: () => false, allergenWord: (t) => t, day: "2026-12-28", wide: true, skip: (r) => !canCook(r.needs, tools, people) });
const n = (tools: string[] | null, people = 1) => { const p = pickBase(recipes, kitchen, ask(tools, people), 999); ok(p.every((x) => canCook(x.recipe.needs, tools, people)), `${tools?.join("+") ?? "not said"} for ${people}: all ${p.length} picks can be cooked`); return p.length; };
const every = n(null), hob = n(["hob"]), air = n(["hob", "air_fryer"]), air3 = n(["hob", "air_fryer"], 3), micro = n(["microwave"]);
ok(every > air && air > hob && air3 === hob && hob > micro && micro > 0, "more tools, more dishes");

const D = (title: string, kind: string, tools: string[], people = 1, raw = false, reason = "") => dishFits({ title, kind, reason }, tools, people, raw);
ok(!D("Ham and mushroom pizza", "pizza", ["hob", "air_fryer"]), "AI pizza without an oven: out");
ok(!D("Roast chicken and potatoes", "meat_plate", ["hob"], 1, true) && D("Roast chicken and potatoes", "meat_plate", ["hob", "air_fryer"], 1, true), "AI roast: only with an oven or air fryer");
ok(D("Pan-roasted courgette pasta", "pasta", ["hob"]) && D("Beans on toast with baked beans", "toast", ["hob"]), "pan-roasted and baked beans are fine");
ok(D("Quick salmon bowl", "bowl", ["hob"], 1, true, "Ready without an oven.") && !D("Salmon", "fish_plate", ["hob"], 1, true, "15 minutes in the oven."), "the word oven in its reason");
ok(!D("Chicken stir-fry", "stir_fry", ["microwave"], 1, true) && !D("Chicken rice bowl", "bowl", ["microwave"], 1, true), "no raw meat in a microwave alone");
ok(D("Tuna and bean salad", "salad", ["microwave"]) && D("Mug omelette", "omelette", ["microwave"]) && !D("Pancakes", "pancakes", ["microwave"]), "microwave: salad and omelette yes, pancakes no");

const S = (text: string, place: string, tools: string[], people = 1) => stepsFit({ steps: [text], cards: [{ parts: [{ place }] }] }, tools, people);
ok(!S("Bake at 200°C.", "oven", ["hob"]) && !S("Put it in the oven.", "none", ["hob"]) && S("Use an ovenproof dish, or an oven-safe pan.", "pan", ["hob"]), "steps: no oven they don't have");
ok(S("Cook in the air fryer at 180°C.", "air_fryer", ["hob", "air_fryer"]) && !S("Cook in the air fryer.", "air_fryer", ["hob", "air_fryer"], 4), "steps: air fryer for 1 or 2 only");
ok(!S("Boil in a pot.", "pot", ["microwave"]) && S("Stir in a microwave-safe bowl.", "bowl", ["hob"]), "steps: pot, and microwave-safe");
ok(kitchenLine(null) === "" && kitchenLine(["hob", "oven"]) === "" && /no oven/.test(kitchenLine(["hob"])) && /no stovetop/.test(kitchenLine(["microwave"])), "the line for the ideas");
ok(stepsLine(null) === "" && /20°C lower/.test(stepsLine(["hob", "air_fryer"])) && /pan on the stovetop/.test(stepsLine(["hob"])), "the line for the steps");
console.log(failed ? `${failed} FAILED` : "all passed"); process.exit(failed ? 1 : 0);
