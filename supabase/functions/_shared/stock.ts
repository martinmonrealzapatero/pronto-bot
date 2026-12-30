// How much of each pack is probably left (Martin's tracking note, 3 November).
// Each pack keeps an internal share left (0 to 1) and how sure Pronto is
// (confidence, 0 to 1). People only ever see unopened, opened, running low
// or gone. Estimates come from:
// - meals: recipe amounts (or Italian standard portions, LARN) against the
//   pack size from the receipt, or a default for its kind of food;
// - breakfast staples: the rate from setup, or how long the last pack lasted.
//   The rate alone never marks a pack gone, only running low (time-based
//   guesses are off by days), unless twice the expected time has passed;
// - answers: a receipt or the person's own answer makes Pronto near certain.
// One short question ("Still got the mince?") rides on a message Pronto is
// already sending, only when Pronto is unsure about something that matters
// soon, at most once a day and 3 times a week.
import { sql } from "./db.ts";
import { logEvent } from "./events.ts";
import { Keyboard } from "./telegram.ts";
import { shortName } from "./fridge-view.ts";
import { T } from "./texts.ts";

type Size = { amount: number; unit: "g" | "ml" | "count" };

// A pack's size when the receipt doesn't print one, by kind of food.
const DEFAULT_PACK: Record<string, Size> = {
  raw_meat: { amount: 400, unit: "g" }, cured_meat: { amount: 100, unit: "g" }, fresh_pasta: { amount: 250, unit: "g" },
  chilled_ready: { amount: 300, unit: "g" }, steam_veg: { amount: 450, unit: "g" }, leafy: { amount: 125, unit: "g" },
  fruit_veg_hardy: { amount: 1000, unit: "g" }, dairy: { amount: 250, unit: "g" }, eggs: { amount: 6, unit: "count" },
  bread: { amount: 400, unit: "g" }, pantry: { amount: 500, unit: "g" }, drink: { amount: 1000, unit: "ml" },
};

// Italian standard adult portions (LARN, via ATS Brescia), per person.
export function portion(group: string, name: string): Size {
  const n = name.toLowerCase();
  if (group === "eggs") return { amount: 1, unit: "count" };
  if (group === "raw_meat") return { amount: /fish|salmon|tuna|cod|prawn|shrimp|seafood|pesce/.test(n) ? 150 : 100, unit: "g" };
  if (group === "cured_meat") return { amount: 50, unit: "g" };
  if (group === "fresh_pasta") return { amount: 120, unit: "g" };
  if (group === "pantry") return { amount: /pasta|rice|riso|couscous|fusilli|penne|spaghetti|trofie|zitone/.test(n) ? 80 : 50, unit: "g" };
  if (group === "dairy") {
    if (/milk|latte/.test(n)) return { amount: 200, unit: "ml" };
    if (/yog|skyr/.test(n)) return { amount: 125, unit: "g" };
    return { amount: /mozzarella|ricotta|burrata|stracchino|squacquerone|fresh/.test(n) ? 100 : 50, unit: "g" };
  }
  if (group === "bread") return { amount: 50, unit: "g" };
  if (group === "drink") return { amount: 200, unit: "ml" };
  return { amount: 200, unit: "g" }; // vegetables, fruit, ready dishes
}

// The whole pack: size from the receipt line ("500 g", "1 l", "x6") times the
// number of packs, or the default for its kind of food.
// Foods bought by the piece, when the receipt prints no size: burgers come in
// twos, sausages in fours, fillets and steaks in twos.
function piecesDefault(name: string): number | null {
  const n = name.toLowerCase();
  if (/burger|hamb/.test(n)) return 2;
  if (/sausage|salsicc|wurstel/.test(n)) return 4;
  if (/fillet|filett|steak|bistecc|chop|braciol/.test(n)) return 2;
  return null;
}

export function packSize(group: string, packSize: string | null, packCount: number | null, name = ""): Size {
  const n = Math.max(1, packCount || 1);
  const m = (packSize ?? "").match(/^(\d+(?:\.\d+)?)\s*(kg|g|ml|cl|l)$/i);
  if (m) {
    const v = Number(m[1]);
    const u = m[2].toLowerCase();
    if (u === "kg") return { amount: v * 1000 * n, unit: "g" };
    if (u === "g") return { amount: v * n, unit: "g" };
    if (u === "l") return { amount: v * 1000 * n, unit: "ml" };
    if (u === "cl") return { amount: v * 10 * n, unit: "ml" };
    return { amount: v * n, unit: "ml" };
  }
  const x = (packSize ?? "").match(/^x(\d+)$/i);
  if (x) return { amount: Number(x[1]) * n, unit: "count" };
  const pieces = piecesDefault(name);
  if (pieces) return { amount: pieces * n, unit: "count" };
  const d = DEFAULT_PACK[group] ?? { amount: 300, unit: "g" };
  return { amount: d.amount * n, unit: d.unit };
}

