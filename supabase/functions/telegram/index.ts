// Telegram webhook (step 2: sign-up and setup).
// Answers Telegram at once and does the work in the background.
// Message text is never stored or logged: typed answers are read in memory,
// turned into a category or setting, and dropped.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { sql } from "../_shared/db.ts";
import { answerCallback, editMessage, Keyboard, sendMessage } from "../_shared/telegram.ts";
import { logError } from "../_shared/log.ts";
import { logEvent } from "../_shared/events.ts";
import { newCode, sendWelcome } from "../_shared/participants.ts";
import { addExclusions, Kind, typedAnswers } from "../_shared/exclusions.ts";
import { askJson, models } from "../_shared/claude.ts";
import { T } from "../_shared/texts.ts";

const WEBHOOK_SECRET = Deno.env.get("TELEGRAM_WEBHOOK_SECRET") ?? "";
const OWNER_ID = Deno.env.get("OWNER_TELEGRAM_ID") ?? "";
const CODE_DAYS = 7;
const STATE_HOURS = 48;

// Compares two strings in constant time, so the secret can't be guessed by timing.
function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Not found", { status: 404 });

  // Only Telegram knows this secret; anything without it is not from Telegram.
  const given = req.headers.get("X-Telegram-Bot-Api-Secret-Token") ?? "";
  if (!WEBHOOK_SECRET || !safeEqual(given, WEBHOOK_SECRET)) {
    return new Response("Forbidden", { status: 403 });
  }

  let update: any;
  try {
    update = await req.json();
  } catch {
    return new Response("ok");
  }

  EdgeRuntime.waitUntil(handleUpdate(update).catch((e) => logError("telegram", e)));
  return new Response("ok");
});

async function handleUpdate(update: any) {
  if (typeof update?.update_id !== "number") return;

  // Telegram may send the same update twice; handle each one only once.
  const fresh = await sql`
    insert into processed_updates (telegram_update_id)
    values (${update.update_id})
    on conflict do nothing
    returning telegram_update_id`;
  if (fresh.length === 0) return;

  if (update.callback_query) return handleCallback(update.callback_query);
  if (update.message) return handleMessage(update.message);
}

// ---------------------------------------------------------------------------
// Messages

async function handleMessage(msg: any) {
  if (!msg?.from || msg.chat?.type !== "private") return;
  const fromId = String(msg.from.id);
  const chatId: number = msg.chat.id;
  const text: string = (msg.text ?? "").trim();

  // Before OWNER_TELEGRAM_ID is set, /myid tells the sender their own ID.
  if (!OWNER_ID) {
    if (text === "/myid") await sendMessage(chatId, `Your Telegram ID is ${fromId}`);
    return;
  }

  if (text.startsWith("/start")) return handleStart(msg.from, chatId);

  // No code, no processing.
  const p = await participantByTelegram(msg.from.id);
  if (!p) return;
  await sql`update participants set last_seen_at = now() where id = ${p.id}`;

  const [state] = await sql`
    select waiting_for from conversation_state
    where participant_id = ${p.id} and expires_at > now()`;

  if (state && text) {
    if (state.waiting_for === "city") return answerCity(p, chatId, text);
    if (state.waiting_for === "breakfast_other") return answerBreakfastOther(p, chatId, text);
    if (state.waiting_for === "exclusions:allergy") return answerExclusions(p, chatId, "allergy", text);
    if (state.waiting_for === "exclusions:diet") return answerExclusions(p, chatId, "diet", text);
  }

  // Receipts come in step 3.
  if (p.status === "approved") await sendMessage(chatId, T.unrelated);
}

async function handleStart(from: any, chatId: number) {
  const p = await participantByTelegram(from.id);

  if (!p) {
    const code = await newCode();
    const [created] = await sql`
      insert into participants
        (code, telegram_user_id, telegram_chat_id, telegram_username, status, code_expires_at, is_test)
      values
        (${code}, ${from.id}, ${chatId}, ${from.username ?? null}, 'code_issued',
         now() + ${`${CODE_DAYS} days`}::interval, ${String(from.id) === OWNER_ID})
      returning id`;
    await logEvent(created.id, "start");
    await logEvent(created.id, "code_issued");
    return sendWelcome(chatId, created.id, code);
  }

  await logEvent(p.id, "start");
  if (p.status !== "code_issued") return sendMessage(chatId, T.alreadySignedUp);

  // Pressing Start again resends the same link; an expired code is replaced quietly.
  let code = p.code;
  if (new Date(p.code_expires_at) < new Date()) {
    code = await newCode();
    await sql`
      update participants set code = ${code}, code_expires_at = now() + ${`${CODE_DAYS} days`}::interval
      where id = ${p.id}`;
    await logEvent(p.id, "code_issued");
  }
  return sendWelcome(chatId, p.id, code);
}

