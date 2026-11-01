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
    // Martin's own menu adds his tools; nobody else sees them.
    const owner = Deno.env.get("OWNER_TELEGRAM_ID");
    if (owner) {
      await telegram("setMyCommands", {
        scope: { type: "chat", chat_id: Number(owner) },
        commands: [
          { command: "ideas", description: "Meal ideas from your fridge" },
          { command: "fridge", description: "What's in your fridge" },
          { command: "help", description: "What you can ask Pronto" },
          { command: "owner", description: "Your tools (Martin only)" },
          { command: "spend", description: "Claude spending today and this month" },
          { command: "limit", description: "Your monthly limit, e.g. /limit 5" },
          { command: "waitlist", description: "People on the waiting list" },
          { command: "pausebot", description: "Pause Pronto for everyone" },
          { command: "resumebot", description: "Switch Pronto back on" },
        ],
      });
    }
    // The text on the empty chat before someone presses Start, and on the
    // bot's profile.
    await telegram("setMyDescription", {
      description:
        "Hi, I'm Pronto 🥗 Send me photos or PDFs of your supermarket receipts and I'll keep a list of what's in your fridge, suggest meals from what you already have, and remind you to use food before it goes off, so less ends up in your bin. Part of Project Tavola, a small food pilot. Press Start to join.",
    });
    await telegram("setMyShortDescription", {
      short_description: "Receipts in, meal ideas out: meals from what's already in your fridge. Part of Project Tavola.",
    });
    return new Response("Webhook, menu and description set. Now send a message to the test bot.");
  } catch (e) {
    logError("set-webhook", e);
    return new Response("Telegram refused the webhook. Check the bot token in Supabase secrets.", { status: 502 });
  }
});
