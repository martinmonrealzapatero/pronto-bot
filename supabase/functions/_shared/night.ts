// The night run (Martin, 30 Dec 2026), the part in code. No AI call in here.
// Process 1, prepare tomorrow: every night each person's 13 dishes (10, and 3 for "3 new ideas") are worked out from scratch on the
//   fridge as it is, from the cookbook first (3 Quick, 3 Light, 7 Anything), with the same foods, rules
//   and weights as the ideas in the app (sendIdeas). What is missing becomes an order: foods and days
//   left under a random number, never a name or an allergy. Claude writes ideas for it on Martin's
//   subscription (tools/night/PLAYBOOK.md), and scoreIdeas picks the best with the same scoring.
// Process 2, learn from today: dishes the AI made for someone today are kept for everyone, without
//   who asked or what they typed. Claude adds the kitchen-tool versions that night.
// Pure parts are tested in tests/ready-first.test.ts.
import { sql } from "./db.ts";
import { logError } from "./log.ts";
import { logEvent } from "./events.ts";
import { localMinutes } from "./time.ts";
import { hasFoodToCook, quietState } from "./quiet.ts";
import { type NightKitchen, sendIdeas } from "./meals.ts";
import { BASICS, foodKeys, foodLabel } from "./base-recipes.ts";
import { FOOD_KEYS } from "./food-keys.ts";
import { type Candidate, choose, quickMinutes, type Tags } from "./scoring.ts";
import { dishFits } from "./equipment.ts";
import { isMainDish } from "./main-dish.ts";
import { portionsLeft } from "./stock.ts";
import { shortName } from "./fridge-view.ts";
import { isBlocked } from "./safety.ts";
import { sameDish } from "./taste.ts";
import { PHOTO_SEEN } from "./photo-seen.ts";

type Mood = "quick" | "light" | "anything";
// 10 for the three buttons, and SPARE more: "3 new ideas" can be tapped three times for a meal, so 12 dishes (Martin, 31 Dec).
const SPARE = 3;
const WANT: [Mood, number][] = [["quick", 3], ["light", 3], ["anything", 4 + SPARE]];
export const START = 22 * 60 + 30; // not before 22:00: people may still be cooking (Martin, 30 Dec)
const END = 5 * 60;
// Which day the lists are for, in someone's own time: tomorrow from 22:30, today after midnight, none in the day.
export const nightAhead = (minutes: number): 0 | 1 | null => minutes >= START ? 1 : minutes < END ? 0 : null;
const TICK: Record<string, string> = { onions: "onion", lemons: "lemon", pasta: "dry_pasta" };

// The same dish, whatever it is called: same kind, same meat, fish, pulse or egg, and mostly the same other
// foods. The rule of supabase/recipes/check.py (near_duplicate), so nothing is written that it would refuse.
const BASE = new Set("basil breadcrumbs butter flour garlic honey lemon onion parsley rice soy_sauce stock sugar vinegar".split(" "));
const MAINS = new Set("anchovies beans beef_steak bresaola burger chicken_breast chicken_thighs chickpeas clams cuttlefish eggs frankfurter ham herring hummus lamb lentils liver meat_skewers meatballs minced_beef mortadella mussels octopus pancetta pork_loin pork_ribs prawns prosciutto rabbit salami salmon sausage seitan smoked_salmon speck squid surimi swordfish tempeh tofu tuna_steak tuna_tin turkey veal white_fish whole_chicken".split(" "));
type Dish = { kind: string; foods: string[]; extras?: string[] };
export function sameFoods(a: Dish, b: Dish): boolean {
  const mains = (d: Dish) => d.foods.filter((f) => MAINS.has(f)).sort().join("|");
  if (a.kind !== b.kind || mains(a) !== mains(b)) return false;
  const set = (d: Dish) => new Set([...d.foods.filter((f) => !BASE.has(f)), ...(d.extras ?? []).map((e) => e.toLowerCase())]);
  const x = set(a), y = set(b), both = [...x].filter((f) => y.has(f)).length, all = x.size + y.size - both;
  return all > 0 && both / all >= 0.6;
}

// Which foods a dish is really made of: garlic, lemon, stock and other flavourings don't make it another dish.
const madeOf = (d: Dish) => { const real = d.foods.filter((f) => !BASICS.has(f)); return [...new Set(real.length ? real : d.foods)].sort().join("|"); };
// At most 3 dishes from exactly the same foods, each of a different kind (Martin, 31 Dec): a pasta, a salad and
// a soup, not pasta with tuna four times.
export const SAME = 3;
export function roomFor(x: Dish, others: Dish[]): boolean {
  const same = others.filter((o) => madeOf(o) === madeOf(x));
  return same.length < SAME && !same.some((o) => o.kind === x.kind);
}

