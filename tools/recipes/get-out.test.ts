// "Also get out" on the dish page (1 Jan 2027). Run: node --experimental-strip-types tools/recipes/get-out.test.ts
import { readFileSync } from "node:fs";
import { getOut, isBasic } from "../../tavola-app/src/lib/get-out.ts";
let failed = 0;
const is = (got: unknown, want: unknown, what: string) => { const c = JSON.stringify(got) === JSON.stringify(want); if (!c) failed++; console.log(`${c ? "PASS" : "FAIL"}  ${what}`, c ? "" : got); };
const full = JSON.parse(readFileSync(new URL("../../supabase/recipes/full.json", import.meta.url), "utf8"));
type V = { ingredients: { name: string }[]; versions: { cards: { parts: { text: string }[] }[] }[] };
const of = (v: V, n = 0) => ({ ingredients: v.ingredients, steps: v.versions[n].cards.map((c) => c.parts.map((p) => p.text).join(" ")) });
const all = ["olive_oil", "salt_pepper"];
const r = (steps: string, ...names: string[]) => ({ ingredients: names.map((name) => ({ name })), steps: [steps] });
is(getOut(of(full["liver-wilted-radicchio"]), ["Veal liver", "Late radicchio"], all), { out: ["olive oil (about 1½ tbsp)", "salt", "pepper"], check: [] }, "veal liver");
is(getOut(of(full["liver-wilted-radicchio"]), [], ["salt_pepper"]), { out: ["salt", "pepper"], check: ["olive oil (about 1½ tbsp)"] }, "oil not ticked");
is(getOut(of(full["liver-wilted-radicchio"]), [], []), { out: [], check: ["olive oil (about 1½ tbsp)", "salt", "pepper"] }, "nothing ticked");
is(getOut(of(full["liver-wilted-radicchio"]), [], null).check, [], "not known yet: no doubt shown");
is(getOut(of(full["yogurt-kiwi-banana-bowl"]), [], all), { out: [], check: [] }, "a sweet bowl needs none");
is(getOut(of(full["hungarian-goulash"]), [], all).out, ["olive oil (about 1 tbsp)", "salt"], "the vegetable isn't the spice");
is(getOut(r("Fry in 1 tbsp sesame oil.", "Sesame oil"), [], all).out, [], "sesame oil is a food of the dish");
is(getOut(r("Fry in 1 tbsp oil.", "Eggs"), ["Extra virgin olive oil"], all).out, [], "their own olive oil is already shown");
is(getOut(r("Heat 1½ tablespoons of olive oil. Season well.", "Courgette", "Salt"), [], all).out, ["olive oil (about 1½ tbsp)", "salt", "pepper"], "an AI recipe");
is(getOut(r("Season with salt.", "Cod"), [], all).out, ["salt"], "season with salt: no pepper");
is(getOut(r("Put it in an oiled dish.", "Cod"), [], all).out, ["olive oil"], "no amount given");
is([..."Salt|Olive oil|Salt and pepper|Black pepper|Bell pepper|Sesame oil|Salted butter|Salmon".split("|")].map(isBasic), [true, true, true, true, false, false, false, false], "what counts as a basic");
// Every recipe and tool version: oil or salt in the steps is always in the line.
let bad = 0, n = 0;
for (const [id, v] of Object.entries(full) as [string, V][]) v.versions.forEach((_, i) => {
  const x = of(v, i), t = x.steps.join(" "), g = getOut(x, [], all).out.join(", "); n++;
  const names = v.ingredients.map((k) => k.name).join(" ");
  if (/\bsalt(ed)?\b/i.test(t) !== /\bsalt\b/.test(g) && !/\bseason/i.test(t)) { bad++; console.log(id, "salt", g); }
  if (/\b(tsp|tbsp)( \w+)? oil\b/.test(t.replace(/sesame oil|chilli oil/g, "")) && !/olive oil \(about/.test(g)) { bad++; console.log(id, "oil", g); }
  if (/pepper$/.test(g) && /pepper/i.test(names) && !/salt and pepper|black pepper|season/i.test(t)) { bad++; console.log(id, "pepper", g); }
});
is(bad, 0, `${n} recipe versions`);
if (failed) { console.log(`FAIL ${failed}`); process.exit(1); }
