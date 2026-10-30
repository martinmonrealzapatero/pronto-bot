// "Cooked something else" (scripts section 7). The person says what they
// made; the small model matches it to their fridge and estimates what was
// used; Pronto deducts it and says what it assumed, with [Sounds right]
// [Not quite]. One correction at most. The person's words are used for
// that one call only; just a short dish name goes into the meal log.
import { sql } from "./db.ts";
import { askJson, models } from "./claude.ts";
import { sendMessage } from "./telegram.ts";
import { logEvent } from "./events.ts";
import { logError } from "./log.ts";
import { shortName } from "./fridge-view.ts";
import { T } from "./texts.ts";

type Deduction = { id: string; name: string; amount: "all" | "some"; prev: string };

const SYSTEM = `Someone cooked a meal at home and says what they made. Match it to the numbered list of foods in their kitchen.
Return the foods they most likely used, by number, with "all" if the meal probably used up the whole pack and "some" if part of it.
Only use numbers from the list. If they made something that uses nothing on the list, return an empty list.
dish: a short plain name for the dish, at most 4 words (for example "spinach omelette"). Never repeat their sentence.`;

const SCHEMA = {
  type: "object",
  properties: {
    dish: { type: "string" },
    used: {
      type: "array",
      items: {
        type: "object",
        properties: { index: { type: "integer" }, amount: { type: "string", enum: ["all", "some"] } },
        required: ["index", "amount"],
        additionalProperties: false,
      },
    },
  },
  required: ["dish", "used"],
  additionalProperties: false,
};

async function estimate(pid: string, text: string, previous?: string) {
  const items = await sql`
    select id, name, status from items
    where participant_id = ${pid} and status <> 'gone' and storage <> 'freezer'
    order by est_use_by nulls last`;
  if (!items.length) return null;
  const list = items.map((i, n) => `${n}: ${shortName(i.name)}`).join("\n");
  const { small } = await models();
  const answer = await askJson<{ dish: string; used: { index: number; amount: "all" | "some" }[] }>({
    purpose: "classify",
    model: small,
    system: SYSTEM,
    user: previous
      ? `They first said what they made, and you assumed they used: ${previous}. They now say: "${text}". Return the corrected full list.\nFoods:\n${list}`
      : `They made: ${text}\nFoods:\n${list}`,
    schema: SCHEMA,
    effort: "low",
    maxTokens: 1000,
    participantId: pid,
  }).catch((e) => {
    logError("cooked other", e);
    return null;
  });
  if (!answer) return null;
  const used: Deduction[] = [];
  for (const u of answer.used) {
    const it = items[u.index];
    if (it && !used.some((d) => d.id === it.id)) {
      used.push({ id: it.id, name: shortName(it.name).toLowerCase(), amount: u.amount, prev: it.status });
    }
  }
  const dish = answer.dish.trim().slice(0, 40).replace(/[^\p{L}\p{N} '-]/gu, "") || null;
  return { dish, used };
}

async function apply(used: Deduction[]) {
  for (const d of used) {
    await sql`
      update items set status = ${d.amount === "all" ? "gone" : "partly"},
        used_at = case when ${d.amount} = 'all' then now() else used_at end,
        opened_at = coalesce(opened_at, now())
      where id = ${d.id}`;
  }
}

// "I took off the eggs and some of the spinach."
function describe(used: Deduction[]): string {
  const parts = used.map((d) => (d.amount === "all" ? `the ${d.name}` : `some of the ${d.name}`));
  if (parts.length <= 1) return parts[0] ?? "";
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

function confirmButtons(mealId: string) {
  return [[
    { text: T.soundsRight, callback_data: `co:${mealId}:ok` },
    { text: T.notQuite, callback_data: `co:${mealId}:fix` },
  ]];
}

// The answer to "What did you make?".
export async function cookedOtherAnswer(pid: string, chatId: number, text: string, servings: number) {
  await logEvent(pid, "cooked_other_text"); // a yes/no flag, never the words
  const est = await estimate(pid, text);
  if (!est || !est.used.length) {
    await sql`
      insert into meal_log (participant_id, dish_name, servings, ingredients_deducted, assumed, confirmed)
      values (${pid}, ${est?.dish ?? null}, ${servings}, '[]', true, 'not_asked')`;
    return sendMessage(chatId, T.cookedOtherNoMatch);
  }
  await apply(est.used);
  const [m] = await sql`
    insert into meal_log (participant_id, dish_name, servings, ingredients_deducted, assumed, confirmed)
    values (${pid}, ${est.dish}, ${servings}, ${sql.json(est.used)}, true, 'not_asked')
    returning id`;
  return sendMessage(chatId, T.tookOff(describe(est.used)), confirmButtons(m.id));
}

// The answer to "What should I change?": undo the first guess, apply the
// corrected one. No further questions.
export async function cookedOtherCorrection(pid: string, chatId: number, mealId: string, text: string) {
  const [m] = await sql`select ingredients_deducted from meal_log where id = ${mealId} and participant_id = ${pid}`;
  if (!m) return;
  const before: Deduction[] = m.ingredients_deducted ?? [];
  for (const d of before) await sql`update items set status = ${d.prev} where id = ${d.id}`;
  const est = await estimate(pid, text, describe(before) || "nothing");
  const used = est?.used ?? [];
  await apply(used);
  await sql`
    update meal_log set ingredients_deducted = ${sql.json(used)}, confirmed = 'corrected',
      dish_name = coalesce(${est?.dish ?? null}, dish_name)
    where id = ${mealId}`;
  await logEvent(pid, "cooked_other_corrected");
  return sendMessage(chatId, T.fridgeFixed);
}

// [Sounds right]: the guess stands.
export async function cookedOtherConfirmed(pid: string, mealId: string) {
  await sql`update meal_log set confirmed = 'sounds_right' where id = ${mealId} and participant_id = ${pid}`;
  await logEvent(pid, "cooked_other_confirmed");
}
