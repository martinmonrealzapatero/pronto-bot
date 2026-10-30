// Meal ideas (scripts section 5, basic version for Release 1).
// 1. Code removes every fridge item the person must not have (safety.ts).
// 2. Claude gets only the safe items, numbered, and picks by number.
// 3. Code checks every option again: only listed items (plus salt, pepper,
//    oil and water), nothing blocked in its title or reason, no raw meat.
// 4. The option using the most urgent item comes first and is marked.
import { sql } from "./db.ts";
import { askJson, models } from "./claude.ts";
import { escapeHtml, sendMessage } from "./telegram.ts";
import { logEvent } from "./events.ts";
import { T } from "./texts.ts";
import { blocklist, isBlocked } from "./safety.ts";
import { byWhen, shortName } from "./fridge-view.ts";
import { logError } from "./log.ts";

type P = {
  id: string; telegram_chat_id: number; time_zone: string | null;
  default_servings: number | null; weekday_cook_minutes: number | null;
};
type Item = {
  id: string; name: string; raw_text: string | null; food_group: string; storage: string;
  est_use_by: Date | null; is_staple: boolean;
};
type Option = { title: string; minutes: number; reason: string; item_ids: string[]; uses_urgent: boolean; may_have: string[] };

const SYSTEM = `You suggest home meals from what is already in someone's kitchen.
You get a numbered list of the foods they have, with days left before each should be used, and which are only "may have" (they may have run out).
Suggest up to 3 different meals for the given meal and servings, each within the cooking time.
Rules:
- Use only foods from the list, by number, plus salt, pepper, oil and water. Never anything else.
- At least one meal must use the most urgent food (fewest days left).
- Meat and eggs are always fully cooked. Never suggest raw meat or beef tartare served raw.
- Avoid the recent dishes listed.
- title: a short dish name. reason: one short line on why this meal (for example "Uses the spinach before Friday").
- If a request is given, follow it as long as these rules allow.
- Do not give medical or nutrition advice.`;

const SCHEMA = {
  type: "object",
  properties: {
    options: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          minutes: { type: "integer" },
          reason: { type: "string" },
          ingredients: { type: "array", items: { type: "integer" } },
        },
        required: ["title", "minutes", "reason", "ingredients"],
        additionalProperties: false,
      },
    },
  },
  required: ["options"],
  additionalProperties: false,
};

const RAW_WORDS = /\braw\b|\bcrud[oa]\b|tartare|carpaccio/i;

function daysLeft(d: Date | null): number | null {
  if (!d) return null;
  return Math.max(0, Math.round((d.getTime() - Date.now()) / 86400000));
}

// Sends meal ideas. With scheduled = true, an empty fridge sends nothing
// (low-fridge handling comes in Release 2). Returns true if ideas were sent.
export async function sendIdeas(
  p: P,
  slot: "lunch" | "dinner",
  opts: { request?: string; scheduled?: boolean; servings?: number; minutes?: number } = {},
): Promise<boolean> {
  const chatId = p.telegram_chat_id;
  const tz = p.time_zone ?? "Europe/Rome";
  // A request ("cooking for 3", "only 15 minutes") overrides for this message.
  const servings = opts.servings ?? p.default_servings ?? 1;
  const minutes = opts.minutes ?? p.weekday_cook_minutes ?? 30;

  // Frozen food waits for the defrosting flow (Release 2). Food past its
  // use-by date is never suggested (pantry food and drinks keep).
  // Items of a receipt waiting for "Same receipt?" are left out.
  const items: Item[] = await sql`
    select i.id, i.name, i.raw_text, i.food_group, i.storage, i.est_use_by, i.is_staple from items i
    join receipts r on r.id = i.receipt_id
    where i.participant_id = ${p.id} and i.status <> 'gone' and i.storage <> 'freezer'
      and r.status <> 'needs_review'
      and (i.est_use_by is null or i.est_use_by >= (now() at time zone ${tz})::date
           or i.food_group in ('pantry', 'drink'))
    order by i.est_use_by nulls last`;
  const blocked = await blocklist(p.id);
  const safe = items.filter((i) => !isBlocked(`${i.name} ${i.raw_text ?? ""}`, blocked));

  if (!safe.length) {
    if (!opts.scheduled) await sendMessage(chatId, items.length ? T.noIdeas : T.fridgeEmpty);
    return false;
  }

  const urgent = safe.filter((i) => !i.is_staple && i.est_use_by)[0] ?? null;
  const recent = await sql`
    select dish_name from meal_log
    where participant_id = ${p.id} and logged_at > now() - interval '3 days' and dish_name is not null`;

  const list = safe
    .map((i, n) => {
      const days = daysLeft(i.est_use_by);
      return `${n}: ${shortName(i.name)}${i.is_staple ? " (may have)" : days !== null ? ` (${days} days left)` : ""}`;
    })
    .join("\n");
  const user = [
    `Meal: ${slot}. Servings: ${servings}. Cooking time: up to ${minutes} minutes.`,
    urgent ? `Most urgent food: ${safe.indexOf(urgent)}.` : "",
    recent.length ? `Recent dishes: ${recent.map((r) => r.dish_name).join(", ")}.` : "",
    opts.request ? `Request: ${opts.request}` : "",
    `Foods:\n${list}`,
  ].filter(Boolean).join("\n");

  const { main } = await models();
  const ask = (extra: string) =>
    askJson<{ options: { title: string; minutes: number; reason: string; ingredients: number[] }[] }>({
      purpose: opts.request ? "free_text" : "daily_ideas",
      model: main,
      system: SYSTEM,
      user: user + extra,
      schema: SCHEMA,
      effort: "medium",
      maxTokens: 8000,
      participantId: p.id,
    }).catch((e) => {
      logError("meal ideas", e);
      return null;
    });

  // Ideas never stop because the fridge is low (scripts 5c): if no idea
  // passes the checks, ask once more for the simplest possible meal.
  let options = checkOptions((await ask(""))?.options ?? [], safe, blocked, urgent);
  if (!options.length) {
    options = checkOptions(
      (await ask("\nSuggest the single simplest meal possible from these foods, even just one or two of them (for example toast with ham)."))?.options ?? [],
      safe, blocked, urgent,
    );
  }
  options.sort((a, b) => Number(b.uses_urgent) - Number(a.uses_urgent));
  const chosen = options.slice(0, 3);
  if (!chosen.length) {
    if (!opts.scheduled) await sendMessage(chatId, T.noIdeas);
    return false;
  }
  return sendOptions(p, slot, servings, tz, chosen, urgent, !!opts.request);
}

