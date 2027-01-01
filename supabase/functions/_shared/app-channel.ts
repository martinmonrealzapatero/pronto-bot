// The Tavola app as a "chat" for Pronto (docs/app-spec.md).
// Each app user has an internal chat number (APP_CHAT_BASE and up) in the
// same telegram_user_id / telegram_chat_id columns, so every part of Pronto
// works for them unchanged. telegram() in telegram.ts sends calls for those
// numbers here instead of to Telegram:
// - a message becomes an encrypted item in app_messages (their feed);
// - an edit changes that item; other calls (pins, menus, typing) do nothing;
// - outside an app request (the evening ideas, reminders), a web push says
//   what's waiting (push-text.ts), within the limits in notify().
import { AsyncLocalStorage } from "node:async_hooks";
import { sql } from "./db.ts";
import { decrypt, encrypt } from "./crypto.ts";
import { APP_T, T } from "./texts.ts";
import { inQuietHours } from "./time.ts";
import { MAX_PUSHES_PER_DAY, type Push, pushPayload, REACTIVE_SCREEN } from "./push-text.ts";

export const APP_CHAT_BASE = 7_000_000_000_000;
export const isAppChat = (id: unknown) => Number(id) >= APP_CHAT_BASE;

// Set while the app function handles a request: the person is looking at the
// app, so no push is needed; new feed items are returned with the response.
const request = new AsyncLocalStorage<{ newIds: number[] }>();
export const inAppRequest = <T>(fn: () => Promise<T>) => {
  const ctx = { newIds: [] as number[] };
  return request.run(ctx, async () => ({ result: await fn(), newIds: ctx.newIds }));
};

// Set around a scheduled message that should wait in the feed without a
// notification (the lunch question, the Sunday summary), so a phone gets at
// most the morning "use today" and the evening ideas (engagement review).
const silent = new AsyncLocalStorage<true>();
export const withoutPush = <T>(fn: () => Promise<T>) => silent.run(true, fn);

// Set around a message to say what its notification is about (push-text.ts).
// A message with no kind gets a notification only outside an app request, worded
// from its first sentence. receipt and answer also notify during a request,
// unless the person is on that very screen (Martin, 17 Dec).
const pushKind = new AsyncLocalStorage<Push>();
export const withPush = <T>(p: Push, fn: () => Promise<T>) => pushKind.run(p, fn);
// Asked from the Kitchen, which shows the answer itself: not the chat.
export const inKitchen = () => pushKind.getStore()?.seenOn === "fridge";

// Pronto's messages were written for Telegram. Where one points to something
// the app doesn't have (the paperclip, the bottom buttons, /start), the app
// wording from texts.ts is used instead. Longest first, so a message inside
// another is never half replaced.
const SWAPS: [string, string][] = (Object.entries(APP_T) as [keyof typeof T, string][])
  .filter(([k]) => typeof T[k] === "string")
  .map(([k, v]) => [T[k] as string, v] as [string, string])
  .sort((a, b) => b[0].length - a[0].length);
export function forApp(text: string): string {
  let out = text;
  for (const [from, to] of SWAPS) if (out.includes(from)) out = out.split(from).join(to);
  return out;
}

async function participantFor(chatId: number): Promise<string | null> {
  const [p] = await sql`select id from participants where telegram_chat_id = ${chatId}`;
  return p?.id ?? null;
}

export type FeedItem = { id: number; text: string; buttons: { text: string; data?: string; url?: string }[][]; html: boolean; at: string; quiet?: boolean; waits?: string };

