// Calls to the Telegram Bot API.
// The bot token is part of every Telegram URL, so errors here are rewritten
// to plain messages that never include the URL or the token.

const TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "";

export type Button = { text: string; callback_data?: string; url?: string };
export type Keyboard = Button[][];

export async function telegram(method: string, body: Record<string, unknown>) {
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

export function sendMessage(chatId: number, text: string, keyboard?: Keyboard, html = false) {
  return telegram("sendMessage", {
    chat_id: chatId,
    text,
    ...(html ? { parse_mode: "HTML" } : {}),
    ...(keyboard ? { reply_markup: { inline_keyboard: keyboard } } : {}),
  });
}

// For text inserted into an HTML message (names from receipts).
export function escapeHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// Downloads a file the person sent, into memory only; it is never stored.
// Returns null if Telegram no longer has it.
export async function downloadFile(fileId: string): Promise<Uint8Array | null> {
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

export function editMessage(chatId: number, messageId: number, text: string, keyboard?: Keyboard) {
  return telegram("editMessageText", {
    chat_id: chatId,
    message_id: messageId,
    text,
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