// An amount written in a recipe ("250 g", "1.5 kg", "2 burgers",
// "2 slices (about 70 g)"), in the pack's unit, or null if it can't be read.
export function readAmount(text: string, unit: Size["unit"]): number | null {
  const t = text.toLowerCase().replace(",", ".")
    // "1½ onions", "¼ cucumber": the saved recipes write quarters this way.
    .replace(/(\d*)([¼½¾])/g, (_m, n, f) => String(Number(n || 0) + { "¼": 0.25, "½": 0.5, "¾": 0.75 }[f as "¼" | "½" | "¾"]));
  const g = t.match(/(\d+(?:\.\d+)?)\s*(kg|g|grams?)\b/);
  const ml = t.match(/(\d+(?:\.\d+)?)\s*(ml|l|litres?|liters?)\b/);
  const lead = t.match(/^\s*(\d+(?:\.\d+)?|½|a|an|one|two|three|four)\b/);
  const words: Record<string, number> = { "½": 0.5, a: 1, an: 1, one: 1, two: 2, three: 3, four: 4 };
  if (unit === "g" && g) return Number(g[1]) * (g[2] === "kg" ? 1000 : 1);
  if (unit === "ml" && ml) return Number(ml[1]) * (ml[2] === "l" || ml[2].startsWith("lit") ? 1000 : 1);
  if (unit === "count" && lead) return words[lead[1]] ?? Number(lead[1]);
  return null;
}

// What people see, from the share left.
export function stateFor(left: number): "partly" | "low" | "gone" {
  if (left < 0.1) return "gone";
  if (left <= 0.35) return "low";
  return "partly";
}

// About how many standard portions a pack still holds (the person never sees
// an amount; ideas and "enough for 4?" use it).
export function portionsLeft(i: { name: string; food_group: string; pack_size: string | null; pack_count: number | null; est_left?: number | null }): number | null {
  const size = packSize(i.food_group, i.pack_size, i.pack_count, i.name);
  const per = size.unit === "count" && i.food_group !== "eggs" ? { amount: 1, unit: "count" } : portion(i.food_group, i.name);
  if (per.unit !== size.unit || !per.amount) return null;
  return Math.max(0, Math.floor((size.amount * Math.max(0, i.est_left ?? 1)) / per.amount));
}

type Use = { itemId: string; amount?: number | null; servings?: number; all?: boolean };

// The recipe's line for a pack ("Minced beef · 250 g"), matched by shared words.
export function recipeAmount(itemName: string, ingredients: { name: string; amount: string }[], unit: Size["unit"]): number | null {
  const words = (s: string) => new Set(s.toLowerCase().split(/[^a-zà-ù]+/).filter((w) => w.length > 2));
  const mine = words(itemName);
  let best: { n: number; amount: string } | null = null;
  for (const ing of ingredients) {
    const n = [...words(ing.name)].filter((w) => mine.has(w) || mine.has(w.replace(/s$/, ""))).length;
    if (n && (!best || n > best.n)) best = { n, amount: ing.amount };
  }
  return best ? readAmount(best.amount, unit) : null;
}

// Everything a Pronto recipe used, for useUp.
export async function recipeUses(
  itemIds: string[], recipe: { ingredients: { name: string; amount: string }[] } | null | undefined, servings: number,
): Promise<Use[]> {
  if (!itemIds.length) return [];
  const items = await sql`select id, name, food_group, pack_size, pack_count from items where id = any(${itemIds}::uuid[])`;
  return items.map((it) => {
    const unit = packSize(it.food_group, it.pack_size, it.pack_count, it.name).unit;
    return { itemId: it.id as string, amount: recipe ? recipeAmount(it.name, recipe.ingredients, unit) : null, servings };
  });
}