// The Telegram-shaped calls Pronto makes, answered for an app user.
export async function appTelegram(method: string, body: Record<string, any>) {
  const chatId = Number(body.chat_id);
  const pid = await participantFor(chatId);
  if (!pid) return {};
  if (method === "sendMessage") {
    const payload = await encrypt(JSON.stringify({
      text: forApp(body.text ?? ""),
      buttons: appButtons(body.reply_markup?.inline_keyboard),
      html: body.parse_mode === "HTML",
      ...(!request.getStore() && pushKind.getStore()?.waits ? { waits: pushKind.getStore()!.waits } : {}),
    }));
    const [row] = await sql`insert into app_messages (participant_id, payload) values (${pid}, ${payload}) returning id`;
    const ctx = request.getStore();
    const p = pushKind.getStore();
    if (ctx) ctx.newIds.push(Number(row.id));
    if (silent.getStore()) { /* waits in the feed */ }
    else if (!ctx) await notify(pid, forApp(body.text ?? ""), p ?? { kind: "other" });
    else if (p && REACTIVE_SCREEN[p.kind] && !(ctx as any).pushed) {
      (ctx as any).pushed = true; // one notification per request
      await notify(pid, forApp(body.text ?? ""), p);
    }
    return { message_id: Number(row.id), chat: { id: chatId } };
  }
  if (method === "editMessageText" || method === "editMessageReplyMarkup") {
    const id = Number(body.message_id);
    const [row] = await sql`select payload from app_messages where id = ${id} and participant_id = ${pid}`;
    if (!row) return {};
    const old = JSON.parse((await decrypt(row.payload)) ?? "{}");
    const next = {
      text: method === "editMessageText" ? forApp(body.text ?? old.text) : old.text,
      buttons: body.reply_markup?.inline_keyboard ? appButtons(body.reply_markup.inline_keyboard) : (method === "editMessageReplyMarkup" ? [] : old.buttons),
      html: method === "editMessageText" ? body.parse_mode === "HTML" : old.html,
    };
    await sql`update app_messages set payload = ${await encrypt(JSON.stringify(next))}, updated_at = now() where id = ${id}`;
    const ctx = request.getStore();
    if (ctx && !ctx.newIds.includes(id)) ctx.newIds.push(id);
    return { message_id: id };
  }
  // pinChatMessage, setChatMenuButton, answerCallbackQuery, sendChatAction…:
  // nothing to do in the app.
  return true;
}

const appButtons = (rows: any[][] | undefined) =>
  (rows ?? []).map((row) => row.map((b) => (typeof b?.text === "string" ? { ...b, text: forApp(b.text) } : b)));

// Messages changed while the person is on the app: sent back with the reply, so the phone has them as they are now.
export function sendBack(ids: number[]) {
  const ctx = request.getStore();
  if (ctx) ctx.newIds.push(...ids.filter((id) => !ctx.newIds.includes(id)));
}

// Messages that belong to the Fridge only: never listed in the chat.
export async function quiet(pid: string, ids: number[]) {
  if (ids.length) await sql`update app_messages set quiet = true where participant_id = ${pid} and id = any(${ids})`;
}

export async function feed(pid: string, ids: number[] | null, afterId = 0): Promise<FeedItem[]> {
  const rows = ids
    ? await sql`select id, payload, updated_at, quiet from app_messages where participant_id = ${pid} and id = any(${ids}) order by id`
    : await sql`select id, payload, updated_at from app_messages where participant_id = ${pid} and id > ${afterId} and not quiet order by id`;
  const out: FeedItem[] = [];
  for (const r of rows) {
    const m = JSON.parse((await decrypt(r.payload)) ?? "{}");
    out.push({
      id: Number(r.id), text: m.text ?? "", html: !!m.html, at: new Date(r.updated_at).toISOString(),
      buttons: (m.buttons ?? []).map((row: any[]) => row.map((b) => ({ text: b.text, data: b.callback_data, url: b.url }))),
      ...(r.quiet ? { quiet: true } : {}),
      ...(m.waits ? { waits: m.waits } : {}), // an edit (the question answered) drops it
    });
  }
  return out;
}

// A receipt photo or PDF from the app, kept encrypted for at most 48 hours.
export async function saveUpload(pid: string, mediaType: string, bytes: Uint8Array): Promise<string> {
  const box = await encrypt(btoaBytes(bytes));
  const [u] = await sql`insert into app_uploads (participant_id, media_type, data) values (${pid}, ${mediaType}, ${box}) returning id`;
  return `app:${u.id}`;
}
export async function loadUpload(fileId: string): Promise<Uint8Array | null> {
  const [u] = await sql`select data from app_uploads where id = ${fileId.slice(4)} and expires_at > now()`;
  const b64 = u ? await decrypt(u.data) : null;
  return b64 ? Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)) : null;
}
function btoaBytes(bytes: Uint8Array) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

