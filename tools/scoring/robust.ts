// How good are the weights? (Martin, 24 Dec 2026.) Made-up people cook from made-up kitchens for 14
// dinners. Each has tastes the scoring can't see; the only things it knows are the onboarding
// answers. Many weight sets are tried and compared on what matters to a person. No AI calls:
// the ideas are cookbook dishes that fit the kitchen (and some that aren't on the list).
// Run: node --experimental-strip-types tools/scoring/robust.ts
import { readFileSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { pickBase } from "../../supabase/functions/_shared/base-recipes.ts";
import { FOOD_KEYS } from "../../supabase/functions/_shared/food-keys.ts";
import * as sc from "../../supabase/functions/_shared/scoring.ts";
const root = new URL("../../", import.meta.url).pathname, d = root + "supabase/recipes/batches/";
const tags = JSON.parse(execFileSync("python3", ["-c", `
import json,sys,glob; sys.path.insert(0,'${root}supabase/recipes'); sys.dont_write_bytecode=True
from tags import auto_tags
P={f['key'] for f in json.load(open('${root}supabase/recipes/foods.json'))['foods'] if f['group']=='Produce'}
print(json.dumps({r['id']:auto_tags(r,P) for f in glob.glob('${d}*.json') for r in json.load(open(f))['recipes']}))`]).toString());
const R = readdirSync(d).filter((f) => f.endsWith(".json")).flatMap((f) => JSON.parse(readFileSync(d + f, "utf8")).recipes).map((r: any) => ({ ...r, ...tags[r.id] }));
const OVEN = new Set(R.filter((r: any) => r.technique === "oven" || /\boven\b|\bbake|\d°C/i.test(r.steps.join(" "))).map((r: any) => r.id));
let seed = Number(process.env.SEED ?? 1);
const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(6.2832 * rnd());
const pick = (xs: any[], n: number) => { const a = [...xs], o: any[] = []; while (n-- && a.length) o.push(a.splice(Math.floor(rnd() * a.length), 1)[0]); return o; };
const G: any = { Produce: "fruit_veg_hardy", "Dairy and eggs": "dairy", "Meat and fish": "raw_meat", Deli: "cured_meat", "Fresh pasta and bread": "bread" };
const FRESH = FOOD_KEYS.filter((f) => G[f.group] && !["garlic", "parsley", "basil", "lemon", "onion", "eggs"].includes(f.key));
const BASIC = ["garlic", "onion", "rice", "dry_pasta", "lemon", "eggs", "passata"].map((k) => FOOD_KEYS.find((f) => f.key === k)!);
const nm = (f: any) => f.label.replace(/\s*\(.*?\)/, "").split(" / ")[0];

type Person = { groups: string[]; love: Map<string, number>; novelty: number; lazy: number; health: number; waste: number; tired: number; feel: number; goals: string[]; minutes: number; oven: boolean; days: any[][]; dueToday: boolean[]; noise: number[][] };
const GROUPS = Object.keys(sc.CUISINE_GROUPS), ALLC = [...new Set(R.map((r: any) => r.cuisine))] as string[];
function person(): Person {
  const groups = pick(GROUPS, [1, 1, 2, 2, 3][Math.floor(rnd() * 5)]);
  const loved = sc.lovedCuisines(groups);
  // What they said is a good but imperfect guide to what they like.
  const love = new Map(ALLC.map((c) => [c, (loved.includes(c) ? 0.9 : 0) + 0.45 * gauss()]));
  const health = Math.max(0, 0.5 + 0.5 * gauss()), waste = Math.max(0, 0.5 + 0.4 * gauss()), lazy = Math.max(0, 0.6 + 0.5 * gauss());
  const goals = [["healthier", health], ["less_waste", waste], ["less_thinking", lazy]].sort((a: any, b: any) => b[1] - a[1]).slice(0, 1 + Math.floor(rnd() * 2)).map((x) => x[0] as string);
  const minutes = [15, 30, 30, 45][Math.floor(rnd() * 4)], oven = rnd() < 0.75;
  const days: any[][] = [], dueToday: boolean[] = [], noise: number[][] = [];
  for (let day = 0; day < 14; day++) {
    const due = rnd() < 0.4; dueToday.push(due);
    const fresh = pick(FRESH, 6 + Math.floor(rnd() * 5));
    const k = [...fresh.map((f, n) => ({ name: nm(f), food_group: G[f.group], days: n === 0 && due ? 0 : 1 + Math.floor(rnd() * 8), staple: false })),
      ...BASIC.filter((b) => !fresh.includes(b)).map((b) => ({ name: nm(b), food_group: "pantry", days: null, staple: true }))];
    const base = pickBase(R, k as any, { slot: "dinner", minutes, request: "", mood: "anything", allowBuying: false, avoidTitles: [], isOut: () => false, allergenWord: (t) => t, day: `d${day}-${seed}`, skip: (r: any) => !oven && OVEN.has(r.id), boost: (r: any) => loved.includes(r.cuisine) ? 2 : 0 } as any, 10);
    const own = pick(pickBase(R, k as any, { slot: "dinner", minutes, request: "", mood: "anything", allowBuying: false, avoidTitles: base.map((b) => b.recipe.title), isOut: () => false, allergenWord: (t) => t, day: `o${day}-${seed}`, skip: (r: any) => !oven && OVEN.has(r.id) } as any, 10), 3);
    const c = (x: any, b: boolean) => ({ title: x.recipe.title, minutes: Math.max(5, Math.round(x.recipe.minutes * (0.85 + 0.3 * rnd()) / 5) * 5), kind: x.recipe.kind, cuisine: x.recipe.cuisine, main: x.recipe.foods[0], difficulty: x.recipe.difficulty,
      tags: { veg: x.recipe.veg, protein: x.recipe.protein, carb: x.recipe.carb, fried: x.recipe.fried, rich: x.recipe.rich }, foodsDays: [...x.have, ...x.standIns].map((h: any) => k[h.index].days), base: b ? x.recipe.id : undefined });
    const cands = [...pick(base, 5).map((x) => c(x, true)), ...own.slice(0, 2).map((x) => c(x, false))].slice(0, 6);
    days.push(cands); noise.push(cands.map(() => 0.35 * gauss()));
  }
  return { groups, love, novelty: 0.3 * gauss(), lazy, health, waste, tired: 0.5 + 0.3 * rnd(), feel: lazy > 0.9 ? 0 : lazy < 0.3 ? 2 : 1, goals, minutes, oven, days, dueToday, noise };
}
const N = Number(process.env.N ?? 240);
export const PEOPLE = Array.from({ length: N }, person);

export type Out = { appeal: number; hit: number; waste: number; soon: number; balanced: number; redOk: number; repeat: number; cuisines: number; loved: number; satisfied: number; book: number };
export function run(s0: sc.Scoring, people = PEOPLE, useGoals = true): Out {
  let shown = 0, hit = 0, meals = 0, best = 0, dueN = 0, dueUsed = 0, bal = 0, red = 0, rep = 0, cui = 0, lov = 0, sat = 0, soon = 0, soonN = 0, book = 0, bookN = 0;
  for (const p of people) {
    const s = useGoals ? sc.withGoals(s0, p.goals) : s0, loved = sc.lovedCuisines(p.groups);
    const week: any[] = [], cooked: string[] = [], favs: string[] = []; const seen = new Set<string>(); let redN = 0;
    p.days.forEach((all, day) => {
      const cands = all.map((x, i) => ({ ...x, u: p.noise[day][i] })).filter((x) => !week.some((m) => day - m.day < 4 && m.title === x.title));
      if (!cands.length) return;
      const w = week.map((m) => ({ ...m, daysAgo: day - m.day }));
      const ctx: any = { urgentDays: cands.flatMap((x) => x.foodsDays), week: w, mood: "anything", typedRequest: false, weekend: day % 7 > 4, lazy: false, favourites: favs, cooked, limit: p.minutes, loved, feel: p.feel, ratings: 0 };
      const got = sc.choose(cands as any, ctx, 3, s).picked as any[];
      if (!got.length) return;
      // What this person really feels about a dish (hidden from the scoring).
      const u = (x: any) => {
        const last = w.filter((m) => m.eaten && m.daysAgo <= 5);
        return p.love.get(x.cuisine)! + x.u + (cooked.includes(x.title.toLowerCase()) ? -p.novelty : p.novelty)
          - p.tired * (Number(last.some((m) => m.kind === x.kind)) + 0.7 * Number(last.some((m) => m.main === x.main)) + 0.4 * Math.max(0, last.filter((m) => m.cuisine === x.cuisine).length - 1))
          - p.lazy * (x.minutes / 45 + (x.difficulty === "medium" ? 0.4 : 0)) + p.health * (sc.balanceScore(x.tags) - 6) / 5 + p.waste * (x.usesToday ? 0.6 : 0);
      };
      const us = got.map(u), k = us.indexOf(Math.max(...us)), eat = got[k];
      bookN += got.length; book += got.filter((x) => x.base).length;
      meals++; best += us[k]; if (us[k] > 0.3) hit++;
      shown += got.length; lov += got.filter((x) => loved.includes(x.cuisine)).length;
      if (p.dueToday[day]) { dueN++; if (us[k] > -0.6 && eat.usesToday) dueUsed++; }
      // Of the urgency they could have cooked away tonight (today, tomorrow, the day after), how much went.
      const urg = (x: any) => Math.min(10, x.foodsDays.map((d: any) => sc.urgencyFor(d)).sort((a: number, b: number) => b - a).reduce((t: number, v: number, i: number) => t + (i ? v / 2 : v), 0));
      const most = Math.max(...cands.map(urg)); if (most >= 6) { soonN++; soon += urg(eat) / most; }
      if (sc.balanceScore(eat.tags) >= 7) bal++;
      if (eat.tags.protein === "red" || eat.tags.protein === "processed") redN++;
      if (w.some((m) => m.eaten && m.daysAgo <= 5 && m.kind === eat.kind)) rep++;
      got.forEach((x) => { week.push({ day, title: x.title, kind: x.kind, cuisine: x.cuisine, main: x.main, protein: x.tags.protein, eaten: x === eat, balanced: x === eat ? sc.balanceScore(x.tags) >= 7 : undefined }); seen.add(x.cuisine); });
      cooked.push(eat.title.toLowerCase()); if (us[k] > 1.2) favs.push(eat.title.toLowerCase());
    });
    red += redN / 2; cui += seen.size;
  }
  const n = people.length;
  return { appeal: best / meals, hit: hit / meals, waste: dueUsed / Math.max(1, dueN), soon: soon / Math.max(1, soonN), balanced: bal / meals, redOk: red / n, repeat: rep / meals, cuisines: cui / n, loved: lov / shown, satisfied: sat, book: book / bookN };
}
const pc = (x: number) => (100 * x).toFixed(0) + "%";
export const line = (o: Out) => `likes a dish ${pc(o.hit)} | appeal ${o.appeal.toFixed(2)} | due today eaten ${pc(o.waste)} | urgent food used ${pc(o.soon)} | balanced ${pc(o.balanced)} | red/processed per week ${o.redOk.toFixed(1)} | same kind within 5 days ${pc(o.repeat)} | cuisines ${o.cuisines.toFixed(1)} | loved ${pc(o.loved)}`;
const D = sc.DEFAULT_SCORING;
const W = (use: number, health: number, variety: number, cuisine: number, discovery: number, favourite: number, effort: number, o: Partial<sc.Scoring> = {}): sc.Scoring => ({ ...D, ...o, weights: { use, health, variety, cuisine, discovery, favourite, effort } });

if (process.argv[1]?.endsWith("robust.ts")) {
  console.log(`${N} people, 14 dinners each\n`);
  const old = W(35, 20, 14, 0, 11, 10, 10, { cookbook: 15, balancedMin: 0, healthFloor: 2 });
  console.log("OLD weights             ", line(run(old, PEOPLE, false)));
  console.log("PROPOSED 24 Dec         ", line(run({ ...D, balancedMin: 0 }, PEOPLE, false)));
  console.log("  + 1 balanced dish     ", line(run(D, PEOPLE, false)));
  console.log("  + goals               ", line(run(D)));
  const H = PEOPLE.filter((p) => p.goals.includes("healthier"));
  console.log(`\nOnly the ${H.length} people whose goal is healthier:`);
  console.log("no goal effect          ", line(run(D, H, false)));
  console.log("health weight 20 to 40  ", line(run({ ...D, weights: { ...D.weights, health: 40 } }, H, false)));
  console.log("target 85% only         ", line(run({ ...D, healthTarget: 0.85 }, H, false)));
  console.log("2 of 3 balanced + 85%   ", line(run(D, H, true)));
  const EXTRA: [string, sc.Scoring][] = [["first draft", W(33, 20, 13, 12, 5, 8, 9, { healthFloor: 2 })], ["R1 c12", W(30, 26, 12, 12, 5, 8, 7, { healthFloor: 5 })], ["R2 c8", W(30, 28, 13, 8, 5, 8, 8, { healthFloor: 5 })], ["R3 use34", W(34, 24, 11, 12, 5, 8, 6, { healthFloor: 5 })], ["R4 h30", W(28, 30, 12, 11, 5, 8, 6, { healthFloor: 6 })], ["R5 c15", W(29, 25, 12, 15, 4, 8, 7, { healthFloor: 5 })]];
  for (const [n, s] of EXTRA) console.log(n.padEnd(12), line(run(s)));
  // People who don't care about eating healthily at all: does the extra health weight annoy them?
  const X = PEOPLE.filter((p) => p.health < 0.15);
  console.log(`\n${X.length} people who don't care about health:`);
  for (const [n, s] of [["old", old], ...EXTRA] as [string, sc.Scoring][]) console.log("  " + n.padEnd(12), line(run(s, X)));
  // Search: random weight sets, judged under several opinions of what matters most.
  const T = Number(process.env.T ?? 400), A = PEOPLE.slice(0, N / 2), B = PEOPLE.slice(N / 2);
  const rand = () => { const g = [33, 20, 13, 12, 5, 8, 9].map((m) => m * Math.exp(0.7 * gauss())); const t = g.reduce((a, b) => a + b, 0); return g.map((x) => 100 * x / t); };
  const sets = [{ name: "old", s: old, g: false }, { name: "proposed", s: D, g: true }, ...EXTRA.map(([name, s]) => ({ name, s, g: true })), ...Array.from({ length: T }, (_, i) => { const g = rand(); return { name: "r" + i, s: W(g[0], g[1], g[2], g[3], g[4], g[5], g[6], { cookbook: Math.round(25 * rnd()), healthFloor: Math.round(8 * rnd()) }), g: true }; })];
  const views: Record<string, (o: Out) => number> = {};
  const outA = sets.map((x) => run(x.s, A, x.g)), outB = sets.map((x) => run(x.s, B, x.g));
  const norm = (outs: Out[], f: (o: Out) => number) => { const v = outs.map(f), m = v.reduce((a, b) => a + b, 0) / v.length, sd = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length) || 1; return v.map((x) => (x - m) / sd); };
  const score = (outs: Out[]) => {
    const a = norm(outs, (o) => o.hit + 0.2 * o.appeal), w = norm(outs, (o) => o.waste + 2 * o.soon), h = norm(outs, (o) => o.balanced - 0.05 * o.redOk), v = norm(outs, (o) => -o.repeat + 0.02 * o.cuisines);
    const mix = (x: number[]) => outs.map((_, i) => x[0] * a[i] + x[1] * w[i] + x[2] * h[i] + x[3] * v[i]);
    return { even: mix([.25, .25, .25, .25]), liking: mix([.55, .15, .15, .15]), waste: mix([.25, .45, .15, .15]), health: mix([.25, .15, .45, .15]) };
  };
  const sa = score(outA), sb = score(outB); void views;
  const keys = Object.keys(sa) as (keyof typeof sa)[];
  const rank = (v: number[], i: number) => v.filter((x) => x > v[i]).length + 1;
  console.log(`\nRank among ${sets.length} weight sets (1 = best):`);
  for (const k of keys) console.log(k.padEnd(8), "old", rank(sb[k], 0), " proposed", rank(sb[k], 1));
  // Best worst case on group A, checked on group B (people it wasn't chosen on).
  const worst = (m: any) => sets.map((_, i) => Math.min(...keys.map((k) => m[k][i])));
  const wa = worst(sa), wb = worst(sb), order = sets.map((_, i) => i).sort((x, y) => wa[y] - wa[x]);
  for (let i = 0; i < 2 + EXTRA.length; i++) console.log("  " + sets[i].name.padEnd(12), ...keys.map((k) => `${k} ${rank(sb[k], i)}`), "| worst case, new people:", rank(wb, i));
  const top = order.slice(0, 20), avg = (f: (s: sc.Scoring) => number, idx: number[]) => idx.reduce((t, i) => t + f(sets[i].s), 0) / idx.length;
  const bottom = order.slice(-Math.floor(T / 2));
  console.log("\nAverage weights of the 20 most robust sets (all others in brackets):");
  for (const f of Object.keys(D.weights) as sc.Factor[]) console.log("  " + f.padEnd(10), avg((s) => s.weights[f], top).toFixed(0).padStart(3), `(${avg((s) => s.weights[f], bottom).toFixed(0)})   proposed ${D.weights[f]}`);
  console.log("  cookbook  ", avg((s) => s.cookbook, top).toFixed(0).padStart(3), `(${avg((s) => s.cookbook, bottom).toFixed(0)})   proposed ${D.cookbook}`);
  console.log("  health floor", avg((s) => s.healthFloor, top).toFixed(1), `(${avg((s) => s.healthFloor, bottom).toFixed(1)})`);
  console.log("  health points in a normal week", avg((s) => s.weights.health * s.healthFloor / 10, top).toFixed(1), `(${avg((s) => s.weights.health * s.healthFloor / 10, bottom).toFixed(1)})   proposed ${D.weights.health * D.healthFloor / 10}`);
  console.log("top 20 on new people, average worst-case rank", (top.reduce((t, i) => t + rank(wb, i), 0) / 20).toFixed(0));
}
