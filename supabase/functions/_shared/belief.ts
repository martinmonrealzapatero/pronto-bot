// How sure Pronto is that each food is still there (docs/plans/resilience-plan.md, M1).
// Worked out when needed from what is already stored: the food's age and
// kind, its estimate of what's left, when the person last confirmed it, and
// how often this person tells Pronto things at all (someone who logs often
// would have said if it was finished; someone who never logs wouldn't).
// Nothing here is stored except `checked_at`, set when the person confirms.
//
// sure / probably: used for ideas as normal.
// unsure: used only when there's little else, and the idea says "if you still have".
// probably_gone: never used for ideas; shown under "Check these first".
import { sql } from "./db.ts";
import { logEvent } from "./events.ts";
import { Keyboard } from "./telegram.ts";
import { shortName } from "./fridge-view.ts";
import { UPKEEP_EVENTS } from "./week.ts";
import { portionsLeft } from "./stock.ts";
import { T } from "./texts.ts";
import { reportButton } from "./report.ts";

export type Belief = "sure" | "probably" | "unsure" | "probably_gone";

// Typical days for a household to finish an opened or bought fresh food.
const FINISH_DAYS: Record<string, number> = {
  raw_meat: 2.5, cured_meat: 5, fresh_pasta: 4, chilled_ready: 4, steam_veg: 30, leafy: 3,
  fruit_veg_hardy: 7, dairy: 6, eggs: 9, bread: 3, pantry: 120, drink: 30,
};

export type BeliefItem = {
  id: string; name: string; food_group: string; storage: string; status: string; is_staple: boolean;
  est_left: number | null; confidence: number | null; created_at: Date; checked_at: Date | null; est_use_by: Date | null;
  pack_size?: string | null; pack_count?: number | null;
};

// How often this person tells Pronto anything, 0 (never) to 1 (most days):
// days with an upkeep action in the last 14, against 7.
export async function diligence(pid: string): Promise<number> {
  const [r] = await sql`
    select count(distinct (at at time zone 'UTC')::date)::int as days from events
    where participant_id = ${pid} and event = any(${UPKEEP_EVENTS}) and at > now() - interval '14 days'`;
  return Math.min(1, (r?.days ?? 0) / 7);
}

// Typical days for this household to finish this food, before learning.
// A small pack goes faster than a big one, and faster for a bigger household:
// the typical days scale with how many meals' worth are left (3 is typical).
export function finishDays(i: BeliefItem, servings = 1): number {
  const portions = portionsLeft({ name: i.name, food_group: i.food_group, pack_size: i.pack_size ?? null, pack_count: i.pack_count ?? 1, est_left: i.est_left }) ?? 3;
  const meals = portions / Math.max(1, servings);
  // Cupboard food and drinks are used up too, just more slowly (round 3:
  // pasta, juice and beer were suggested long after they were gone).
  const base = i.food_group === "drink" ? (/juice|succo|milk|latte/i.test(i.name) ? 5 : 14)
    : i.food_group === "pantry" ? 14 : (FINISH_DAYS[i.food_group] ?? 5);
  return base * Math.min(2, Math.max(0.4, meals / 3));
}

// How fast this person really goes through each food group, learned from
// what they told Pronto (nothing new is stored). A food they said was finished
// at day a lasted at most a days; a food they said they still had at day a
// lasted at least a days. Only answers that contradict the typical pace move
// it, a little at a time, between 0.4x and 1.6x.
export function learnPace(obs: { group: string; days: number; typical: number; gone: boolean }[]): Record<string, number> {
  const sum: Record<string, { s: number; n: number }> = {};
  for (const o of obs) {
    const r = o.days / Math.max(0.5, o.typical);
    if (o.gone ? r >= 1 : r <= 1) continue; // agrees with the typical pace
    const g = (sum[o.group] ??= { s: 0, n: 0 });
    g.s += Math.log(Math.max(0.25, Math.min(4, r))); g.n++;
  }
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(sum)) out[k] = Math.min(1.6, Math.max(0.4, Math.exp(v.s / (v.n + 2))));
  return out;
}

