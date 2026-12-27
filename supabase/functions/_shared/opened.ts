// Jars, tins and cartons keep in the pantry while closed, but go in the
// fridge once opened (Martin, November 2026: an open jar of passata belongs
// in the fridge). When one is marked opened, it moves to the fridge with a
// short use-by, so it shows up under "Use first" and in meal ideas.
import { sql } from "./db.ts";

const FRIDGE_ONCE_OPEN =
  /passata|sauce|pesto|ragu|ragù|tinned|canned|tuna|beans|chickpeas|lentils|coconut milk|cream|milk|juice|jam|mayonnaise|olives|pickles|capers|anchov|stock|broth|hummus/i;
export const OPEN_DAYS = 3;

export function fridgeOnceOpen(name: string, foodGroup: string, storage: string): boolean {
  return (storage === "pantry" || storage === "counter") && ["pantry", "drink"].includes(foodGroup) &&
    FRIDGE_ONCE_OPEN.test(name);
}

// Call after packs are marked opened or low. Dry goods (pasta, rice) stay put.
// Returns the ids moved to the fridge.
// day: when it was opened, if that wasn't today ("Yes, I cooked it" two days later).
export async function moveOpenedToFridge(ids: string[], day: string | null = null): Promise<string[]> {
  if (!ids.length) return [];
  const rows = await sql`
    select id, name, food_group, storage from items
    where id = any(${ids}::uuid[]) and status in ('partly', 'low')`;
  const move = rows.filter((r) => fridgeOnceOpen(r.name, r.food_group, r.storage)).map((r) => r.id);
  if (!move.length) return [];
  await sql`
    update items set storage = 'fridge', food_group = 'chilled_ready', shelf_life_source = 'category_default',
      est_use_by = least(coalesce(est_use_by, coalesce(${day}::date, current_date) + ${OPEN_DAYS}::int), coalesce(${day}::date, current_date) + ${OPEN_DAYS}::int)
    where id = any(${move}::uuid[])`;
  return move;
}