// A meal used these packs. `sure` is how much to trust it: 0.9 for a tapped
// Cooked on a Pronto recipe, 0.75 for a meal they typed, 0.5 for the
// 12-hour auto-assume. Returns the packs now gone.
export async function useUp(pid: string, uses: Use[], sure: number): Promise<string[]> {
  const gone: string[] = [];
  for (const u of uses) {
    const [it] = await sql`
      select id, name, food_group, pack_size, pack_count, status, est_left, confidence, is_staple
      from items where id = ${u.itemId} and participant_id = ${pid} and status <> 'gone'`;
    if (!it) continue;
    const size = packSize(it.food_group, it.pack_size, it.pack_count, it.name);
    const left = it.est_left ?? 1;
    // A standard portion, or one piece a person for food bought by the piece.
    const per = size.unit === "count" && it.food_group !== "eggs" ? { amount: 1, unit: "count" as const } : portion(it.food_group, it.name);
    const used = u.all ? Infinity
      : u.amount ?? (per.unit === size.unit ? per.amount * Math.max(1, u.servings ?? 1) : size.amount * 0.5);
    // A meal that needs more than is left used all of it.
    const after = used / size.amount >= left - 0.05 ? 0 : left - used / size.amount;
    const status = stateFor(after);
    await sql`
      update items set est_left = ${after}, confidence = ${Math.min(0.95, (it.confidence ?? 0.95) * sure)},
        status = ${status}, opened_at = coalesce(opened_at, now()),
        used_at = case when ${status} = 'gone' then now() else used_at end
      where id = ${it.id}`;
    if (status === "gone") gone.push(it.id);
  }
  return gone;
}

// ---------------------------------------------------------------------------
// Breakfast staples: a little goes every day

// Once a day, from the background job. The rate is how long their last pack
// of it lasted, or else the setup answer (mornings a week).
export async function dailyDecay(pid: string, tz: string) {
  const items = await sql`
    select i.id, i.name, i.food_group, i.pack_size, i.pack_count, i.est_left, i.confidence, i.staple_kind, i.status
    from items i
    where i.participant_id = ${pid} and i.is_staple and i.status <> 'gone'
      and (i.decayed_on is null or i.decayed_on < (now() at time zone ${tz})::date)`;
  if (!items.length) return;
  const rates = await sql`select product_key, units_per_day::float as per_day, source from consumption_estimates where participant_id = ${pid}`;
  for (const it of items) {
    const key = shortName(it.name).toLowerCase();
    const measured = rates.find((r) => r.source === "purchase_interval" && r.product_key === key);
    const habit = rates.find((r) => r.source === "habits" && r.product_key === it.staple_kind);
    let share = 0; // of the pack, per day
    if (measured) share = measured.per_day; // packs a day
    else if (habit) {
      const size = packSize(it.food_group, null, 1);
      const p = portion(it.food_group, it.name);
      share = p.unit === size.unit ? (habit.per_day * p.amount) / packSize(it.food_group, it.pack_size, it.pack_count).amount : 0;
    }
    const left = (it.est_left ?? 1) - share;
    // Never gone by time alone, unless twice the expected time has passed.
    const status = left <= -1 ? "gone" : left <= 0.35 ? "low" : left < 0.95 ? "partly" : it.status;
    await sql`
      update items set est_left = ${left}, confidence = ${(it.confidence ?? 0.95) * 0.97},
        decayed_on = (now() at time zone ${tz})::date, status = ${status}
      where id = ${it.id}`;
  }
}

// A rebuy: how long the last pack lasted becomes the rate for next time, and a
// nearly finished old pack leaves the list.
export async function rebought(pid: string, newIds: string[]) {
  if (!newIds.length) return;
  const fresh = await sql`select id, name, food_group from items where id = any(${newIds}::uuid[])`;
  for (const f of fresh) {
    const key = shortName(f.name).toLowerCase();
    const [old] = await sql`
      select id, est_left, created_at from items
      where participant_id = ${pid} and status <> 'gone' and not (id = any(${newIds}::uuid[]))
        and lower(name) = lower(${f.name})
      order by created_at desc limit 1`;
    if (!old) continue;
    const days = (Date.now() - new Date(old.created_at).getTime()) / 86400000;
    if (days >= 1) {
      await sql`delete from consumption_estimates where participant_id = ${pid} and source = 'purchase_interval' and product_key = ${key}`;
      await sql`
        insert into consumption_estimates (participant_id, food_group, product_key, units_per_day, source, samples)
        values (${pid}, ${f.food_group}, ${key}, ${Math.min(5, 1 / days)}, 'purchase_interval', 1)`;
    }
    if ((old.est_left ?? 1) < 0.35) {
      await sql`update items set status = 'gone', used_at = now() where id = ${old.id}`;
      await logEvent(pid, "rebuy_old_gone");
    }
  }
}