// The chance (0 to 1) that the food is still there, and its bucket.
export function beliefOf(i: BeliefItem, dil: number, now = Date.now(), servings = 1, pace: Record<string, number> = {}): { p: number; belief: Belief } {
  if (i.status === "gone") return { p: 0, belief: "probably_gone" };
  // The freezer keeps: only the person's own word changes it.
  if (i.storage === "freezer") {
    const p = i.status === "low" ? 0.6 : 0.9;
    return { p, belief: bucket(p) };
  }
  const day = 86400000;
  const since = Math.max(0, (now - new Date(i.checked_at ?? i.created_at).getTime()) / day);
  const finish = finishDays(i, servings) * (pace[i.food_group] ?? 1);
  // Someone who logs often would have said it was finished, so silence means
  // more: their foods fade slowly. For someone who never logs, silence means
  // nothing, and foods fade at the speed people usually finish them.
  const speed = 1 - 0.6 * dil;
  let p = Math.exp((-since / finish) * speed * 0.7);
  if (i.checked_at && since < 2) p = Math.max(p, 0.95);
  if (i.status === "low") p *= 0.6;
  else if (i.status === "partly") p *= 0.85;
  if (i.is_staple) p *= 0.9; // eaten at breakfast too, without a word
  return { p, belief: bucket(p) };
}

const bucket = (p: number): Belief => (p >= 0.75 ? "sure" : p >= 0.5 ? "probably" : p >= 0.3 ? "unsure" : "probably_gone");

// Every food not gone, with its belief.
export async function beliefs(pid: string): Promise<Map<string, { p: number; belief: Belief; item: BeliefItem }>> {
  const dil = await diligence(pid);
  const [person] = await sql`select default_servings from participants where id = ${pid}`;
  // Age counts from the date printed on the receipt, so a receipt sent days
  // after shopping doesn't make its food look fresh.
  const rows = await sql`
    select i.id, i.name, i.food_group, i.storage, i.status, i.is_staple, i.est_left, i.confidence,
      least(i.created_at, coalesce(r.purchased_at::timestamptz, i.created_at)) as created_at,
      i.checked_at, i.est_use_by, i.pack_size, i.pack_count
    from items i left join receipts r on r.id = i.receipt_id
    where i.participant_id = ${pid} and i.status <> 'gone'`;
  const out = new Map<string, { p: number; belief: Belief; item: BeliefItem }>();
  const servings = person?.default_servings ?? 1;
  const pace = learnPace(await paceObservations(pid, servings));
  for (const r of rows as unknown as BeliefItem[]) out.set(r.id, { ...beliefOf(r, dil, Date.now(), servings, pace), item: r });
  return out;
}

// The person's own word on fresh foods in the last 90 days: when they said a
// food was finished (not a bulk clear), or that they still had it.
async function paceObservations(pid: string, servings: number) {
  const rows = await sql`
    select i.name, i.food_group, i.storage, i.status, i.is_staple, i.est_left, i.confidence, i.pack_size, i.pack_count,
      least(i.created_at, coalesce(r.purchased_at::timestamptz, i.created_at)) as created_at, i.checked_at, i.used_at
    from items i left join receipts r on r.id = i.receipt_id
    where i.participant_id = ${pid} and i.created_at > now() - interval '90 days' and i.storage <> 'freezer'
      and ((i.status = 'gone' and i.used_at is not null) or (i.status <> 'gone' and i.checked_at is not null))`;
  return rows.map((r) => {
    const gone = r.status === "gone";
    const at = new Date(gone ? r.used_at : r.checked_at).getTime();
    const days = Math.max(0, (at - new Date(r.created_at).getTime()) / 86400000);
    return { group: r.food_group as string, days, typical: finishDays({ ...(r as unknown as BeliefItem), est_left: null }, servings), gone };
  });
}

// Buying a food again says the old pack is (nearly) gone (idea-misses plan,
// small fixes). Older packs of the same food from earlier receipts, not
// confirmed in the last 2 days: past their usual finish time they are
// cleared (logged with ids, like "mark old food as gone"); otherwise "low".
export async function repurchase(pid: string, receiptId: string): Promise<{ cleared: number; low: number }> {
  const [person] = await sql`select default_servings from participants where id = ${pid}`;
  const servings = person?.default_servings ?? 1;
  const old = await sql`
    select o.id, o.name, o.food_group, o.storage, o.status, o.is_staple, o.est_left, o.confidence, o.pack_size, o.pack_count,
      least(o.created_at, coalesce(ro.purchased_at::timestamptz, o.created_at)) as created_at, o.checked_at, o.est_use_by
    from items n
    join receipts rn on rn.id = n.receipt_id
    join items o on o.participant_id = n.participant_id and o.receipt_id <> n.receipt_id and lower(o.name) = lower(n.name)
    left join receipts ro on ro.id = o.receipt_id
    where n.receipt_id = ${receiptId} and n.participant_id = ${pid}
      and o.status <> 'gone' and o.storage <> 'freezer'
      and coalesce(ro.purchased_at, o.created_at::date) < coalesce(rn.purchased_at, now()::date)
      and (o.checked_at is null or o.checked_at < now() - interval '2 days')`;
  const clear: string[] = [], low: string[] = [];
  for (const o of old as unknown as BeliefItem[]) {
    const age = (Date.now() - new Date(o.created_at).getTime()) / 86400000;
    (age > finishDays(o, servings) ? clear : low).push(o.id);
  }
  if (low.length) await sql`update items set status = 'low' where id = any(${low}::uuid[]) and status in ('full', 'partly')`;
  if (clear.length) {
    await sql`update items set status = 'gone', est_left = 0, used_at = null where id = any(${clear}::uuid[])`;
    await sql`insert into events (participant_id, event, props) values (${pid}, 'repurchase_cleared', ${sql.json({ count: clear.length, ids: clear })})`;
  }
  return { cleared: clear.length, low: low.length };
}

