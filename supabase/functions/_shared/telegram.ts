// Calls to the Telegram Bot API.
// The bot token is part of every Telegram URL, so errors here are rewritten
// to plain messages that never include the URL or the token.

import { appTelegram, isAppChat, loadUpload } from "./app-channel.ts";

const TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "";

export type Button = { text: string; callback_data?: string; url?: string };
export type Keyboard = Button[][];

export async function telegram(method: string, body: Record<string, unknown>) {
  // App users (docs/app-spec.md): their "chat" is the Tavola app, not Telegram.
  if (isAppChat(body.chat_id)) return appTelegram(method, body);
  if (String(body.callback_query_id ?? "").startsWith("app:")) return true;
  let res: Response;
  try {
    res = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error(`Telegram ${method}: network error`);
  }
  const data = await res.json().catch(() => ({}));
  if (!data.ok) throw new Error(`Telegram ${method}: failed with status ${res.status}`);
  return data.result;
}

// Sends a photo (a problem report's screenshot), from memory: never stored by us.
export async function sendPhotoBytes(chatId: number, bytes: Uint8Array, type: string, caption?: string) {
  const form = new FormData();
  form.append("chat_id", String(chatId));
  form.append("photo", new Blob([bytes as BlobPart], { type }), type === "image/png" ? "screenshot.png" : "screenshot.jpg");
  if (caption) form.append("caption", caption.slice(0, 1000));
  const res = await fetch(`https://api.telegram.org/bot${TOKEN}/sendPhoto`, { method: "POST", body: form }).catch(() => null);
  const data = res ? await res.json().catch(() => ({})) : {};
  if (!data.ok) throw new Error(`Telegram sendPhoto: failed with status ${res?.status ?? "network"}`);
  return data.result;
}

// A screen recording from the Report tab (Martin, 29 Nov). Sent as a video
// (Telegram's bot upload limit is 50 MB; the app caps a recording at 20 MB).
export async function sendVideoBytes(chatId: number, bytes: Uint8Array, type: string, caption?: string) {
  const form = new FormData();
  form.append("chat_id", String(chatId));
  const ext = type === "video/quicktime" ? "mov" : type === "video/webm" ? "webm" : "mp4";
  form.append("video", new Blob([bytes as BlobPart], { type }), `recording.${ext}`);
  form.append("supports_streaming", "true");
  if (caption) form.append("caption", caption.slice(0, 1000));
  const res = await fetch(`https://api.telegram.org/bot${TOKEN}/sendVideo`, { method: "POST", body: form }).catch(() => null);
  const data = res ? await res.json().catch(() => ({})) : {};
  if (!data.ok) throw new Error(`Telegram sendVideo: failed with status ${res?.status ?? "network"}`);
  return data.result;
}

// Sends a text file (for example a data export), built in memory.
export async function sendDocument(chatId: number, filename: string, content: string, caption?: string) {
  const form = new FormData();
  form.append("chat_id", String(chatId));
  form.append("document", new Blob([content], { type: "application/json" }), filename);
  if (caption) form.append("caption", caption);
  let res: Response;
  try {
    res = await fetch(`https://api.telegram.org/bot${TOKEN}/sendDocument`, { method: "POST", body: form });
  } catch {
    throw new Error("Telegram sendDocument: network error");
  }
  const data = await res.json().catch(() => ({}));
  if (!data.ok) throw new Error(`Telegram sendDocument: failed with status ${res.status}`);
  return data.result;
}

export async function sendMessage(chatId: number, text: string, keyboard?: Keyboard, html = false) {
  const sent = await telegram("sendMessage", {
    chat_id: chatId,
    text,
    ...(html ? { parse_mode: "HTML" } : {}),
    ...(keyboard ? { reply_markup: { inline_keyboard: keyboard } } : {}),
  });
  // Pronto's own reply, kept 24 hours for a problem report (report.ts).
  await import("./report.ts").then((r) => r.rememberReply(chatId, text)).catch(() => {});
  return sent;
}

// A note to Martin that follows something the person did (they left, cancelled
// a sign-up, suggested a feature). If Telegram fails, the person's own action
// has already happened, so they must not see an error: the failure is logged.
export async function tellOwner(text: string, keyboard?: Keyboard) {
  const owner = Deno.env.get("OWNER_TELEGRAM_ID") ?? "";
  if (!owner) return;
  await sendMessage(Number(owner), text, keyboard).catch((e) =>
    import("./log.ts").then((l) => l.logError("owner note", e))
  );
}

// The buttons that stay at the bottom of the chat, where the phone keyboard
// normally is. Their text goes through the shortcuts ("🍽️ Ideas" -> ideas).
export const MENU_BUTTONS = ["🍽️ Ideas", "🧊 Fridge", "❓ Help", "⚠️ Report a problem"];

// Sends a message that also sets the bottom buttons. Returns the message.
export function sendWithMenu(chatId: number, text: string, html = false) {
  return telegram("sendMessage", {
    chat_id: chatId,
    text,
    ...(html ? { parse_mode: "HTML" } : {}),
    reply_markup: {
      keyboard: [MENU_BUTTONS.map((t) => ({ text: t }))],
      resize_keyboard: true,
      is_persistent: true,
    },
  });
}

// Pins a message at the top of the chat, without a notification.
export function pinMessage(chatId: number, messageId: number) {
  return telegram("pinChatMessage", { chat_id: chatId, message_id: messageId, disable_notification: true });
}

// For text inserted into an HTML message (names from receipts).
export function escapeHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// Downloads a file the person sent, into memory only; it is never stored.
// Returns null if Telegram no longer has it.
export async function downloadFile(fileId: string): Promise<Uint8Array | null> {
  if (fileId.startsWith("app:")) return loadUpload(fileId);
  let file: { file_path?: string };
  try {
    file = await telegram("getFile", { file_id: fileId });
  } catch {
    return null;
  }
  if (!file?.file_path) return null;
  let res: Response;
  try {
    res = await fetch(`https://api.telegram.org/file/bot${TOKEN}/${file.file_path}`);
  } catch {
    throw new Error("Telegram file download: network error");
  }
  if (!res.ok) return null;
  return new Uint8Array(await res.arrayBuffer());
}

export function editMessage(chatId: number, messageId: number, text: string, keyboard?: Keyboard, html = false) {
  return telegram("editMessageText", {
    chat_id: chatId,
    message_id: messageId,
    text,
    ...(html ? { parse_mode: "HTML" } : {}),
    reply_markup: { inline_keyboard: keyboard ?? [] },
  });
}

export function editKeyboard(chatId: number, messageId: number, keyboard: Keyboard) {
  return telegram("editMessageReplyMarkup", {
    chat_id: chatId,
    message_id: messageId,
    reply_markup: { inline_keyboard: keyboard },
  });
}

export function answerCallback(callbackId: string) {
  return telegram("answerCallbackQuery", { callback_query_id: callbackId });
}
