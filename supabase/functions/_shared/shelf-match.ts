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
import { CATEGORY_RULES, FIXED_ROWS, SAME_DAY_ROWS, SHELF_ROWS, type ShelfCat, type ShelfRow } from "./shelf-table.ts";

const ID = 0, KEY = 1, CUES = 3, SOLD = 4, LABEL = 5, STORE = 6, STATE = 7, EST = 8, HIGH = 9, RISK = 10, GRADE = 11;

export const RAW_MEAT_FISH = new Set([
  "chicken_breast", "chicken_thighs", "minced_beef", "beef_steak", "burger", "pork_loin",
  "sausage", "turkey", "salmon", "white_fish", "prawns",
  // round 2 (24 Dec)
  "whole_chicken", "raw_chicken_wings", "veal", "lamb", "rabbit", "pork_ribs",
  "squid", "octopus", "cuttlefish", "tuna_steak", "swordfish", "sea_bass", "sea_bream", "anchovies",
]);
const PACKED = ["prepacked_whole", "vacuum_packed", "prepacked_ready_to_eat"];
export const PACKED_RAW_DAYS = 2; // Martin, 21 Dec: "we can safely put 2 to 3 days"; the cautious end
export const SAFETY_CHILLED_MAX = 10;

const byId = new Map<number, ShelfRow>(SHELF_ROWS.map((r) => [r[ID], r]));
export const shelfRow = (id: number | null | undefined): ShelfRow | null => (id ? byId.get(id) ?? null : null);

// How well a row's receipt words match the printed line: each matched cue
// counts its number of words, so "YOGURT FRAGOLA" beats plain "YOGURT".
function cueHits(row: ShelfRow, raw: string): number {
  const text = ` ${raw.toUpperCase().replace(/[^A-Z0-9À-Ü]+/g, " ")} `;
  let n = 0;
  for (const c of row[CUES]) {
    const cue = c.replace(/[^A-Z0-9À-Ü]+/g, " ").trim();
    if (cue && text.includes(` ${cue} `)) n += cue.split(" ").length;
  }
  return n;
}

const known = (r: ShelfRow) => (r[EST] < 0 ? 9999 : r[EST]); // rows with an estimate first, shortest first

// The row for this line: same food, state and place; then the way it is sold;
// then the most receipt words matched. Still a tie: the shortest estimate (safe side).
// No row for this food in this place: null (the reading's own estimate is used).
export function findRow(key: string, soldAs: string, storage: string, rawText: string, state = "whole_unopened"): ShelfRow | null {
  if (!key || key === "none") return null;
  const same = SHELF_ROWS.filter((r) => r[KEY] === key && r[STATE] === state && r[STORE] === storage);
  if (!same.length) return null;
  const sold = same.filter((r) => r[SOLD] === soldAs);
  const pool = sold.length ? sold : same;
  return [...pool].sort((a, b) => cueHits(b, rawText) - cueHits(a, rawText) || known(a) - known(b) || a[ID] - b[ID])[0];
}

// Days from purchase for an unopened food, from its row; null when the
// research had no purchase evidence for it (round 2): the reading's own
// estimate is used instead.
export function rowDays(row: ShelfRow): number | null {
  let d = row[EST];
  const raw = RAW_MEAT_FISH.has(row[KEY]) && row[STORE] === "fridge";
  if (raw && PACKED.includes(row[SOLD]) && !FIXED_ROWS.includes(row[ID])) d = PACKED_RAW_DAYS;
  if (d < 0) return null;
  if (row[RISK] === "safety" && row[STORE] === "fridge") d = Math.min(d, SAFETY_CHILLED_MAX);
  return Math.max(SAME_DAY_ROWS.includes(row[ID]) ? 0 : 1, Math.min(730, d));
}

// Days from the moment of opening (0 = use the same day), or null when the
// table has no opened row for this food as sold and kept.
export function openedDays(row: ShelfRow, storage = row[STORE]): number | null {
  const opened = SHELF_ROWS.filter((r) => r[KEY] === row[KEY] && r[STATE] === "opened_or_cut" && r[STORE] === storage);
  if (!opened.length) return null;
  const sold = opened.filter((r) => r[SOLD] === row[SOLD]);
  const usable = (sold.length ? sold : opened).filter((r) => r[EST] >= 0);
  if (!usable.length) return null;
  const pick = usable.reduce((a, b) => (b[EST] < a[EST] ? b : a));
  let d = pick[EST];
  if (pick[RISK] === "safety" && storage === "fridge") d = Math.min(d, SAFETY_CHILLED_MAX);
  return Math.max(0, d);
}