// The web push. Never in quiet hours (21:30-10:00 in their time zone), at most
// MAX_PUSHES_PER_DAY a day and one of each kind, and a reply or a read receipt
// not while they're on that screen. Logged as push_sent with its kind only.
async function notify(pid: string, text: string, p: Push) {
  const subs = await sql`select id, endpoint, keys from push_subscriptions where participant_id = ${pid}`;
  if (!subs.length) return;
  const [me] = await sql`select coalesce(time_zone, 'Europe/Rome') as tz, push_details, last_screen,
    last_screen_at > now() - interval '2 minutes' as screen_fresh from participants where id = ${pid}`;
  if (!me || inQuietHours(me.tz)) return;
  const screen = REACTIVE_SCREEN[p.kind];
  if (screen && (screen.includes(me.last_screen) || p.seenOn === me.last_screen) && me.screen_fresh) return;
  const today: any[] = await sql`select props->>'kind' as kind from events where participant_id = ${pid} and event = 'push_sent'
    and (at at time zone ${me.tz})::date = (now() at time zone ${me.tz})::date`;
  if (today.length >= MAX_PUSHES_PER_DAY) return;
  // Lunch and dinner ideas are both "ideas": each is sent once a day by the job itself.
  if (!screen && p.kind !== "ideas" && today.some((t) => t.kind === p.kind)) return;
  if (Deno.env.get("LLM_SIM_DIR")) {
    await sql`insert into events (participant_id, event, props) values (${pid}, 'push_simulated', '{}')`;
    return;
  }
  const pub = Deno.env.get("VAPID_PUBLIC_KEY"), priv = Deno.env.get("VAPID_PRIVATE_KEY"), subject = Deno.env.get("VAPID_SUBJECT");
  if (!pub || !priv || !subject) return;
  const webpush = (await import("npm:web-push@3.6.7")).default;
  webpush.setVapidDetails(subject, pub, priv);
  const body = JSON.stringify(pushPayload(p, text, me.push_details !== false));
  await sql`insert into events (participant_id, event, props) values (${pid}, 'push_sent', ${sql.json({ kind: p.kind })})`;
  for (const s of subs) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, body, { TTL: 6 * 3600 });
    } catch (e: any) {
      // The browser unsubscribed or the address expired: forget it.
      if (e?.statusCode === 404 || e?.statusCode === 410) await sql`delete from push_subscriptions where id = ${s.id}`;
      // Any other failure is logged (status code only, never the text), so we can
      // tell whether a phone missed a notification (report of 2 Dec).
      else await sql`insert into events (participant_id, event, props) values (${pid}, 'push_failed', ${sql.json({ status: e?.statusCode ?? null })})`.catch(() => {});
    }
  }
}

// Sign-in accounts of deleted participants (queued by a database trigger).
export async function processAuthDeletions() {
  const url = Deno.env.get("SUPABASE_URL"), key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key || Deno.env.get("LLM_SIM_DIR")) return 0;
  const queued = await sql`select auth_user_id from auth_deletions limit 50`;
  let done = 0;
  for (const q of queued) {
    const res = await fetch(`${url}/auth/v1/admin/users/${q.auth_user_id}`, {
      method: "DELETE", headers: { apikey: key, authorization: `Bearer ${key}` },
    }).catch(() => null);
    if (res && (res.ok || res.status === 404)) {
      // Supabase's sign-in log can keep the email in its entries; remove them too
      // (independent review, 11 November; verify on the project after deploying).
      await sql`delete from auth.audit_log_entries where payload->>'actor_id' = ${q.auth_user_id}::text`
        .catch((e) => console.error("app: could not clear the sign-in log for a deleted account", e?.message));
      await sql`delete from auth_deletions where auth_user_id = ${q.auth_user_id}`;
      done++;
    }
  }
  return done;
}

// Clean-up for the jobs run: feed items after 7 days, uploads after 48 hours.
export async function appCleanup() {
  await sql`delete from app_messages where created_at < now() - interval '7 days'`;
  await sql`delete from app_uploads where expires_at < now()`;
}
