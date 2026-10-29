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

export function sendMessage(chatId: number, text: string, keyboard?: Keyboard) {
  return telegram("sendMessage", {
    chat_id: chatId,
    text,
    ...(keyboard ? { reply_markup: { inline_keyboard: keyboard } } : {}),
  });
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
