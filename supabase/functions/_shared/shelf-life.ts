// How long a food keeps: one general strategy for every food (Martin,
// 17 November: no special rules for special cases).
//  1. The receipt reading estimates this exact product as sold (keeps_days).
//  2. Code applies safety limits by risk: raw meat and fish never more than
//     4 days without a pack date (Martin's decision).
//  3. A big discount on fresh food means it is probably near its date.
//  4. Corrections from many people move an estimate, slowly and only after
//     10 of them, and only when settings.learn_dates is on.
// The person's own pack date always wins.
import { sql } from "./db.ts";

// The most days an estimate may give a food without a pack date, by group.
export const MAX_DAYS: Record<string, number> = {
  raw_meat: 4, fresh_pasta: 21, chilled_ready: 10, steam_veg: 10, leafy: 7, cured_meat: 60,
  fruit_veg_hardy: 30, dairy: 45, eggs: 28, bread: 35, pantry: 730, drink: 730,
};
// Used only when the reading gives no estimate: the short end for the group.
export const FALLBACK_DAYS: Record<string, number> = {
  raw_meat: 2, cured_meat: 5, fresh_pasta: 5, chilled_ready: 3, steam_veg: 3, leafy: 2,
  fruit_veg_hardy: 5, dairy: 7, eggs: 21, bread: 4, pantry: 180, drink: 180,
};
const FRESH = ["raw_meat", "cured_meat", "fresh_pasta", "chilled_ready", "steam_veg", "leafy", "fruit_veg_hardy", "dairy", "bread"];

export function estimateDays(group: string, keepsDays: number | null | undefined): number {
  const max = MAX_DAYS[group] ?? 7;
  const est = Number.isFinite(keepsDays) && (keepsDays as number) >= 1 ? Math.round(keepsDays as number) : (FALLBACK_DAYS[group] ?? 3);
  return Math.max(1, Math.min(max, est));
}

// Bought at a big discount (a third off or more): often near its date.
export function nearDateDiscount(group: string, price: number, discount: number): boolean {
  return FRESH.includes(group) && price > 0 && discount > 0 && discount / price >= 0.3;
}

// Once opened, risky foods keep only a few days; dry bakery, fruit, eggs and
// hard cheese keep about as long as before (Martin: "it's just bread").
const OPENED_DAYS: Record<string, number> = {
  raw_meat: 1, fresh_pasta: 2, chilled_ready: 3, steam_veg: 3, leafy: 2, cured_meat: 4, dairy: 4,
};
export async function shortenOnOpen(ids: string[]) {
  if (!ids.length) return;
  for (const [group, days] of Object.entries(OPENED_DAYS)) {
    await sql`update items set est_use_by = least(coalesce(est_use_by, current_date + ${days}::int), current_date + ${days}::int)
      where id = any(${ids}::uuid[]) and food_group = ${group} and storage <> 'freezer'`;
  }
}

// A date someone gave for a food: remembered for the product only.
export async function recordDate(itemId: string, useBy: string) {
  const [s] = await sql`select learn_dates from settings`;
  if (!s?.learn_dates) return;
  const [r] = await sql`
    select r.store, i.raw_text, (${useBy}::date - r.purchased_at::date) as days
    from items i join receipts r on r.id = i.receipt_id where i.id = ${itemId}`;
  if (!r?.raw_text || r.days === null || r.days < 0 || r.days > 730) return;
  const norm = (x: string) => x.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  await sql`insert into product_shelf_life (key, days) values (${`${norm(r.store ?? "")}|${norm(r.raw_text)}`}, ${r.days})`;
}

// What corrections say, applied safely: nothing before 10; then the short end
// of what was reported, at most 1 day more per 10 corrections, and never above
// the most recent correction.
export function learnedDays(estimate: number, reported: number[] /* newest first */): number {
  if (reported.length < 10) return estimate;
  const sorted = [...reported].sort((a, b) => a - b);
  const shortEnd = sorted[Math.floor(sorted.length * 0.2)];
  const step = Math.floor(reported.length / 10);
  let days = shortEnd < estimate ? shortEnd : Math.min(shortEnd, estimate + step);
  days = Math.min(days, reported[0]);
  return Math.max(1, days);
}

export async function reportedFor(keys: string[]): Promise<Map<string, number[]>> {
  const out = new Map<string, number[]>();
  if (!keys.length) return out;
  const [s] = await sql`select learn_dates from settings`;
  if (!s?.learn_dates) return out;
  const rows = await sql`select key, days from product_shelf_life where key = any(${keys}) order by created_at desc`;
  for (const r of rows) out.set(r.key, [...(out.get(r.key) ?? []), r.days].slice(0, 100));
  return out;
}

// Personal learning (Martin, 18 November): people rebuy the products they like,
// from their own shop, so their own corrected dates are the best guide for
// their next purchase of the same product. Safe in one direction only:
//  - a correction that makes the date shorter applies from the next purchase;
//  - a longer date needs 2 corrections, and then the shorter of the 2 is used;
//  - raw meat and fish never go above 4 days without the pack's own date.
export function personalDays(group: string, estimate: number, mine: number[] /* newest first */): number {
  if (!mine.length) return estimate;
  let days = estimate;
  if (mine[0] < estimate) days = mine[0];
  else if (mine.length >= 2 && mine[1] > estimate) days = Math.min(mine[0], mine[1]);
  if (group === "raw_meat") days = Math.min(days, MAX_DAYS.raw_meat);
  return Math.max(1, days);
}

// Their own corrected dates for these products (days after purchase, newest first).
export async function myDatesFor(pid: string, rawTexts: string[]): Promise<Map<string, number[]>> {
  const out = new Map<string, number[]>();
  if (!rawTexts.length) return out;
  const rows = await sql`
    select upper(i.raw_text) as k, (i.est_use_by - r.purchased_at::date) as days
    from items i join receipts r on r.id = i.receipt_id
    where i.participant_id = ${pid} and i.shelf_life_source = 'pack_date' and i.est_use_by is not null
      and upper(i.raw_text) = any(${rawTexts.map((t) => t.toUpperCase())})
    order by i.created_at desc limit 200`;
  for (const r of rows) if (r.days >= 0 && r.days <= 730) out.set(r.k, [...(out.get(r.k) ?? []), r.days].slice(0, 5));
  return out;
}
