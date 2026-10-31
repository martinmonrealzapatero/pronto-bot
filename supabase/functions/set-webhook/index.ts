// One-off helper: tells Telegram where to send updates, using the secrets
// held in Supabase, so the bot token never goes into a browser address bar.
// Open this function's URL once. It can only point the bot at our own
// telegram function, so calling it again is harmless.
import { telegram } from "../_shared/telegram.ts";
import { logError } from "../_shared/log.ts";

Deno.serve(async () => {
  const base = Deno.env.get("SUPABASE_URL") ?? "";
  const secret = Deno.env.get("TELEGRAM_WEBHOOK_SECRET") ?? "";
  if (!base || !secret || !Deno.env.get("TELEGRAM_BOT_TOKEN")) {
    return new Response("Missing a secret: check TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET.", { status: 500 });
  }
  try {
    await telegram("setWebhook", {
      url: `${base}/functions/v1/telegram`,
      secret_token: secret,
      allowed_updates: ["message", "callback_query"],
    });
    // The shortcuts shown in Telegram's "Menu" button next to the message box.
    await telegram("setMyCommands", {
      commands: [
        { command: "ideas", description: "Meal ideas from your fridge" },
        { command: "fridge", description: "What's in your fridge" },
        { command: "help", description: "What you can ask Pronto" },
      ],
    });
    return new Response("Webhook and menu set. Now send a message to the test bot.");
  } catch (e) {
    logError("set-webhook", e);
    return new Response("Telegram refused the webhook. Check the bot token in Supabase secrets.", { status: 502 });
  }
});
