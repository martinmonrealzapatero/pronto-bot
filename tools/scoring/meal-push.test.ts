// Notification styles. Run: node --experimental-strip-types tools/scoring/meal-push.test.ts
import { readFileSync, readdirSync } from "node:fs";
import { FOOD_KEYS } from "../../supabase/functions/_shared/food-keys.ts";
import { mealPush } from "../../supabase/functions/_shared/meal-push.ts";
import { SENSITIVE } from "../../supabase/functions/_shared/push-text.ts";
let failed = 0;
const ok = (c: boolean, w: string) => { console.log(`${c ? "PASS" : "FAIL"}  ${w}`); if (!c) failed++; };
const d = new URL("../../supabase/recipes/batches/", import.meta.url).pathname;
const R = readdirSync(d).filter((f) => f.endsWith(".json")).flatMap((f) => JSON.parse(readFileSync(d + f, "utf8")).recipes).filter((r) => r.kind !== "dessert");
const label = (k: string) => (FOOD_KEYS.find((f) => f.key === k)?.terms[0] ?? k).toLowerCase();
const all: any[] = []; const used = new Map<string, number>(); const show = new Map<string, string>();
let back = 0, long = 0, bad: string[] = [], liar = 0;
for (let p = 0; p < 40; p++) {
  const recent: string[] = [];
  for (let day = 0; day < 60; day++) {
    const r = R[(p * 131 + day * 37) % R.length]; const foods = r.foods.map(label);
    const mode = (p + day) % 6;
    const dish = mode === 5 && day % 2 ? null : { title: r.title, minutes: r.minutes, moods: r.moods, kind: r.kind, foods, everything: mode === 1, ...(mode === 2 ? { stars: 5 } : {}), ...(mode === 3 ? { unsure: foods[0] } : {}) };
    const out = mealPush({ slot: day % 3 ? "dinner" : "lunch", dish, today: mode === 0 || mode === 5 ? [foods[0]] : [], recent, seed: `${p}:${day}` });
    if (recent.slice(0, 1).includes(out.style)) back++;
    if ([...out.title].length > 40 || [...out.body].length > 90) long++;
    const t = `${out.title} ${out.body}`;
    if (/undefined|null|NaN|\s{2}|your [,.]|the [?.]/.test(t) || SENSITIVE.test(t) || /tonight|night/.test(t) && !(day % 3)) bad.push(t);
    if (/everything|have it all|No shopping/.test(t) && !dish?.everything || /stars/.test(t) && !dish?.stars) liar++;
    if (dish?.unsure && !/still/i.test(t)) liar++;
    used.set(out.style, (used.get(out.style) ?? 0) + 1); if (!show.has(out.style)) show.set(out.style, `${out.title}  |  ${out.body}`);
    recent.unshift(out.style); recent.length = Math.min(6, recent.length); all.push(out);
  }
}
ok(!long, `lengths: ${long} of ${all.length} too long`); ok(!back, `never the same style twice in a row: ${back}`);
ok(!bad.length, `no broken, private or wrong-time text: ${bad.length} ${bad.slice(0, 4).join(" /// ")}`); ok(!liar, `never claims what isn't true: ${liar}`);
ok(used.size >= 30, `${used.size} styles in use`);
for (const [k, t] of show) console.log(`${String(used.get(k)).padStart(4)}  ${k.padEnd(11)} ${t}`);
console.log(failed ? `\n${failed} FAILED` : "\nAll passed"); if (failed) process.exit(1);
