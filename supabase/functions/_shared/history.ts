// A later word beats an earlier tap (Martin, 18 November). Pronto keeps what
// happened to each food, so when someone talks about a food that was marked
// finished or thrown away in the last 14 days, it uses that history instead of
// saying "I couldn't find it":
//  - their words say they still have it (opened, running low, a count, a
//    date, "I didn't throw it away"): it goes back on the list, and Pronto
//    says so, with the earlier date;
//  - they only ask about it ("do I have rocket?"): Pronto says when it was
//    marked and offers one tap to put it back.
// The same rule applies everywhere a food is looked up by name.
import { sql } from "./db.ts";
import { nameMatches } from "./find-items.ts";
import { shortName } from "./fridge-view.ts";
import { logEvent } from "./events.ts";
import { T } from "./texts.ts";

export const HISTORY_DAYS = 14;

export type Gone = { id: string; name: string; goneOn: string; opened: boolean };

// The most recent pack of that food marked gone in the last 14 days.
export async function recentlyGone(pid: string, word: string): Promise<Gone | null> {
  if (!word.trim()) return null;
  const rows = await sql`
    select id, name, to_char(coalesce(used_at, checked_at, created_at) at time zone 'Europe/Rome', 'YYYY-MM-DD') as gone_on,
      opened_at is not null as opened
    from items where participant_id = ${pid} and status = 'gone'
      and coalesce(used_at, checked_at, created_at) > now() - ${`${HISTORY_DAYS} days`}::interval
    order by coalesce(used_at, checked_at, created_at) desc limit 300`;
  const hit = rows.find((r) => nameMatches(word, r.name));
  return hit ? { id: hit.id, name: hit.name, goneOn: hit.gone_on, opened: hit.opened } : null;
}

// Back on the list, as it is now: unopened, opened or running low.
export async function revive(pid: string, id: string, status: "full" | "partly" | "low", why: string) {
  const left = status === "low" ? 0.2 : status === "partly" ? 0.6 : null;
  await sql`update items set status = ${status}, est_left = ${left}, used_at = null, checked_at = now(), confidence = 0.95
    where id = ${id} and participant_id = ${pid} and status = 'gone'`;
  await logEvent(pid, "item_revived", { why });
}

export const nice = (day: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`));

// For questions: one line per food found in the history, and a button each.
export async function historyLines(pid: string, words: string[]) {
  const lines: string[] = [];
  const buttons: { text: string; callback_data: string }[][] = [];
  const unknown: string[] = [];
  for (const w of words) {
    const g = await recentlyGone(pid, w);
    if (!g) { unknown.push(w); continue; }
    const name = shortName(g.name).toLowerCase();
    lines.push(T.goneEarlier(name, nice(g.goneOn)));
    buttons.push([{ text: T.stillHaveIt(name).slice(0, 60), callback_data: `rv:${g.id}` }]);
  }
  return { lines, buttons, unknown };
}

// [I still have the rocket]
export async function reviveTap(pid: string, itemId: string): Promise<string | null> {
  const [it] = await sql`select id, name, opened_at is not null as opened from items
    where id = ${itemId} and participant_id = ${pid} and status = 'gone'`;
  if (!it) return null;
  await revive(pid, it.id, it.opened ? "partly" : "full", "tap");
  return T.revivedTap(shortName(it.name).toLowerCase());
}
