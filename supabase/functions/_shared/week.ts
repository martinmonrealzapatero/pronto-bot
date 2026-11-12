// "Your week" (engagement review, 12 November): what the person got out of
// their kitchen this week, and how many weeks in a row they have kept it up
// to date. Everything is worked out in code from data Pronto already holds
// (meals, items, receipts, events): no AI call and nothing new is stored.
//
// Rules, so this stays honest and kind (docs/engagement-review.md):
// - It counts weeks, not days: one small action in a week is enough, so a
//   night out, a busy day or being ill never costs anything.
// - One missed week in a row is forgiven. Two end the run quietly.
// - Nothing here is ever sent as a reminder, and no "you're about to lose
//   it" is ever shown. A run that ended is simply not mentioned.
// - The numbers are what Pronto was told, said as such, never a claim about
//   money saved.
// - The person can switch it off (week_off / week_on events).
import { sql } from "./db.ts";

// Things the person did themselves that keep their kitchen list true.
// Pronto's own guesses (a meal assumed cooked after 12 hours) never count.
export const UPKEEP_EVENTS = [
  "receipt_received", "confirm_ok", "photo_received",
  "option_tapped", "cooked_confirmed", "cooked_other", "meal_eaten_message", "ate_out", "skipped",
  "fridge_updated", "kitchen_item", "item_binned", "opened_by_message", "freeze_done", "freezer_update", "defrost_done",
  "stock_answer", "left_check_answer", "lunch_check_answer", "bin_answer",
];

// The Monday of the week a moment falls in, in the person's time zone, as YYYY-MM-DD.
export function weekStart(at: Date, timeZone: string): string {
  const local = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
  const d = new Date(`${local}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

function weeksBefore(monday: string, n: number): string {
  const d = new Date(`${monday}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 7 * n);
  return d.toISOString().slice(0, 10);
}

// How many weeks in the current run the kitchen was kept up to date.
// - This week counts as soon as something was done in it; before that, the
//   run is what it was at the end of last week (an unfinished week is never
//   a miss).
// - One missed week between two kept weeks is forgiven and not counted.
// - Two missed weeks in a row end the run.
export function rhythm(activeWeeks: string[], thisWeek: string): { weeks: number; thisWeek: boolean } {
  const active = new Set(activeWeeks);
  const now = active.has(thisWeek);
  let weeks = 0;
  let missed = 0;
  for (let n = now ? 0 : 1; n < 520; n++) {
    if (active.has(weeksBefore(thisWeek, n))) {
      weeks++;
      missed = 0;
    } else if (++missed > 1) break;
  }
  // A run that is only last week's forgiven gap is not a run.
  return { weeks, thisWeek: now };
}

export type Week = {
  meals: number; // meals the person logged this week
  used: number; // fresh foods finished on or before their date this week
  usedEur: number; // what those foods cost on the receipt
  weeks: number; // weeks in a row the kitchen was kept up to date (0 or 1: not shown)
  thisWeek: boolean; // something was done this week
};

// The words shown in the app and in the Sunday message. One place, so both
// say the same thing. Singular and plural are spelled out; zero lines are
// left out instead of showing "0".
export function weekLines(w: Week): string[] {
  const lines: string[] = [];
  if (w.meals > 0) lines.push(`${w.meals} meal${w.meals === 1 ? "" : "s"} cooked from your kitchen`);
  if (w.used > 0) {
    const eur = w.usedEur >= 1 ? ` (about €${Math.round(w.usedEur)} of food)` : "";
    lines.push(`${w.used} fresh food${w.used === 1 ? "" : "s"} finished before ${w.used === 1 ? "its" : "their"} date${eur}`);
  }
  return lines;
}

// "3 weeks in a row" only from the second week, and only as a fact.
export function rhythmLine(w: Week): string {
  return w.weeks >= 2 ? `Kitchen kept up to date ${w.weeks} weeks in a row.` : "";
}

export async function weekOff(pid: string): Promise<boolean> {
  const [e] = await sql`
    select event from events where participant_id = ${pid} and event in ('week_off', 'week_on')
    order by at desc, id desc limit 1`;
  return e?.event === "week_off";
}

// This week so far (Monday to now, the person's time zone).
export async function weekSummary(pid: string, timeZone: string, now = new Date()): Promise<Week> {
  const monday = weekStart(now, timeZone);
  const [m] = await sql`
    select
      (select count(*)::int from meal_log
        where participant_id = ${pid} and (logged_at at time zone ${timeZone})::date >= ${monday}::date)
      - (select count(*)::int from events
        where participant_id = ${pid} and event = 'cooked_assumed' and (at at time zone ${timeZone})::date >= ${monday}::date)
      as meals`;
  // Finished on or before its date, and not thrown away. Pantry food and
  // drinks keep for months, so they are left out: they were never at risk.
  const [u] = await sql`
    select count(*)::int as used, coalesce(sum(greatest(coalesce(i.price_eur, 0) - coalesce(i.discount_eur, 0), 0)), 0)::float as eur
    from items i
    where i.participant_id = ${pid} and i.status = 'gone' and i.used_at is not null
      and (i.used_at at time zone ${timeZone})::date >= ${monday}::date
      and i.est_use_by is not null and i.food_group not in ('pantry', 'drink') and not i.is_staple
      and (i.used_at at time zone ${timeZone})::date <= i.est_use_by
      and not exists (
        select 1 from events e
        where e.participant_id = ${pid} and e.event = 'item_binned' and e.props->>'item' = i.id::text)`;
  const weeks = await sql`
    select distinct to_char(date_trunc('week', at at time zone ${timeZone}), 'YYYY-MM-DD') as w
    from events where participant_id = ${pid} and event = any(${UPKEEP_EVENTS})`;
  const r = rhythm(weeks.map((x) => x.w as string), monday);
  return { meals: Math.max(0, m.meals), used: u.used, usedEur: Number(u.eur), weeks: r.weeks, thisWeek: r.thisWeek };
}
