// Weekly email (Martin, 18 November: reminder channel "A + C").
// Opt-in only: on Sunday evening (18:00-21:00 in the person's time zone),
// people who turned it on get one plain email from the pilot's Gmail with the
// foods on their list that reach their date in the next 7 days.
// - Nothing to use up: no email that week.
// - Paused, left, away, or the master switch (settings.weekly_email) off: no email.
// - Once a week, tried once (a failure is logged, not retried, so nobody gets two).
// - No AI call. The address is read from the sign-in account at send time and
//   never copied anywhere else.
import { sql } from "./db.ts";
import { sendMail } from "./mail.ts";
import { logEvent } from "./events.ts";
import { localMinutes } from "./time.ts";
import { shortName } from "./fridge-view.ts";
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
    select i.name, (i.est_use_by - (now() at time zone ${tz})::date)::int as days_left
    from items i
    where i.participant_id = ${pid} and i.status <> 'gone'
      and i.storage <> 'freezer' and i.food_group not in ('pantry', 'drink')
      and i.est_use_by is not null
      and i.est_use_by between (now() at time zone ${tz})::date and (now() at time zone ${tz})::date + 6`;
  return rows.map((r) => ({ name: shortName(r.name), days_left: r.days_left }));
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
