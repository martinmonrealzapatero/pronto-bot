// When to stop talking (engagement review, 12 November; scripts sections 5 and 5c).
//
// Before this, Pronto wrote to everyone every evening for as long as they
// were approved, whether or not they ever answered: an AI call and a
// notification a day for someone who had moved on. And when the food on
// someone's list ran out, it went silent without saying why.
//
// Now:
// - After 3 days without a tap or a message, Pronto asks once: "Still want
//   these ideas?" (the scripts' wording). With no answer it rests: no ideas,
//   warnings or questions, and no AI calls, until the person does anything
//   at all. Then everything is back, with no comment about the gap.
// - The first evening the list has nothing to cook from, it asks once whether
//   a receipt is missing (the scripts' wording), then waits for a receipt.
// - Someone approved who hasn't added a first receipt after two days gets
//   one reminder, never a second.
// Everything here is code and existing data; nothing new is stored.
import { sql } from "./db.ts";
import { beliefs } from "./belief.ts";
import { UPKEEP_EVENTS } from "./week.ts";
import { sendMessage } from "./telegram.ts";
import { logEvent } from "./events.ts";
import { logError } from "./log.ts";
import { pauseNow } from "./free-text.ts";
import { withPush } from "./app-channel.ts";
import { ASKS } from "./push-text.ts";
import { T } from "./texts.ts";

const OWNER_ID = Deno.env.get("OWNER_TELEGRAM_ID") ?? "";
const DAY = 86_400_000;
export const SILENT_DAYS = 3;
// After [Keep going], someone who reads without tapping isn't asked again for a week.
export const SILENT_DAYS_AFTER_KEEP = 7;

// active: carry on. ask: send the one question. resting: send nothing.
export function silence(
  o: { lastSeen: Date | null; approvedAt: Date | null; keptGoingAt: Date | null; askedAt: Date | null; ideasSince: boolean; usualGap?: number },
  now = new Date(),
): "active" | "ask" | "resting" {
  const since = o.lastSeen ?? o.approvedAt;
  if (!since) return "active";
  const recentlyKept = o.keptGoingAt && now.getTime() - o.keptGoingAt.getTime() < 14 * DAY;
  // Someone who usually comes back every few days isn't "silent" after 3:
  // the wait follows their own rhythm (twice their usual gap, 3 to 7 days).
  const own = Math.min(7, Math.max(SILENT_DAYS, Math.round(2 * (o.usualGap ?? 0))));
  const limit = (recentlyKept ? Math.max(SILENT_DAYS_AFTER_KEEP, own) : own) * DAY;
  if (now.getTime() - since.getTime() < limit) return "active";
  // Already asked since they were last here: never ask the same thing twice.
  if (o.askedAt && o.askedAt.getTime() > since.getTime()) return "resting";
  // Nothing was sent to stay silent about (an empty list): rest without asking.
  return o.ideasSince ? "ask" : "resting";
}

// What counts as being here, for requests from the app (Martin, 31 Dec: he answered questions and opened dishes
// but counted as silent, because only messages and chat buttons did). Everything does, except what the
// app does by itself (loading, refreshing, measuring) and the note that it was closed.
const BY_ITSELF = new Set(["", "me", "feed", "track"]);
export const isHere = (action: string, screen = ""): boolean => !BY_ITSELF.has(action) && !(action === "screen" && screen === "away");

type P = { id: string; code?: string; telegram_chat_id: number; last_seen_at: Date | null; approved_at: Date | null };

export async function quietState(p: P): Promise<"active" | "ask" | "resting"> {
  const since = p.last_seen_at ?? p.approved_at;
  if (!since) return "active";
  const [e] = await sql`
    select
      (select max(at) from events where participant_id = ${p.id} and event = 'silence_check_sent') as asked,
      (select max(at) from events where participant_id = ${p.id} and event = 'silence_check_answer' and props->>'answer' = 'keep') as kept,
      exists(select 1 from suggestions where participant_id = ${p.id} and sent_at > ${since}) as ideas`;
  // Their usual gap between days they used Pronto, over the last 3 weeks.
  const days = (await sql`
    select distinct (at at time zone 'UTC')::date as d from events
    where participant_id = ${p.id} and event = any(${UPKEEP_EVENTS}) and at > now() - interval '21 days' order by d`).map((r) => new Date(r.d).getTime());
  const gaps = days.slice(1).map((d, i) => (d - days[i]) / DAY);
  const usualGap = gaps.length >= 2 ? gaps.reduce((a, b) => a + b, 0) / gaps.length : 0;
  return silence({ lastSeen: p.last_seen_at, approvedAt: p.approved_at, keptGoingAt: e.kept, askedAt: e.asked, ideasSince: e.ideas, usualGap });
}

