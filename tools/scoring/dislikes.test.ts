// Dislikes, taste answers. Run: node --experimental-strip-types tools/scoring/dislikes.test.ts
import { readFileSync, readdirSync } from "node:fs";
import { recipeText } from "../../supabase/functions/_shared/base-recipes.ts";
import { blockedByDislike, dislikeWords, isHot, likesLittleHeat, TICKS, TYPES } from "../../supabase/functions/_shared/dislikes.ts";
import { DEFAULT_SCORING } from "../../supabase/functions/_shared/scoring.ts";
import { QUESTIONS, quickTastePoints, validTaste, withTastes } from "../../supabase/functions/_shared/quick-taste.ts";
let failed = 0;
const ok = (c: boolean, w: string) => { console.log(`${c ? "PASS" : "FAIL"}  ${w}`); if (!c) failed++; };
const d = new URL("../../supabase/recipes/batches/", import.meta.url).pathname;
const R = readdirSync(d).filter((f) => f.endsWith(".json")).flatMap((f) => JSON.parse(readFileSync(d + f, "utf8")).recipes);
const text = (r: any) => recipeText(r, (t) => t);
const out = (saved: string, t: string) => dislikeWords(saved).some((w) => blockedByDislike(t, w));
// Every recipe that has the food, looked up by its food keys and words, must be blocked.
const leaks = (saved: string, has: (r: any) => boolean) => R.filter((r) => has(r) && !out(saved, text(r)));
const key = (...k: string[]) => (r: any) => r.foods.some((f: string) => k.includes(f));
const word = (re: RegExp) => (r: any) => re.test([r.title, ...r.extras, ...r.steps].join(" ; "));
const none = (saved: string, name: string, has: (r: any) => boolean) => { const l = leaks(saved, has); const n = R.filter(has).length;
  ok(n > 0 && !l.length, `${name}: ${n} recipes have it, ${l.length} get through ${l.slice(0, 5).map((r) => r.title).join(" | ")}`); };

none("type:spicy", "spicy tick", (r) => r.moods.includes("spicy"));
none("type:fish", "fish tick", key("salmon", "white_fish", "tuna_tin", "smoked_salmon", "anchovies", "swordfish", "tuna_steak"));
none("type:seafood", "seafood tick", key("prawns", "squid", "mussels", "clams", "octopus", "cuttlefish"));
none("type:strong_cheese", "strong cheese tick", key("gorgonzola", "feta", "pecorino"));
none("type:mushrooms", "mushrooms tick", key("mushroom"));
none("type:pulses", "pulses tick", key("beans", "lentils", "chickpeas", "hummus"));
none("tomatoes", "typed tomatoes", key("tomato", "cherry_tomato", "chopped_tomatoes", "passata"));
none("Zucchini", "typed zucchini", key("courgette"));
none("courgettes", "typed courgettes", key("courgette"));
none("eggplant", "typed eggplant", key("aubergine"));
none("funghi", "typed funghi", key("mushroom"));
none("blue cheese", "typed blue cheese", key("gorgonzola"));
none("seafood", "typed seafood", key("prawns", "salmon", "squid"));
none("peppers", "typed peppers", key("bell_pepper"));
for (const t of ["red bell peppers", "red bell pepper", "I don't eat red bell peppers", "red and green peppers", "capsicum", "peperoni rossi", "peperone rosso", "pimientos"]) none(t, `typed ${t}`, key("bell_pepper"));
none("button mushrooms", "typed button mushrooms", key("mushroom"));
none("onions", "typed onions", key("onion"));
none("olives", "typed olives", key("olives"));
none("I hate mushrooms", "typed I hate mushrooms", key("mushroom"));
none("cilantro", "typed cilantro", word(/coriander/i));
none("spicy, chilli, chili, peperoncino", "the old spicy tick", (r) => r.moods.includes("spicy"));

