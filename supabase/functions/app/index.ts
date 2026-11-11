// The Tavola app's only door to Pronto (docs/app-spec.md).
// Every request must carry the person's Supabase sign-in (email + one-time
// code). The app never reads the database itself: this function does, for the
// signed-in person only, and runs Pronto's normal code (telegram/handler.ts)
// with the app as the "chat" (app-channel.ts).
//
// POST { action, ... }
//   me                      who they are, where they are in sign-up, latest feed
//   feed    { after }        Pronto's messages after an id
//   say     { text }         a typed message, as in the chat
//   tap     { id, data }     a button on one of Pronto's messages
//   upload  { media_type, base64 }   a receipt photo or PDF
//   kitchen                  fridge, freezer and pantry, for the Kitchen screen
//   push    { subscription } where to send "something new is waiting"
import "../_shared/edge-runtime.ts";
import { sql } from "../_shared/db.ts";
import { logError } from "../_shared/log.ts";
import { handleUpdate } from "../telegram/handler.ts";
import { APP_CHAT_BASE, feed, inAppRequest, processAuthDeletions, saveUpload } from "../_shared/app-channel.ts";
import { shortName } from "../_shared/fridge-view.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
// Local simulator only: lets tests act as a made-up account. LLM_SIM_DIR is
// never set on Supabase, so this can't be switched on there.
// Also refused unless Supabase's address is a local one (independent review, 11 November).
const DEV_AUTH = !!Deno.env.get("LLM_SIM_DIR") && Deno.env.get("APP_DEV_AUTH") === "1" &&
  /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(Deno.env.get("SUPABASE_URL") ?? "");
if (DEV_AUTH) console.warn("app: LOCAL TEST SIGN-IN IS ON (x-dev-user). Never on Supabase.");
const UPLOADS_PER_DAY = 10;
// Browsers' push services only: the server never posts to any other address.
const PUSH_HOSTS = /^https:\/\/(fcm\.googleapis\.com|[a-z0-9.-]+\.push\.apple\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.notify\.windows\.com)\//;
const MAX_UPLOAD = 10 * 1024 * 1024;
const ORIGIN = Deno.env.get("APP_ORIGIN") ?? "*";

const cors = {
  "access-control-allow-origin": ORIGIN,
  "access-control-allow-headers": `authorization, content-type, apikey, x-client-info${DEV_AUTH ? ", x-dev-user" : ""}`,
  "access-control-allow-methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "content-type": "application/json" } });

async function signedInUser(req: Request): Promise<string | null> {
  if (DEV_AUTH) return req.headers.get("x-dev-user");
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token || !SUPABASE_URL) return null;
  const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: ANON_KEY, authorization: `Bearer ${token}` } })
    .catch(() => null);
  if (!res?.ok) return null;
  const u = await res.json().catch(() => null);
  return typeof u?.id === "string" ? u.id : null;
}

const updateId = () => 3_000_000_000_000 + Math.floor(Math.random() * 1_000_000_000_000);

// The person's internal chat number; a new account starts sign-up like /start did.
async function chatFor(authId: string): Promise<{ chat: number; pid: string | null }> {
  const [p] = await sql`select id, telegram_chat_id from participants where auth_user_id = ${authId}`;
  if (p) return { chat: Number(p.telegram_chat_id), pid: p.id };
  // Two first requests at once must not start two sign-ups: one at a time per
  // account within this copy of the function; across copies, the unique
  // auth_user_id lets only one win, and the other request uses the winner's row.
  const prev = starting.get(authId) ?? Promise.resolve();
  const next = prev.catch(() => {}).then(async () => {
    const [again] = await sql`select id, telegram_chat_id from participants where auth_user_id = ${authId}`;
    if (again) return { chat: Number(again.telegram_chat_id), pid: again.id as string | null };
    try {
      return await firstSignUp(authId);
    } catch (e: any) {
      if (e?.code !== "23505") throw e;
      const [won] = await sql`select id, telegram_chat_id from participants where auth_user_id = ${authId}`;
      return { chat: Number(won.telegram_chat_id), pid: won.id as string | null };
    }
  });
  starting.set(authId, next);
  try {
    return await next;
  } finally {
    if (starting.get(authId) === next) starting.delete(authId);
  }
}
const starting = new Map<string, Promise<{ chat: number; pid: string | null }>>();

async function firstSignUp(authId: string): Promise<{ chat: number; pid: string | null }> {
  const [{ n }] = await sql`select nextval('app_chat_seq')::bigint as n`;
  const chat = APP_CHAT_BASE + Number(n);
  await handleUpdate({ update_id: updateId(), message: { message_id: 0, date: 0, from: { id: chat }, chat: { id: chat, type: "private" }, text: "/start" } });
  const [made] = await sql`update participants set auth_user_id = ${authId} where telegram_user_id = ${chat} returning id`;
  return { chat, pid: made?.id ?? null };
}

