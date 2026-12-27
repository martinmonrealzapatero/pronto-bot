// "Your week" (engagement review, 12 November): what the person got out of
// their kitchen this week, and how many days in a row they have kept it up
// to date. Everything is worked out in code from data Pronto already holds
// (meals, items, receipts, events): no AI call and nothing new is stored.
//
// Rules, so this stays honest and kind (docs/engagement-review.md):
// - It counts weeks, not days: one small action in a week is enough, so a
//   night out, a busy day or being ill never costs anything.
// - One missed week in a row is forgiven. Two end the run quietly.
// - Martin, 23 Nov: the streak must be honest, Duolingo style. A day covered
//   by a freeze keeps it alive but never adds +1; with no freezes left a
//   missed day starts it again from 0; and Pronto warns once, in the evening,
//   when the streak is at risk (streakRisk, jobs/run.ts).
// - The numbers are what Pronto was told, said as such, never a claim about
//   money saved.
// - The person can switch it off (week_off / week_on events).
import { sql } from "./db.ts";
import { shortName } from "./fridge-view.ts";

// Things the person did themselves that keep their kitchen list true.
// Pronto's own guesses (a meal assumed cooked after 12 hours) never count.
// Only days the person changed their kitchen count (Martin, 22 Nov): adding
// food, marking or correcting it, answering a check about it, or cooking
// (which uses foods up). Choosing an idea, eating out or skipping doesn't.
export const UPKEEP_EVENTS = [
  "receipt_received", "confirm_ok", "photo_received",
  "cooked_confirmed", "cooked_other", "meal_eaten_message",
  "fridge_updated", "kitchen_item", "item_binned", "opened_by_message", "freeze_done", "freezer_update", "defrost_done",
  "stock_answer", "left_check_answer", "lunch_check_answer", "bin_answer",
  "check_answer", "item_cleared", "missing_marked",
  // A use-by date from the pack (food details, or while the dishes load; Martin, 15 Dec).
  "date_set",
];

