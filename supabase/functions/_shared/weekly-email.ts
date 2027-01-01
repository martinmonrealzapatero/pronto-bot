// Weekly email (Martin, 18 November: reminder channel "A + C", then automatic
// for the people Pronto can't otherwise reach). On Sunday evening (18:00-21:00
// in the person's time zone), one plain email from the pilot's Gmail with the
// foods on their list that reach their date in the next 7 days, to:
// - people with no working notification address, or who haven't tapped or
//   written for 3 days ("auto", the default), and
// - people who chose "Every week" ("on").
// Never to someone who turned it off ("off"), and only after Pronto has told
// them about it in the app (the "email_announced" message, a day before).
// - Nothing to use up: no email that week.
// - Paused, left, away, or the master switch (settings.weekly_email) off: no email.
// - Once a week, tried once (a failure is logged, not retried, so nobody gets two).
// - No AI call. The address is read from the sign-in account at send time and
//   never copied anywhere else.
import { withPush } from "./app-channel.ts";
import { ASKS } from "./push-text.ts";
import { sql } from "./db.ts";
import { sendMessage } from "./telegram.ts";
import { T } from "./texts.ts";
import { sendMail } from "./mail.ts";
import { logEvent } from "./events.ts";
import { localMinutes } from "./time.ts";
import { shortName } from "./fridge-view.ts";
import { blocklist, isBlocked } from "./safety.ts";
import { weekStart } from "./week.ts";
import { EMAIL_SUBJECT, emailText, UseUp } from "./weekly-email-text.ts";

export async function emailOn(): Promise<boolean> {
  const [s] = await sql`select weekly_email from settings`;
  return !!s?.weekly_email;
}

// Foods to use up in the next 7 days: fresh food only (not the freezer,
// cupboard or drinks), in the person's own time zone.
export async function useUpThisWeek(pid: string, tz: string): Promise<UseUp[]> {
  const rows: any[] = await sql`
    select i.name, i.raw_text, (i.est_use_by - (now() at time zone ${tz})::date)::int as days_left
    from items i
    where i.participant_id = ${pid} and i.status <> 'gone'
      and i.storage <> 'freezer' and i.food_group not in ('pantry', 'drink')
      and i.est_use_by is not null
      and i.est_use_by between (now() at time zone ${tz})::date and (now() at time zone ${tz})::date + 6`;
  // Foods to use up are foods to eat: never one they avoid.
  const avoid = await blocklist(pid);
  return rows.filter((r) => !isBlocked(`${r.name} ; ${r.raw_text ?? ""}`, avoid)).map((r) => ({ name: shortName(r.name), days_left: r.days_left }));
}

export type EmailMode = "auto" | "on" | "off";
export function modeOf(p: { weekly_email_at: unknown; weekly_email_stop_at: unknown }): EmailMode {
  return p.weekly_email_stop_at ? "off" : p.weekly_email_at ? "on" : "auto";
}

// Everyone who should get this Sunday's email (the day and time are checked per person).
export async function emailRecipients(only: string | null) {
  return await sql`
    select p.id, p.time_zone, p.status, p.auth_user_id, p.away_until, p.away_from from participants p
    where p.status = 'approved' and p.auth_user_id is not null and p.weekly_email_stop_at is null
      and (${only}::uuid is null or p.id = ${only})
      and exists (select 1 from events e where e.participant_id = p.id and e.event = 'email_announced'
                  and e.at < now() - interval '24 hours')
      and (p.weekly_email_at is not null
           or not exists (select 1 from push_subscriptions s where s.participant_id = p.id)
           or coalesce(p.last_seen_at, p.approved_at) < now() - interval '3 days')`;
}

// Before the first email: one message in the app saying what's coming and
// how to stop it (the privacy notice promises to tell people first).
export async function announceEmail(p: { id: string; telegram_chat_id: number; weekly_email_stop_at?: unknown }) {
  if (p.weekly_email_stop_at) return false;
  const [done] = await sql`select 1 from events where participant_id = ${p.id} and event = 'email_announced'`;
  if (done) return false;
  await logEvent(p.id, "email_announced");
  await withPush(ASKS, () => sendMessage(p.telegram_chat_id, T.emailNews, [[{ text: T.emailNo, callback_data: "em:off" }]]));
  return true;
}

// [No emails, thanks] under that message.
export async function emailTap(pid: string, chatId: number, data: string) {
  if (data !== "em:off") return;
  await setEmailMode(pid, "off");
  return sendMessage(chatId, T.emailStopped);
}

export async function setEmailMode(pid: string, mode: EmailMode) {
  await sql`update participants set
    weekly_email_at = ${mode === "on" ? sql`now()` : null},
    weekly_email_stop_at = ${mode === "off" ? sql`now()` : null}
    where id = ${pid}`;
  await logEvent(pid, `email_${mode}`);
}

type P = { id: string; time_zone: string | null; status: string; auth_user_id: string | null; away_until?: Date | string | null; away_from?: Date | string | null };

// From the background job. True when an email went out.
// test: Martin's test send (settings.weekly_email_test): any day and time, no once-a-week check.
export async function weeklyEmail(p: P, now = new Date(), test = false): Promise<boolean> {
  const tz = p.time_zone ?? "Europe/Rome";
  if (p.status !== "approved" || !p.auth_user_id) return false;
  const weekday = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
    .indexOf(new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "long" }).format(now));
  const m = localMinutes(tz);
  if (!test && (weekday !== 0 || m < 18 * 60 || m >= 21 * 60)) return false;
  const localDay = new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(now);
  if (p.away_until && new Date(p.away_until).toISOString().slice(0, 10) >= localDay
    && (!p.away_from || new Date(p.away_from).toISOString().slice(0, 10) <= localDay)) return false;
  const monday = weekStart(now, tz);
  const [sent] = await sql`
    select 1 from events where participant_id = ${p.id} and event = 'weekly_email_sent'
      and (at at time zone ${tz})::date >= ${monday}::date`;
  if (sent && !test) return false;
  const items = await useUpThisWeek(p.id, tz);
  if (!items.length) return false;
  const [u] = await sql`select email from auth.users where id = ${p.auth_user_id}`;
  if (!u?.email) return false;
  // Logged before sending: tried once a week, never twice.
  await logEvent(p.id, test ? "weekly_email_test" : "weekly_email_sent", { foods: items.length });
  await sendMail(u.email, EMAIL_SUBJECT, emailText(items, weekday));
  return true;
}