async function kitchen(pid: string) {
  const rows = await sql`
    select id, name, food_group, storage, status, est_use_by::text as use_by, pack_count, frozen_at::date::text as frozen
    from items where participant_id = ${pid} and status <> 'gone'
    order by storage, est_use_by nulls last, name`;
  return rows.map((r) => ({
    id: r.id, name: shortName(r.name), group: r.food_group, storage: r.storage, status: r.status,
    use_by: r.use_by, packs: r.pack_count, frozen: r.frozen,
  }));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "not found" }, 404);
  const authId = await signedInUser(req);
  if (!authId) return json({ error: "sign in" }, 401);
  // Biggest allowed request: a 10 MB file as base64, plus a little.
  if (Number(req.headers.get("content-length") ?? 0) > 14 * 1024 * 1024) return json({ error: "file too big" }, 413);
  const body = await req.json().catch(() => ({}));

  try {
    // Sign-in accounts of people who left are deleted as soon as possible.
    processAuthDeletions().catch(() => {});
    // Someone who left: their account is being deleted; never start a new sign-up for it.
    const [gone] = await sql`select 1 from auth_deletions where auth_user_id = ${authId}`;
    if (gone) return json({ status: "left" }, 410);
    const { chat, pid } = await chatFor(authId);
    if (!pid) return json({ error: "not available" }, 503);
    const from = { id: chat };
    const chatRef = { id: chat, type: "private" };

    const run = (update: Record<string, unknown>) =>
      inAppRequest(() => handleUpdate({ update_id: updateId(), ...update }));

    switch (body.action) {
      case "me": {
        const [p] = await sql`select status, code from participants where id = ${pid}`;
        return json({
          status: p?.status ?? "left",
          feed: await feed(pid, null, Math.max(0, Number(body.after ?? 0))),
          push_key: Deno.env.get("VAPID_PUBLIC_KEY") ?? null,
        });
      }
      case "feed":
        return json({ feed: await feed(pid, null, Math.max(0, Number(body.after ?? 0))) });

      case "say": {
        const text = String(body.text ?? "").trim().slice(0, 2000);
        if (!text) return json({ feed: [] });
        const { newIds } = await run({ message: { message_id: 0, date: 0, from, chat: chatRef, text } });
        return json({ feed: await feed(pid, newIds) });
      }

      case "tap": {
        // Only a button that is really on this person's message can be tapped.
        const id = Number(body.id), data = String(body.data ?? "");
        const [mine] = await feed(pid, [id]);
        if (!mine || !mine.buttons.flat().some((b) => b.data === data)) return json({ error: "button not found" }, 400);
        const { newIds } = await run({
          callback_query: { id: `app:${updateId()}`, from, data, message: { message_id: id, chat: chatRef, text: mine.text } },
        });
        return json({ feed: await feed(pid, [...new Set([id, ...newIds])]) });
      }

      case "upload": {
        // Only approved participants, and a daily limit (independent review, 11 November).
        const [me] = await sql`select status from participants where id = ${pid}`;
        if (me?.status !== "approved") return json({ error: "Receipts can be added once Martin has approved your sign-up." }, 403);
        const [{ n }] = await sql`select count(*)::int as n from app_uploads where participant_id = ${pid} and created_at > now() - interval '1 day'`;
        if (n >= UPLOADS_PER_DAY) return json({ error: "That's the most receipts for today. Try again tomorrow." }, 429);
        const type = String(body.media_type ?? "");
        if (!/^(image\/(jpeg|png|webp|heic)|application\/pdf)$/.test(type)) return json({ error: "photo or PDF only" }, 400);
        const bytes = Uint8Array.from(atob(String(body.base64 ?? "")), (c) => c.charCodeAt(0));
        if (!bytes.length || bytes.length > MAX_UPLOAD) return json({ error: "file too big" }, 400);
        const fileId = await saveUpload(pid, type, bytes);
        const message = type === "application/pdf"
          ? { document: { file_id: fileId, mime_type: type, file_name: "receipt.pdf" } }
          : { photo: [{ file_id: fileId, width: 0, height: 0 }] };
        const { newIds } = await run({ message: { message_id: 0, date: 0, from, chat: chatRef, ...message } });
        return json({ feed: await feed(pid, newIds) });
      }

      case "kitchen":
        return json({ items: await kitchen(pid) });

      case "push": {
        const s = body.subscription;
        if (typeof s?.endpoint !== "string" || !PUSH_HOSTS.test(s.endpoint) || typeof s?.keys?.p256dh !== "string") {
          return json({ error: "bad subscription" }, 400);
        }
        await sql`
          insert into push_subscriptions (participant_id, endpoint, keys) values (${pid}, ${s.endpoint}, ${sql.json({ p256dh: s.keys.p256dh, auth: String(s.keys.auth ?? "") })})
          on conflict (endpoint) do update set keys = excluded.keys
          where push_subscriptions.participant_id = excluded.participant_id`;
        return json({ ok: true });
      }
    }
    return json({ error: "unknown action" }, 400);
  } catch (e) {
    logError("app", e);
    return json({ error: "something went wrong" }, 500);
  }
});
