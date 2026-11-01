// Test simulator (test project only). Runs Pronto's real message handling
// for one fake test person, with every Telegram call recorded instead of
// sent: nothing reaches Telegram, and Martin never gets a message from it.
// Claude calls are real (and logged), so the answers are the real ones.
//
// Locked by default. It works only for 2 hours after a 'sim_enabled' system
// event is written straight into the database (which needs database access),
// and the function itself needs the project's key (verify JWT on).
//
// POST { action: "setup" | "say" | "tap" | "state" | "teardown" | "after_receipt" | "evening", text?, data?, kitchen? }
// after_receipt: what follows a saved receipt (the freeze offer); evening:
// the scheduled dinner message, as the background job sends it.
import { sql } from "../_shared/db.ts";
import { handleUpdate } from "../telegram/handler.ts";
import { offerFreeze } from "../_shared/freezer.ts";
import { sendIdeas } from "../_shared/meals.ts";

const SIM_ID = 990000001; // a Telegram ID no real account uses
const SIM_CODE = "SIMU";

type Sent = { method: string; text?: string; buttons?: string[][]; menu?: boolean };
let captured: Sent[] = [];
let nextMessageId = 1000;

// Telegram calls are recorded; everything else (Claude, the database) goes out as usual.
const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: Request | URL | string, init?: RequestInit) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (!url.startsWith("https://api.telegram.org/")) return realFetch(input, init);
  const method = url.split("/").pop() ?? ""; // never the URL itself: it holds the token
  let body: any = {};
  if (typeof init?.body === "string") body = JSON.parse(init.body);
  const markup = body.reply_markup;
  captured.push({
    method,
    ...(body.text ? { text: body.text } : {}),
    ...(markup?.inline_keyboard?.length
      ? { buttons: markup.inline_keyboard.map((row: any[]) => row.map((b) => `${b.text} [${b.callback_data ?? b.url}]`)) }
      : {}),
    ...(markup?.keyboard ? { menu: true } : {}),
  });
  const result = method === "getFile" ? null : { message_id: ++nextMessageId, chat: { id: SIM_ID } };
  return new Response(JSON.stringify(result === null ? { ok: false } : { ok: true, result }), {
    headers: { "content-type": "application/json" },
  });
}) as typeof fetch;

async function unlocked() {
  const [e] = await sql`
    select 1 from events where participant_id is null and event = 'sim_enabled' and at > now() - interval '2 hours'`;
  return !!e;
}

async function simPerson() {
  const [p] = await sql`select id from participants where telegram_user_id = ${SIM_ID} and is_test`;
  return p?.id as string | undefined;
}

const DAY = 86400000;
const inDays = (n: number) => new Date(Date.now() + n * DAY).toISOString().slice(0, 10);