// The Monday of the week a moment falls in, in the person's time zone, as YYYY-MM-DD.
export function weekStart(at: Date, timeZone: string): string {
  const local = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
  const d = new Date(`${local}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

// Days in a row the kitchen list was kept up to date (Martin, 13 November:
// people eat from their fridge nearly every day, so it counts days).
// Kind rules, so it never turns into a chore or a guilt trip:
// - Today counts as soon as something is done; before that, the run is what
//   it was last night (an unfinished day is never a miss).
// - Days away (the person said "I'm away until…") are skipped: they neither
//   count nor break the run.
// - Missed days use a streak freeze (see streak()). A run that ended is never mentioned.
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// Streak freezes, like Duolingo's (Martin, 18 November), instead of "one
// missed day a week is forgiven": you hold up to 2 freezes, start with 1 and
// earn 1 more for every 7 days in a row. A missed day uses one automatically
// (the day shows as frozen); with none left, the run starts again. Days away
// are skipped, and today not done yet is never a miss.
export const MAX_FREEZES = 2;
export function streak(activeDays: string[], awayDays: string[], today: string):
  { days: number; today: boolean; freezes: number; frozen: string[] } {
  const active = new Set(activeDays), away = new Set(awayDays);
  const first = [...active].filter((d) => d <= today).sort()[0];
  let days = 0, freezes = 1;
  const frozen: string[] = [];
  if (first) {
    for (let d = first; d <= today; d = addDays(d, 1)) {
      if (active.has(d)) {
        days++;
        if (days % 7 === 0 && freezes < MAX_FREEZES) freezes++;
      } else if (away.has(d) || d === today) {
        continue;
      } else if (days > 0 && freezes > 0) {
        freezes--;
        frozen.push(d);
      } else {
        days = 0;
      }
    }
  }
  return { days, today: active.has(today), freezes, frozen };
}

// Is the streak at risk tonight? Only for a run worth keeping (2 days or
// more), and only when today isn't done yet:
// - "reset": no freezes left, so missing today starts it again from 0.
// - "freeze": yesterday was already missed (Martin: tell people after 2 days
//   without using it), and missing today uses another freeze.
export function streakRisk(r: { days: number; today: boolean; freezes: number; frozen: string[] }, today: string, away: string[] = []):
  null | "reset" | "freeze" {
  if (r.today || r.days < 2 || away.includes(today)) return null;
  if (r.freezes === 0) return "reset";
  if (r.frozen.includes(addDays(today, -1))) return "freeze";
  return null;
}

export type DayState = "done" | "frozen" | "away" | "today" | "later" | "missed";

export type Week = {
  meals: number; // meals the person logged this week
  used: number; // fresh foods finished on or before their date this week
  usedEur: number; // what those foods cost on the receipt
  days: number; // days in a row the kitchen was kept up to date (0 or 1: not shown)
  today: boolean; // something was done today
  receipts?: number; // receipts added this week
  weekDays?: { day: string; state: "done" | "frozen" | "away" | "today" | "later" | "missed" }[]; // this week, Monday first
  freezes?: number; // streak freezes held (0 to 2)
  lastDays?: { day: string; state: DayState }[]; // the last 7 days, today last
  risk?: null | "reset" | "freeze";
  binned?: number; // fresh foods thrown away this week (Martin, 23 Nov)
  binnedEur?: number;
  usedNames?: string[];
  binnedNames?: string[];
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
  if (w.receipts) lines.push(`${w.receipts} receipt${w.receipts === 1 ? "" : "s"} added`);
  return lines;
}

// "5 days in a row" only from the second day, and only as a fact.
export function rhythmLine(w: Week): string {
  return w.days >= 2 ? `Kitchen kept up to date ${w.days} days in a row.` : "";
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
    select count(*)::int as used, coalesce(sum(greatest(coalesce(i.price_eur, 0) - coalesce(i.discount_eur, 0), 0)), 0)::float as eur,
      coalesce((array_agg(i.name order by i.used_at desc))[1:8], '{}') as names
    from items i
    where i.participant_id = ${pid} and i.status = 'gone' and i.used_at is not null
      and (i.used_at at time zone ${timeZone})::date >= ${monday}::date
      and i.est_use_by is not null and i.food_group not in ('pantry', 'drink') and not i.is_staple
      and (i.used_at at time zone ${timeZone})::date <= i.est_use_by
      and not exists (
        select 1 from events e
        where e.participant_id = ${pid} and e.event = 'item_binned' and e.props->>'item' = i.id::text)`;
  // Thrown away this week: what the pilot needs to know about waste.
  const [b] = await sql`
    select count(*)::int as n, coalesce(sum(greatest(coalesce(i.price_eur, 0) - coalesce(i.discount_eur, 0), 0)), 0)::float as eur,
      coalesce((array_agg(i.name order by i.used_at desc))[1:8], '{}') as names
    from items i
    where i.participant_id = ${pid} and i.status = 'gone' and i.used_at is not null
      and (i.used_at at time zone ${timeZone})::date >= ${monday}::date
      and exists (
        select 1 from events e
        where e.participant_id = ${pid} and e.event = 'item_binned' and e.props->>'item' = i.id::text)`;
  const [rc] = await sql`
    select count(*)::int as n from receipts
    where participant_id = ${pid} and model_used is distinct from 'example' and (received_at at time zone ${timeZone})::date >= ${monday}::date`;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  const active = await sql`
    select distinct to_char(at at time zone ${timeZone}, 'YYYY-MM-DD') as d
    from events where participant_id = ${pid} and event = any(${UPKEEP_EVENTS}) and at > now() - interval '400 days'`;
  // Days away: each "away until" the person set, from the day they said it.
  const aways = await sql`
    select to_char(at at time zone ${timeZone}, 'YYYY-MM-DD') as d, coalesce((props->>'days')::int, 0) as n,
      coalesce((props->>'from')::int, 0) as f
    from events where participant_id = ${pid} and event = 'away_set' and at > now() - interval '400 days'`;
  const awayDays: string[] = [];
  for (const a of aways) for (let k = Math.max(0, a.f); k <= Math.min(a.n, 60); k++) awayDays.push(addDays(a.d, k));
  const r = streak(active.map((x) => x.d as string), awayDays, today);
  // This week, Monday to Sunday, for the streak row on My profile.
  const done = new Set(active.map((x) => x.d as string)), away = new Set(awayDays), iced = new Set(r.frozen);
  const state = (d: string): DayState => done.has(d) ? "done" : iced.has(d) ? "frozen" : away.has(d) ? "away" : d === today ? "today" : d > today ? "later" : "missed";
  const weekDays = Array.from({ length: 7 }, (_, k) => { const d = addDays(monday, k); return { day: d, state: state(d) }; });
  // The last 7 days, today last, so a missed or frozen weekend is visible on Monday.
  const lastDays = Array.from({ length: 7 }, (_, k) => { const d = addDays(today, k - 6); return { day: d, state: state(d) }; });
  return {
    meals: Math.max(0, m.meals), used: u.used, usedEur: Number(u.eur), days: r.days, today: r.today, receipts: rc.n, weekDays, freezes: r.freezes,
    lastDays, risk: streakRisk(r, today, awayDays), binned: b.n, binnedEur: Number(b.eur),
    usedNames: (u.names ?? []).map(shortName), binnedNames: (b.names ?? []).map(shortName),
  };
}
