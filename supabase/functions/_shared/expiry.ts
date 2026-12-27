// "Use today" warnings (Martin, 3 November): a clear heads-up when fridge food
// goes off. One morning message at 10:30 local time, only on days something
// goes off that day (tomorrow's foods are listed with it), with a freeze
// button for meat and fish. The evening ideas also start with one line for
// anything going off today or tomorrow. Breakfast staples and the freezer are
// left out.
import { sql } from "./db.ts";
import { escapeHtml, Keyboard, sendMessage } from "./telegram.ts";
import { logEvent } from "./events.ts";
import { shortName } from "./fridge-view.ts";
import { blocklist, isBlocked } from "./safety.ts";
import { T } from "./texts.ts";
import { inQuietHours, localMinutes } from "./time.ts";
import { freezeButtons } from "./freezer.ts";
import { withPush } from "./app-channel.ts";
import { expiryPush } from "./push-text.ts";

type Due = { today: { id: string; name: string; food_group: string }[]; tomorrow: { id: string; name: string }[] };

export async function dueSoon(pid: string, tz: string): Promise<Due> {
  const all = await sql`
    select id, name, raw_text, food_group, est_use_by,
      est_use_by = (now() at time zone ${tz})::date as is_today
    from items
    where participant_id = ${pid} and status <> 'gone' and storage = 'fridge' and not is_staple and shelf_life_source is distinct from 'date_asked'
      and food_group not in ('pantry', 'drink')
      and est_use_by between (now() at time zone ${tz})::date and (now() at time zone ${tz})::date + 1
    order by est_use_by, name`;
  // "Use today: prawns" is advice to eat them: never for a food they avoid (someone else at
  // home may have bought it). It stays on their list.
  const avoid = await blocklist(pid);
  const rows = all.filter((r) => !isBlocked(`${r.name} ; ${r.raw_text ?? ""}`, avoid));
  const uniq = <T extends { name: string }>(xs: T[]) =>
    xs.filter((x, i) => xs.findIndex((y) => shortName(y.name) === shortName(x.name)) === i);
  return {
    today: uniq(rows.filter((r) => r.is_today).map((r) => ({ id: r.id, name: r.name, food_group: r.food_group }))),
    tomorrow: uniq(rows.filter((r) => !r.is_today).map((r) => ({ id: r.id, name: r.name }))),
  };
}

const names = (xs: { name: string }[]) => escapeHtml(xs.map((x) => shortName(x.name).toLowerCase()).join(", "));

// From the background job, every 15 minutes: the morning warning.
export async function expiryAlert(p: { id: string; telegram_chat_id: number; time_zone: string }): Promise<boolean> {
  if (!p.telegram_chat_id) return false;
  const now = localMinutes(p.time_zone);
  if (now < 10 * 60 + 30 || now >= 11 * 60 + 30 || inQuietHours(p.time_zone)) return false;
  const [sent] = await sql`
    select 1 from events where participant_id = ${p.id} and event = 'expiry_alert_sent'
      and (at at time zone ${p.time_zone})::date = (now() at time zone ${p.time_zone})::date`;
  if (sent) return false;
  const due = await dueSoon(p.id, p.time_zone);
  if (!due.today.length) return false; // only on days something goes off that day
  // Only when there's raw meat or fish to cook or freeze today: that choice
  // needs the morning. Anything else is the first line of the evening ideas
  // anyway, so a morning message would only repeat it (message budget,
  // docs/plans/resilience-plan.md section 0).
  const meat = due.today.filter((d) => d.food_group === "raw_meat").slice(0, 3);
  if (!meat.length) return false;
  const lines = [T.useToday(names(due.today))];
  if (due.tomorrow.length) lines.push(T.useTomorrow(names(due.tomorrow)));
  lines.push(T.freezeIfNot);
  const keyboard: Keyboard = meat.length ? freezeButtons(meat) : [];
  await logEvent(p.id, "expiry_alert_sent", { today: due.today.length, tomorrow: due.tomorrow.length });
  const push = expiryPush(meat.map((d) => shortName(d.name).toLowerCase()));
  await withPush(push, () => sendMessage(p.telegram_chat_id, lines.join("\n"), keyboard.length ? keyboard : undefined, true));
  return true;
}

// The first line of the evening ideas.
export async function expiryLine(pid: string, tz: string): Promise<string> {
  const due = await dueSoon(pid, tz);
  const parts = [];
  if (due.today.length) parts.push(T.useToday(names(due.today)));
  if (due.tomorrow.length) parts.push(T.useTomorrow(names(due.tomorrow)));
  return parts.join("\n");
}
