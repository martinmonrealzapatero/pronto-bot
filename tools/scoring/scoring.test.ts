// Behaviour tests and stability check for _shared/scoring.ts (Martin, 2 Dec: "test them").
// Run: node --experimental-strip-types tools/scoring/scoring.test.ts
// Every number printed here is computed; nothing is typed in by hand.
import { balanceScore, choose, DEFAULT_SCORING, lovedCuisines, needs, withGoals, quickMinutes, timeLimit, type Candidate, type Context, type Scoring, type Tags } from "../../supabase/functions/_shared/scoring.ts";

let failed = 0;
const ok = (cond: boolean, what: string) => { console.log(`${cond ? "PASS" : "FAIL"}  ${what}`); if (!cond) failed++; };
const T = (veg: 0 | 1 | 2, protein: Tags["protein"], carb: Tags["carb"], fried = false, rich = false): Tags => ({ veg, protein, carb, fried, rich });
const C = (title: string, minutes: number, kind: string, cuisine: string, main: string, tags: Tags, foodsDays: (number | null)[]): Candidate =>
  ({ title, minutes, kind, cuisine, main, tags, foodsDays });
const week = (share: number) => Array.from({ length: 10 }, (_, i) => ({ kind: ["pasta", "burger", "salad", "soup", "stir_fry"][i % 5], cuisine: ["italian", "american", "greek", "italian", "chinese"][i % 5], main: "x", balanced: i < share * 10, daysAgo: i % 7, eaten: true }));
const ctx = (o: Partial<Context>): Context => ({ urgentDays: [1, 1, 1, 1, 1, 3], week: week(0.55), mood: "anything", typedRequest: false, weekend: false, lazy: false, favourites: [], cooked: [], limit: 30, ...o });

// The snapshot kitchen's candidates (burger, chicken, mince, prawns at 1 day left), plus milk today.
const base = [
  C("Greek-style prawns in tomato with salad", 20, "fish_plate", "greek", "prawns", T(2, "fish", "refined"), [1]),
  C("Spanish potato tortilla with chicken", 30, "omelette", "spanish", "chicken", T(1, "poultry", "potato"), [1]),
  C("Mexican-style beef tacos with avocado", 20, "tacos", "mexican", "mince", T(1, "red", "refined"), [1, 2]),
  C("Smash burger with fried egg", 15, "burger", "american", "burger", T(1, "red", "refined", true), [1]),
  C("Chicken wings with crispy potatoes", 30, "meat_plate", "american", "chicken", T(0, "poultry", "potato", true), [1]),
  C("Tortellini in vegetable soup", 15, "soup", "italian", "tortellini", T(1, "processed", "refined", false, true), [3, 3]),
];
const milk = [
  C("Chicken, spinach and potato chowder", 25, "soup", "american", "chicken", T(2, "poultry", "potato"), [0, 1, 3]),
  C("Spinach and pea frittata with rocket", 20, "omelette", "italian", "eggs", T(2, "egg", "none"), [0, 3]),
  C("Beef and pea pasta bake with béchamel", 45, "gratin", "italian", "mince", T(1, "red", "refined", false, true), [0, 1]),
];

console.log("\n# Hard rules and fixed rules");
ok([15, 20, 30, 45, 60].map(quickMinutes).join(",") === "10,10,15,20,20", `Quick relative to Profile time: 15→${quickMinutes(15)}, 20→${quickMinutes(20)}, 30→${quickMinutes(30)}, 45→${quickMinutes(45)}, 60→${quickMinutes(60)}`);
ok(timeLimit({ typed: 12, quick: true, usual: 45 }) === 12 && timeLimit({ quick: true, usual: 15 }) === 10 && timeLimit({}) === 30, "time limit order: typed, then Quick, then usual (default 30)");
{
  const r = choose([...base, ...milk], ctx({ urgentDays: [0, 1, 1, 1, 1, 3] }));
  ok(r.picked.every((x) => x.minutes <= 30) && r.dropped.some((d) => d.title.startsWith("Beef and pea pasta bake")), "nothing over the time limit is shown; the 45-min bake is dropped before scoring");
  ok(r.picked.filter((x) => x.usesToday).length >= 2, `milk expires today: ${r.picked.filter((x) => x.usesToday).length} of ${r.picked.length} shown ideas use it (need 2+)`);
  ok(new Set(r.picked.map((x) => x.kind)).size === r.picked.length, "no two shown ideas of the same kind");
}
{
  const strict = choose([...base, ...milk], ctx({ urgentDays: [0, 1], limit: 15 }));
  ok(strict.picked.every((x) => x.minutes <= 15), `15-min limit: shown ${strict.picked.map((x) => `${x.title} (${x.minutes})`).join("; ")}`);
}