// ---------------------------------------------------------------------------
// Button taps

async function handleCallback(cb: any) {
  await answerCallback(cb.id).catch(() => {});
  const data: string = cb.data ?? "";
  const chatId: number = cb.message?.chat?.id;
  const messageId: number = cb.message?.message_id;
  if (!chatId || !messageId) return;

  if (data.startsWith("o:")) {
    if (String(cb.from.id) !== OWNER_ID) return;
    return ownerDecision(data, chatId, messageId, cb.message.text ?? "");
  }

  const p = await participantByTelegram(cb.from.id);
  if (!p) return;
  await sql`update participants set last_seen_at = now() where id = ${p.id}`;

  if (data === "nm" && p.status === "form_received") return notMe(p, chatId, messageId);
  if (data === "w:y" && p.status === "waitlisted") {
    await editMessage(chatId, messageId, T.full);
    return sendMessage(chatId, T.onWaitlist);
  }
  if (data === "w:n" && p.status === "waitlisted") {
    await editMessage(chatId, messageId, T.full);
    await sendMessage(chatId, T.declined);
    await removeParticipant(p, "declined");
    return ownerMessage(T.ownerWaitlistNo(p.code));
  }

  if (p.status !== "approved") return;

  if (data === "tz:rome") {
    await editMessage(chatId, messageId, `${T.tzQuestion} ✓ Yes`);
    await sql`update participants set time_zone = 'Europe/Rome' where id = ${p.id}`;
    await logEvent(p.id, "setup_timezone", { choice: "rome" });
    return nextSetupStep(p.id, chatId);
  }
  if (data === "tz:else") {
    await editMessage(chatId, messageId, `${T.tzQuestion} ✓ ${T.tzElsewhere}`);
    await setState(p.id, "city");
    return sendMessage(chatId, T.tzCity);
  }
  if (data === "m:d" || data === "m:ld") {
    const slots = data === "m:d" ? "dinner_only" : "lunch_and_dinner";
    await editMessage(chatId, messageId, `${T.mealsQuestion} ✓ ${data === "m:d" ? T.dinnerOnly : T.lunchAndDinner}`);
    await sql`update participants set meal_slots = ${slots} where id = ${p.id}`;
    await logEvent(p.id, "setup_meals", { choice: slots });
    return nextSetupStep(p.id, chatId);
  }
  if (data.startsWith("c:")) {
    const minutes = Number(data.slice(2));
    const label = T.cookOptions.find(([, m]) => m === minutes)?.[0];
    if (!label) return;
    await editMessage(chatId, messageId, `${T.cookQuestion} ✓ ${label}`);
    await sql`update participants set weekday_cook_minutes = ${minutes} where id = ${p.id}`;
    await logEvent(p.id, "setup_cook_time", { minutes });
    return nextSetupStep(p.id, chatId);
  }
  // Breakfast: the ticks live on the buttons until Done is tapped.
  if (data.startsWith("b:t:")) {
    const picked = pickedBreakfast(cb.message.reply_markup);
    const key = data.slice(4);
    picked.has(key) ? picked.delete(key) : picked.add(key);
    return editMessage(chatId, messageId, T.breakfastQuestion, breakfastKeyboard(picked));
  }
  if (data === "b:done") return breakfastDone(p, chatId, messageId, pickedBreakfast(cb.message.reply_markup));
  if (data.startsWith("bd:")) {
    const days = data.slice(3);
    const label = T.breakfastDaysOptions.find(([, k]) => k === days)?.[0];
    if (!label) return;
    await editMessage(chatId, messageId, `${T.breakfastDays} ✓ ${label}`);
    await sql`update habits set breakfast_days_per_week = ${days}, updated_at = now() where participant_id = ${p.id}`;
    await updateBreakfastEstimates(p.id);
    return nextSetupStep(p.id, chatId);
  }
}

