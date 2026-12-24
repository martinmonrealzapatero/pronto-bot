// Compares named weight sets on one group of made-up people (robust.ts). SEED=1 T=0 ... prints JSON.
import { run, PEOPLE } from "./robust.ts";
import { DEFAULT_SCORING as D } from "../../supabase/functions/_shared/scoring.ts";
const W = (a: number[], o: any = {}) => ({ ...D, healthFloor: 6, cookbook: 10, balancedMin: 1, ...o, weights: { use: a[0], health: a[1], variety: a[2], cuisine: a[3], discovery: a[4], favourite: a[5], effort: a[6] } });
const first = [33, 20, 13, 12, 5, 8, 9], h25 = [31, 25, 12, 12, 5, 8, 7], h30 = [28, 30, 12, 11, 5, 8, 6];
const sets: [string, any, boolean][] = [
  ["live now", W([35, 20, 14, 0, 11, 10, 10], { cookbook: 15, healthFloor: 2, balancedMin: 0 }), false],
  ["first proposal as shown", W(first, { healthFloor: 2, balancedMin: 0 }), false],
  ["first + promise+goals", W(first, { healthFloor: 2 }), true],
  ["first + promise+goals+floor6", W(first), true],
  ["health 25", W(h25), true], ["health 30", W(h30), true],
  ...[0, 5, 10, 15, 20].map((c) => [`health 25, bonus ${c}`, W(h25, { cookbook: c }), true] as [string, any, boolean]),
];
const H = PEOPLE.filter((p) => p.goals.includes("healthier"));
console.log(JSON.stringify(sets.map(([n, s, g]) => [n, run(s, PEOPLE, g), run(s, H, g).balanced])));
