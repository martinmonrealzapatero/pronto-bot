// The lunch question (Martin, 3 November). People on dinner ideas only never
// tell Pronto about lunch, so lunch cooked at home was never taken off the
// fridge list. At 15:00 local time they get one short question; a typed
// answer goes through the same steps as "I had pasta last night".
import { sql } from "./db.ts";
import { editKeyboard, sendMessage } from "./telegram.ts";
import { logEvent } from "./events.ts";
import { T } from "./texts.ts";
import { clearState, setState } from "./receipt-flow.ts";
import { inQuietHours, localMinutes } from "./time.ts";

type P = { id: string; telegram_chat_id: number; time_zone: string; meal_slots: string; lunch_check: boolean };

// From the background job, every 15 minutes. Once a day at most, only between
// 15:00 and 16:00, and not on a day a meal was already logged.
export async function lunchCheck(p: P): Promise<boolean> {
  if (p.meal_slots !== "dinner_only" || !p.lunch_check || !p.telegram_chat_id) return false;
  const now = localMinutes(p.time_zone);
  if (now < 15 * 60 || now >= 16 * 60 || inQuietHours(p.time_zone)) return false;
  const [today] = await sql`
    select
      exists(select 1 from events where participant_id = ${p.id} and event = 'lunch_check_sent'
             and (at at time zone ${p.time_zone})::date = (now() at time zone ${p.time_zone})::date) as asked,
      exists(select 1 from meal_log where participant_id = ${p.id}
             and (logged_at at time zone ${p.time_zone})::date = (now() at time zone ${p.time_zone})::date) as logged,
      exists(select 1 from conversation_state where participant_id = ${p.id} and expires_at > now()) as busy,
      -- Questions in a row with no answer since the last one answered or meal logged.
      (select count(*)::int from events s where s.participant_id = ${p.id} and s.event = 'lunch_check_sent'
         and s.at > greatest(
           coalesce((select max(at) from events a where a.participant_id = ${p.id} and a.event = 'lunch_check_answer'), '-infinity'),
           coalesce((select max(logged_at) from meal_log m where m.participant_id = ${p.id}), '-infinity'))) as unanswered,
      (select max(at) from events where participant_id = ${p.id} and event = 'lunch_check_sent') as last_asked`;
  // Waiting for another answer (label photos, a correction): try again at the next run.
  if (today.asked || today.logged || today.busy) return false;
  // Three left unanswered in a row: the person isn't using it, so ask once a
  // week instead of every day, until they answer or log a meal again.
  if (today.unanswered >= 3 && today.last_asked && Date.now() - new Date(today.last_asked).getTime() < 7 * 86400000) return false;
  // Message budget (docs/plans/resilience-plan.md section 0): at most once a
  // week, and only when lunch matters for the list, that is when fresh food
  // is due within 2 days. Daily, it was the most frequent message Pronto sent.
  const [b] = await sql`
    select
      (select count(*)::int from events where participant_id = ${p.id} and event = 'lunch_check_sent'
         and at > now() - interval '7 days') as week,
      exists(select 1 from items where participant_id = ${p.id} and status <> 'gone' and storage <> 'freezer'
         and not is_staple and food_group not in ('pantry', 'drink')
         and est_use_by between (now() at time zone ${p.time_zone})::date and (now() at time zone ${p.time_zone})::date + 2) as due`;
  if (b.week >= 1 || !b.due) return false;
  // The last one went unanswered: wait two weeks, not one (adapts to people who never answer it).
  if (today.unanswered >= 1 && today.last_asked && Date.now() - new Date(today.last_asked).getTime() < 14 * 86400000) return false;
  // At most one message besides the ideas in a day, and never on Sunday (the week's summary day).
  const [o] = await sql`
    select exists(select 1 from events where participant_id = ${p.id}
      and event in ('expiry_alert_sent', 'weekly_sent', 'silence_check_sent', 'low_fridge_message_sent', 'first_receipt_nudge_sent')
      and (at at time zone ${p.time_zone})::date = (now() at time zone ${p.time_zone})::date) as other`;
  const sunday = new Intl.DateTimeFormat("en-GB", { timeZone: p.time_zone, weekday: "long" }).format(new Date()) === "Sunday";
  if (o.other || sunday) return false;
  await logEvent(p.id, "lunch_check_sent");
  await setState(p.id, "lunch_check");
  await sendMessage(p.telegram_chat_id, T.lunchCheck, [[
    { text: T.ateOut, callback_data: "lc:out" },
    { text: T.skipped, callback_data: "lc:skip" },
    { text: T.stopAsking, callback_data: "lc:stop" },
  ]]);
  return true;
}

// [Ate out] / [Skipped] / [Stop asking] under the lunch question.
export async function lunchCheckTap(pid: string, chatId: number, messageId: number, data: string) {
  await editKeyboard(chatId, messageId, []);
  await clearState(pid);
  const choice = data.slice(3);
  await logEvent(pid, "lunch_check_answer", { answer: choice });
  if (choice === "stop") {
    await sql`update participants set lunch_check = false where id = ${pid}`;
    return sendMessage(chatId, T.lunchStopped);
  }
  return sendMessage(chatId, T.outcomeNoted);
}
