// Runs the real base-recipe pick (supabase/functions/_shared/base-recipes.ts) for the test harness.
// stdin: {"items": [{name, food_group, use_by_days, is_staple}] in prompt order, "request", "minutes", "mood", "shown", "refused"}
// stdout: the cookbook lines exactly as sendIdeas puts them in the prompt (empty if none).
import { readFileSync, readdirSync } from "node:fs";
import { baseLines, pickBase, type BaseRecipe } from "../../supabase/functions/_shared/base-recipes.ts";
import { mentionsRefused } from "../../supabase/functions/_shared/refusals.ts";

const root = new URL("../../supabase/recipes/batches/", import.meta.url);
const recipes: BaseRecipe[] = readdirSync(root).filter((f) => f.endsWith(".json"))
  .flatMap((f) => JSON.parse(readFileSync(new URL(f, root), "utf8")).recipes);
let raw = "";
process.stdin.on("data", (d) => (raw += d));
process.stdin.on("end", () => {
  const a = JSON.parse(raw);
  const picks = pickBase(recipes, a.items.map((i: any) => ({ name: i.name, food_group: i.food_group, days: i.is_staple ? null : i.use_by_days ?? null, staple: !!i.is_staple })), {
    slot: "dinner", minutes: a.minutes, request: a.request ?? "", mood: a.mood, allowBuying: false, avoidTitles: a.shown ?? [],
    isOut: (t) => (a.refused ?? []).length > 0 && mentionsRefused(t, a.refused), allergenWord: (t) => t, day: a.day ?? "2026-12-02",
  });
  process.stdout.write(baseLines(picks));
});
