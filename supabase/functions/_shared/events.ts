// Event log. Every event is written twice: to events (linked to the person,
// deleted with them) and as an anonymous daily count in metrics_daily, so
// results survive when someone leaves. Props hold categories only, never message text.
import { sql } from "./db.ts";

export async function logEvent(
  participantId: string | null,
  event: string,
  props: Record<string, string | number | boolean> = {},
) {
  await sql`
    insert into events (participant_id, event, props)
    values (${participantId}, ${event}, ${sql.json(props)})`;
  await sql`
    insert into metrics_daily (date, event, count)
    values (current_date, ${event}, 1)
    on conflict (date, event) do update set count = metrics_daily.count + 1`;
}