async function ownerDecision(data: string, chatId: number, messageId: number, original: string) {
  const [, action, pid] = data.split(":");
  const [p] = await sql`select * from participants where id = ${pid}`;
  if (!p || !["form_received", "waitlisted"].includes(p.status)) {
    return editMessage(chatId, messageId, `${original}\n\n(Already handled.)`);
  }

  if (action === "a") {
    await sql`update participants set status = 'approved', approved_at = now() where id = ${p.id}`;
    await logEvent(p.id, "approved");
    await editMessage(chatId, messageId, `${original}\n\n${T.ownerApproved(p.code)}`);
    return nextSetupStep(p.id, p.telegram_chat_id);
  }
  if (action === "d") {
    await sendMessage(p.telegram_chat_id, T.declined);
    await removeParticipant(p, "declined");
    return editMessage(chatId, messageId, `${original}\n\n${T.ownerDeclined(p.code)}`);
  }
  if (action === "w") {
    await sql`update participants set status = 'waitlisted' where id = ${p.id}`;
    await logEvent(p.id, "waitlisted");
    await sendMessage(p.telegram_chat_id, T.full, [[
      { text: T.yes, callback_data: "w:y" },
      { text: T.no, callback_data: "w:n" },
    ]]);
    return editMessage(chatId, messageId, `${original}\n\n${T.ownerWaitlisted(p.code)}`);
  }
}

// A friend used this person's link first: drop those answers, start again.
async function notMe(p: any, chatId: number, messageId: number) {
  await editMessage(chatId, messageId, T.formReceived);
  await sql`delete from signups where participant_id = ${p.id}`;
  const code = await newCode();
  await sql`
    update participants
    set code = ${code}, status = 'code_issued', form_received_at = null,
        code_expires_at = now() + ${`${CODE_DAYS} days`}::interval
    where id = ${p.id}`;
  await logEvent(p.id, "not_me");
  await sendWelcome(chatId, p.id, code);
  await ownerMessage(T.ownerNotMe(p.code));
}

// ---------------------------------------------------------------------------
// Setup, asked once after approval, in this order. Each step is skipped
// once it has an answer; the welcome message comes last.

async function nextSetupStep(pid: string, chatId: number) {
  const [p] = await sql`
    select p.*, h.participant_id as has_habits, h.breakfast_items, h.breakfast_days_per_week
    from participants p left join habits h on h.participant_id = p.id
    where p.id = ${pid}`;

  if (!p.time_zone) {
    return sendMessage(chatId, T.tzQuestion, [[
      { text: T.yes, callback_data: "tz:rome" },
      { text: T.tzElsewhere, callback_data: "tz:else" },
    ]]);
  }
  if (!p.meal_slots) {
    return sendMessage(chatId, T.mealsQuestion, [[
      { text: T.dinnerOnly, callback_data: "m:d" },
      { text: T.lunchAndDinner, callback_data: "m:ld" },
    ]]);
  }
  if (!p.weekday_cook_minutes) {
    return sendMessage(chatId, T.cookQuestion, T.cookOptions.map(([label, m]) => [{ text: label, callback_data: `c:${m}` }]));
  }
  if (!p.has_habits) {
    return sendMessage(chatId, T.breakfastQuestion, breakfastKeyboard(new Set()));
  }
  const eats = (p.breakfast_items as string[]).some((i) => !["coffee_only", "none"].includes(i));
  if (eats && !p.breakfast_days_per_week) {
    return sendMessage(chatId, T.breakfastDays, [
      T.breakfastDaysOptions.map(([label, k]) => ({ text: label, callback_data: `bd:${k}` })),
    ]);
  }
  await retryFailedExclusions(pid);
  const unclear = await kindsWithEvent(pid, "exclusions_unclear", "exclusions_followup_asked");
  if (unclear.length) {
    await setState(pid, `exclusions:${unclear[0]}`);
    await logEvent(pid, "exclusions_followup_asked", { kind: unclear[0] });
    return sendMessage(chatId, T.exclusionsFollowUp);
  }
  await sendMessage(chatId, T.youreIn);
  await sendMessage(chatId, T.photoTip);
}

// Which questions ("allergy", "diet") have event `has` but not yet event `without`.
async function kindsWithEvent(pid: string, has: string, without: string): Promise<Kind[]> {
  const rows = await sql`
    select distinct props->>'kind' as kind from events
    where participant_id = ${pid} and event = ${has}
      and props->>'kind' not in (
        select props->>'kind' from events where participant_id = ${pid} and event = ${without})`;
  return rows.map((r) => r.kind as Kind).filter((k) => k === "allergy" || k === "diet");
}

// A check that failed at sign-up (for example the AI service was down) is
// tried once more after approval, using the typed answer saved at sign-up.
async function retryFailedExclusions(pid: string) {
  const failed = await kindsWithEvent(pid, "exclusions_failed", "exclusions_retried");
  if (!failed.length) return;
  const typed = await typedAnswers(pid);
  for (const kind of failed) {
    const text = typed[kind];
    const result = text ? await addExclusions(pid, kind, text) : "failed";
    await logEvent(pid, "exclusions_retried", { kind, result });
    if (result === "unclear") await logEvent(pid, "exclusions_unclear", { kind });
  }
}

