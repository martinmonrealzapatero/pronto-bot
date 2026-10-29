// Hourly background job, called by pg_cron. It only does work that is
// already due, so an extra call is harmless.
// - One nudge 24 hours after the form link if no form arrived (never in quiet hours).
// - Codes unused after 7 days: the participant row is deleted.
// - Technical rows are purged.
import { sql } from "../_shared/db.ts";
import { sendMessage } from "../_shared/telegram.ts";
import { logError } from "../_shared/log.ts";
import { logEvent } from "../_shared/events.ts";
import { formLink } from "../_shared/participants.ts";
import { T } from "../_shared/texts.ts";

// Nothing is sent between 21:30 and 10:00 in the person's time zone.
function inQuietHours(timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(new Date());
  const h = Number(parts.find((p) => p.type === "hour")?.value);
  const m = Number(parts.find((p) => p.type === "minute")?.value);
  const minutes = h * 60 + m;
  return minutes >= 21 * 60 + 30 || minutes < 10 * 60;
}

Deno.serve(async () => {
  const done = { nudged: 0, expired: 0 };
  try {
    const due = await sql`
      select p.id, p.code, p.telegram_chat_id, coalesce(p.time_zone, 'Europe/Rome') as tz
      from participants p
      where p.status = 'code_issued'
        and p.created_at < now() - interval '24 hours'
        and p.code_expires_at > now()
        and not exists (select 1 from events e where e.participant_id = p.id and e.event = 'nudge_sent')`;
    for (const p of due) {
      if (inQuietHours(p.tz)) continue;
      await sendMessage(p.telegram_chat_id, T.nudge, [[{ text: T.openForm, url: formLink(p.code) }]]);
      await logEvent(p.id, "nudge_sent");
      done.nudged++;
    }

    const expired = await sql`
      select id from participants where status = 'code_issued' and code_expires_at < now()`;
    for (const p of expired) {
      await logEvent(p.id, "code_expired");
      await sql`delete from participants where id = ${p.id}`;
      done.expired++;
    }

    await sql`delete from processed_updates where received_at < now() - interval '7 days'`;
    await sql`delete from conversation_state where expires_at < now()`;
  } catch (e) {
    logError("jobs", e);
    return new Response("error", { status: 500 });
  }
  return new Response(JSON.stringify(done), { headers: { "content-type": "application/json" } });
});
