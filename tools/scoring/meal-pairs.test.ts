// Run: node --experimental-strip-types tools/scoring/meal-pairs.test.ts
import { readFileSync, readdirSync } from "node:fs";
import { mealPairs, pairPoints, withPick } from "../../supabase/functions/_shared/meal-pairs.ts";
import { recipeText } from "../../supabase/functions/_shared/base-recipes.ts";
import { blockedByDislike, dislikeWords } from "../../supabase/functions/_shared/dislikes.ts";
let failed = 0; const ok = (c: boolean, w: string) => { console.log(`${c ? "PASS" : "FAIL"}  ${w}`); if (!c) failed++; };
const d = new URL("../../supabase/recipes/batches/", import.meta.url).pathname;
const R = readdirSync(d).filter((f) => f.endsWith(".json")).flatMap((f) => JSON.parse(readFileSync(d + f, "utf8")).recipes);
const words = dislikeWords("red bell peppers, type:fish"), fine = (r: any) => !words.some((w) => blockedByDislike(recipeText(r, (t) => t), w));
const shown = new Set<string>(); let all = 0, twice = 0, same = 0, bad = 0; const first: string[] = [];
for (let wait = 0; wait < 40; wait++) for (const [a, b] of mealPairs(R, shown, fine)) {
  all++; if (shown.has(a.id) || shown.has(b.id)) twice++; if (a.kind === b.kind || a.cuisine === b.cuisine) same++; if (!fine(a) || !fine(b)) bad++;
  if (first.length < 6) first.push(`${a.title} / ${b.title}`);
  shown.add(a.id); shown.add(b.id);
}
console.log(first.join("\n"));
ok(all === 120 && !twice, `${all} questions in 40 waits, no meal shown twice (${twice})`);
ok(!same && !bad, "always different kinds and cuisines, never a food they avoid");
ok(mealPairs(R, new Set(R.map((r) => r.id)), () => true).length === 0, "nothing left: no question, no repeat");
const book = new Map(R.map((r) => [r.id, r]));
const of = (c: string, k: string) => R.find((r) => r.cuisine === c && r.kind === k)!, thai = of("thai", "curry"), brit = of("british", "roast");
const now = new Date("2026-12-28"), x = (r: any) => ({ title: "x", kind: r.kind, cuisine: r.cuisine, minutes: 20 });
const one = [{ win: thai.id, lose: brit.id, at: "2026-12-28" }];
ok(pairPoints(one, book, x(thai), now) > 0.5 && pairPoints(one, book, x(brit), now) < 0, `a pick leans ideas its way (${pairPoints(one, book, x(thai), now)}, ${pairPoints(one, book, x(brit), now)})`);
const many = Array.from({ length: 30 }, () => one[0]);
ok(pairPoints(many, book, x(thai), now) <= 5 && pairPoints(many, book, x(brit), now) >= -3, "and never decides alone");
ok(pairPoints([], book, x(thai)) === 0 && pairPoints(undefined, book, x(thai)) === 0, "no picks, no change");
ok(withPick(one, { win: brit.id, lose: thai.id, at: "2026-12-29" }).length === 1, "answering again replaces the answer");
if (failed) process.exit(1);
