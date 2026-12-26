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
let silent = 0, back = 0, long = 0, bad: string[] = [], liar = 0;
for (let p = 0; p < 40; p++) {
  const recent: string[] = [];
  for (let day = 0; day < 60; day++) {
    const r = R[(p * 131 + day * 37) % R.length]; const foods = r.foods.map(label);
    const mode = (p + day) % 6;
    const dish = mode === 5 && day % 2 ? null : { title: r.title, minutes: r.minutes, moods: r.moods, kind: r.kind, foods, everything: mode === 1, ...(mode === 2 ? { stars: 5 } : {}), ...(mode === 3 ? { unsure: foods[0] } : {}) };
    const out = mealPush({ slot: day % 3 ? "dinner" : "lunch", dish, today: mode === 0 || mode === 5 ? [foods[0]] : [], recent, seed: `${p}:${day}` });
    if (!out) { silent++; continue; }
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
ok(silent < all.length * 0.03, `a dish or a food to use nearly always has a wording: ${silent} without`);

// Low kitchens (Martin, 26 Dec): the real picker, day after day, two meals a day.
import { pickBase } from "../../supabase/functions/_shared/base-recipes.ts";
import { closest, pairOf, plainFood, tierOf } from "../../supabase/functions/_shared/starter-pick.ts";
for (const n of ["Gluten-free fusilli", "Lactose-free mozzarella", "Vegan burger"]) ok(!SENSITIVE.test(foodWord(n)) && foodWord(n).length > 3, `"${n}" reads "${foodWord(n)}"`);
import { foodWord } from "../../supabase/functions/_shared/meal-push.ts";
type K = { name: string; food_group: string; days: number; staple: boolean };
const F = (name: string, food_group = "pantry", days = 90): K => ({ name, food_group, days, staple: false });
const kitchens: Record<string, K[]> = {
  "Martin 26 Dec": [F("Grated Grana Padano", "dairy", 3), F("Zitone pasta"), F("Mixed dry pasta"), F("Apricot juice", "drink"), F("Tuna in water"), F("Taralli"), F("Fusilli"), F("Mezze penne"), F("Microwave popcorn"), F("English breakfast tea", "drink")],
  "eggs and bread": [F("Eggs", "eggs", 12), F("Sliced bread", "bakery", 3)],
  "rice and beans": [F("Basmati rice"), F("Borlotti beans")],
  "one courgette": [F("Courgettes", "fruit_veg_hardy", 4)],
  "ravioli only": [F("Pumpkin ravioli", "fresh_pasta", 5)],
  "tea and popcorn": [F("English breakfast tea", "drink"), F("Microwave popcorn")],
};
const GENERAL = /turns (?:them|it) into|mood for|Pronto is ready when|your call|Something new from/;
for (const unsure of [false, true]) for (const [who, k] of Object.entries(kitchens)) {
  const recent: string[] = []; const seen: { day: number; id: string }[] = []; const lines: string[] = []; let none = 0, wrong: string[] = []; const tiers = new Map<string, number>();
  let shopDay = -9, bought = -9;
  for (let t = 0; t < 28; t++) {
    const day = t >> 1, slot = t % 2 ? "dinner" as const : "lunch" as const;
    const picks = pickBase(R, k, { slot, minutes: 15, request: "", mood: "anything", allowBuying: false, wide: true, avoidTitles: seen.filter((s) => day - s.day < 2).map((s) => R.find((r) => r.id === s.id).title),
      isOut: (x) => / ; spicy$/.test(x), allergenWord: (x) => x, day: `2026-12-${10 + day}` }, 400);
    const best = closest(picks.filter((b) => tierOf(b) !== "need" || !unsure), new Set(seen.filter((s) => day - s.day < 10).map((s) => s.id)), t - bought >= 6)[0];
    if (best?.missing.length) { if (t - bought < 6) wrong.push("asks to buy again within 3 days"); bought = t; }
    let out; let what = "none";
    if (best) {
      what = tierOf(best)!; const used = [...best.have, ...best.standIns].map((h) => foodWord(k[h.index].name));
      const swap = best.standIns[0] && { have: foodWord(k[best.standIns[0].index].name), for: plainFood(best.standIns[0].key).replace(/^an? /, "") };
      const need = best.missing[0] && plainFood(best.missing[0]);
      out = mealPush({ slot, today: [], recent, seed: `${who}${t}`, dish: { title: best.recipe.title, minutes: best.recipe.minutes, moods: best.recipe.moods, kind: best.recipe.kind, foods: used, everything: false, ...(unsure ? { unsure: used[0] } : {}), ...(swap ? { swap } : {}), ...(need ? { need } : {}) } });
      seen.push({ day, id: best.recipe.id });
      if (out && need && !out.title.concat(out.body).includes(need)) wrong.push(`hides ${need}: ${out.title} | ${out.body}`);
    } else {
      const pair = pairOf(k, t); const shop = day >= shopDay + 4;
      out = mealPush({ slot, today: [], recent, seed: `${who}${t}`, dish: null, fallback: { pair: pair.map((f) => foodWord(f.name)), unsure, ...(who.startsWith("Martin") ? { loved: "Beef burger with rocket and fried egg" } : {}), ...(shop ? { lastReceipt: "29 November" } : {}) } });
      if (out && /receipt/.test(out.body)) shopDay = day;
    }
    tiers.set(what, (tiers.get(what) ?? 0) + 1);
    if (!out) { none++; continue; }
    const text = `${out.title} ${out.body}`;
    if (GENERAL.test(text) || /undefined|null|NaN/.test(text) || SENSITIVE.test(text) || [...out.title].length > 40 || [...out.body].length > 90) wrong.push(text);
    if (unsure && !out.body.includes("receipt") && !/still|favourite|next shop|if they're/i.test(text)) wrong.push(`too sure: ${text}`);
    if (out.style === recent[0]) wrong.push(`twice in a row: ${text}`);
    recent.unshift(out.style); recent.length = Math.min(6, recent.length); lines.push(`${slot.padEnd(6)} [${what}] ${out.title}  |  ${out.body}`);
  }
  ok(!wrong.length, `${who}${unsure ? " (unsure)" : ""}: ${[...tiers].map(([a, n]) => `${a} ${n}`).join(", ")}, silent ${none} of 28 ${wrong.slice(0, 3).join(" /// ")}`);
  if (process.argv[2] === "show") lines.slice(0, 14).forEach((l) => console.log("      " + l));
}
console.log(failed ? `\n${failed} FAILED` : "\nAll passed"); if (failed) process.exit(1);
