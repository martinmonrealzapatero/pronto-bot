// The fridge list as a Telegram message: short names, duplicates merged,
// a use-by hint on urgent items, an icon per group, and long groups folded
// (tap to expand). Breakfast staples are shown as "may have".
import { sql } from "./db.ts";
import { escapeHtml, Keyboard } from "./telegram.ts";
import { T } from "./texts.ts";

const FOLD_AFTER = 6; // groups longer than this are folded

// Drops store brands that receipts put in front of names.
export function shortName(name: string): string {
  return name
    .replace(/^(esselunga|essel\.?|ess\.?|naturama|coop|conad|carrefour|lidl|pam|despar|eurospin|bennet|tigros|unes|iper|crai|penny|aldi|rana|mutti|voiello|mila|skipper)\s+/i, "")
    .replace(/\s*\([^)]*\)\s*/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim()
    .replace(/^./, (c) => c.toUpperCase());
}

// "today", "tomorrow" or the full weekday ("Friday"), in the person's time zone.
export function byWhen(date: Date | string, timeZone: string): string {
  const d = typeof date === "string" ? new Date(`${date}T12:00:00Z`) : date;
  const local = (x: Date) => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(x);
  const today = local(new Date());
  const tomorrow = local(new Date(Date.now() + 86400000));
  const day = d.toISOString().slice(0, 10);
  if (day <= today) return "today";
  if (day === tomorrow) return "tomorrow";
  // A weekday only within the next 6 days; further away, the date, so
  // "Wednesday" can't mean next week's Wednesday.
  const inSix = local(new Date(Date.now() + 6 * 86400000));
  if (day <= inSix) return new Intl.DateTimeFormat("en-GB", { weekday: "long", timeZone: "UTC" }).format(d);
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(d);
}

// A past date as "22 Oct" (for "frozen 22 Oct").
export function onDate(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone }).format(date);
}

type Row = {
  name: string; storage: string; est_use_by: Date | null; is_staple: boolean; status: string; pack_count: number;
  pack_size: string | null; frozen_at: Date | null; thawed_at: Date | null; food_group?: string;
  shelf_life_source?: string | null;
};

// How many pieces are in unopened packs with a printed count ("x6"): two
// boxes of six eggs are 12 eggs, not "×2". Null when the pack has no count.
export function pieces(packCount: number, packSize: string | null): number | null {
  const n = packSize?.match(/^x(\d+)$/i);
  return n ? Math.max(1, packCount || 1) * Number(n[1]) : null;
}

// "2 jars", "3 tins", "2 bottles" or "2 packs" instead of "×2" (Martin,
// 3 November): it's how many were bought, said in plain words.
// Checked in this order: "tuna in oil" is a tin, "olive oil" a bottle.
const CONTAINERS: [RegExp, string][] = [
  [/tinned|canned|tin\b|chickpea|ceci|beans|fagioli|lentil|tuna|tonno|sardine|sweetcorn|mais|pelati|chopped tomato/i, "tins"],
  [/water|acqua|wine|vino|beer|birra|oil|olio|vinegar|aceto|juice|succo|milk|latte|drink|bottle/i, "bottles"],
  [/passata|sauce|sugo|pesto|jam|marmellata|honey|miele|olives|olive\b|pickle|mayo|maionese|nutella|spread|jar/i, "jars"],
];

export function packWord(name: string, count: number): string {
  const word = CONTAINERS.find(([re]) => re.test(name))?.[1] ?? "packs";
  return `${count} ${count === 1 ? word.slice(0, -1) : word}`;
}

type Tab = "date" | "fridge" | "freezer" | "pantry";
export const FRIDGE_TABS: Tab[] = ["date", "fridge", "freezer", "pantry"];

// Everything still on the list. Items of a receipt waiting for "Same receipt?"
// are left out.
async function listItems(participantId: string): Promise<Row[]> {
  return await sql`
    select i.name, i.storage, i.est_use_by, i.is_staple, i.status, i.pack_count, i.pack_size, i.frozen_at, i.thawed_at,
      i.food_group, i.shelf_life_source
    from items i
    left join receipts r on r.id = i.receipt_id
    where i.participant_id = ${participantId} and i.status <> 'gone' and r.status is distinct from 'needs_review'
    order by i.est_use_by nulls last, i.name`;
}