console.log("\n# Not blocked by mistake");
ok(!out("olives", "Fry in olive oil until golden"), "olives don't block olive oil");
ok(out("olives", "Tuna, olives and tomato"), "olives do block olives");
ok(out("olive oil", "Fry in olive oil"), "olive oil, when they named it, is blocked");
ok(!out("type:pulses", "Green beans with egg"), "pulses don't block green beans");
ok(out("green beans", "Green beans with egg"), "green beans, when named, are blocked");
ok(!out("peppers", "Season with salt and pepper, ground black pepper"), "peppers don't block black pepper");
const bell = "red bell peppers";
for (const t of ["Mexican-Style Chickpea and Pepper Skillet with Melted Mozzarella", "Tomato, Pepper and Egg Stir-Fry", "Peperoni", "Red peppers", "Uses your pepper and chickpeas", "Add the diced pepper and fry"]) ok(out(bell, t), `red bell peppers block "${t}"`);
for (const t of ["Pepper", "Salt and pepper", "Season with pepper.", "Finish with lemon, oil and pepper", "Beef with black pepper", "Spaghetti aglio, olio e peperoncino", "A pinch of pepper", "Pepperoni pizza", "Red onion salad", "Pasta with pecorino and pepper", "Red pepper flakes", "Stir in the parmesan and plenty of pepper. Serve."]) ok(!out(bell, t), `red bell peppers don't block "${t}"`);
{ const lost = R.filter((r) => !r.foods.includes("bell_pepper") && out(bell, text(r)) && !/bell pepper|peppers|red pepper|capsicum|peperonat|ajvar|romesco/i.test(text(r))); ok(!lost.length, `no cookbook dish without peppers is lost ${lost.map((r) => r.title).join(" | ")}`); }
ok(!out("red and green peppers", "Red onion salad"), "a colour alone blocks nothing");
ok(!out("eggs", "Roast eggplant"), "eggs don't block eggplant");
ok(!out("type:seafood", "Oyster mushrooms on toast"), "seafood doesn't block oyster mushrooms");
ok(!out("butter", "Butternut soup with peanut butter"), "butter doesn't block butternut or peanut butter");
ok(!out("type:mushrooms", "Pasta al pomodoro"), "a plain dish stays");
for (const t of TICKS) { const n = R.filter((r) => !out(`type:${t}`, text(r))).length; ok(n / R.length > 0.75, `with ${t} ticked, ${n} of ${R.length} recipes are left`); }
const little = R.filter((r) => r.moods.includes("spicy") && !out("type:spicy_little", text(r))).length;
ok(little > 50 && likesLittleHeat("type:spicy_little"), `a little spice is fine: ${little} spicy recipes stay possible`);
ok(isHot("Thai green curry") && isHot("x", ["spicy"]) && !isHot("Pasta al pomodoro"), "hot dishes are known by name or tag");
ok(Object.keys(TYPES).length === 7 && TICKS.length === 6, "six ticks");

console.log("\n# Taste answers");
const tag = (o: any) => ({ veg: 1, protein: "plant", carb: "refined", fried: false, rich: false, ...o });
ok(quickTastePoints({ weight: "light" }, { kind: "salad", tags: tag({}) }) > quickTastePoints({ weight: "light" }, { kind: "gratin", tags: tag({ rich: true }) }), "light prefers a salad to a rich gratin");
ok(quickTastePoints({ weight: "hearty" }, { kind: "stew", tags: tag({}) }) > quickTastePoints({ weight: "hearty" }, { kind: "salad", tags: tag({}) }), "hearty prefers a stew to a salad");
ok(quickTastePoints({ meat: "rarely" }, { tags: tag({}) }) > quickTastePoints({ meat: "rarely" }, { tags: tag({ protein: "red" }) }), "rarely meat prefers plants");
ok(quickTastePoints({}, { kind: "stew", tags: tag({}) }) === 0, "no answer, no change");
ok(withTastes(DEFAULT_SCORING, { repeat: "new" }).weights.discovery > DEFAULT_SCORING.weights.discovery, "always new: discovery counts more");
ok(QUESTIONS.every((q) => q.options.every((o) => validTaste(q.key, o.v))) && !validTaste("meat", "x"), "only known answers are kept");
console.log(failed ? `\n${failed} FAILED` : "\nAll passed"); if (failed) process.exit(1);