// ---------------------------------------------------------------------------
// The person confirms or clears foods.

// ✓ Have: keeps the status (an unopened pack stays unopened), Pronto is now sure.
export async function confirmHave(pid: string, itemId: string) {
  await sql`update items set checked_at = now(), confidence = 0.95 where id = ${itemId} and participant_id = ${pid} and status <> 'gone'`;
}
// ✕ Gone: finished (not binned, so the week's numbers stay as they were).
export async function confirmGone(pid: string, itemId: string) {
  await sql`update items set status = 'gone', est_left = 0, confidence = 0.95, checked_at = now(), used_at = coalesce(used_at, now())
    where id = ${itemId} and participant_id = ${pid} and status <> 'gone'`;
}

// "Mark old fresh food as gone" / "I threw everything away": fresh foods are
// cleared (not counted as finished in the week's numbers); the cupboard,
// drinks and freezer stay. Returns the ids, kept in the event for Undo.
export async function clearFresh(pid: string, onlyOld: boolean): Promise<string[]> {
  const b = onlyOld ? await beliefs(pid) : null;
  const rows = await sql`
    select id from items where participant_id = ${pid} and status <> 'gone' and storage <> 'freezer'
      and food_group not in ('pantry', 'drink', 'steam_veg')`;
  const ids = rows.map((r) => r.id as string).filter((id) => !b || ["unsure", "probably_gone"].includes(b.get(id)?.belief ?? ""));
  if (!ids.length) return [];
  await sql`update items set status = 'gone', est_left = 0, used_at = null, checked_at = now() where id = any(${ids}::uuid[])`;
  // The ids are kept with the event (not the food names) so Undo can restore them.
  await sql`insert into events (participant_id, event, props) values (${pid}, 'item_cleared', ${sql.json({ count: ids.length, ids, old_only: onlyOld })})`;
  return ids;
}

export async function undoClear(pid: string): Promise<number> {
  const [e] = await sql`
    select id, props from events where participant_id = ${pid} and event = 'item_cleared'
      and at > now() - interval '24 hours' and not coalesce((props->>'undone')::boolean, false)
    order by at desc limit 1`;
  const ids: string[] = e?.props?.ids ?? [];
  if (!ids.length) return 0;
  await sql`update items set status = case when est_left is null then 'full' else 'partly' end, checked_at = null
    where participant_id = ${pid} and id = any(${ids}::uuid[]) and status = 'gone'`;
  await sql`update events set props = props || '{"undone": true}'::jsonb where id = ${e.id}`;
  await logEvent(pid, "item_clear_undone", { count: ids.length });
  return ids.length;
}

// ---------------------------------------------------------------------------
// Questions

// Foods worth asking about: unsure or probably gone, fresh, soonest first.
export async function askable(pid: string, limit: number, only?: string[], groups?: string[], onRequest = false): Promise<{ id: string; name: string }[]> {
  const b = await beliefs(pid);
  const recent = new Set((await sql`
    select props->>'item' as item from events
    where participant_id = ${pid} and event in ('stock_asked', 'check_asked') and at > now() - interval '2 days'`).map((r) => r.item));
  return [...b.values()]
    // Asked in the last 2 days: not again on Pronto's own initiative, but the
    // person asking for a check gets every food that needs one.
    .filter((x) => ["unsure", "probably_gone"].includes(x.belief) && (onRequest || !recent.has(x.item.id)))
    .filter((x) => !only || only.includes(x.item.id))
    .filter((x) => !groups || groups.includes(x.item.food_group))
    .filter((x) => x.item.storage !== "freezer" && !["pantry", "drink"].includes(x.item.food_group))
    .sort((a, b2) => a.p - b2.p)
    .slice(0, limit)
    .map((x) => ({ id: x.item.id, name: shortName(x.item.name).toLowerCase() }));
}

