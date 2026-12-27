// Loads what the use-up plan needs (plan-core.ts does the planning).
// Used by tonight's ideas (meals.ts) and the plan view in the app.
import { sql } from "./db.ts";
import { blocklist, isBlocked } from "./safety.ts";
import { portionsLeft } from "./stock.ts";
import { makePlan, mealDays, Plan, PlanItem } from "./plan-core.ts";
import { shortName } from "./fridge-view.ts";
import { localMinutes } from "./time.ts";

// How often they really eat at home, from the last 14 days of logged meals
// (Martin: "learn from my logs"). Logging is patchy, so never below 0.7, and
// 1 until there are 10 days to learn from.
export async function homeRate(pid: string, tz: string): Promise<number> {
  const [r] = await sql`
    select
      least(14, greatest(0, (now() at time zone ${tz})::date - (p.approved_at at time zone ${tz})::date))::int as observed,
      (select count(distinct (logged_at at time zone ${tz})::date)::int from meal_log
        where participant_id = p.id and logged_at > now() - interval '14 days') as days
    from participants p where p.id = ${pid}`;
  if (!r || r.observed < 10) return 1;
  return Math.min(1, Math.max(0.7, r.days / r.observed));
}

export function today(tz: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date());
}

// items: the foods to plan with (meals.ts passes its already-checked list;
// otherwise the fridge is loaded here with the same allergy and diet filter).
export async function planFor(
  p: { id: string; time_zone: string | null; default_servings: number | null; meal_slots?: string | null },
  items?: (PlanItem & { pack_size?: string | null; pack_count?: number | null; est_left?: number | null })[],
): Promise<Plan> {
  const tz = p.time_zone ?? "Europe/Rome";
  let list = items;
  if (!list) {
    const rows: any[] = await sql`
      select i.id, i.name, i.raw_text, i.food_group, i.est_use_by, i.is_staple, i.pack_size, i.pack_count, i.est_left
      from items i left join receipts r on r.id = i.receipt_id
      where i.participant_id = ${p.id} and i.status <> 'gone' and i.storage <> 'freezer'
        and r.status is distinct from 'needs_review' and i.shelf_life_source is distinct from 'date_asked' and i.est_use_by >= (now() at time zone ${tz})::date`;
    const blocked = await blocklist(p.id);
    list = rows.filter((i) => !isBlocked(`${i.name} ; ${i.raw_text ?? ""}`, blocked));
  }
  const withPortions = list.map((i) => ({ ...i, portions: (i as any).portions ?? portionsLeft(i as any) }));
  const [slots] = await sql`select meal_slots from participants where id = ${p.id}`;
  const perDay = (p.meal_slots ?? slots?.meal_slots) === "lunch_and_dinner" ? 2 : 1;
  // After 21:00 tonight's dinner is past: the plan starts tomorrow.
  const late = localMinutes(tz) >= 21 * 60;
  const days = mealDays(perDay, await homeRate(p.id, tz)).filter((d) => !late || d > 0);
  return makePlan(withPortions, today(tz), p.default_servings ?? 1, days);
}

// "🗓 So nothing goes off: tonight burgers · Thu minced beef · Fri tortellini"
export function planLine(plan: Plan, tz: string): string | null {
  const next = plan.meals.filter((m) => m.day > 0).slice(0, 3);
  if (!next.length) return null;
  const day = (n: number) => n === 1 ? "tomorrow" : new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "short" })
    .format(new Date(Date.now() + n * 86400000));
  const name = (i: PlanItem) => shortName(i.name).toLowerCase();
  return `🗓 So nothing goes off: ${next.map((m) => `${day(m.day)} ${m.main.map(name).join(" and ")}`).join(" · ")}`;
}