// A small food emoji for each line, so the page is quick to scan: from the
// name first (chicken, prawns, apples), then the kind of food.
const FOOD_EMOJI: [RegExp, string][] = [
  // Pasta first: "Prosciutto cappelletti" is pasta, not ham.
  [/ravioli|tortell|cappellett|mezzelun|agnolott/i, "🥟"], [/pasta|trofie|penne|fusilli|spaghetti|tagliatell|zitone|lasagn/i, "🍝"],
  [/onigiri|sushi/i, "🍙"],
  [/chicken|pollo|turkey|wings/i, "🍗"], [/prawn|shrimp|gamber|mazzancoll/i, "🦐"], [/salmon|tuna|cod|fish|pesce|tonno/i, "🐟"],
  [/burger|beef|mince|steak|manzo|bovin/i, "🥩"], [/ham|prosciutto|speck|salam|mortadell|bacon|pancetta/i, "🥓"],
  [/sausage|salsicc|wurstel/i, "🌭"], [/egg|uova/i, "🥚"], [/milk|latte/i, "🥛"], [/yog|skyr/i, "🥣"],
  [/cheese|grana|parmi|mozzarella|ricotta|cheddar|pecorino|squacquer/i, "🧀"], [/butter|burro/i, "🧈"],
  [/rice|riso|risotto/i, "🍚"], [/piadina|wrap|tortilla/i, "🫓"], [/bread|pane|toast|taralli|cracker/i, "🍞"],
  [/pesto|basil/i, "🌿"], [/soup|zuppa|minestr/i, "🍲"], [/onigiri|sushi/i, "🍙"], [/pizza/i, "🍕"],
  [/tomato|pomodor|passata|pelati/i, "🍅"], [/avocado/i, "🥑"], [/mango/i, "🥭"], [/kiwi/i, "🥝"], [/apple|mela|mele/i, "🍎"],
  [/banana/i, "🍌"], [/clementin|orange|arancia|mandarin/i, "🍊"], [/lemon|limone/i, "🍋"], [/berr|frutti di bosco|grape|uva/i, "🍇"],
  [/potato|patat/i, "🥔"], [/carrot|carot/i, "🥕"], [/onion|cipoll|garlic|aglio/i, "🧅"], [/mushroom|funghi/i, "🍄"],
  [/rocket|rucola|lettuce|salad|insalata|spinach|spinaci|chard|bietol/i, "🥬"], [/courgette|zucchin|cucumber|cetriol/i, "🥒"],
  [/pepper|peperon/i, "🫑"], [/artichoke|carciof/i, "🌱"], [/beer|birra|wine|vino/i, "🍺"], [/juice|succo/i, "🧃"],
];
const GROUP_EMOJI: Record<string, string> = {
  raw_meat: "🥩", cured_meat: "🥓", fresh_pasta: "🥟", chilled_ready: "🍱", steam_veg: "🥦", leafy: "🥬",
  fruit_veg_hardy: "🍎", dairy: "🧀", eggs: "🥚", bread: "🍞", pantry: "🥫", drink: "🧃",
};
export function foodEmoji(name: string, group?: string): string {
  return FOOD_EMOJI.find(([re]) => re.test(name))?.[1] ?? GROUP_EMOJI[group ?? ""] ?? "▫️";
}