console.log("\n# Health only ever helps, and the request wins");
const avgBalance = (xs: Candidate[]) => xs.reduce((a, x) => a + balanceScore(x.tags), 0) / xs.length;
{
  const noHealth: Scoring = { ...DEFAULT_SCORING, balancedMin: 0, weights: { ...DEFAULT_SCORING.weights, health: 0 } };
  for (const share of [0.2, 0.55, 0.8, 1.0]) {
    const withH = choose(base, ctx({ week: week(share) })).picked;
    const without = choose(base, ctx({ week: week(share) }), 3, noHealth).picked;
    ok(avgBalance(withH) >= avgBalance(without) - 1e-9, `week ${Math.round(share * 100)}% balanced: health never lowers the balance of what's shown (${avgBalance(withH).toFixed(2)} vs ${avgBalance(without).toFixed(2)} with health off)`);
  }
  const bad = choose(base, ctx({ week: week(0.2) })).picked, good = choose(base, ctx({ week: week(0.8) })).picked;
  ok(avgBalance(bad) >= avgBalance(good) - 1e-9, `a bad week leans at least as balanced as a good week (${avgBalance(bad).toFixed(2)} vs ${avgBalance(good).toFixed(2)})`);
  // A discriminating pair: the balanced idea is a little less new; the other is fried and rich but new.
  const fresh = C("Prawn and vegetable stir-fry", 20, "stir_fry", "chinese", "prawns", T(2, "fish", "refined"), [1]);
  const heavy = C("Cheesy fried beef quesadilla", 20, "quesadilla", "mexican", "mince", T(0, "red", "refined", true, true), [1]);
  const seenChinese = [{ kind: "rice", cuisine: "chinese", daysAgo: 8, eaten: false }];
  const pick1 = (share: number, s?: Scoring) => choose([fresh, heavy], ctx({ week: [...week(share), ...seenChinese] }), 1, s).picked[0].title;
  ok(pick1(0.2) === fresh.title, `bad week (20%): picks the balanced idea (${pick1(0.2)})`);
  ok(pick1(0.2, noHealth) === heavy.title, `same week with health switched off: the other idea wins (${pick1(0.2, noHealth)}), so health is what tipped it`);
  ok([0.6, 0.8, 1.0].every((sh) => balanceScore(choose([fresh, heavy], ctx({ week: [...week(sh), ...seenChinese] }), 1).picked[0].tags) >= balanceScore(choose([fresh, heavy], ctx({ week: [...week(sh), ...seenChinese] }), 1, noHealth).picked[0].tags)),
    "good weeks (60-100%): health never makes the pick less balanced than with health off");
  const nReq = needs(ctx({ typedRequest: true, mood: "custom", week: week(0.2) }));
  const nAny = needs(ctx({ week: week(0.2) }));
  ok(nReq.health === nAny.health / 2, `a typed request halves the health need (${nAny.health} → ${nReq.health})`);
  ok(needs(ctx({ week: week(1.0) })).health === DEFAULT_SCORING.healthFloor, `a fully balanced week: health need stays at its floor (${DEFAULT_SCORING.healthFloor}, never negative)`);
}

console.log("\n# Use-up keeps its large weight");
{
  const a = C("Idea A", 20, "stir_fry", "thai", "x", T(1, "poultry", "refined"), [0]);
  const b = C("Idea B", 20, "salad", "korean", "y", T(1, "poultry", "refined"), [null]);
  const c0 = ctx({ urgentDays: [0], week: [{ kind: "salad", cuisine: "thai", daysAgo: 1, eaten: true, balanced: true }] });
  const r = choose([a, b], c0, 1);
  ok(r.picked[0].title === "Idea A", "a food expiring today beats an otherwise equal idea that's more varied and new");
}