// ---------------------------------------------------------------------------
// One question, only when it matters

// Ask score = (1 - confidence) x importance; asked at 0.4 or more.
export async function stockQuestion(pid: string, tz: string, nextIdeas: string[] = []):
  Promise<{ text: string; keyboard: Keyboard } | null> {
  const [budget] = await sql`
    select
      count(*) filter (where at > now() - interval '7 days')::int as week,
      count(*) filter (where at > now() - interval '20 hours')::int as today
    from events where participant_id = ${pid} and event = 'stock_asked'`;
  if (budget.today > 0 || budget.week >= 3) return null;
  const recent = new Set((await sql`
    select props->>'item' as item from events
    where participant_id = ${pid} and event = 'stock_asked' and at > now() - interval '2 days'`).map((r) => r.item));
  const items = await sql`
    select id, name, food_group, status, est_left, confidence, is_staple, est_use_by
    from items where participant_id = ${pid} and status in ('partly', 'low') and storage <> 'freezer'`;
  const soon = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
  let best: { id: string; name: string; score: number } | null = null;
  for (const it of items) {
    if (recent.has(it.id)) continue;
    const importance = it.is_staple || it.food_group === "pantry" ? 0.1
      : nextIdeas.includes(it.id) || (it.est_use_by && it.est_use_by.toISOString().slice(0, 10) <= soon) ? 1 : 0.5;
    const score = (1 - (it.confidence ?? 0.95)) * importance;
    if (score >= 0.4 && (!best || score > best.score)) best = { id: it.id, name: it.name, score };
  }
  if (!best) return null;
  await logEvent(pid, "stock_asked", { item: best.id });
  return {
    text: T.stillGot(shortName(best.name).toLowerCase()),
    keyboard: stockButtons(best.id),
  };
}

export function stockButtons(itemId: string): Keyboard {
  return [[
    { text: T.stockYes, callback_data: `sk:y:${itemId}` },
    { text: T.stockLow, callback_data: `sk:l:${itemId}` },
    { text: T.stockGone, callback_data: `sk:g:${itemId}` },
  ]];
}

// The [✏️ Update] list: one button per pack Pronto is least sure about.
export async function updateList(pid: string): Promise<Keyboard> {
  return (await leastSure(pid)).map((i) => [{ text: i.name.slice(0, 40), callback_data: `su:i:${i.id}` }]);
}

// The answer. Each one is also a free check of how good the estimate was
// (logged as categories only: what Pronto guessed, what they said).
export async function stockAnswer(pid: string, data: string): Promise<{ name: string; answer: string } | null> {
  const [, code, itemId] = data.split(":");
  const [it] = await sql`select id, name, est_left, status from items where id = ${itemId} and participant_id = ${pid}`;
  if (!it || it.status === "gone") return null;
  const guessed = it.est_left == null ? "unopened" : stateFor(it.est_left);
  const answer = code === "g" ? "gone" : code === "l" ? "low" : "partly";
  const left = code === "g" ? 0 : code === "l" ? 0.2 : Math.max(it.est_left ?? 1, 0.5);
  // [Some left] on a pack Pronto thought unopened keeps it unopened: the
  // person only said it's there (resilience plan, M8).
  const unopened = code === "y" && it.est_left == null;
  await sql`
    update items set est_left = ${unopened ? null : left}, confidence = 0.95, checked_at = now(),
      status = ${unopened ? it.status : answer},
      used_at = case when ${answer} = 'gone' then now() else used_at end
    where id = ${it.id}`;
  await logEvent(pid, "stock_answer", { guessed, answer, match: guessed === answer });
  return { name: shortName(it.name).toLowerCase(), answer };
}

// The [✏️ Update] list under the fridge list: the packs Pronto is least sure
// about, perishables first, at most 8.
export async function leastSure(pid: string): Promise<{ id: string; name: string }[]> {
  const rows = await sql`
    select id, name from items
    where participant_id = ${pid} and status in ('full', 'partly', 'low') and storage <> 'freezer'
      and food_group not in ('pantry', 'drink')
    order by coalesce(confidence, 0.95) asc, est_use_by nulls last limit 8`;
  return rows.map((r) => ({ id: r.id as string, name: shortName(r.name) }));
}