function breakfastKeyboard(picked: Set<string>): Keyboard {
  const buttons = T.breakfastOptions.map(([label, key]) => ({
    text: picked.has(key) ? `✓ ${label}` : label,
    callback_data: `b:t:${key}`,
  }));
  const rows: Keyboard = [];
  for (let i = 0; i < buttons.length; i += 2) rows.push(buttons.slice(i, i + 2));
  rows.push([{ text: T.done, callback_data: "b:done" }]);
  return rows;
}

function pickedBreakfast(markup: any): Set<string> {
  const picked = new Set<string>();
  for (const row of markup?.inline_keyboard ?? []) {
    for (const b of row) {
      if (b.text?.startsWith("✓ ") && b.callback_data?.startsWith("b:t:")) picked.add(b.callback_data.slice(4));
    }
  }
  return picked;
}

async function breakfastDone(p: any, chatId: number, messageId: number, picked: Set<string>) {
  const labels = T.breakfastOptions.filter(([, k]) => picked.has(k)).map(([l]) => l);
  await editMessage(chatId, messageId, `${T.breakfastQuestion} ✓ ${labels.join(", ") || "—"}`);
  await sql`
    insert into habits (participant_id, breakfast_items)
    values (${p.id}, ${[...picked]})
    on conflict (participant_id) do update
      set breakfast_items = excluded.breakfast_items, breakfast_foods = '[]', updated_at = now()`;
  await logEvent(p.id, "setup_breakfast", { items: picked.size });
  if (picked.has("other")) {
    await setState(p.id, "breakfast_other");
    return sendMessage(chatId, T.breakfastOther);
  }
  return nextSetupStep(p.id, chatId);
}

// ---------------------------------------------------------------------------
// Typed answers. The text is used in memory only and never saved.

async function answerCity(p: any, chatId: number, text: string) {
  await clearState(p.id);
  const zone = (await zoneFromCode(text)) ?? (await zoneFromModel(p.id, text)) ?? "Europe/Rome";
  await sql`update participants set time_zone = ${zone} where id = ${p.id}`;
  await logEvent(p.id, "setup_timezone", { choice: "other" });
  return nextSetupStep(p.id, chatId);
}

// Code first: "London" or "new york" match Europe/London, America/New_York.
function zoneFromCode(city: string): string | null {
  const wanted = city.toLowerCase().replace(/[^a-z]+/g, "_").replace(/^_|_$/g, "");
  const zones: string[] = (Intl as any).supportedValuesOf?.("timeZone") ?? [];
  return zones.find((z) => z.toLowerCase().split("/").pop() === wanted) ?? null;
}

async function zoneFromModel(pid: string, city: string): Promise<string | null> {
  const { small } = await models();
  const answer = await askJson<{ time_zone: string }>({
    purpose: "classify",
    model: small,
    system: "Give the IANA time zone name for the place the user names, for example Europe/Rome. If you cannot tell, answer Europe/Rome.",
    user: city,
    schema: {
      type: "object",
      properties: { time_zone: { type: "string" } },
      required: ["time_zone"],
      additionalProperties: false,
    },
    effort: "low",
    maxTokens: 1000,
    participantId: pid,
  });
  const zones: string[] = (Intl as any).supportedValuesOf?.("timeZone") ?? [];
  return answer && zones.includes(answer.time_zone) ? answer.time_zone : null;
}

