// "Try it with an example kitchen" (27 Dec): everyday foods for someone without a receipt at
// hand, so they see dishes straight away. No AI, nothing about the person: a receipt row marked
// model_used = 'example' holds them. Foods they avoid are left out in code, as everywhere.
// They go with one tap, with the first real receipt, or by themselves after two days.
import { sql } from "./db.ts";
import { blocklist, isBlocked } from "./safety.ts";
import { logEvent } from "./events.ts";

export const EXAMPLE = "example";
// name, food group, where it is kept, days until its date (null: keeps)
export const EXAMPLE_FOODS: [string, string, string, number | null][] = [
  ["Chicken breast", "raw_meat", "fridge", 1], ["Spinach", "leafy", "fridge", 2], ["Cherry tomatoes", "fruit_veg_hardy", "fridge", 4],
  ["Mozzarella", "dairy", "fridge", 5], ["Courgettes", "fruit_veg_hardy", "fridge", 5], ["Bell peppers", "fruit_veg_hardy", "fridge", 7],
  ["Greek yogurt", "dairy", "fridge", 9], ["Eggs", "eggs", "fridge", 14], ["Parmesan", "dairy", "fridge", 30],
  ["Lemons", "fruit_veg_hardy", "counter", 14], ["Onions", "fruit_veg_hardy", "counter", 21], ["Garlic", "fruit_veg_hardy", "counter", 21],
  ["Potatoes", "fruit_veg_hardy", "counter", 14], ["Rice", "pantry", "pantry", null], ["Pasta", "pantry", "pantry", null], ["Chickpeas", "pantry", "pantry", null],
];

// Only into an empty kitchen: example foods never mix with someone's own.
export async function addExamples(pid: string): Promise<number> {
  const avoid = await blocklist(pid);
  const foods = EXAMPLE_FOODS.filter(([name]) => !isBlocked(name, avoid));
  return await sql.begin(async (tx) => {
    const [p] = await tx`select status, coalesce(time_zone, 'Europe/Rome') as tz from participants where id = ${pid} for update`;
    if (p?.status !== "approved") return 0;
    const [own] = await tx`select 1 from items where participant_id = ${pid} and status <> 'gone' limit 1`;
    if (own) return 0;
    await tx`delete from receipts where participant_id = ${pid} and model_used = ${EXAMPLE}`;
    const [r] = await tx`insert into receipts (participant_id, status, purchased_at, model_used)
      values (${pid}, 'confirmed', now(), ${EXAMPLE}) returning id`;
    for (const [name, group, storage, days] of foods) {
      // Dated like a pack date and just checked, so no screen asks to look at a pack that isn't there.
      await tx`insert into items (receipt_id, participant_id, name, food_group, storage, est_use_by, shelf_life_source, confidence, checked_at)
        values (${r.id}, ${pid}, ${name}, ${group}, ${storage}, (now() at time zone ${p.tz})::date + ${days}::int, 'pack_date', 0.95, now())`;
    }
    return foods.length;
  }).then(async (n) => { if (n) await logEvent(pid, "example_kitchen", { items: n }); return n as number; });
}

export async function clearExamples(pid: string): Promise<void> {
  await sql`delete from receipts where participant_id = ${pid} and model_used = ${EXAMPLE}`;
}