// How many dishes to ask for: everything that is missing (Martin, 31 Dec; before, one for each food at most). Only a
// kitchen with one or two different foods has fewer combinations than that. foods: different ones, ticked basics
// included, flavourings not. listed: dishes on the list already.
export function toWrite(missing: Record<Mood, number>, foods: number, listed = 0): Record<Mood, number> {
  let room = Math.max(0, SAME * (2 ** Math.min(foods, 6) - 1) - listed);
  const out = { quick: 0, light: 0, anything: 0 };
  while (room > 0 && WANT.some(([m]) => out[m] < missing[m])) for (const [m] of WANT) if (room > 0 && out[m] < missing[m]) { out[m]++; room--; }
  return out;
}

// Good photos that belong to no dish yet: a new dish that looks like one is live the same night.
export function freePhotos(keys: Set<string>, taken: Set<string>, soon: Set<string>): { key: string; form: string; see: string[] }[] {
  return Object.entries(PHOTO_SEEN).filter(([k, p]) => p.extra && !p.only && !taken.has(k) && p.see.length > 1 && !["dessert", "porridge", "pancakes"].includes(p.form) && p.see.every((f) => keys.has(f)))
    .sort(([, a], [, b]) => b.see.filter((f) => soon.has(f)).length - a.see.filter((f) => soon.has(f)).length || b.see.length - a.see.length)
    .slice(0, 12).map(([key, p]) => ({ key, form: p.form, see: p.see, ...(p.shape ? { shape: p.shape } : {}), ...(p.sauce ? { sauce: p.sauce } : {}) }));
}

// The switch for Claude's part (settings.night_claude), in the privacy notice since 31 Dec. Off: the lists from the cookbook go on.
const claudeOn = async () => !!(await sql`select night_claude as on from settings limit 1`.catch(() => [] as any[]))[0]?.on;

const look = (p: any, mood: Mood, ahead = 1): Promise<NightKitchen | null> => {
  let k: NightKitchen | null = null;
  return sendIdeas(p, "dinner", { mood, ...(mood === "quick" ? { minutes: quickMinutes(p.weekday_cook_minutes ?? 30) } : {}), ahead, night: (x) => { k = x; return Promise.resolve(); } }).then(() => k);
};
const keysOf = (k: NightKitchen) => new Set([...k.safe.flatMap((i) => foodKeys(i.name, i.food_group)), ...k.basics.map((b) => TICK[b] ?? b).filter((b) => !k.isOut(foodLabel(b)))]);