// One line per product: the same product bought more than once is merged.
// Pieces ("16 individual eggs") only when every pack's count is known;
// otherwise packs. Never a mix: one 6-pack and one 10-pack were once shown as
// "7 packs".
function productLines(list: Row[], timeZone: string, withDate: boolean, withSource = false, emoji = false): string[] {
  const merged = new Map<string, { row: Row; packs: number; pieces: number | null }>();
  for (const i of list) {
    const key = shortName(i.name).toLowerCase();
    const m = merged.get(key);
    // Eggs: the count from the name too ("Organic eggs (10)").
    const named = i.food_group === "eggs" ? i.name.match(/\((\d{1,2})\)/) : null;
    const counted = i.status === "full"
      ? pieces(i.pack_count, i.pack_size) ?? (named ? Number(named[1]) * (i.pack_count || 1) : null) : null;
    const packs = i.pack_count || 1;
    if (m) {
      m.packs += packs;
      m.pieces = m.pieces !== null && counted !== null ? m.pieces + counted : null;
    } else merged.set(key, { row: i, packs, pieces: counted });
  }
  return [...merged.values()].map(({ row, packs, pieces: n }) => {
    const count = n ?? packs;
    let line = `${emoji ? `${foodEmoji(row.name, row.food_group)} ` : ""}${escapeHtml(shortName(row.name))}`;
    if (n !== null) line += ` · ${T.piecesOf(count, row.name)}`;
    else if (count > 1) line += ` · ${packWord(row.name, count)}`;
    if (withDate && row.est_use_by) line += ` · by ${byWhen(row.est_use_by, timeZone)}`;
    if (row.storage === "freezer" && row.frozen_at) line += ` · ${T.frozenSince(onDate(row.frozen_at, timeZone))}`;
    else if (row.thawed_at && row.storage === "fridge") line += ` · ${T.defrostingMark}`;
    if (row.is_staple) line += " · may have";
    else if (row.status === "low") line += " · low";
    else if (row.status === "partly") line += " · opened";
    if (withSource && !row.is_staple && row.shelf_life_source === "pack_date") line += " 🏷️";
    return line;
  });
}

// Kinds of food for the Fridge, Freezer and Pantry tabs, in this order.
const KINDS: [string, string[]][] = [
  ["🥩 Meat & fish", ["raw_meat"]], ["🥓 Cold cuts", ["cured_meat"]], ["🥟 Fresh pasta", ["fresh_pasta"]],
  ["🧀 Dairy & eggs", ["dairy", "eggs"]], ["🥬 Fruit & veg", ["leafy", "fruit_veg_hardy", "steam_veg"]],
  ["🍱 Ready meals & sauces", ["chilled_ready"]], ["🍞 Bread & carbs", ["bread", "carbs"]],
  ["🥫 Tins & jars", ["pantry"]], ["🧃 Drinks", ["drink"]],
];
// Shelf food that is a carb (pasta, rice, flour, crackers) rather than a tin or jar.
const CARB = /pasta|penne|fusilli|spaghetti|trofie|zitone|rigatoni|riso|rice|couscous|farro|orzo|flour|farina|cracker|taralli|grissin|biscott|bread|pane|oat|avena|cereal|polenta|gnocchi/i;

// A tab's items grouped by kind of food, soonest date first in each group.
function byKind(list: Row[], timeZone: string, withDate: boolean): string[] {
  const placed = new Set<Row>();
  const blocks: string[] = [];
  for (const [title, groups] of KINDS) {
    const kind = (i: Row) => (i.food_group === "pantry" && CARB.test(i.name) ? "carbs" : i.food_group ?? "");
    const rows = list.filter((i) => groups.includes(kind(i)));
    rows.forEach((r) => placed.add(r));
    if (rows.length) blocks.push(`<b>${title}</b>\n${fold(productLines(rows, timeZone, withDate, false, true))}`);
  }
  const other = list.filter((i) => !placed.has(i));
  if (other.length) blocks.push(`<b>▫️ Other</b>\n${fold(productLines(other, timeZone, withDate, false, true))}`);
  return blocks;
}

const fold = (lines: string[]) => {
  const body = lines.join("\n");
  return lines.length > FOLD_AFTER ? `<blockquote expandable>${body}</blockquote>` : body;
};

export async function fridgeMessage(participantId: string, timeZone: string): Promise<string | null> {
  return (await fridgePage(participantId, timeZone, "date"))?.text ?? null;
}

