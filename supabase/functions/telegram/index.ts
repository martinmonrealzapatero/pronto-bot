// Telegram webhook. Answers Telegram at once and does the work in the
// background (handler.ts).
import "../_shared/edge-runtime.ts";
import { logError } from "../_shared/log.ts";
import { handleUpdate } from "./handler.ts";

const WEBHOOK_SECRET = Deno.env.get("TELEGRAM_WEBHOOK_SECRET") ?? "";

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

