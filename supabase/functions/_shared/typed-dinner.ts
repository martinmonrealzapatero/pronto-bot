// Dinner from the foods someone typed, when their list has nothing to cook with. The same
// promises as dinner ideas, kept in code: what they avoid never reaches the AI, and each dinner
// that comes back is checked for allergies, diet, dislikes and undercooked or raw food
// (open-reply.ts check). One that fails is dropped. The words go to Claude for this one call
// and are not stored; the log keeps only how it ended.
import { sql } from "./db.ts";
import { askJson, models } from "./claude.ts";
import { PRINCIPLES } from "./principles.ts";
import { sendMessage } from "./telegram.ts";
import { logEvent } from "./events.ts";
import { type Blocklist, blocklist } from "./safety.ts";
import { verdictOf } from "./open-reply.ts";
import { LEFTOVER, needsCooking, tooOld, withoutAvoided } from "./typed-foods.ts";
import { T } from "./texts.ts";

export type TypedDinner = { title: string; foods: string[]; how: string };

const SYSTEM = `${PRINCIPLES}

Someone's food list is empty, and they typed foods they have at home. Suggest one or two simple meals for the meal given, each a savoury main dish (breakfast food only for breakfast).
- Use only the foods they typed, plus salt, pepper, oil and water. Never name or suggest any other food, not even as an option.
- Meat, fish and eggs are always fully cooked: never raw, runny, soft-boiled or pink.
- title: a short plain dish name. foods: every food the dish uses. how: how to make it in 2 or 3 short, plain sentences, with rough times.
- Foods they avoid were already taken out of their words, so a sentence about an allergy can look cut off. Make the dinner from the foods that are left. If they name a food they can't or don't want to eat, never use it.
- If you see no foods in their words, or nothing can be made of them, return no meals.`;

const SCHEMA = {
  type: "object",
  properties: {
    meals: {
      type: "array",
      items: {
        type: "object",
        properties: { title: { type: "string" }, foods: { type: "array", items: { type: "string" } }, how: { type: "string" } },
        required: ["title", "foods", "how"], additionalProperties: false,
      },
    },
  },
  required: ["meals"], additionalProperties: false,
};

// The dinners that pass every check, at most two.
export const safeDinners = (meals: TypedDinner[], avoid: Blocklist): TypedDinner[] =>
  meals.filter((m) => m.title?.trim() && m.how?.trim() && verdictOf(`${m.title} ; ${m.how}`, m.foods ?? [], avoid) === "ok").slice(0, 2);

// What Pronto writes back.
export function typedReply(meals: TypedDinner[], leftOut: boolean): string {
  if (!meals.length) return T.typedNothing;
  return [
    ...meals.map((m) => `${m.title.trim()}: ${m.how.trim()}`),
    meals.some((m) => needsCooking([m.title, m.how, ...m.foods].join(" "))) ? T.cookThrough : "",
    leftOut ? T.typedLeftOut : "",
  ].filter(Boolean).join("\n\n");
}

// Nothing at all on their list (used-up foods don't count).
export async function listIsEmpty(pid: string): Promise<boolean> {
  const [any] = await sql`select 1 from items where participant_id = ${pid} and status <> 'gone' limit 1`;
  return !any;
}

export async function dinnerFromTyped(p: { id: string }, chatId: number, text: string, slot = "dinner") {
  const avoid = await blocklist(p.id);
  const typed = withoutAvoided(text, avoid);
  if (!typed.text) {
    await logEvent(p.id, "typed_foods", { outcome: "all_avoided" });
    return sendMessage(chatId, T.typedAllAvoided);
  }
  // Something old in it ("ham that expired last week"): no dinner until they checked the packs (independent check, 27 Dec).
  if (tooOld(text)) {
    await logEvent(p.id, "typed_foods", { outcome: "old" });
    return sendMessage(chatId, T.typedOld);
  }
  const { main } = await models();
  const answer = await askJson<{ meals: TypedDinner[] }>({
    purpose: "free_text", model: main, system: SYSTEM, schema: SCHEMA,
    user: `Meal: ${slot}\nWhat they typed: ${typed.text}`,
    effort: "low", maxTokens: 1500, participantId: p.id,
  }).catch(() => null);
  const meals = safeDinners(answer?.meals ?? [], avoid);
  await logEvent(p.id, "typed_foods", { outcome: meals.length ? "ok" : "none", returned: answer?.meals?.length ?? 0, shown: meals.length });
  return sendMessage(chatId, [typedReply(meals, typed.leftOut), meals.length && LEFTOVER.test(text) ? T.leftovers : ""].filter(Boolean).join("\n\n"));
}
