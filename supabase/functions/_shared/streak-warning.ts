// The evening warning when the streak is at risk (Martin, 23 Nov): once a day,
// between 20:00 and 21:00 in the person's time zone, only when the streak is
// 2 days or more, today isn't done yet, and either no freezes are left (the
// streak would go back to 0) or yesterday was already missed. It's a message
// from Pronto in the app, so it also arrives as a notification when they're on.
import { sql } from "./db.ts";
import { sendMessage } from "./telegram.ts";
import { logEvent } from "./events.ts";
import { localMinutes } from "./time.ts";
import { weekSummary } from "./week.ts";
import { T } from "./texts.ts";
import { withPush } from "./app-channel.ts";
import { streakPush } from "./push-text.ts";

export async function streakWarning(p: { id: string; telegram_chat_id: number; time_zone: string }, now = new Date()): Promise<boolean> {
  const m = localMinutes(p.time_zone);
  if (m < 20 * 60 || m >= 21 * 60) return false;
  const [sent] = await sql`
    select 1 from events where participant_id = ${p.id} and event = 'streak_warned'
      and (at at time zone ${p.time_zone})::date = (now() at time zone ${p.time_zone})::date limit 1`;
  if (sent) return false;
  const w = await weekSummary(p.id, p.time_zone, now);
  if (!w.risk) return false;
  await logEvent(p.id, "streak_warned", { risk: w.risk, days: w.days });
  await withPush(streakPush(w.days, w.risk), () => sendMessage(p.telegram_chat_id, w.risk === "reset" ? T.streakReset(w.days) : T.streakFreeze(w.days, w.freezes ?? 0)));
  return true;
}
