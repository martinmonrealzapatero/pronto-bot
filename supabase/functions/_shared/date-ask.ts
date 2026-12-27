// "Is 20 December the expiry date, or the day you bought it?" (Martin, 27 Dec). A date typed next to a
// food that has already passed can be either. Until they answer, the food waits (shelf_life_source
// date_asked) and stays out of dinners. The buttons are the same in the chat and on the dishes page.
import { sql } from "./db.ts";
import { sendMessage } from "./telegram.ts";
import { logEvent } from "./events.ts";
import { SHELF_DAYS } from "./receipts.ts";
import { byWhen, shortName } from "./fridge-view.ts";
import { meaning, type TypedDate } from "./typed-dates.ts";
import { rememberItems } from "./recent.ts";
import { T } from "./texts.ts";

type Who = { id: string; time_zone?: string | null };
export type DateAsk = { id: string; name: string; iso: string };
const tzOf = (p: Who) => p.time_zone ?? "Europe/Rome";
export const todayIn = (p: Who): string => new Intl.DateTimeFormat("en-CA", { timeZone: tzOf(p), year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
// "20 December"; with the year when it isn't this one or the next few months.
export const longDate = (iso: string): string => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "UTC",
  ...(Math.abs(Date.parse(iso) - Date.now()) > 200 * 86400000 ? { year: "numeric" } : {}) }).format(new Date(`${iso}T12:00:00Z`));

// Bought that day: the usual time for that kind of food, counted from then.
async function bought(p: Who, id: string, iso: string): Promise<string> {
  const [it] = await sql`select name, food_group, storage from items where id = ${id} and participant_id = ${p.id}`;
  const days = it.storage === "freezer" ? 90 : SHELF_DAYS[it.food_group] ?? 3; // frozen keeps for months
  const [r] = await sql`update items set est_use_by = ${iso}::date + ${days}::int, shelf_life_source = 'category_default' where id = ${id} and participant_id = ${p.id} returning est_use_by::text as by`;
  const name = shortName(it.name).toLowerCase();
  return r.by < todayIn(p) ? T.dateBoughtOld(name, longDate(iso), days) : T.dateBought(name, longDate(iso), byWhen(r.by, tzOf(p)));
}
async function expires(p: Who, id: string, iso: string): Promise<string> {
  const [it] = await sql`update items set est_use_by = ${iso}, shelf_life_source = 'pack_date' where id = ${id} and participant_id = ${p.id} returning name`;
  const name = shortName(it.name).toLowerCase();
  return iso < todayIn(p) ? T.dateExpired(name, longDate(iso)) : T.dateSet(shortName(it.name), byWhen(iso, tzOf(p)));
}

// A date they typed for a food on their list: used at once when it's clear, otherwise the food waits.
export async function applyDate(p: Who, item: { id: string; name: string }, d: Pick<TypedDate, "iso" | "kind">, asks: DateAsk[]): Promise<string | null> {
  const what = meaning(d, todayIn(p));
  if (what === "expiry") return expires(p, item.id, d.iso);
  if (what === "bought") return bought(p, item.id, d.iso);
  await sql`update items set est_use_by = ${d.iso}, shelf_life_source = 'date_asked' where id = ${item.id} and participant_id = ${p.id}`;
  asks.push({ id: item.id, name: shortName(item.name).toLowerCase(), iso: d.iso });
  return null;
}

const buttons = (id: string) => [[{ text: T.expiryDate, callback_data: `dq:${id}:e` }, { text: T.purchaseDate, callback_data: `dq:${id}:b` }]];
// One question for foods with the same date ("milk and yoghurt 20/12").
const together = (asks: DateAsk[]): DateAsk[] => [...new Set(asks.map((a) => a.iso))].map((iso) => {
  const same = asks.filter((a) => a.iso === iso), names = [...new Set(same.map((a) => a.name))];
  return { id: same[0].id, iso, name: names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0] };
});
export async function sendDateAsks(p: Who, chatId: number, given: DateAsk[]) {
  const asks = together(given);
  for (const a of asks.slice(0, 5)) await sendMessage(chatId, T.dateWhich(a.name, longDate(a.iso)), buttons(a.id));
  if (asks.length) await logEvent(p.id, "date_meaning_asked", { items: asks.length });
}

// The questions still open, for the dishes page.
export async function openDateAsks(pid: string): Promise<DateAsk[]> {
  return together((await sql`select id, name, est_use_by::text as iso from items where participant_id = ${pid} and status <> 'gone' and shelf_life_source = 'date_asked'
    and est_use_by > current_date - 60 order by created_at limit 10`).map((r) => ({ id: String(r.id), name: shortName(r.name).toLowerCase(), iso: String(r.iso) })));
}

// A tap on [Expiry date] or [Purchase date]. Only the first one counts.
export async function dateAnswer(p: Who, chatId: number, data: string) {
  const [, id, kind] = data.split(":");
  if (!/^[0-9a-f-]{36}$/.test(id ?? "") || !["e", "b"].includes(kind)) return;
  const its = await sql`update items set shelf_life_source = 'category_default' where participant_id = ${p.id} and shelf_life_source = 'date_asked' and status <> 'gone'
      and est_use_by = (select est_use_by from items where id = ${id} and participant_id = ${p.id} and shelf_life_source = 'date_asked')
    returning id, est_use_by::text as iso`;
  if (!its.length) return sendMessage(chatId, T.dateDone);
  const lines: string[] = [];
  for (const it of its) lines.push(kind === "e" ? await expires(p, it.id, it.iso) : await bought(p, it.id, it.iso));
  await rememberItems(p.id, its.map((it) => it.id), {}, "dated");
  await logEvent(p.id, "date_meaning", { kind: kind === "e" ? "expiry" : "bought" });
  return sendMessage(chatId, lines.join("\n"));
}