// The fridge list as a "page" with tabs (Martin, 3 November): the same message
// changes when a tab is tapped. "By date" is the default: fridge food, the
// soonest first, grouped by day, each date marked as from the label or
// estimated.
export async function fridgePage(participantId: string, timeZone: string, tab: Tab): Promise<{ text: string; keyboard: Keyboard } | null> {
  const items = await listItems(participantId);
  if (!items.length) return null;
  const fridge = items.filter((i) => i.storage === "fridge");
  const freezer = items.filter((i) => i.storage === "freezer");
  const pantry = items.filter((i) => i.storage === "pantry" || i.storage === "counter");
  const LINE = "┈┈┈┈┈┈┈┈┈┈┈┈┈┈";
  let text: string;
  if (tab === "date") {
    const dated = fridge.filter((i) => i.est_use_by && !i.is_staple);
    const days = new Map<string, Row[]>();
    for (const i of dated) {
      const day = i.est_use_by!.toISOString().slice(0, 10);
      if (!days.has(day)) days.set(day, []);
      days.get(day)!.push(i);
    }
    const local = (ms: number) => new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date(Date.now() + ms));
    const [today, tomorrow, inWeek] = [local(0), local(86400000), local(6 * 86400000)];
    const blocks = [...days.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([day, list]) => {
      // Urgency in colour: past, today, tomorrow, this week, later.
      const dot = day < today ? "⚫" : day === today ? "🔴" : day === tomorrow ? "🟠" : day <= inWeek ? "🟡" : "🟢";
      const title = day < today ? T.pastDate : day === today ? T.today : capital(byWhen(day, timeZone));
      const lines = productLines(list, timeZone, false, true, true);
      // Past, today and tomorrow always open; later days fold when long.
      return `${dot} <b>${title}</b>\n${day <= tomorrow ? lines.join("\n") : fold(lines)}`;
    });
    const rest = fridge.filter((i) => !i.est_use_by || i.is_staple);
    if (rest.length) blocks.push(`⚪ <b>${T.noDate}</b>\n${fold(productLines(rest, timeZone, false, false, true))}`);
    const elsewhere = [freezer.length ? `❄️ ${T.inFreezer(freezer.length)}` : "", pantry.length ? `🥫 ${T.inPantry(pantry.length)}` : ""]
      .filter(Boolean).join("  ·  ");
    const foot = [dated.some((i) => i.shelf_life_source === "pack_date") ? T.datesNote : T.datesEstimated, elsewhere].filter(Boolean);
    text = `📅 <b>${T.byDate}</b>  ·  ${T.itemsCount(fridge.length)}\n${LINE}\n\n${blocks.join("\n\n") || T.fridgeEmptyHere}\n\n${LINE}\n<i>${foot.join("\n")}</i>`;
  } else {
    const list = tab === "fridge" ? fridge : tab === "freezer" ? freezer : pantry;
    const title = { fridge: "🧊 Fridge", freezer: "❄️ Freezer", pantry: "🥫 Pantry" }[tab];
    const body = list.length ? byKind(list, timeZone, tab === "fridge").join("\n\n") : T.fridgeEmptyHere;
    text = `<b>${title}</b>  ·  ${T.itemsCount(list.length)}\n${LINE}\n\n${body}`;
  }
  return { text, keyboard: fridgeTabs(tab) };
}

const capital = (s: string) => s[0].toUpperCase() + s.slice(1);

// The tabs under the fridge page; the open one is ticked.
function fridgeTabs(open: Tab): Keyboard {
  const tab = (t: Tab, label: string) => ({ text: t === open ? `✓ ${label}` : label, callback_data: `fp:${t}` });
  return [
    [tab("date", "📅 By date"), tab("fridge", "🧊 Fridge")],
    [tab("freezer", "❄️ Freezer"), tab("pantry", "🥫 Pantry")],
    ...UPDATE_BUTTON,
  ];
}

// [✏️ Update]: the foods Pronto is least sure about (stock.ts).
export const UPDATE_BUTTON: Keyboard = [[{ text: T.updateButton, callback_data: "su:list" }]];