// Categories for a typed "Something else" breakfast answer. Wider than the
// tap buttons, and in line with how receipt items are grouped.
const BREAKFAST_GROUPS = [
  "yoghurt_or_skyr", "bread_or_toast", "eggs", "cereal_or_oats", "fruit",
  "cured_meat", "cheese", "milk", "spreads", "other",
];
const FOOD_NAME = /^[\p{L} '-]{2,30}$/u;

// Only short food names and their categories are kept, never the message.
async function answerBreakfastOther(p: any, chatId: number, text: string) {
  await clearState(p.id);
  const { small } = await models();
  const answer = await askJson<{ foods: { name: string; group: string }[] }>({
    purpose: "classify",
    model: small,
    system:
      `List each food the user says they eat for breakfast, as a short everyday name in English, singular and lowercase (for example "prosciutto", "toast", "greek yoghurt"). Give each one a group from: ${BREAKFAST_GROUPS.join(", ")}. Use "other" if none fits. Leave out anything that is not a food, and never repeat the user's sentence.`,
    user: text,
    schema: {
      type: "object",
      properties: {
        foods: {
          type: "array",
          items: {
            type: "object",
            properties: { name: { type: "string" }, group: { type: "string", enum: BREAKFAST_GROUPS } },
            required: ["name", "group"],
            additionalProperties: false,
          },
        },
      },
      required: ["foods"],
      additionalProperties: false,
    },
    effort: "low",
    maxTokens: 1000,
    participantId: p.id,
  });
  const foods = (answer?.foods ?? [])
    .map((f) => ({ name: f.name.trim().toLowerCase(), group: f.group }))
    .filter((f) => FOOD_NAME.test(f.name) && BREAKFAST_GROUPS.includes(f.group))
    .slice(0, 5);
  const groups = foods.length ? [...new Set(foods.map((f) => f.group))] : ["other"];

  // "other" stood for the typed answer; replace it with what was found.
  await sql`
    update habits
    set breakfast_items = array(
          select distinct unnest(array_remove(breakfast_items, 'other') || ${groups}::text[])),
        breakfast_foods = ${sql.json(foods)},
        updated_at = now()
    where participant_id = ${p.id}`;
  return nextSetupStep(p.id, chatId);
}

async function answerExclusions(p: any, chatId: number, kind: Kind, text: string) {
  await clearState(p.id);
  const result = await addExclusions(p.id, kind, text);
  await logEvent(p.id, "exclusions_followup_answered", { kind, result });
  return nextSetupStep(p.id, chatId);
}

// Rough daily use of breakfast staples, from the breakfast taps. Each row
// names the specific breakfast food (product_key, for example
// "yoghurt_or_skyr" or "prosciutto") and its broad fridge group, so skyr is
// never confused with milk.
const GROUP_OF: Record<string, string> = {
  yoghurt_or_skyr: "dairy",
  bread_or_toast: "bread",
  eggs: "eggs",
  cereal_or_oats: "pantry",
  fruit: "fruit_veg_hardy",
  cured_meat: "cured_meat",
  cheese: "dairy",
  milk: "dairy",
  spreads: "pantry",
};
const TAP_ITEMS = ["yoghurt_or_skyr", "bread_or_toast", "eggs", "cereal_or_oats", "fruit"];
const MORNINGS: Record<string, number> = { "1_to_3": 2, "4_to_6": 5, every_day: 7 };

async function updateBreakfastEstimates(pid: string) {
  const [h] = await sql`
    select breakfast_items, breakfast_foods, breakfast_days_per_week from habits where participant_id = ${pid}`;
  await sql`delete from consumption_estimates where participant_id = ${pid} and source = 'habits'`;
  const perDay = (MORNINGS[h.breakfast_days_per_week] ?? 0) / 7;
  if (!perDay) return;

  const tapped = (h.breakfast_items as string[]).filter((i) => TAP_ITEMS.includes(i));
  // A typed food already covered by a tapped button is not counted twice.
  const typed = (h.breakfast_foods as { name: string; group: string }[]).filter((f) => !tapped.includes(f.group));
  const rows = [
    ...tapped.map((key) => ({ key, group: GROUP_OF[key] })),
    ...typed.map((f) => ({ key: f.name, group: GROUP_OF[f.group] ?? null })),
  ];
  for (const r of rows) {
    await sql`
      insert into consumption_estimates (participant_id, product_key, food_group, units_per_day, source)
      values (${pid}, ${r.key}, ${r.group}, ${perDay}, 'habits')`;
  }
}

// ---------------------------------------------------------------------------
// Helpers

async function participantByTelegram(telegramUserId: number) {
  const [p] = await sql`select * from participants where telegram_user_id = ${telegramUserId}`;
  return p ?? null;
}

async function setState(pid: string, waitingFor: string) {
  await sql`
    insert into conversation_state (participant_id, waiting_for, expires_at)
    values (${pid}, ${waitingFor}, now() + ${`${STATE_HOURS} hours`}::interval)
    on conflict (participant_id) do update
      set waiting_for = excluded.waiting_for, expires_at = excluded.expires_at`;
}

async function clearState(pid: string) {
  await sql`delete from conversation_state where participant_id = ${pid}`;
}

// Deleting the participant row deletes everything about them. The event is
// logged first, so the anonymous daily count keeps it.
async function removeParticipant(p: any, event: string) {
  await logEvent(p.id, event);
  await sql`delete from participants where id = ${p.id}`;
}

// In a private chat, the chat ID is the user's Telegram ID.
async function ownerMessage(text: string) {
  await sendMessage(Number(OWNER_ID), text);
}