// The same food kept somewhere else (moved between counter and fridge):
// days from purchase there, or null if the table has no such row.
export function daysIfKept(row: ShelfRow, storage: string): number | null {
  if (row[STORE] === storage) return rowDays(row);  // may be null
  const other = findRow(row[KEY], row[SOLD], storage, row[CUES].join(" "), row[STATE]);
  return other ? rowDays(other) : null;
}

// Is this a food whose printed date is about safety (use-by), not quality
// (best before)? Decided by the table, then its kind of food, then its group,
// so nobody has to say which kind of date the pack has (Martin, 26 Dec).
export function isSafetyFood(row: ShelfRow | null, cat: string | null | undefined, group: string, storage = "fridge"): boolean {
  if (row) return row[RISK] === "safety";
  const rule = categoryRule(cat, "", storage);
  if (rule) return rule[6] === "safety";
  return ["raw_meat", "cured_meat", "fresh_pasta", "chilled_ready", "steam_veg"].includes(group);
}

// How long this food keeps in the freezer, in days; null if the table doesn't say.
export function freezerDays(row: ShelfRow | null, cat: string | null | undefined): number | null {
  if (row) {
    const f = SHELF_ROWS.filter((r) => r[KEY] === row[KEY] && r[STORE] === "freezer" && r[EST] > 0);
    if (f.length) return Math.min(...f.map((r) => r[EST]));
  }
  const rules = CATEGORY_RULES.filter((c) => !!cat && c[0] === cat && c[2] === "freezer" && c[4] > 0);
  return rules.length ? Math.min(...rules.map((c) => c[4])) : null;
}

// How unsure Pronto is about a food's date, to choose what to ask while dishes
// load (Martin, 21 Dec: questions follow how unsure the estimate is, raw meat
// and fish first). Higher = ask sooner. A date the person gave is never asked.
export function uncertainty(row: ShelfRow | null, group: string): number {
  if (row && RAW_MEAT_FISH.has(row[KEY]) && PACKED.includes(row[SOLD])) return 100;
  if (!row) return group === "raw_meat" ? 90 : ["chilled_ready", "fresh_pasta", "dairy", "cured_meat"].includes(group) ? 6 : 4;
  const grade = row[GRADE] === "C" ? 3 : row[GRADE] === "B" ? 2 : 1;
  const risk = row[RISK] === "safety" ? 2 : 1;
  const width = row[EST] < 0 ? 2 : Math.min(2, (row[HIGH] - row[EST]) / Math.max(1, row[EST]));
  const dated = row[LABEL] === "none" ? 0 : 1; // only a pack with a printed date can answer
  return dated * (risk * grade + width);
}

// Foods with no row of their own (24 Dec): the category rule for this kind of
// food, kept and sold this way. The reading's estimate for the exact product
// is used, but never above the category's upper bound; without one, the
// category's own number. The same safety cap applies.
export function categoryRule(cat: string | null | undefined, soldAs: string, storage: string, state = "whole_unopened"): ShelfCat | null {
  if (!cat || cat === "none") return null;
  const same = CATEGORY_RULES.filter((c) => c[0] === cat && c[2] === storage && c[3] === state);
  if (!same.length) return null;
  const sold = same.filter((c) => c[1] === soldAs);
  return (sold.length ? sold : same).reduce((a, b) => (b[4] < a[4] ? b : a));
}

export function categoryDays(rule: ShelfCat, readingDays?: number | null): number {
  let d = readingDays && readingDays > 0 ? Math.min(rule[5], readingDays) : rule[4];
  if (rule[6] === "safety" && rule[2] === "fridge") d = Math.min(d, SAFETY_CHILLED_MAX);
  return Math.max(rule[4] === 0 ? 0 : 1, Math.min(730, d));
}

// Days from opening for a food with no row, from its category; null if none.
export function openedCategoryDays(cat: string | null | undefined, storage: string): number | null {
  const rule = categoryRule(cat, "", storage, "opened_or_cut");
  if (!rule) return null;
  let d = rule[4];
  if (rule[6] === "safety" && storage === "fridge") d = Math.min(d, SAFETY_CHILLED_MAX);
  return Math.max(0, d);
}

// The same, for loose fruit and veg with no printed date (Martin, 24 Dec): asked
// how they look, competing with packs on equal terms by grade, risk and range.
export function lookUncertainty(row: ShelfRow): number {
  const grade = row[GRADE] === "C" ? 3 : row[GRADE] === "B" ? 2 : 1;
  const risk = row[RISK] === "safety" ? 2 : 1;
  const width = row[EST] < 0 ? 2 : Math.min(2, (row[HIGH] - row[EST]) / Math.max(1, row[EST]));
  return risk * grade + width;
}

export const rowFacts = (row: ShelfRow) => ({
  id: row[ID], key: row[KEY], sold_as: row[SOLD], label: row[LABEL], storage: row[STORE],
  risk: row[RISK], grade: row[GRADE], est: row[EST], high: row[HIGH],
});