export async function prepareOne(p: any, day: string, ahead = 1): Promise<{ ready: number; ordered: number }> {
  const taken = new Set<string>(), rows: { recipe_id: string; mood: Mood }[] = [], titles: string[] = [];
  const missing = { quick: 0, light: 0, anything: 0 };
  let k: NightKitchen | null = null;
  for (const [mood, n] of WANT) {
    const x = await look(p, mood, ahead);
    if (!x) break; // nothing left that is good tomorrow
    k = x;
    const free = (l: NightKitchen["ready"]) => l.filter((c) => !taken.has(c.base));
    const picked = choose(free(x.ready), x.ctx, n, x.scoring).picked;
    // Written already, waiting for a photo: they fill the list and are not ordered again.
    if (picked.length < n) picked.push(...choose(free(x.waiting), x.ctx, n - picked.length, { ...x.scoring, balancedMin: 0 }).picked);
    // Half of what is still missing may be a dish they saw but didn't cook; the other half is new, so the list stays fresh.
    const again = Math.ceil((n - picked.length) / 2);
    if (again > 0) picked.push(...choose(free(x.seen), x.ctx, again, { ...x.scoring, balancedMin: 0 }).picked);
    for (const c of picked) { taken.add(c.base); titles.push(`${c.title} (${c.kind}: ${c.pick.recipe.foods.join(" ")})`); rows.push({ recipe_id: c.base, mood }); }
    missing[mood] = n - picked.length;
  }
  await sql`delete from prepared_dishes where participant_id = ${p.id}`;
  await sql`delete from night_orders where participant_id = ${p.id}`;
  for (const r of rows) await sql`insert into prepared_dishes ${sql({ participant_id: p.id, for_day: day, ...r })} on conflict do nothing`;
  let ordered = 0;
  if (k && await claudeOn()) {
    const keys = keysOf(k), first = k.safe.filter((i) => i.food_group !== "drink").map((i) => foodKeys(i.name, i.food_group)[0]);
    const known = new Set(FOOD_KEYS.map((f) => f.key)), ticked = k.basics.map((b) => TICK[b] ?? b).filter((b) => known.has(b) && keys.has(b));
    const write = toWrite(missing, new Set([...first, ...ticked].filter((f) => f && !BASICS.has(f))).size, rows.length);
    ordered = write.quick + write.light + write.anything;
    if (ordered) {
      const soon = new Set(k.safe.filter((i) => !i.is_staple && (k!.left(i.est_use_by) ?? 99) <= 2).flatMap((i) => foodKeys(i.name, i.food_group)));
      const used = new Set((await sql`select photo_key from recipes`).map((r) => String(r.photo_key)));
      const ask = {
        foods: k.safe.filter((i) => foodKeys(i.name, i.food_group).length).map((i) => { const d = i.is_staple ? null : k!.left(i.est_use_by), n = portionsLeft(i as any);
          return { key: foodKeys(i.name, i.food_group)[0], name: shortName(i.name), ...(d !== null ? { days: d } : {}), ...(n !== null && !["pantry", "drink"].includes(i.food_group) ? { portions: n } : {}) }; }),
        basics: k.basics, people: k.servings, minutes: k.minutes, quick_minutes: quickMinutes(p.weekday_cook_minutes ?? 30), tools: k.tools, loves: k.loved,
        balanced: k.health >= 6, write, spare: Math.max(0, rows.length + ordered - 10), ready: titles, photos: freePhotos(keys, used, soon),
      };
      for (let t = 0; t < 5; t++) {
        const [ok] = await sql`insert into night_orders (no, participant_id, for_day, ask) values (${1000 + Math.floor(Math.random() * 9000)}, ${p.id}, ${day}, ${sql.json(ask as any)}) on conflict do nothing returning no`;
        if (ok) break;
      }
    }
  }
  await logEvent(p.id, "night_list", { ready: rows.length, ordered, day });
  return { ready: rows.length, ordered };
}

// Every 15 minutes from 22:30 to 5:00, a few people at a time, each once a night (jobs/run.ts).
export async function prepareNight(only: string | null = null, max = 5): Promise<number> {
  const people: any[] = await sql`select * from participants where status = 'approved' and time_zone is not null and (${only}::uuid is null or id = ${only})`;
  let n = 0;
  for (const p of people) {
    if (n >= max) break;
    try {
      const ahead = nightAhead(localMinutes(p.time_zone));
      if (ahead === null) continue;
      const [d] = await sql`select t.day, exists(select 1 from events where participant_id = ${p.id} and event = 'night_list' and props->>'day' = t.day) as done
        from (select ((now() at time zone ${p.time_zone})::date + ${ahead}::int)::text as day) t`;
      if (d.done || await quietState(p) !== "active" || !await hasFoodToCook(p.id, p.time_zone)) continue;
      await prepareOne(p, d.day, ahead);
      n++;
    } catch (e) { logError("night list", e); }
  }
  if (!only && people.some((p) => nightAhead(localMinutes(p.time_zone)) !== null)) await collectDay().catch((e) => logError("night dishes", e));
  return n;
}

// What an AI dish leaves behind for the cookbook: the food, never the person.
type Kept = { title: string; kind: string; cuisine: string; minutes: number; people: number; foods: string[]; keys: string[]; tags?: Tags; recipe?: unknown; cooked: boolean };
export function keepDish(o: any, names: Map<string, { name: string; food_group: string }>, s: { servings: number; tapped_option: number | null; outcome: string | null }, i: number, titles: Map<string, string>): Kept | null {
  if (!o?.title || o.starter || o.out || (o.base && titles.get(o.base) === o.title)) return null; // a cookbook dish as it is
  const foods = (o.item_ids ?? []).map((id: string) => names.get(id)).filter(Boolean) as { name: string; food_group: string }[];
  if (!foods.length || foods.length < (o.item_ids ?? []).length) return null;
  const keys = [...new Set(foods.flatMap((f) => foodKeys(f.name, f.food_group).slice(0, 1)))];
  if (keys.length < foods.length) return null; // a food the cookbook doesn't know
  const r = o.recipe;
  return { title: o.title, kind: String(o.kind ?? "other"), cuisine: String(o.cuisine ?? ""), minutes: Number(o.minutes) || 30, people: Number(o.recipe_servings ?? s.servings) || 1,
    foods: foods.map((f) => shortName(f.name)), keys, ...(o.tags ? { tags: o.tags } : {}), cooked: s.outcome === "cooked" && s.tapped_option === i + 1,
    ...(r?.steps?.length ? { recipe: { ingredients: r.ingredients, ...(r.cards ? { cards: r.cards } : { steps: r.steps }), doneness: r.doneness } } : {}) };
}

