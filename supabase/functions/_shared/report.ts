// Report a problem (Martin, 3 November). A participant tells Martin when
// Pronto did something they didn't ask for, or didn't answer properly.
// Martin gets: the message they chose to quote (Telegram's Reply), Pronto's
// last replies, how Pronto read their message, and what they say went wrong.
// Pronto keeps only its own last replies (24 hours, encrypted), never what the
// person writes; the report goes to Martin's Telegram and is not stored.
import { sql } from "./db.ts";
import { decrypt, encrypt } from "./crypto.ts";
import { editKeyboard, sendMessage, sendPhotoBytes } from "./telegram.ts";
import { logEvent } from "./events.ts";
import { T } from "./texts.ts";
import { clearState, setState } from "./receipt-flow.ts";

const OWNER_ID = Deno.env.get("OWNER_TELEGRAM_ID") ?? "";
const KEEP = 3; // replies kept: one answer can be two or three messages

// After every message Pronto sends to a participant (telegram.ts).
export async function rememberReply(chatId: number, text: string) {
  if (!text || String(chatId) === OWNER_ID) return;
  // The report's own messages are not "the reply that went wrong".
  if ([T.reportAsk, T.reportOffer, T.reportSent, T.reportCancelled].includes(text)) return;
  const [p] = await sql`select id from participants where telegram_chat_id = ${chatId}`;
  if (!p) return;
  // Replies from the same moment are kept together; an older set is replaced.
  const earlier = await lastReplies(p.id, "10 minutes");
  const box = await encrypt(JSON.stringify([...earlier, text.slice(0, 800)].slice(-KEEP)));
  await sql`
    insert into pronto_replies (participant_id, texts, sent_at) values (${p.id}, ${box}, now())
    on conflict (participant_id) do update set texts = excluded.texts, sent_at = now()`;
}

export async function lastReplies(pid: string, within = "24 hours"): Promise<string[]> {
  const [r] = await sql`
    select texts from pronto_replies where participant_id = ${pid} and sent_at > now() - ${within}::interval`;
  const plain = r ? await decrypt(r.texts).catch(() => null) : null;
  return plain ? JSON.parse(plain) : [];
}

// "⚠️ Report a problem" (bottom button), or [Report it].
export async function startReport(pid: string, chatId: number) {
  await setState(pid, "report");
  await logEvent(pid, "report_started");
  return sendMessage(chatId, T.reportAsk);
}

// "That's wrong", "not what I asked": offer to tell Martin.
// The [⚠️ Report it] button, used by other files too.
export const reportButton = () => ({ text: T.reportIt, callback_data: "rp:start" });

export function offerReport(chatId: number) {
  return sendMessage(chatId, T.reportOffer, [[{ text: T.reportIt, callback_data: "rp:start" }]]);
}

export async function reportTap(pid: string, chatId: number, messageId: number) {
  await editKeyboard(chatId, messageId, []);
  return startReport(pid, chatId);
}

// How Pronto read their last message, in plain words for Martin.
const READ_AS: Record<string, string> = {
  fridge_update: "a fridge change (finished, low, opened, a count or added)", meal_eaten: "a meal they had",
  freezer_update: "a freezer change", freezer_question: "a food-safety question", show_fridge: "a request for the fridge list",
  use_by_question: "a question about dates", amount_question: "a question about how much is left", meal_request: "a request for ideas",
  more_ideas: "a request for other ideas", recipe_request: "a recipe request", cooking_question: "a question while cooking",
  settings_change: "a settings change", receipt_correction: "a receipt correction", health_concern: "a health message",
  leave_or_stop: "a request to stop or leave", not_available: "something Pronto can't do", filter_override: "an allergy override",
  privacy_question: "a privacy question", help: "a request for help", chat: "small talk or an update", unclear: "not understood",
};

// Their description: the report goes to Martin.
export async function finishReport(p: { id: string; code: string }, chatId: number, msg: any) {
  await clearState(p.id);
  const text = String(msg.text ?? "").trim();
  if (/^(cancel|annulla|never ?mind|no)\.?$/i.test(text)) return sendMessage(chatId, T.reportCancelled);
  const quoted = msg.reply_to_message;
  const quote = quoted?.text ? String(quoted.text).slice(0, 800) : "";
  const replies = await lastReplies(p.id);
  const [read] = await sql`
    select props->>'category' as category from events
    where participant_id = ${p.id} and event = 'free_text_request'
      and coalesce(props->>'category', '') not in ('complaint')
      and at > now() - interval '24 hours'
    order by at desc limit 1`;
  const lines = [`⚠️ Problem report from ${p.code}`];
  if (quote) lines.push(`${quoted.from?.is_bot ? "They quoted Pronto" : "They wrote"}: "${quote}"`);
  if (replies.length) lines.push(`Pronto's last reply: "${replies.join("\n\n")}"`);
  lines.push(`What went wrong: "${text.slice(0, 1000)}"`);
  if (read?.category) lines.push(`Pronto read their last message as: ${READ_AS[read.category] ?? read.category}`);
  // Plain text, so nothing in a quote is read as formatting.
  if (OWNER_ID) await sendMessage(Number(OWNER_ID), lines.join("\n\n"));
  await logEvent(p.id, "problem_reported", { quoted: !!quote });
  return sendMessage(chatId, T.reportSent);
}