// One row per food: "Spinach: [Still have it] [Used up]".
export function checkRows(foods: { id: string; name: string }[]): Keyboard {
  return foods.map((f) => [
    { text: `✓ ${cap(f.name)}`.slice(0, 40), callback_data: `qc:h:${f.id}` },
    { text: `✕ ${T.usedUp}`, callback_data: `qc:g:${f.id}` },
  ]);
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// The weekly question budget (stock questions, check questions under ideas,
// lunch questions): at most 3 a week, at most 1 a day.
export async function questionBudget(pid: string): Promise<boolean> {
  const [b] = await sql`
    select
      count(*) filter (where at > now() - interval '7 days')::int as week,
      count(*) filter (where at > now() - interval '20 hours')::int as today
    from events where participant_id = ${pid} and event in ('stock_asked', 'check_asked', 'lunch_check_sent')`;
  return b.today === 0 && b.week < 3;
}

// The line under the ideas: at most 2 foods, only from the budget.
export async function ideasCheck(pid: string, used: string[]): Promise<{ text: string; keyboard: Keyboard } | null> {
  if (!(await questionBudget(pid))) return null;
  // Foods the ideas rely on come first; then any other unsure fresh food.
  let foods = await askable(pid, 2, used);
  if (!foods.length) foods = await askable(pid, 2);
  if (!foods.length) return null;
  for (const f of foods) await logEvent(pid, "check_asked", { item: f.id, where: "ideas" });
  return { text: T.notSureLine(foods.map((f) => f.name)), keyboard: checkRows(foods) };
}

// "Update my fridge" or the Fridge card: up to 5 foods at once.
export async function quickCheck(pid: string, groups?: string[]): Promise<{ text: string; keyboard: Keyboard }> {
  const foods = await askable(pid, 5, undefined, groups, true);
  if (!foods.length) return { text: T.checkNothing, keyboard: [] };
  for (const f of foods) await logEvent(pid, "check_asked", { item: f.id, where: "on_request" });
  return { text: T.checkIntro, keyboard: [...checkRows(foods), [{ text: T.clearOldButton, callback_data: "bc:old" }]] };
}

// The answer to a check row. Returns the food's name and what was set.
export async function checkAnswer(pid: string, data: string): Promise<{ name: string; have: boolean } | null> {
  const [, code, itemId] = data.split(":");
  const [it] = await sql`select id, name, status from items where id = ${itemId} and participant_id = ${pid}`;
  if (!it || it.status === "gone") return null;
  if (code === "h") await confirmHave(pid, it.id); else await confirmGone(pid, it.id);
  await logEvent(pid, "check_answer", { answer: code === "h" ? "have" : "gone" });
  return { name: shortName(it.name).toLowerCase(), have: code === "h" };
}

// ---------------------------------------------------------------------------
// Keyboards (all the qc:, rm: and bc: buttons are made here, one file per code).
const capital = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
export const clearAskKeyboard = (scope: "all" | "old"): Keyboard => [[
  { text: T.clearYes, callback_data: `bc:y:${scope}` }, { text: T.dietCancel, callback_data: "bc:n" },
]];
export const undoClearKeyboard = (): Keyboard => [[{ text: T.undoButton, callback_data: "bc:u" }]];
export const missingButton = (suggestionId: string) => ({ text: T.missingButton, callback_data: `rm:${suggestionId}` });
export const answeredRow = (label: string) => [{ text: label, callback_data: "qc:x" }];
export const repairKeyboard = (): Keyboard => [
  [{ text: T.quickCheckButton, callback_data: "qc:open" }, { text: T.clearOldButton, callback_data: "bc:old" }],
  [reportButton()],
];
// The foods a set of ideas used, one button each, then [Send new ideas].
export async function missingKeyboard(pid: string, suggestionId: string): Promise<Keyboard | null> {
  const [sg] = await sql`select options from suggestions where id = ${suggestionId} and participant_id = ${pid}`;
  const ids = [...new Set(((sg?.options ?? []) as { item_ids: string[] }[]).flatMap((o) => o.item_ids))];
  const items = ids.length ? await sql`select id, name from items where id = any(${ids}::uuid[]) and status <> 'gone'` : [];
  if (!items.length) return null;
  return [
    ...items.slice(0, 8).map((i) => [{ text: `✕ ${capital(shortName(i.name).toLowerCase())}`.slice(0, 40), callback_data: `rm:g:${i.id}` }]),
    [{ text: T.missingDone, callback_data: `rm:d:${suggestionId}` }],
  ];
}