async function setup(kitchen = "default") {
  await sql`delete from participants where telegram_user_id = ${SIM_ID} and is_test`;
  const [p] = await sql`
    insert into participants (code, status, telegram_user_id, telegram_chat_id, time_zone, meal_slots,
      weekday_cook_minutes, default_servings, approved_at, is_test)
    values (${SIM_CODE}, 'approved', ${SIM_ID}, ${SIM_ID}, 'Europe/Rome', 'dinner_only', 30, 2, now(), true)
    returning id`;
  await sql`
    insert into signups (participant_id, tally_submission_id, consent_adult, consent_processing, consent_understand)
    values (${p.id}, ${"sim-" + p.id}, true, true, true)`;
  await sql`insert into events (participant_id, event) values (${p.id}, 'menu_set'), (${p.id}, 'help_pinned')`;
  const [r] = await sql`
    insert into receipts (participant_id, store, purchased_at, total_eur, status)
    values (${p.id}, 'Esselunga', now() - interval '1 day', 40, 'confirmed') returning id`;
  const items: [string, string, string, string | null][] = kitchen === "meat" ? [
    ["Chicken breast", "raw_meat", "fridge", inDays(1)],
    ["Minced beef", "raw_meat", "fridge", inDays(1)],
    ["Pork chops", "raw_meat", "fridge", inDays(2)],
    ["Salmon fillet", "raw_meat", "fridge", inDays(1)],
    ["Spinach", "leafy", "fridge", inDays(2)],
    ["Penne pasta", "pantry", "pantry", inDays(180)],
  ] : kitchen === "low" ? [
    ["Chicken wings", "raw_meat", "freezer", null],
    ["Minced beef", "raw_meat", "freezer", null],
    ["Spinach", "leafy", "fridge", inDays(2)],
    ["Mozzarella", "dairy", "fridge", inDays(5)],
    ["Penne pasta", "pantry", "pantry", inDays(180)],
    ["Tomato passata", "pantry", "pantry", inDays(180)],
  ] : [
    ["Chicken breast", "raw_meat", "fridge", inDays(1)],
    ["Minced beef", "raw_meat", "fridge", inDays(1)],
    ["Beef steak", "raw_meat", "fridge", inDays(2)],
    ["Chicken wings", "raw_meat", "freezer", null],
    ["Chicken slices", "cured_meat", "fridge", inDays(3)],
    ["Salmon fillet", "raw_meat", "fridge", inDays(1)],
    ["Spinach", "leafy", "fridge", inDays(2)],
    ["Mozzarella", "dairy", "fridge", inDays(5)],
    ["Frozen peas", "steam_veg", "freezer", null],
    ["Penne pasta", "pantry", "pantry", inDays(180)],
    ["Tomato passata", "pantry", "pantry", inDays(180)],
    ["Bread", "bread", "counter", inDays(2)],
  ];
  for (const [name, group, storage, useBy] of items) {
    await sql`
      insert into items (receipt_id, participant_id, name, food_group, storage, est_use_by, shelf_life_source,
        status, pack_count, frozen_at)
      values (${r.id}, ${p.id}, ${name}, ${group}, ${storage}, ${useBy}, 'category_default', 'full', 1,
        ${storage === "freezer" ? new Date(Date.now() - 10 * DAY) : null})`;
  }
  return { ok: true, participant: SIM_CODE };
}

async function state() {
  const pid = await simPerson();
  if (!pid) return { error: "no sim person; run setup" };
  const items = await sql`
    select name, storage, status, est_use_by::text as use_by, frozen_at::date::text as frozen, thawed_at::date::text as thawed
    from items where participant_id = ${pid} order by name`;
  const [st] = await sql`select waiting_for from conversation_state where participant_id = ${pid}`;
  return { items, waiting_for: st?.waiting_for?.split(":")[0] ?? null };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Not found", { status: 404 });
  if (!(await unlocked())) return new Response("Simulator is locked.", { status: 403 });
  const body = await req.json().catch(() => ({}));
  captured = [];
  let out: unknown;
  try {
    if (body.action === "setup") out = await setup(body.kitchen);
    else if (body.action === "after_receipt" || body.action === "evening") {
      const pid = await simPerson();
      if (!pid) return Response.json({ error: "no sim person; run setup" });
      if (body.action === "after_receipt") await offerFreeze(pid, SIM_ID);
      else {
        const [p] = await sql`select * from participants where id = ${pid}`;
        await sendIdeas(p as any, "dinner", { scheduled: true });
      }
      out = { bot: captured.filter((c) => c.method !== "answerCallbackQuery") };
    }
    else if (body.action === "state") out = await state();
    else if (body.action === "teardown") {
      await sql`delete from participants where telegram_user_id = ${SIM_ID} and is_test`;
      out = { ok: true };
    } else if (body.action === "say" || body.action === "tap") {
      if (!(await simPerson())) return Response.json({ error: "no sim person; run setup" });
      const from = { id: SIM_ID, is_bot: false, first_name: "Sim" };
      const chat = { id: SIM_ID, type: "private" };
      const update_id = 2_000_000_000 + Math.floor(Math.random() * 100_000_000);
      const update = body.action === "say"
        ? { update_id, message: { message_id: ++nextMessageId, from, chat, date: 0, text: String(body.text ?? "") } }
        : {
          update_id,
          callback_query: {
            id: String(update_id), from, data: String(body.data ?? ""),
            message: { message_id: Number(body.message_id ?? nextMessageId), chat, text: "" },
          },
        };
      await handleUpdate(update);
      out = { bot: captured.filter((c) => c.method !== "answerCallbackQuery" && c.method !== "editMessageReplyMarkup") };
    } else out = { error: "unknown action" };
  } catch (e) {
    out = { error: e instanceof Error ? e.message.slice(0, 200) : "error" };
  }
  return Response.json(out);
});