// Checks every option in code and drops any that fails.
function checkOptions(
  raw: { title: string; minutes: number; reason: string; ingredients: number[] }[],
  safe: Item[],
  blocked: string[],
  urgent: Item | null,
): Option[] {
  const options: Option[] = [];
  for (const o of raw) {
    const used = [...new Set(o.ingredients)].map((n) => safe[n]);
    if (!used.length || used.some((u) => !u)) continue; // something not on the list
    if (isBlocked(`${o.title} ${o.reason}`, blocked)) continue;
    if (used.some((u) => u.food_group === "raw_meat") && RAW_WORDS.test(`${o.title} ${o.reason}`)) continue;
    options.push({
      title: o.title.trim(),
      minutes: o.minutes,
      reason: o.reason.trim(),
      item_ids: used.map((u) => u.id),
      uses_urgent: !!urgent && used.includes(urgent),
      may_have: used.filter((u) => u.is_staple).map((u) => shortName(u.name).toLowerCase()),
    });
  }
  return options;
}

async function sendOptions(
  p: P, slot: "lunch" | "dinner", servings: number, tz: string, chosen: Option[], urgent: Item | null, onRequest: boolean,
): Promise<boolean> {
  const chatId = p.telegram_chat_id;
  const [s] = await sql`
    insert into suggestions (participant_id, slot, servings, options)
    values (${p.id}, ${slot}, ${servings}, ${sql.json(chosen)})
    returning id`;

  const lines = chosen.map((o, n) => {
    const note = o.uses_urgent && n === 0 && urgent
      ? T.urgentNote(shortName(urgent.name).toLowerCase(), byWhen(urgent.est_use_by!, tz))
      : o.reason;
    const mayHave = o.may_have.length ? ` ${T.mayHaveNote(o.may_have.join(", "))}` : "";
    return `${n + 1}. <b>${escapeHtml(o.title)}</b>, about ${o.minutes} min.\n<i>${escapeHtml(note)}${escapeHtml(mayHave)}</i>`;
  });
  const text = `<b>${T.ideasHeader(slot, servings)}</b>\n\n${lines.join("\n\n")}\n\n${T.ideasDisclaimer}`;
  await sendMessage(chatId, text, [
    chosen.map((_, n) => ({ text: String(n + 1), callback_data: `s:${s.id}:${n + 1}` })),
    [{ text: T.ateOut, callback_data: `s:${s.id}:out` }, { text: T.skipped, callback_data: `s:${s.id}:skip` }],
    [{ text: T.cookedOther, callback_data: `s:${s.id}:other` }],
  ], true);
  await logEvent(p.id, "daily_sent", { slot, on_request: onRequest, options: chosen.length });
  return true;
}

// A tap under the ideas: logs the outcome; a chosen meal goes into the
// meal log and its fresh ingredients are marked as partly used.
export async function ideasTap(pid: string, suggestionId: string, choice: string): Promise<{ ok: boolean; title?: string }> {
  const [s] = await sql`select * from suggestions where id = ${suggestionId} and participant_id = ${pid}`;
  if (!s || s.tapped_at) return { ok: false };

  if (["1", "2", "3"].includes(choice)) {
    const o: Option | undefined = s.options[Number(choice) - 1];
    if (!o) return { ok: false };
    await sql`update suggestions set tapped_option = ${Number(choice)}, tapped_at = now(), outcome = 'cooked' where id = ${s.id}`;
    await sql`
      insert into meal_log (participant_id, dish_name, servings, ingredients_deducted, assumed)
      values (${pid}, ${o.title}, ${s.servings}, ${sql.json(o.item_ids)}, false)`;
    await sql`
      update items set status = 'partly', opened_at = coalesce(opened_at, now())
      where id = any(${o.item_ids}::uuid[]) and not is_staple and status = 'full'`;
    await logEvent(pid, "option_tapped", { option: Number(choice) });
    return { ok: true, title: o.title };
  }
  const outcome = choice === "out" ? "ate_out" : choice === "skip" ? "skipped" : "other";
  await sql`update suggestions set tapped_at = now(), outcome = ${outcome} where id = ${s.id}`;
  await logEvent(pid, outcome === "other" ? "cooked_other" : outcome);
  return { ok: true };
}