export async function collectDay(): Promise<number> {
  await sql`delete from night_dishes where day < current_date - 14`;
  await sql`delete from night_orders where for_day < current_date - 2`;
  await sql`delete from prepared_dishes where for_day < current_date - 2`;
  if (!await claudeOn()) return 0;
  const book = await sql`select id, title, kind, foods, extras from recipes`;
  const waiting = await sql`select dish from night_dishes where day > current_date - 7`;
  const titles = new Map(book.map((r) => [String(r.id), String(r.title)]));
  const known: (Dish & { title: string })[] = [...book.map((r) => ({ title: r.title, kind: r.kind, foods: r.foods, extras: r.extras })), ...waiting.map((w) => ({ title: w.dish.title, kind: w.dish.kind, foods: w.dish.keys }))];
  // Nothing from requests that named what someone can't have (limited).
  const rows = await sql`select options, servings, tapped_option, outcome from suggestions where sent_at > now() - interval '26 hours' and not coalesce(limited, false)`;
  const ids = [...new Set(rows.flatMap((r) => (r.options ?? []).flatMap((o: any) => o.item_ids ?? [])))];
  const names = new Map((ids.length ? await sql`select id, name, food_group from items where id = any(${ids}::uuid[])` : []).map((r: any) => [r.id, r]));
  let n = 0;
  for (const s of rows) for (const [i, o] of (s.options ?? []).entries()) {
    const d = keepDish(o, names as any, s as any, i, titles);
    if (!d || known.some((x) => sameFoods(x, { kind: d.kind, foods: d.keys }) || sameDish(x, d))) continue;
    known.push({ title: d.title, kind: d.kind, foods: d.keys });
    await sql`insert into night_dishes (dish) values (${sql.json(d as any)})`;
    n++;
  }
  return n;
}

// One idea as Claude writes it, on one line: id | title | mood | kind | cuisine | minutes | foods | extras | photo
// The balance tags follow from the foods, by the rules of supabase/recipes/tags.py.
const G = { fish: "anchovies clams cuttlefish herring mussels octopus prawns salmon smoked_salmon squid swordfish tuna_steak tuna_tin white_fish", poultry: "chicken_breast chicken_thighs rabbit turkey whole_chicken", red: "beef_steak burger lamb liver meat_skewers meatballs minced_beef pork_loin pork_ribs veal", plant: "beans chickpeas hummus lentils seitan tempeh tofu", processed: "bresaola frankfurter ham mortadella pancetta prosciutto salami sausage speck surimi", egg: "eggs", dairy: "brie cottage_cheese feta gorgonzola greek_yogurt hard_cheese mascarpone mozzarella pecorino primo_sale ricotta scamorza soft_cheese yogurt" };
const REFINED = "bread couscous dry_pasta filled_pasta flatbread flour fresh_pasta pastry pizza_dough rice sliced_bread".split(" "), RICH = "cream gorgonzola mascarpone pastry".split(" ");
const PRODUCE = new Set(FOOD_KEYS.filter((f) => f.group === "Produce" && !["garlic", "lemon", "basil", "parsley", "onion"].includes(f.key)).map((f) => f.key));
export function readIdea(line: string): Idea | null {
  const [id, title, mood, kind, cuisine, minutes, foods, extras, photo] = line.split("|").map((x) => x.trim());
  if (!foods || !["quick", "light", "anything"].includes(mood)) return null;
  const f = foods.split(/\s+/), some = (l: string[]) => f.some((x) => l.includes(x));
  const n = f.filter((x) => PRODUCE.has(x)).length || (some(["chopped_tomatoes", "passata"]) ? 1 : 0);
  return { id, title, mood: mood as Mood, kind, cuisine, minutes: Number(minutes) || 30, foods: f, extras: (extras ?? "").split(",").map((e) => e.trim()).filter(Boolean), ...(photo ? { photo } : {}),
    veg: n >= 2 || (n && kind === "salad") ? 2 : n ? 1 : 0, protein: (Object.entries(G).find(([, l]) => some(l.split(" ")))?.[0] ?? "none") as Tags["protein"],
    carb: some(["oats"]) ? "whole" : some(REFINED) ? "refined" : some(["potato", "gnocchi"]) ? "potato" : "none", fried: kind === "fritters" || kind === "cutlet", rich: some(RICH) || ["gratin", "pie", "tart"].includes(kind) };
}

