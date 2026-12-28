// "Which would you rather eat?": two meals side by side while dishes load, once there is nothing
// left to ask about the kitchen (Martin, 28 Dec 2026). Never the same meal twice. What they pick
// leans later ideas toward meals like it, in code only: kept encrypted with the quick taste
// answers (participants.tastes) and never sent to the AI. Pure: tested in tools/scoring/meal-pairs.test.ts.
import type { BaseRecipe } from "./base-recipes.ts";
import { alike, type Idea, type Rated } from "./taste.ts";

export type Pick = { win: string; lose: string; at: string }; // cookbook ids and the day
export const PAIRS = 3, KEEP = 60;
const like = (r: BaseRecipe): Rated => ({ title: r.title, stars: 4, tags: [], daysAgo: 0, kind: r.kind, cuisine: r.cuisine, base: r.id, protein: r.protein, rich: r.rich, fried: r.fried });
const idea = (r: BaseRecipe): Idea => ({ title: r.title, base: r.id, kind: r.kind, cuisine: r.cuisine, minutes: r.minutes, tags: { veg: r.veg ?? 1, protein: r.protein ?? "none", carb: r.carb ?? "none", fried: !!r.fried, rich: !!r.rich } });
// Meals someone would weigh up for lunch or dinner: no breakfasts, dips or desserts.
const MEAL = (r: BaseRecipe) => !["porridge", "dessert", "dip", "pancakes", "toast"].includes(r.kind) && !r.moods?.includes("breakfast") && r.title.length <= 60;

// Pairs of really different meals (another cuisine and another kind), from the cuisines and kinds
// asked least so far. shown: every meal already in a question, answered or not. ok: not a food they avoid.
export function mealPairs(book: BaseRecipe[], shown: Set<string>, ok: (r: BaseRecipe) => boolean, n = PAIRS, rand: () => number = Math.random): [BaseRecipe, BaseRecipe][] {
  const count = new Map<string, number>();
  const add = (r: BaseRecipe) => [r.kind, r.cuisine].forEach((k) => count.set(k, (count.get(k) ?? 0) + 1));
  book.filter((r) => shown.has(r.id)).forEach(add);
  const names = new Set(book.filter((r) => shown.has(r.id)).map((r) => r.title.toLowerCase()));
  let left = book.filter((r) => !shown.has(r.id) && !names.has(r.title.toLowerCase()) && MEAL(r) && ok(r)).map((r) => ({ r, x: rand() }));
  const best = (from: typeof left) => from.map((c) => ({ c, v: (count.get(c.r.kind) ?? 0) + (count.get(c.r.cuisine) ?? 0) + c.x }))
    .sort((a, b) => a.v - b.v)[0]?.c;
  const out: [BaseRecipe, BaseRecipe][] = [];
  while (out.length < n) {
    const a = best(left);
    if (!a) break;
    left = left.filter((c) => c !== a);
    const b = best(left.filter((c) => c.r.kind !== a.r.kind && c.r.cuisine !== a.r.cuisine && alike(like(a.r), idea(c.r)) < 0.25));
    if (!b) continue;
    left = left.filter((c) => c !== b && c.r.title.toLowerCase() !== a.r.title.toLowerCase());
    add(a.r); add(b.r);
    out.push([a.r, b.r]);
  }
  return out;
}

// Points for one idea, -3 to 5 on the 0 to 100 scale of scoring.ts: enough to settle a close call,
// never to beat food going off today. Passing over a meal isn't disliking it, so it counts half.
// A pick counts half after 60 days, as ratings do.
export function pairPoints(picks: Pick[] | undefined, book: Map<string, BaseRecipe>, x: Idea, today = new Date()): number {
  let v = 0, n = 0;
  for (const p of picks ?? []) {
    const win = book.get(p.win), lose = book.get(p.lose);
    if (!win || !lose) continue;
    const w = Math.pow(0.5, Math.max(0, (today.getTime() - Date.parse(p.at)) / 86400000) / 60);
    const a = alike(like(win), x), b = alike(like(lose), x);
    v += w * (a - b / 2); n += w * Math.max(a, b / 2);
  }
  return Math.round(Math.max(-3, Math.min(5, 8 * v / (n + 2))) * 10) / 10;
}
export const withPick = (picks: Pick[] | undefined, p: Pick): Pick[] => [...(picks ?? []).filter((q) => !(q.win === p.win && q.lose === p.lose) && !(q.win === p.lose && q.lose === p.win)), p].slice(-KEEP);