console.log("\n# Onboarding answers (24 Dec)");
{
  const V = (t: string, kind: string, cu: string, tags: Tags, days: (number | null)[] = [3], difficulty = "easy") => ({ ...C(t, 20, kind, cu, t, tags, days), difficulty });
  const ok3 = T(2, "poultry", "refined"), poor = T(0, "processed", "refined", true);
  const thai = V("Thai bowl", "bowl", "thai", ok3), greek = V("Greek plate", "meat_plate", "greek", ok3);
  const one = (o: Partial<Context>, xs = [greek, thai]) => choose(xs, ctx({ week: [], ...o }), 1).picked[0].title;
  ok(one({ loved: lovedCuisines(["asian"]) }) === "Thai bowl" && one({ loved: lovedCuisines(["mediterranean"]) }) === "Greek plate", "a cuisine they love wins between equal dishes");
  ok(needs(ctx({ loved: ["thai"], specific: true })).cuisine === 0, "asking for something specific switches the loved-cuisine points off");
  ok(needs(ctx({ loved: ["thai"], ratings: 10 })).cuisine === 5, "after 10 ratings the onboarding cuisines count half");
  const four = [V("Burger", "burger", "american", poor, [1]), V("Pizza", "pizza", "italian", poor, [1]), V("Hot dog", "sandwich", "american", poor, [1]), V("Lentil soup", "soup", "french", T(2, "plant", "whole")), V("Fish and veg", "fish_plate", "greek", T(2, "fish", "none"))];
  const n = (s: Scoring) => choose(four, ctx({ week: [], urgentDays: [1, 3] }), 3, s).picked.filter((x) => balanceScore(x.tags) >= 7).length;
  ok(n(DEFAULT_SCORING) >= 1 && n(withGoals(DEFAULT_SCORING, ["healthier"])) >= 2, `balanced dishes shown: ${n(DEFAULT_SCORING)} normally, ${n(withGoals(DEFAULT_SCORING, ["healthier"]))} with the healthier goal`);
  const today = four.slice(0, 2).map((x) => ({ ...x, foodsDays: [0] })).concat(four.slice(2) as any);
  const r = choose(today as any, ctx({ week: [], urgentDays: [0, 3] }), 3, withGoals(DEFAULT_SCORING, ["healthier"])).picked;
  ok(r.filter((x) => x.usesToday).length >= 2, "the healthier goal never takes away the 2 dishes that use food expiring today");
}
console.log("\n# Stability: each weight moved ±20%, do the shown ideas change?");
const scenarios: [string, Candidate[], Context][] = [
  ["1 ordinary Anything", base, ctx({})],
  ["2 bad week + milk today", [...base, ...milk], ctx({ urgentDays: [0, 1, 1, 1, 1, 3], week: week(0.2) })],
  ["3 good week + comfort request", base, ctx({ week: week(0.8), typedRequest: true, mood: "custom" })],
];
const key = (xs: Candidate[]) => xs.map((x) => x.title).sort().join(" | ");
let flips = 0, runs = 0;
for (const [name, cs, c] of scenarios) {
  const ref = key(choose(cs, c).picked);
  for (const f of Object.keys(DEFAULT_SCORING.weights) as (keyof Scoring["weights"])[]) {
    for (const m of [0.8, 1.2]) {
      const s: Scoring = { ...DEFAULT_SCORING, weights: { ...DEFAULT_SCORING.weights, [f]: DEFAULT_SCORING.weights[f] * m } };
      const got = key(choose(cs, c, 3, s).picked);
      runs++;
      if (got !== ref) { flips++; console.log(`  changes: scenario ${name}, ${f} ×${m}: ${got}`); }
    }
  }
}
console.log(`  ${runs - flips} of ${runs} nudges leave the shown ideas unchanged`);
ok(flips / runs <= 0.15, "at most 15% of ±20% nudges change what's shown (stable, not knife-edge)");

// A photo of that very dish (Martin, 27 Dec): it decides between similar ideas, never over the time limit or food going off today.
{
  const t = T(1, "poultry", "refined"), pic = (c: Candidate) => ({ ...c, pictured: true });
  const four = [C("A", 20, "rice", "thai", "a", t, [3]), C("B", 20, "soup", "greek", "b", t, [3]), C("C", 20, "salad", "french", "c", t, [3]), pic(C("D", 20, "curry", "indian", "d", t, [4]))];
  ok(choose(four, ctx({ urgentDays: [3, 3, 3, 4] })).picked[0].title === "D", "an idea with its own photo comes first among similar ones");
  ok(!choose([...four, pic(C("Slow", 90, "stew", "irish", "s", t, [3]))], ctx({})).picked.some((x) => x.title === "Slow"), "a photo never beats the time limit");
  const today = choose([C("Today 1", 20, "rice", "thai", "a", t, [0]), C("Today 2", 20, "soup", "greek", "b", t, [0]), pic(four[0]), pic(four[2]), four[3]], ctx({ urgentDays: [0, 3, 4] })).picked;
  ok(today.filter((x) => x.usesToday).length === 2, "2 ideas still use the food going off today");
}

console.log(failed ? `\n${failed} FAILED` : "\nAll scoring tests passed.");
if (failed) process.exit(1);
