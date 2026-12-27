// "Did you cook the lemon pasta?" (Martin, 27 Dec). Someone picked a dish and never tapped "I cooked
// it". Pronto used to assume, after 12 hours, that they did, and took the foods off. Now it asks once,
// when the meal's time has passed: Yes leads to the stars, No puts the foods back.
import { sql } from "./db.ts";
import { logEvent } from "./events.ts";
import { confirmCooked, holdsAvoided, type Option } from "./meals.ts";

// Lunch is over at 15:00 and dinner at 21:30, on the day the meal was for.
export const OVER = { lunch: "15:00", dinner: "21:30" };
export function mealOver(slot: string, mealOn: string, today: string, clock: string): boolean {
  return mealOn < today || (mealOn === today && clock >= (slot === "lunch" ? OVER.lunch : OVER.dinner));
}
type Row = { id: string; slot: string; options: Option[]; tapped_option: number; tapped_at: Date; outcome: string; day: string };

const localNow = (tz: string) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { today: `${p.year}-${p.month}-${p.day}`, clock: `${p.hour}:${p.minute}` };
};

// The guess Pronto wrote down for this dish, if nobody has said anything about it yet.
async function guessFor(pid: string, s: Row) {
  const [m] = await sql`select id, foods_before from meal_log where participant_id = ${pid} and assumed and confirmed = 'not_asked' and rating is null and jsonb_array_length(coalesce(foods_before, '[]')) > 0
    and dish_name = ${s.options[s.tapped_option - 1]?.title ?? ""} and logged_at >= ${s.tapped_at} order by logged_at limit 1`;
  return m ?? null;
}

// Did they already say what they had for that meal? The same dish, or another meal at that time of that
// day. A sandwich for lunch, or tonight's dinner when the dish is for tomorrow, says nothing about it.
export async function toldAbout(pid: string, tz: string, s: Pick<Row, "slot" | "options" | "tapped_option" | "tapped_at" | "day">): Promise<boolean> {
  const from = `${s.day} ${s.slot === "lunch" ? "11:00" : "17:30"}`, hours = s.slot === "lunch" ? 6.5 : 11, late = s.slot === "lunch" ? 12 : 21;
  const [t] = await sql`select 1 from meal_log where participant_id = ${pid} and logged_at > ${s.tapped_at} and not (assumed and foods_before is not null)
    and (lower(dish_name) = ${(s.options[s.tapped_option - 1]?.title ?? "").toLowerCase()}
      or ((slot is null or slot = ${s.slot}) and logged_at at time zone ${tz} >= ${from}::timestamp
        and logged_at at time zone ${tz} < ${from}::timestamp + make_interval(mins => (case when slot is null then ${hours}::float else ${late}::float end * 60)::int))) limit 1`;
  return !!t;
}

// The dish to ask about, marked as asked. Only the last dish they picked, whose recipe they opened.
export async function cookQuestion(pid: string, tz: string, cooking = false): Promise<{ row: Row; option: Option } | null> {
  const [s] = await sql<Row[]>`
    select id, slot, options, tapped_option, tapped_at, outcome, cook_asked_at,
      coalesce(meal_on, (tapped_at at time zone ${tz})::date)::text as day
    from suggestions where participant_id = ${pid} and tapped_option is not null and tapped_at > now() - interval '3 days'
    order by tapped_at desc limit 1` as any;
  // Asked once for each dish they pick: another pick from the same ideas is a new question.
  if (!s || ((s as any).cook_asked_at && new Date((s as any).cook_asked_at) > new Date(s.tapped_at)) || !["planned", "cooked"].includes(s.outcome)) return null;
  const o = s.options?.[s.tapped_option - 1] as (Option & { recipe?: unknown }) | undefined;
  const { today, clock } = localNow(tz);
  if (!o?.recipe || !mealOver(s.slot, s.day, today, clock) || Date.now() - new Date(s.tapped_at).getTime() < 90 * 60000) return null;
  if (cooking && s.day >= today) return null; // Cook with me is still open tonight
  if (Date.parse(today) - Date.parse(s.day) > 2 * 86400000) return null;
  if (s.outcome === "cooked" && !await guessFor(pid, s)) return null; // they already told Pronto
  if (await toldAbout(pid, tz, s)) return null; // they already said in the chat what they made
  if (await holdsAvoided(pid, [o])) return null;
  const [mine] = await sql`update suggestions set cook_asked_at = now() where id = ${s.id} and (cook_asked_at is null or cook_asked_at < tapped_at) returning id`;
  if (!mine) return null;
  await logEvent(pid, "cook_asked");
  return { row: s, option: o };
}

