// Picks a food's row in the shelf-life research table (shelf-table.ts, Italy
// only) and turns it into Pronto's estimate. No database, no AI: pure rules,
// so they can be tested on their own. Martin's decisions, 21 Dec 2026:
//  - A printed date always governs: use-by is safety, best-before is quality.
//    The table never estimates past a date the person gave (callers keep pack
//    dates as they are).
//  - Prepacked raw meat and fish: 2 days without a pack date (asked for first
//    while dishes load). Meat and fish from the counter keep the table's
//    shorter figure (Italian guidance: about 24 hours), never under 1 day.
//  - The 10-day cap holds only for chilled foods that carry a safety risk;
//    quality foods (eggs, hard cheese, roots, citrus...) use their own row.
//  - Opening starts a new, usually shorter limit from that moment; the earlier
//    of that limit and the current date wins.
import { SHELF_ROWS, type ShelfRow } from "./shelf-table.ts";

const ID = 0, KEY = 1, CUES = 3, SOLD = 4, LABEL = 5, STORE = 6, STATE = 7, EST = 8, HIGH = 9, RISK = 10, GRADE = 11;

export const RAW_MEAT_FISH = new Set([
  "chicken_breast", "chicken_thighs", "minced_beef", "beef_steak", "burger", "pork_loin",
  "sausage", "turkey", "salmon", "white_fish", "prawns",
]);
const PACKED = ["prepacked_whole", "vacuum_packed", "prepacked_ready_to_eat"];
export const PACKED_RAW_DAYS = 2; // Martin, 21 Dec: "we can safely put 2 to 3 days"; the cautious end
export const SAFETY_CHILLED_MAX = 10;

const byId = new Map<number, ShelfRow>(SHELF_ROWS.map((r) => [r[ID], r]));
export const shelfRow = (id: number | null | undefined): ShelfRow | null => (id ? byId.get(id) ?? null : null);

// How many of a row's receipt words appear in the printed line.
function cueHits(row: ShelfRow, raw: string): number {
  const text = ` ${raw.toUpperCase().replace(/[^A-Z0-9À-Ü]+/g, " ")} `;
  return row[CUES].filter((c) => text.includes(` ${c.replace(/[^A-Z0-9À-Ü]+/g, " ").trim()} `)).length;
}

// The row for this line: same food, state and place; then the way it is sold;
// then the most receipt words matched. Still a tie: the shortest estimate (safe side).
// No row for this food in this place: null (the reading's own estimate is used).
export function findRow(key: string, soldAs: string, storage: string, rawText: string, state = "whole_unopened"): ShelfRow | null {
  if (!key || key === "none") return null;
  const same = SHELF_ROWS.filter((r) => r[KEY] === key && r[STATE] === state && r[STORE] === storage);
  if (!same.length) return null;
  const sold = same.filter((r) => r[SOLD] === soldAs);
  const pool = sold.length ? sold : same;
  return [...pool].sort((a, b) => cueHits(b, rawText) - cueHits(a, rawText) || a[EST] - b[EST] || a[ID] - b[ID])[0];
}

// Days from purchase for an unopened food, from its row.
export function rowDays(row: ShelfRow): number {
  let d = row[EST];
  const raw = RAW_MEAT_FISH.has(row[KEY]) && row[STORE] === "fridge";
  if (raw && PACKED.includes(row[SOLD])) d = PACKED_RAW_DAYS;
  if (row[RISK] === "safety" && row[STORE] === "fridge") d = Math.min(d, SAFETY_CHILLED_MAX);
  return Math.max(1, Math.min(730, d));
}

// Days from the moment of opening (0 = use the same day), or null when the
// table has no opened row for this food as sold and kept.
export function openedDays(row: ShelfRow, storage = row[STORE]): number | null {
  const opened = SHELF_ROWS.filter((r) => r[KEY] === row[KEY] && r[STATE] === "opened_or_cut" && r[STORE] === storage);
  if (!opened.length) return null;
  const sold = opened.filter((r) => r[SOLD] === row[SOLD]);
  const pick = (sold.length ? sold : opened).reduce((a, b) => (b[EST] < a[EST] ? b : a));
  let d = pick[EST];
  if (pick[RISK] === "safety" && storage === "fridge") d = Math.min(d, SAFETY_CHILLED_MAX);
  return Math.max(0, d);
}

// The same food kept somewhere else (moved between counter and fridge):
// days from purchase there, or null if the table has no such row.
export function daysIfKept(row: ShelfRow, storage: string): number | null {
  if (row[STORE] === storage) return rowDays(row);
  const other = findRow(row[KEY], row[SOLD], storage, row[CUES].join(" "), row[STATE]);
  return other ? rowDays(other) : null;
}

// How unsure Pronto is about a food's date, to choose what to ask while dishes
// load (Martin, 21 Dec: questions follow how unsure the estimate is, raw meat
// and fish first). Higher = ask sooner. A date the person gave is never asked.
export function uncertainty(row: ShelfRow | null, group: string): number {
  if (row && RAW_MEAT_FISH.has(row[KEY]) && PACKED.includes(row[SOLD])) return 100;
  if (!row) return group === "raw_meat" ? 90 : ["chilled_ready", "fresh_pasta", "dairy", "cured_meat"].includes(group) ? 6 : 4;
  const grade = row[GRADE] === "C" ? 3 : row[GRADE] === "B" ? 2 : 1;
  const risk = row[RISK] === "safety" ? 2 : 1;
  const width = Math.min(2, (row[HIGH] - row[EST]) / Math.max(1, row[EST]));
  const dated = row[LABEL] === "none" ? 0 : 1; // only a pack with a printed date can answer
  return dated * (risk * grade + width);
}

export const rowFacts = (row: ShelfRow) => ({
  id: row[ID], key: row[KEY], sold_as: row[SOLD], label: row[LABEL], storage: row[STORE],
  risk: row[RISK], grade: row[GRADE], est: row[EST], high: row[HIGH],
});
