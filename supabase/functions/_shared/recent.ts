// The foods Pronto just talked about with someone, so "I froze it" or "no,
// not the milk" can be understood. Item ids and their previous status only,
// never message text; kept as an event, deleted with the person.
import { sql } from "./db.ts";

// action: what Pronto just did with them ("marked finished", "frozen"), so
// "and the clementines too" can repeat it.
export async function rememberItems(pid: string, ids: string[], prev: Record<string, string> = {}, action = "") {
  if (!ids.length) return;
  await sql`insert into events (participant_id, event, props)
    values (${pid}, 'items_discussed', ${sql.json({ ids: ids.slice(0, 10), prev, action })})`;
}

export async function recentItems(pid: string) {
  const [e] = await sql`
    select props from events where participant_id = ${pid} and event = 'items_discussed'
      and at > now() - interval '30 minutes' order by at desc limit 1`;
  const ids: string[] = e?.props?.ids ?? [];
  const rows = ids.length ? await sql`select id, name, status from items where id = any(${ids}::uuid[])` : [];
  return { rows, prev: (e?.props?.prev ?? {}) as Record<string, string>, action: (e?.props?.action ?? "") as string };
}