// A row for this dish that isn't a fresh guess: they told Pronto themselves, or answered before.
const knownMeal = async (pid: string, s: Row) => (await sql`select 1 from meal_log where participant_id = ${pid} and dish_name = ${s.options[s.tapped_option - 1]?.title ?? ""}
  and logged_at >= ${s.tapped_at}::timestamptz - interval '1 day' and (not assumed or confirmed <> 'not_asked' or rating is not null) limit 1`).length > 0;

// Their answer. Returns the meal to rate after a Yes; after a No, whether foods came back.
export async function cookAnswer(pid: string, tz: string, id: string, cooked: boolean, tries = 0): Promise<{ meal: string | null; back: boolean } | null> {
  const [s] = await sql<Row[]>`
    select id, slot, options, tapped_option, tapped_at, outcome, coalesce(meal_on, (tapped_at at time zone ${tz})::date)::text as day
    from suggestions where id = ${id} and participant_id = ${pid} and cook_asked_at > tapped_at and tapped_option is not null` as any;
  if (!s) return null;
  const { today } = localNow(tz);
  // The background job may be half-way with its guess: a few seconds' patience instead of a wrong "already knows".
  const retry = async (r: Row) => {
    // Only while the job is at it: a guess it finished has a row, one it is writing doesn't.
    if (tries >= 5 || r.outcome !== "cooked" || await knownMeal(pid, r)) return null;
    await new Promise((ok) => setTimeout(ok, 900));
    return cookAnswer(pid, tz, id, cooked, tries + 1);
  };
  if (cooked) {
    // Written down at the time of the meal, not of the answer or the guess.
    const at = `${s.day} ${s.slot === "lunch" ? "13:00" : "20:00"}`;
    const when = sql`least(now(), greatest(${s.tapped_at}, (${at}::timestamp at time zone ${tz})))`;
    if (s.outcome === "planned") {
      if (!await confirmCooked(pid, id, false, s.day)) return tries ? null : cookAnswer(pid, tz, id, cooked, 1);
      const [m] = await sql`update meal_log set rating_asked_at = now(), logged_at = ${when}
        where id = (select id from meal_log where participant_id = ${pid} and dish_name = ${s.options[s.tapped_option - 1].title} and not assumed order by logged_at desc limit 1) returning id`;
      return { meal: m?.id ?? null, back: false };
    }
    const g = s.outcome === "cooked" ? await guessFor(pid, s) : null;
    if (!g) return retry(s);
    await sql`update meal_log set assumed = false, confirmed = 'sounds_right', rating_asked_at = now(), logged_at = ${when} where id = ${g.id}`;
    // Pronto is now as sure of these foods as after a tap on "I cooked it".
    for (const f of (g.foods_before ?? []) as any[]) await sql`update items set confidence = ${Math.min(0.95, (f.confidence ?? 0.95) * 0.9)}
      where id = ${f.id} and participant_id = ${pid} and abs(coalesce(est_left, -1) - coalesce(${f.after_left}::real, -1)) < 0.001 and status = ${f.after_status}`;
    await logEvent(pid, "cooked_confirmed");
    return { meal: g.id, back: false };
  }
  if (s.outcome === "planned") {
    // The same day the ideas come back on Home; later that meal is over.
    const [freed] = s.day >= today ? await sql`update suggestions set tapped_option = null, tapped_at = null, outcome = null where id = ${id} and outcome = 'planned' returning id`
      : await sql`update suggestions set outcome = 'skipped' where id = ${id} and outcome = 'planned' returning id`;
    // The background job was just guessing at the same moment: then the guess is taken back.
    if (!freed) return tries ? null : cookAnswer(pid, tz, id, cooked, 1);
    await logEvent(pid, "cook_no");
    return { meal: null, back: false };
  }
  const g = s.outcome === "cooked" ? await guessFor(pid, s) : null;
  if (!g) return retry(s);
  const back = await sql.begin(async (tx: any) => {
    const [gone] = await tx`delete from meal_log where id = ${g.id} and assumed returning id`;
    if (!gone) return 0;
    await tx`update suggestions set outcome = 'skipped' where id = ${id}`;
    let n = 0;
    // A food someone has changed since the guess keeps their change.
    for (const f of (g.foods_before ?? []) as any[]) {
      const [r] = await tx`update items set est_left = ${f.est_left}, confidence = ${f.confidence}, status = ${f.status}, opened_at = ${f.opened_at}, used_at = ${f.used_at},
          storage = ${f.storage}, food_group = ${f.food_group}, est_use_by = ${f.est_use_by}, shelf_life_source = ${f.shelf_life_source}
        where id = ${f.id} and participant_id = ${pid} and abs(coalesce(est_left, -1) - coalesce(${f.after_left}::real, -1)) < 0.001 and status = ${f.after_status}
          and storage is not distinct from ${f.after_storage} and est_use_by is not distinct from ${f.after_use_by}::date returning id`;
      if (r) n++;
    }
    return n;
  });
  await logEvent(pid, "cook_no");
  return { meal: null, back: back > 0 };
}