// "Still want these ideas?" [Keep going] [Pause], once. Martin is told, so a
// person can follow up instead of another automatic message.
export async function sendSilenceCheck(p: P) {
  await logEvent(p.id, "silence_check_sent");
  await withPush(ASKS, () => sendMessage(p.telegram_chat_id, T.silenceCheck, [[
    { text: T.keepGoing, callback_data: "sc:keep" },
    { text: T.pauseMessages, callback_data: "sc:pause" },
  ]]));
  // Sent once per silence (the question itself is only asked once). Nothing
  // about the person is kept outside their own rows.
  if (p.code && OWNER_ID) {
    await sendMessage(Number(OWNER_ID), T.ownerQuiet(p.code)).catch((e) => logError("owner quiet note", e));
  }
}

export async function silenceTap(p: any, chatId: number, data: string) {
  const answer = data === "sc:pause" ? "pause" : "keep";
  await logEvent(p.id, "silence_check_answer", { answer });
  if (answer === "pause") return pauseNow(p, chatId);
  return sendMessage(chatId, T.silenceKept);
}

// Is there anything on the list a meal could be made from tonight? The same
// test as the ideas use (meals.ts), without the allergy filter.
export async function hasFoodToCook(pid: string, tz: string): Promise<boolean> {
  const rows = await sql`
    select i.id from items i left join receipts r on r.id = i.receipt_id
    where i.participant_id = ${pid} and i.status <> 'gone' and i.storage <> 'freezer' and r.status is distinct from 'needs_review'
      and (i.est_use_by is null or i.est_use_by >= (now() at time zone ${tz})::date or i.food_group in ('pantry', 'drink')) and i.shelf_life_source is distinct from 'date_asked'`;
  if (!rows.length) return false;
  // Foods Pronto thinks are probably gone don't count (belief.ts).
  const b = await beliefs(pid);
  return rows.some((r) => b.get(r.id)?.belief !== "probably_gone");
}

// Which of the two "nothing to cook from" messages is due, if any. Each is
// sent once: the first-receipt reminder once ever, the low-fridge question
// once per receipt (asked again only after a new receipt has come and gone).
export function emptyListMessage(
  o: { receipts: number; lastReceiptAt: Date | null; approvedAt: Date | null; lowAskedAt: Date | null; firstNudged: boolean },
  now = new Date(),
): "first_receipt" | "low_fridge" | null {
  if (!o.receipts) {
    if (o.firstNudged || !o.approvedAt) return null;
    return now.getTime() - o.approvedAt.getTime() >= 2 * DAY ? "first_receipt" : null;
  }
  if (o.lowAskedAt && (!o.lastReceiptAt || o.lowAskedAt.getTime() > o.lastReceiptAt.getTime())) return null;
  return "low_fridge";
}

// At the evening send time, when there is nothing to cook from. Returns true
// if a message went out.
export async function emptyListNudge(p: P): Promise<boolean> {
  const [r] = await sql`
    select
      (select count(*)::int from receipts where participant_id = ${p.id}) as receipts,
      (select max(received_at) from receipts where participant_id = ${p.id}) as last_receipt,
      (select max(at) from events where participant_id = ${p.id} and event = 'low_fridge_message_sent') as low_asked,
      exists(select 1 from events where participant_id = ${p.id} and event = 'first_receipt_nudge_sent') as first_nudged,
      -- A receipt still being read or waiting for an answer: the list is about to fill up.
      exists(select 1 from receipts where participant_id = ${p.id} and status in ('received', 'tentative', 'needs_review')
             and received_at > now() - interval '2 days') as pending,
      exists(select 1 from conversation_state where participant_id = ${p.id} and expires_at > now()) as busy`;
  if (r.pending || r.busy) return false;
  const due = emptyListMessage({
    receipts: r.receipts, lastReceiptAt: r.last_receipt, approvedAt: p.approved_at, lowAskedAt: r.low_asked, firstNudged: r.first_nudged,
  });
  if (!due) return false;
  if (due === "first_receipt") {
    await logEvent(p.id, "first_receipt_nudge_sent");
    await withPush({ kind: "other", url: "/receipt" }, () => sendMessage(p.telegram_chat_id, T.firstReceiptNudge)); // opens the screen that does it
    return true;
  }
  await logEvent(p.id, "low_fridge_message_sent");
  await withPush({ ...ASKS, waits: "shop" }, () => sendMessage(p.telegram_chat_id, T.lowFridge, [[
    { text: T.lowFridgeYes, callback_data: "lw:yes" },
    { text: T.lowFridgeNo, callback_data: "lw:no" },
  ]]));
  return true;
}

export async function lowFridgeTap(pid: string, chatId: number, data: string) {
  const yes = data === "lw:yes";
  await logEvent(pid, yes ? "low_fridge_shopped_yes" : "low_fridge_running_low");
  return sendMessage(chatId, yes ? T.lowFridgeSend : T.lowFridgeLater);
}
