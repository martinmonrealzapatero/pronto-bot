// One memory for every question about a food (Kitchen quick check, receipt wait, dishes wait,
// chat): once someone has answered about a food, it isn't asked about again for some days,
// wherever the next question would come up. Before, each place kept its own, mostly one day.
// Nothing new is stored: it reads the answers already logged and items.checked_at.
// quietFoods is pure: tested in tests/asked-lately.test.ts.
import { sql } from "./db.ts";
import { shortName } from "./fridge-view.ts";
import { RAW_MEAT_FISH, shelfRow } from "./shelf-match.ts";

// Days a food stays quiet after an answer. This lengthens limits set on 15 and 21 December
// (1 day). To go back: { meat: 1, quick: 1, other: 1 }.
export const QUIET_DAYS = { meat: 1, quick: 3, other: 7 };
// Foods that go off or run out within days.
const QUICK = new Set(["leafy", "bread", "fresh_pasta", "chilled_ready", "steam_veg", "cured_meat"]);

export type AskedFood = { id: string; name: string; group: string; rawFish?: boolean; createdAt: number; useBy: string | null };
// at: when they answered, in ms; day: that day in their time zone (YYYY-MM-DD).
export type Answer = { id: string; name: string; at: number; day: string };
const DAY = 86_400_000;

export const quietDays = (f: { group: string; rawFish?: boolean }): number =>
  f.group === "raw_meat" || f.rawFish ? QUIET_DAYS.meat : QUICK.has(f.group) ? QUIET_DAYS.quick : QUIET_DAYS.other;

// The foods not to ask about now. today: YYYY-MM-DD in their time zone.
export function quietFoods(foods: AskedFood[], answers: Answer[], today: string, now = Date.now()): Set<string> {
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  return new Set(foods.filter((f) => {
    // Another pack of the same food counts too, but only one they had when they answered: a new
    // pack is a new food, and its date matters.
    const last = answers.filter((a) => a.id === f.id || (same(a.name, f.name) && a.at >= f.createdAt)).sort((a, b) => b.at - a.at)[0];
    if (!last) return false;
    if (now - last.at < DAY) return true;
    // Its date has passed since they answered: worth asking once more.
    if (f.useBy && f.useBy < today && last.day <= f.useBy) return false;
    return now - last.at < quietDays(f) * DAY;
  }).map((f) => f.id));
}

export async function askedLately(pid: string): Promise<Set<string>> {
  const [p] = await sql`select coalesce(time_zone, 'Europe/Rome') as tz, (now() at time zone coalesce(time_zone, 'Europe/Rome'))::date::text as today
    from participants where id = ${pid}`;
  if (!p) return new Set();
  const longest = Math.max(...Object.values(QUIET_DAYS));
  const [foods, answers] = await Promise.all([
    sql`select id, name, food_group, shelf_row, created_at, est_use_by::text as use_by from items where participant_id = ${pid} and status <> 'gone'`,
    sql`
      select i.id, i.name, a.at, (a.at at time zone ${p.tz})::date::text as day
      from (
        select props->>'id' as id, at from events where participant_id = ${pid}
          and event in ('check_answer', 'look_answer', 'date_ask_skipped', 'date_set', 'label_date_confirmed')
          and props ? 'id' and at > now() - make_interval(days => ${longest})
        union all
        select id::text, checked_at from items where participant_id = ${pid} and checked_at > now() - make_interval(days => ${longest})
      ) a join items i on i.id::text = a.id and i.participant_id = ${pid}`,
  ]);
  return quietFoods(
    foods.map((f) => ({ id: f.id, name: shortName(f.name), group: f.food_group, rawFish: RAW_MEAT_FISH.has(shelfRow(f.shelf_row)?.[1] ?? ""),
      createdAt: new Date(f.created_at).getTime(), useBy: f.use_by })),
    answers.map((a) => ({ id: a.id, name: shortName(a.name), at: new Date(a.at).getTime(), day: a.day })),
    p.today);
}