// The Report tab in the app (Martin, 18 November): what happened, what they
// expected, which screen, and an optional screenshot. Sent to Martin on
// Telegram, and kept (without the screenshot) for the 3am fix run, 30 days.
export async function appReport(p: { id: string; code: string }, r: { what: string; expected: string; screen: string; image?: Uint8Array; type?: string }) {
  const replies = await lastReplies(p.id);
  const lines = [`⚠️ Problem report from ${p.code} (app)`];
  lines.push(`What happened: "${r.what.slice(0, 1000)}"`);
  if (r.expected) lines.push(`What they expected: "${r.expected.slice(0, 600)}"`);
  if (r.screen) lines.push(`Screen: ${r.screen.slice(0, 40)}`);
  const last = replies.length ? replies.slice(-1)[0].replace(/<[^>]+>/g, "").slice(0, 800) : null;
  if (last) lines.push(`Pronto's last reply: "${last}"`);
  await sql`
    insert into feedback (participant_id, kind, what, expected, screen, pronto_reply, has_screenshot)
    values (${p.id}, 'bug', ${r.what.slice(0, 1000)}, ${r.expected.slice(0, 600) || null}, ${r.screen.slice(0, 40) || null}, ${last}, ${!!r.image?.length})`;
  await logEvent(p.id, "problem_reported", { where: "app", screenshot: !!r.image?.length });
  if (!OWNER_ID) return;
  // The report is saved; if Telegram fails, Martin still sees it in the
  // morning summary, so the person isn't told it failed (and doesn't resend).
  await sendMessage(Number(OWNER_ID), lines.join("\n\n")).catch((e) => console.error("report: Telegram copy failed", e?.message));
  if (r.image?.length) {
    await sendPhotoBytes(Number(OWNER_ID), r.image, r.type ?? "image/jpeg", `Screenshot from ${p.code}`)
      .catch(() => sendMessage(Number(OWNER_ID), "(The screenshot couldn't be sent.)").catch(() => {}));
  }
}

// "Ideas to make Pronto better" (My profile). Kept 30 days like reports, and
// sent to Martin. Ideas are never built automatically: Martin picks.
export async function appIdea(p: { id: string; code: string }, idea: string) {
  await sql`insert into feedback (participant_id, kind, what) values (${p.id}, 'idea', ${idea.slice(0, 1000)})`;
  await logEvent(p.id, "idea_sent", { where: "app" });
  if (OWNER_ID) await sendMessage(Number(OWNER_ID), `💡 Idea from ${p.code}: "${idea.slice(0, 1000)}"`).catch((e) => console.error("idea: Telegram copy failed", e?.message));
}

// Morning follow-up (Martin, 18 November): once the 3am run has fixed a bug,
// or Martin has built an idea, the person hears about it between 8 and 11 in
// their own time zone, once. "Couldn't reproduce" also gets one honest line.
export function feedbackLine(f: { kind: string; status: string; what: string; fix_note: string | null }): string | null {
  const about = f.what.length > 70 ? f.what.slice(0, 67).trimEnd() + "…" : f.what;
  if (f.status === "fixed") return T.feedbackFixed(about, f.fix_note);
  if (f.status === "built") return T.ideaBuilt(about, f.fix_note);
  if (f.status === "not_reproduced") return T.feedbackNotReproduced(about);
  return null;
}

// Martin's morning summary of what the 3am run did (plain text).
const STATUS_WORDS: Record<string, string> = {
  fixed: "✅ Fixed and live", not_reproduced: "🔍 Couldn't reproduce", needs_martin: "✋ Needs you",
  not_a_bug: "ℹ️ Not a bug", duplicate: "🔁 Same as another report", planned: "🗂️ Idea noted", built: "💡 Idea built", declined: "Idea declined",
};
export function fixRunSummary(rows: { status: string; what: string; fix_note: string | null; code: string }[]): string {
  const lines = ["🛠️ Last night's fix run"];
  for (const r of rows) {
    lines.push(`${STATUS_WORDS[r.status] ?? r.status} (${r.code}): "${r.what.slice(0, 120)}"${r.fix_note ? "\n→ " + r.fix_note : ""}`);
  }
  lines.push("Details are in docs/fixrun-log.md. To undo a fix, tell Claude \"undo last night's fix\".");
  return lines.join("\n\n");
}
