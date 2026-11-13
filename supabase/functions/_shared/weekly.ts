// The Sunday summary (scripts section 9: the summary and the bin question;
// "Still got these?" and "Worth buying next" are not built yet).
// One message a week, in the feed with the Sunday evening ideas and without
// a notification of its own. It says what the person got out of their
// kitchen this week, in their own numbers, and asks the one question the
// pilot most needs answered: did anything go in the bin?
// No AI call. The person can stop it with one tap, or in Settings.
import { sql } from "./db.ts";
import { UPKEEP_EVENTS } from "./week.ts";
import { editKeyboard, Keyboard, sendMessage } from "./telegram.ts";
import { withoutPush } from "./app-channel.ts";
import { logEvent } from "./events.ts";
import { rhythmLine, Week, weekLines, weekOff, weekStart, weekSummary } from "./week.ts";
import { T } from "./texts.ts";

export function weeklyText(w: Week): string {
  const lines = weekLines(w).map((l) => `• ${l}`);
  const run = rhythmLine(w);
  return [
    T.weekTitle,
    lines.length ? lines.join("\n") : T.weekNothing,
    ...(run ? [run] : []),
    ...(lines.length ? [`<i>${T.weekSource}</i>`] : []),
    "",
    T.binAsk,
  ].join("\n");
}

const BUTTONS: Keyboard = [
  [
    { text: T.binNone, callback_data: "wb:none" },
    { text: T.binLittle, callback_data: "wb:little" },
    { text: T.binSome, callback_data: "wb:some" },
    { text: T.binLot, callback_data: "wb:lot" },
  ],
  [{ text: T.weekStop, callback_data: "wk:off" }],
];

// Is today Sunday for this person?
export function isSunday(timeZone: string, now = new Date()): boolean {
  return new Intl.DateTimeFormat("en-GB", { timeZone, weekday: "long" }).format(now) === "Sunday";
}

type P = { id: string; telegram_chat_id: number; time_zone: string; approved_at: Date | null; status?: string; away_until?: Date | string | null };

// From the background job, in the Sunday evening send window. Once a week;
// not in someone's first days, and not if they switched it off.
export async function weeklySummary(p: P, now = new Date()): Promise<boolean> {
  if (!isSunday(p.time_zone, now)) return false;
  // Paused or left: no summary (the jobs already skip them; this keeps it true for any caller).
  if (p.status && p.status !== "approved") return false;
  if (p.away_until && new Date(p.away_until).toISOString().slice(0, 10) >= new Intl.DateTimeFormat("en-CA", { timeZone: p.time_zone }).format(now)) return false;
  if (!p.approved_at || now.getTime() - new Date(p.approved_at).getTime() < 5 * 86_400_000) return false;
  const monday = weekStart(now, p.time_zone);
  const [sent] = await sql`
    select 1 from events where participant_id = ${p.id} and event = 'weekly_sent'
      and (at at time zone ${p.time_zone})::date >= ${monday}::date`;
  if (sent || await weekOff(p.id)) return false;
  // Nothing done all week: no summary (it would only say "nothing logged" and ask
  // a question of someone who isn't around; random-user round 2).
  const [act] = await sql`
    select exists(select 1 from events where participant_id = ${p.id} and event = any(${UPKEEP_EVENTS})
      and at > now() - interval '7 days') as any`;
  if (!act.any) return false;
  const w = await weekSummary(p.id, p.time_zone, now);
  await logEvent(p.id, "weekly_sent", { meals: w.meals, used: w.used, days: w.days });
  await withoutPush(() => sendMessage(p.telegram_chat_id, weeklyText(w), BUTTONS, true));
  return true;
}

// [None] [A little] [Some] [A lot] (as on the sign-up form), or [Stop these summaries].
export async function weeklyTap(pid: string, chatId: number, messageId: number, data: string) {
  await editKeyboard(chatId, messageId, []);
  if (data === "wk:off") {
    await logEvent(pid, "week_off");
    return sendMessage(chatId, T.weekStopped);
  }
  const answer = data.slice(3);
  if (!["none", "little", "some", "lot"].includes(answer)) return;
  await logEvent(pid, "bin_answer", { answer });
  return sendMessage(chatId, T.binThanks);
}
