// Ranks dishes with no photo and no rejection by how often pickBase lists them over 600 sample kitchens.
// Run: node --experimental-strip-types tools/photos/rank.ts  (first 24 lines after the header = next queue.txt)
import { readFileSync, readdirSync } from "node:fs";
import { pickBase, type BaseRecipe, type KitchenFood } from "../../supabase/functions/_shared/base-recipes.ts";
const R = new URL("../../supabase/recipes/", import.meta.url).pathname;
const recipes: BaseRecipe[] = readdirSync(R + "batches").filter((f) => f.endsWith(".json")).flatMap((f) => JSON.parse(readFileSync(R + "batches/" + f, "utf8")).recipes);
const foods = JSON.parse(readFileSync(R + "foods.json", "utf8")).foods as any[];
const lib = JSON.parse(readFileSync(new URL("library.json", import.meta.url), "utf8"));
const rej = JSON.parse(readFileSync(new URL("rejected.json", import.meta.url), "utf8"));
let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const count: Record<string, number> = {};
const reqs = ["", "", "", "Asian", "Mediterranean", "something light", "comfort food", "Italian"];
for (let n = 0; n < 600; n++) {
  const k: KitchenFood[] = foods.filter(() => rnd() < 0.25).map((f) => ({ name: f.name ?? f.key.replace(/_/g, " "), food_group: f.group, days: rnd() < 0.3 ? Math.floor(rnd() * 4) : 7, staple: false }));
  const picks = pickBase(recipes, k, { slot: rnd() < 0.15 ? "breakfast" : "dinner", minutes: [20, 30, 45, 60][Math.floor(rnd() * 4)], request: reqs[n % reqs.length], mood: "anything", allowBuying: rnd() < 0.3, avoidTitles: [], isOut: () => false, allergenWord: (t) => t, day: `2026-12-${String(1 + (n % 28)).padStart(2, "0")}` } as any);
  for (const p of picks as any[]) { const r = (p.recipe ?? p) as any; count[r.photo_key] = (count[r.photo_key] ?? 0) + 1; }
}
const todo = Object.entries(count).filter(([k]) => !lib[k] && (process.env.MISSING ? (k in rej) : !(k in rej))).sort((a, b) => b[1] - a[1]);
console.log("listed keys", Object.keys(count).length, "todo", todo.length);
console.log(todo.slice(0, Number(process.env.N ?? 30)).map(([k, c]) => `${k} ${c}`).join("\n"));
