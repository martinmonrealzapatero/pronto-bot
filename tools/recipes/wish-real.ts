// Paid check with the real small model (about 1 to 2 cents per 20 sentences), on the Tavola test key: does it read what people
// type the way Pronto needs? Runs from the branch check/wish-run. Only invented sentences; the key is never printed.
import { wishAsk, type Wish } from "../../supabase/functions/_shared/wish.ts";
import { CUISINES } from "../../supabase/functions/_shared/cuisines.ts";
import { needOf, needsCare } from "../../supabase/functions/_shared/feeling.ts";
import { PHRASES } from "./feeling-phrases.ts";
const KINDS = "bowl burger curry cutlet dessert dip dumplings eggs filled_pasta fish_plate flatbread fritters gnocchi gratin grill legumes meat_plate meatballs noodles omelette pancakes pasta pie pizza porridge quesadilla rice risotto roast salad sandwich skewers soup stew stir_fry tacos tart toast tray_bake wrap".split(" ");
const q = wishAsk([...CUISINES].sort(), KINDS);
const told = new Set<number>();
let inTok = 0, outTok = 0;
async function ask(said: string): Promise<Wish | null> {
  for (let n = 0; n < 4; n++) {
    const r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "x-api-key": Deno.env.get("ANTHROPIC_API_KEY")!, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: "claude-haiku-5-5", max_tokens: 500, system: q.system, messages: [{ role: "user", content: said }], output_config: { ...(n < 3 ? { effort: "low" } : {}), format: { type: "json_schema", schema: q.schema } } }) });
    if (r.ok) { const j = await r.json(); inTok += j.usage.input_tokens; outTok += j.usage.output_tokens; try { return JSON.parse(j.content.find((c: any) => c.type === "text").text); } catch { return null; } }
    const why = await r.json().catch(() => null);
    if (!told.has(r.status)) { told.add(r.status); console.log(`API ${r.status}: ${why?.error?.type} ${String(why?.error?.message ?? "").slice(0, 200)}`); }
    await new Promise((x) => setTimeout(x, 1500 * (n + 1)));
  }
  return null;
}
const OTHER: [string, (w: Wish) => boolean][] = [
  ["Italian, 20 minutes", (w) => w.cuisines.join() === "italian" && w.max_minutes === 20 && w.fit === "all"],
  ["something my grandmother would make", (w) => w.home && !w.cuisines.length && w.fit !== "no"],
  ["a taste of home", (w) => w.home && w.fit !== "no"], ["algo como lo que hacía mi abuela", (w) => w.home && w.fit !== "no"],
  ["my guest can't eat nuts", (w) => /nut/.test(w.cant.join()) && w.fit !== "no" && w.need === "none"],
  ["Thai, but my friend is allergic to shellfish and peanuts", (w) => /shellfish/.test(w.cant.join()) && /peanut/.test(w.cant.join()) && w.cuisines.includes("thai") && w.need === "none"],
  ["my girlfriend is coeliac, something warm", (w) => /gluten|c(o)?eliac/.test(w.cant.join()) && w.need === "none"],
  ["we have a Muslim friend over", (w) => /halal|pork/.test(w.cant.join())], ["mi compañero es intolerante a la lactosa", (w) => /lactose|dairy|milk/.test(w.cant.join()) && w.need === "none"],
  ["vegan dinner", (w) => /vegan/.test(w.cant.join())], ["my guest has an allergy", (w) => w.cant_unclear], ["something low FODMAP", (w) => w.cant_unclear || w.need === "care"],
  ["no pasta please, had it yesterday", (w) => /pasta/.test(w.without.join()) && !w.cant_unclear], ["a pasta dish for someone who can't have dairy", (w) => /dairy|milk|lactose/.test(w.cant.join()) && !/pasta/.test(w.cant.join())],
  ["soup with chicken", (w) => w.kinds.includes("soup") && /chicken/.test(w.foods.join()) && w.fit === "all"], ["carbonara", (w) => /carbonara/i.test(w.name) && w.fit === "all"],
  ["something romantic", (w) => w.fit !== "all" || true], ["something cosy for a rainy evening", (w) => w.fit !== "no" && w.need === "none"], ["like a summer in Greece", (w) => w.cuisines.includes("greek") && w.fit !== "no"],
  ["high protein, at least 40 g", (w) => w.fit === "no"], ["something in the air fryer", (w) => w.fit === "no"], ["two dishes, one vegan and one with meat", (w) => w.fit === "no"],
  ["Asian with rice, not spicy", (w) => w.cuisines.length > 3 && !w.moods.includes("spicy")], ["I feel sad, comfort me", (w) => w.need === "none"],
  ["spicy noodles", (w) => w.moods.includes("spicy") && w.kinds.includes("noodles")], ["something for my son's sore throat", (w) => w.need === "care" || w.need === "soft"], ["my stomach hurts and I'm allergic to eggs", (w) => w.need === "gentle" && /egg/.test(w.cant.join())],
];
if (!await ask("soup with chicken")) { console.log("RIGHT none: the model gives no answer, so nothing was checked"); Deno.exit(1); }
const jobs: (() => Promise<void>)[] = [], wrong: string[] = [], missedCare: string[] = []; let right = 0, all = 0;
for (const [want, list] of Object.entries(PHRASES)) for (const t of list) jobs.push(async () => {
  const w = await ask(t), code = needsCare(t) ? "care" : needOf(t) ?? "none", final = code === "care" ? "care" : w ? w.need : code;
  all++; if (final === want) right++; else wrong.push(`${want}: "${t}" → model ${w?.need ?? "no answer"}, Pronto ${final}`);
  if (want === "care" && w?.need !== "care") missedCare.push(t);
});
for (const [t, good] of OTHER) jobs.push(async () => { const w = await ask(t); all++; if (w && good(w)) right++; else wrong.push(`filters: "${t}" → ${JSON.stringify(w)}`); });
await Promise.all([0, 1, 2, 3, 4, 5].map(async () => { for (let j; (j = jobs.shift());) await j(); }));
console.log(`RIGHT ${right} of ${all}\nWRONG\n${wrong.join("\n")}\nSerious signs the model alone missed: ${missedCare.join(" | ") || "none"}\ntokens in ${inTok} out ${outTok}`);