// Claude's ideas for the orders: the same checks and the same scoring as the ideas in the app.
type Idea = { id: string; title: string; mood: Mood; kind: string; cuisine: string; minutes: number; foods: string[]; extras?: string[]; photo?: string; difficulty?: string } & Tags;
export function ideaOk(x: Idea, keys: Set<string>, k: Pick<NightKitchen, "isOut" | "tools" | "servings">): boolean {
  return /^[a-z0-9-]{3,60}$/.test(x.id ?? "") && !!x.title && Array.isArray(x.foods) && x.foods.length > 0 && x.foods.every((f) => keys.has(f) || BASICS.has(f)) && x.foods.some((f) => keys.has(f) && !BASICS.has(f))
    && !k.isOut([x.title, ...x.foods.map(foodLabel), ...(x.extras ?? [])].join(" ; ")) && isMainDish(x.kind, x.foods.map((f) => ({ name: foodLabel(f), food_group: "other" })))
    && dishFits({ title: x.title, kind: x.kind }, k.tools, k.servings);
}
export async function scoreIdeas(): Promise<{ orders: number; chosen: number }> {
  const orders = await sql`select o.no, o.ask, o.ideas, o.for_day::text as for_day, (o.for_day > (now() at time zone p.time_zone)::date)::int as ahead, row_to_json(p) as p from night_orders o join participants p on p.id = o.participant_id where o.ideas is not null and o.chosen is null`;
  const book = await sql`select id, title, kind, foods, extras, photo_key from recipes`;
  let total = 0;
  for (const o of orders) {
    try {
      const chosen: string[] = [], got: Idea[] = [];
      const listed = await sql`select r.title, r.kind, r.foods from prepared_dishes d join recipes r on r.id = d.recipe_id where d.participant_id = ${o.p.id} and d.for_day = ${o.for_day}` as unknown as Dish[];
      let left_over = 0; // Quick or Light places no good idea could fill go to Anything
      for (const [mood] of WANT) {
        const n = Number(o.ask.write?.[mood] ?? 0) + (mood === "anything" ? left_over : 0);
        const k = n ? await look(o.p, mood, o.ahead) : null;
        if (!k) { left_over += mood === "anything" ? 0 : n; continue; }
        const keys = keysOf(k), left = new Map(k.safe.flatMap((i) => foodKeys(i.name, i.food_group).map((f) => [f, i.is_staple ? null : k.left(i.est_use_by)] as const)));
        const ideas = (Array.isArray(o.ideas) ? o.ideas : String(o.ideas).split("\n")).map((x: string) => readIdea(String(x))).filter(Boolean) as Idea[];
        const ok = ideas.filter((x) => (mood === "anything" || x.mood === mood) && !chosen.includes(x.id) && ideaOk(x, keys, k)
          && !book.some((r) => r.id === x.id || sameFoods(r as any, x) || sameDish({ title: r.title }, { title: x.title })) && !got.some((g) => sameFoods(g, x))
          && !(x.photo && book.some((r) => r.photo_key === x.photo)));
        const cands = ok.map((x) => ({ ...x, main: x.foods[0], tags: { veg: x.veg, protein: x.protein, carb: x.carb, fried: x.fried, rich: x.rich }, pictured: !!x.photo && !!PHOTO_SEEN[x.photo], foodsDays: x.foods.map((f) => left.get(f) ?? null) })) as (Idea & Candidate)[];
        // The best ones; one that would be a fourth dish from the same foods makes room for the next best.
        let pool = cands, open = n;
        while (open > 0 && pool.length) {
          const best = choose(pool, k.ctx, open, k.scoring).picked;
          if (!best.length) break;
          for (const x of best) {
            if (!roomFor(x, [...listed, ...got])) continue;
            chosen.push(x.id); got.push(x); open--;
            await sql`insert into prepared_dishes ${sql({ participant_id: o.p.id, for_day: o.for_day, recipe_id: x.id, mood })} on conflict do nothing`;
          }
          pool = pool.filter((x) => !best.some((b) => b.id === x.id));
        }
        if (mood !== "anything") left_over += open;
      }
      await sql`update night_orders set chosen = ${sql.json(chosen)} where no = ${o.no}`;
      total += chosen.length;
    } catch (e) { logError("night ideas", e); }
  }
  return { orders: orders.length, chosen: total };
}
