// The fridge list as a Telegram message: short names, duplicates merged,
// a use-by hint on urgent items, an icon per group, and long groups folded
// (tap to expand). Breakfast staples are shown as "may have".
import { sql } from "./db.ts";
import { escapeHtml } from "./telegram.ts";
import { T } from "./texts.ts";

const FOLD_AFTER = 6; // groups longer than this are folded

// Drops store brands that receipts put in front of names.
export function shortName(name: string): string {
  return name
    .replace(/^(esselunga|essel\.?|ess\.?|naturama|rana|mutti|voiello|mila|skipper)\s+/i, "")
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

export async function fridgeMessage(participantId: string, timeZone: string): Promise<string | null> {
  // Items of a receipt waiting for "Same receipt?" are left out.
  const items: Row[] = await sql`
    select i.name, i.storage, i.est_use_by, i.is_staple, i.status, i.pack_count, i.pack_size, i.frozen_at, i.thawed_at, i.food_group
    from items i
    join receipts r on r.id = i.receipt_id
    where i.participant_id = ${participantId} and i.status <> 'gone' and r.status <> 'needs_review'
    order by i.est_use_by nulls last, i.name`;
  if (!items.length) return null;

  const soon = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
  const isUseFirst = (i: Row) =>
    !i.is_staple && i.storage === "fridge" && !!i.est_use_by && i.est_use_by.toISOString().slice(0, 10) <= soon;

  const groups: [string, Row[], boolean][] = [
    ["🔴 Use first", items.filter(isUseFirst), true],
    ["🧊 Fridge", items.filter((i) => i.storage === "fridge" && !isUseFirst(i)), false],
    ["❄️ Freezer", items.filter((i) => i.storage === "freezer"), false],
    ["🥫 Pantry", items.filter((i) => i.storage === "pantry" || i.storage === "counter"), false],
  ];

  const blocks = groups
    .filter(([, list]) => list.length)
    .map(([title, list, withDate]) => {
      // Merge the same product bought more than once. Pieces ("16 individual
      // eggs") only when every pack's count is known; otherwise packs. Never
      // a mix: one 6-pack and one 10-pack were once shown as "7 packs".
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
      const lines = [...merged.values()].map(({ row, packs, pieces: n }) => {
        const counted = n !== null;
        const count = n ?? packs;
        let line = escapeHtml(shortName(row.name));
        if (counted) line += ` · ${T.piecesOf(count, row.name)}`;
        else if (count > 1) line += ` · ${packWord(row.name, count)}`;
        if (withDate && row.est_use_by) line += ` · by ${byWhen(row.est_use_by, timeZone)}`;
        if (row.storage === "freezer" && row.frozen_at) line += ` · ${T.frozenSince(onDate(row.frozen_at, timeZone))}`;
        else if (row.thawed_at && row.storage === "fridge") line += ` · ${T.defrostingMark}`;
        if (row.is_staple) line += " · may have";
        else if (row.status === "low") line += " · low";
        return line;
      });
      const body = lines.join("\n");
      const content = lines.length > FOLD_AFTER ? `<blockquote expandable>${body}</blockquote>` : body;
      return `<b>${title}</b>\n${content}`;
    });
  return blocks.join("\n\n");
}
