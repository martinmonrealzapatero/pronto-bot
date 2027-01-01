// Open replies (docs/principles.md). Messages that fit none of Pronto's fixed
// actions (a general food question, something it can't do, a complaint, a
// question it didn't understand) used to get a canned line. Now the model
// answers from Pronto's principles, with the person's food list as context.
//
// What stays in code, whatever the model writes:
// - health messages, leaving, allergy changes and "just this once" never get
//   here (handled before, with fixed replies);
// - the person's allergies and diet are never sent to the model; any reply
//   that names a food they avoid is replaced by a safe line;
// - replies that suggest undercooked meat or eggs are replaced;
// - the model cannot change anything: it only writes words.
// The message is sent to Claude for this one call and is not stored.
import { sql } from "./db.ts";
import { askJson, models } from "./claude.ts";
import { PRINCIPLES } from "./principles.ts";
import { sendMessage } from "./telegram.ts";
import { logEvent } from "./events.ts";
import { type Blocklist, blocklist, isBlocked } from "./safety.ts";
import { lastReplies } from "./report.ts";
import { shortName } from "./fridge-view.ts";
import { EGG_SAFE, NOT_FULLY_COOKED, RAW_DISH, RAW_EGG, SERVED_RAW } from "./meals.ts";
import { reportButton } from "./report.ts";
import { cutText, T } from "./texts.ts";

export type OpenKind = "question" | "not_available" | "complaint" | "unclear" | "chat";

const WHAT_PRONTO_DOES = `What Pronto can do (only this): read supermarket receipts (photos or PDFs) into a list of the person's fridge, freezer and pantry; keep that list up to date when they say they finished, opened, froze or defrosted something; tell them what is expiring and how much is left; suggest meals from their food at lunch or dinner and on request, with recipes; answer food storage, freezing and cooking-safety questions; change servings, cooking time, whether ideas come for dinner only or for lunch and dinner (around 11:30 and 18:30 local time; these times can't be moved), time zone, breakfast, and allergies or diet; pause messages for a while or while away; pause, or leave and delete all their data. It cannot make shopping lists, set timers or reminders, message other people, count calories or give nutrition or health advice, or look anything up online. Problems can be reported to Martin with the ⚠️ Report a problem button.
Where things are in the Tavola app: Home finds dishes; Kitchen lists their food, with Add food at the bottom and + Receipt at the top; Profile has settings, streak and notifications; Report is in the menu. If they ask how to do one of these, name the place.`;

const SYSTEM = `${PRINCIPLES}

${WHAT_PRONTO_DOES}

You reply to one message that didn't match any of Pronto's actions. kind tells you why:
- question: a general food or cooking question. Answer it from general knowledge, in their situation.
- not_available: they asked for something Pronto can't do. Say so honestly in one sentence, then offer the closest thing Pronto can do, if there is one.
- complaint: they say Pronto got something wrong. Pronto's recent replies may be given below. If you can see what went wrong, say so plainly. If you can't tell, don't guess: say you can't see what went wrong from here, without mentioning what you were or weren't given. offer_report is true for every complaint.
- chat: they told you about their life or week (busy, tired, flatmates, wanting to eat better). Reply warmly in one or two short sentences to what they said, and if it fits, offer one concrete thing Pronto can do for it (for example quick ideas from what they have). No health or nutrition advice.
- unclear: you're not sure what they mean. If one reading is clearly most likely, answer that. Otherwise ask one short question.
If their message is a short follow-up ("yes please", "the first one", "with broccoli instead"), answer it using Pronto's recent replies; never say you can't see them when they are given.
You cannot change their list or settings, and you cannot remember anything from this reply for later: never promise future behaviour (for example "I'll keep salt out of your recipes"). If they asked for a change Pronto can make, say how to ask Pronto for it (for example "tell me 'finished the milk'"), never that it's done.
foods_suggested: every food your reply suggests they eat, cook or buy (empty if none).`;

export async function openReply(
  p: { id: string }, chatId: number, text: string, kind: OpenKind,
  extra?: { text: string; callback_data: string }[][],
) {
  const items = await sql`
    select name, storage from items where participant_id = ${p.id} and status <> 'gone' order by est_use_by nulls last limit 40`;
  const kitchen = items.map((r) => `${shortName(r.name)}${r.storage === "freezer" ? " (frozen)" : ""}`).join(", ");
  // Pronto's own last messages, so a short follow-up ("yes please", "the
  // first one") is understood (Martin, 17 Nov: "I can't see my last message").
  const recent = (await lastReplies(p.id, kind === "complaint" ? "24 hours" : "2 hours").catch(() => [] as string[]))
    .slice(-3).map((r: string) => cutText(r.replace(/<[^>]+>/g, ""), 900));
  const { main } = await models();
  const answer = await askJson<{ reply: string; foods_suggested: string[]; offer_report: boolean }>({
    purpose: "free_text", model: main, system: SYSTEM,
    user: [
      `kind: ${kind}`,
      `Their kitchen: ${kitchen || "(empty)"}`,
      recent.length ? `Pronto's recent replies:\n${recent.map((r) => `- ${r}`).join("\n")}` : "",
      `Their message: ${text}`,
    ].filter(Boolean).join("\n"),
    schema: {
      type: "object",
      properties: {
        reply: { type: "string" },
        foods_suggested: { type: "array", items: { type: "string" } },
        offer_report: { type: "boolean" },
      },
      required: ["reply", "foods_suggested", "offer_report"], additionalProperties: false,
    },
    effort: "low", maxTokens: 1000, participantId: p.id,
  }).catch(() => null);

  const reply = answer?.reply?.trim() ?? "";
  const verdict = await check(p.id, reply, answer?.foods_suggested ?? []);
  await logEvent(p.id, "open_reply", { kind, outcome: verdict });
  const report = kind === "complaint" || answer?.offer_report
    ? [[reportButton()]] : extra;
  if (verdict === "ok") return sendMessage(chatId, cutText(reply, 900), report);
  if (verdict === "avoid") return sendMessage(chatId, T.openAvoided, report);
  // No answer, or one that failed a safety check: the old, safe behaviour.
  if (kind === "complaint") return sendMessage(chatId, T.reportOffer, report);
  if (kind === "not_available") return sendMessage(chatId, T.notAvailable, extra);
  return sendMessage(chatId, T.notUnderstood);
}

// Code-side checks, the same as for meal ideas (safety.ts): every ticked
// allergy and diet, the "Other" ingredients and dislikes.
// "avoid": the reply or a food it suggests names something on that list.
type Verdict = "ok" | "avoid" | "unsafe" | "empty";
export const check = async (pid: string, reply: string, suggested: string[]): Promise<Verdict> => verdictOf(reply, suggested, await blocklist(pid));

export function verdictOf(reply: string, suggested: string[], avoid: Blocklist): Verdict {
  if (!reply) return "empty";
  // Undercooked or raw meat, fish or eggs: never left to the prompt alone.
  if (NOT_FULLY_COOKED.test(reply) || SERVED_RAW.test(reply) || RAW_DISH.test(reply)) return "unsafe";
  if (RAW_EGG.test(reply) && !EGG_SAFE.test(reply)) return "unsafe";
  if (isBlocked([reply, ...suggested].join(" ; "), avoid)) return "avoid";
  return "ok";
}
