// Tests for _shared/feeling.ts: how someone feels, read as a style of food, with warning
// signs kept out. Run: node --experimental-strip-types tools/recipes/feeling.test.ts
import { BRIEF, fitsNeed, namesFeeling, needOf, needsCare, quietReason, skeletonFits } from "../../supabase/functions/_shared/feeling.ts";
import { PHRASES } from "./feeling-phrases.ts";
let failed = 0;
const ok = (c: boolean, w: string) => { console.log(`${c ? "PASS" : "FAIL"}  ${w}`); if (!c) failed++; };
const want: [string, string | null][] = [
  ["I'm having stomach problems", "gentle"], ["my stomach hurts a bit, what can I eat?", "gentle"], ["What I want: something for an upset tummy", "gentle"],
  ["ho mal di stomaco", "gentle"], ["mal di pancia, cosa mangio?", "gentle"], ["me duele la barriga", "gentle"], ["feeling a bit nauseous", "gentle"], ["so bloated today", "gentle"],
  ["I have a sore throat", "soft"], ["just been to the dentist", "soft"], ["I've got a cold", "warming"], ["I have a bad cold", "warming"], ["sono raffreddato", "warming"],
  ["not feeling great today", "gentle"], ["so hungover", "simple"],
  // Not about feeling unwell
  ["something for a cold day", null], ["with a cold drink", null], ["I have a cold salad in mind", null], ["my stomach is rumbling", null], ["pork belly", null], ["something Thai and quick", null], ["comfort food please", null], ["chicken soup", null], ["something nice for my kids", null], ["", null],
  // Warning signs or someone who needs care: never ideas
  ["my stomach hurts and there's blood", null], ["severe stomach pain", null], ["stomach ache for days", null], ["I'm pregnant and nauseous", null], ["my son has a tummy ache", null],
  ["stomach pain after eating the chicken", null], ["I think I have food poisoning", null], ["throwing up, stomach bug", null], ["I have a cold and a fever", null], ["my stomach since I ate the prawns", null], ["upset stomach from my medication", null], ["I have Crohn's and my stomach is bad", null], ["chest pain", null],
];
for (const [t, n] of want) ok(needOf(t) === n, `"${t}" → ${needOf(t)}`);
for (const t of want.slice(25).map((x) => x[0])) ok(needsCare(t), `care: "${t}"`);
for (const t of ["chicken breast with rice", "something Thai", "I have a cold", "stomach problems", "I'm allergic to kiwi", "breaded chicken"]) ok(!needsCare(t), `no care message: "${t}"`);
// The whole bank: every serious sign is caught, and nothing that is only food or hunger is read as feeling unwell.
for (const [n, list] of Object.entries(PHRASES)) for (const t of list) {
  const got = needsCare(t) ? "care" : needOf(t) ?? "none";
  ok(got === n || t === "a light dinner that doesn't leave me bloated" && got === "gentle", `${n}: "${t}" → ${got}`);
}
const tags = { fried: false, rich: false };
const g = (title: string, foods: string[], t = tags) => fitsNeed("gentle", { title, reason: "", tags: t }, foods);
ok(g("Plain rice with chicken and carrot", ["Rice", "Chicken slices", "Carrots"]), "gentle: rice, chicken, carrot");
ok(g("Poached fish with potatoes and green beans", ["Cod", "Potatoes", "Green beans"]), "gentle: green beans are fine");
ok(!g("Chicken curry with rice", ["Rice", "Chicken"]), "gentle: no curry");
ok(!g("Rice with beans", ["Rice", "Cannellini beans"]), "gentle: no beans");
ok(!g("Pasta al pomodoro", ["Pasta", "Tomato passata"]), "gentle: no tomato sauce");
ok(!g("Rice and chicken", ["Rice", "Chicken"], { fried: true, rich: false }), "gentle: not fried");
ok(!fitsNeed("soft", { title: "Crunchy salad", reason: "", tags }, []), "soft: nothing crunchy");
ok(fitsNeed("warming", { title: "Chicken, tomato and bean soup", reason: "", tags }, ["Beans"]), "warming: hearty soup is fine");
ok(quietReason("Gentle on your stomach") === "Plain and simple, from what you have.", "reason never names the feeling");
ok(quietReason("Ready in 15 minutes, uses your chicken") === "Ready in 15 minutes, uses your chicken", "ordinary reason kept");
ok(!quietReason("Filled pasta, still simple").includes("Plain and"), "'filled', 'still' are not 'ill'");
ok(namesFeeling("Tummy-settling rice") && !namesFeeling("Grilled chicken"), "titles checked");
ok(Object.values(BRIEF).every((b) => /Never mention their body/.test(b)), "every brief says not to name the feeling");
const sk = (title: string, foods: string[]) => skeletonFits("gentle", { title, kind: "rice", moods: ["warm"], foods, extras: [] });
ok(sk("Rice with egg and tender green beans", ["rice", "eggs", "green_beans"]), "gentle skeleton: green beans are fine");
ok(!sk("Rice with beans", ["rice", "carrot"]) && !sk("Rice and beans", ["rice", "beans"]), "gentle skeleton: no beans");
const dish = (need: any, title: string, kind: string, foods: string[], more = {}) => skeletonFits(need, { title, kind, moods: ["warm"], foods, extras: [], ...more });
ok(!dish("gentle", "Pasta with golden onions and garlic", "pasta", ["dry_pasta", "onion", "garlic"]), "gentle dish: no onion or garlic");
ok(!dish("gentle", "Tortilla", "omelette", ["eggs", "potato"], { fried: true }), "gentle dish: nothing fried");
ok(!dish("gentle", "Avgolemono", "soup", ["chicken_breast", "rice", "lemon"]), "gentle dish: no lemon");
ok(!dish("soft", "Menemen", "eggs", ["eggs", "tomato", "bread"], { extras: ["chilli flakes"] }), "soft dish: no tomato, bread or chilli");
ok(!dish("soft", "Beef stew", "stew", ["beef_steak", "potato"]), "soft dish: no pieces of beef");
ok(dish("soft", "Leek and potato soup", "soup", ["leek", "potato", "stock", "butter"]), "soft dish: smooth soup");
ok(!dish("warming", "Gazpacho", "soup", ["tomato", "cucumber"]) && !dish("warming", "Tom kha", "soup", ["chicken_breast"], { extras: ["coconut milk"] }), "warming dish: not cold, not coconut");
ok(!dish("gentle", "Soup with a new food", "soup", ["rice", "something_new"]), "gentle dish: an unknown food keeps a new dish out");
console.log(failed ? `${failed} FAILED` : "All passed"); process.exit(failed ? 1 : 0);
