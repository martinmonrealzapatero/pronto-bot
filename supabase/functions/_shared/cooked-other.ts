// "Cooked something else" (scripts section 7). The person says what they
// made; the small model matches it to their fridge and estimates what was
// used; Pronto deducts it and says what it assumed, with [Sounds right]
// [Not quite]. If a food matches several packs ("pasta"), it first asks
// which one, with a button per pack, one food at a time. One correction at most. The person's words are used for
// that one call only; just a short dish name goes into the meal log.
import { sql } from "./db.ts";
import { askJson, models } from "./claude.ts";
import { sendMessage } from "./telegram.ts";
import { logEvent } from "./events.ts";
import { logError } from "./log.ts";
import { shortName } from "./fridge-view.ts";
import { T } from "./texts.ts";
import { moveOpenedToFridge } from "./opened.ts";
import { useUp } from "./stock.ts";
import { LABELS } from "./cuisines.ts";

// prev and prevLeft: the pack as it was, so a correction can put it back.
type Deduction = { id: string; name: string; amount: "all" | "some"; prev: string; prevLeft?: number | null };
// One food they named that matches several packs ("pasta" with four kinds in
// the fridge). Kept in the meal log until they tap which one.
type Pick = { no: number; food: string; amount: "all" | "some"; options: { id: string; name: string }[] };
type Entry = Deduction | Pick;
const isPick = (e: Entry): e is Pick => "options" in e;

const MAX_OPTIONS = 6;
const MAX_PICKS = 3;

const SYSTEM = `Someone cooked a meal at home and says what they made. Match it to the numbered list of foods in their kitchen.
Return one entry for each food they most likely used, with "all" if the meal probably used up the whole pack and "some" if part of it. A food they only say they opened is not used: leave it out.
One food they used is one pack. If several foods on the list could be that one food (for example "pasta" and the list has penne, fusilli and farfalle), put all of those numbers in options for that one entry. Never split one food across several packs.
If only one food on the list fits, options has just that number.
food: a short plain word for that food, for example "pasta" or "cheese".
Only use numbers from the list. If they made something that uses nothing on the list, return an empty list.
dish: a short plain name for the dish, at most 4 words (for example "spinach omelette"). Never repeat their sentence.
cuisine: the one the dish truly belongs to; everyday if it belongs to none in particular.`;

const SCHEMA = {
  type: "object",
  properties: {
    dish: { type: "string" },
    cuisine: { type: "string", enum: LABELS },
    used: {
      type: "array",
      items: {
        type: "object",
        properties: {
          food: { type: "string" },
          options: { type: "array", items: { type: "integer" } },
          amount: { type: "string", enum: ["all", "some"] },
        },
        required: ["food", "options", "amount"],
        additionalProperties: false,
      },
    },
  },
  required: ["dish", "cuisine", "used"],
  additionalProperties: false,
};

type Answer = { dish: string; cuisine?: string; used: { food: string; options: number[]; amount: "all" | "some" }[] };

// Turns the model's answer into deductions. A food with one pack is taken off
// straight away. Each food with several packs becomes a question, asked one
// after the other (up to 3; when asking is allowed). Otherwise it takes the
// pack that goes off soonest (the list is sorted by use-by), which "Not quite"
// can still fix.
export function sortAnswer(
  answer: Answer,
  items: { id: string; name: string; status: string }[],
  ask: boolean,
): { used: Deduction[]; picks: Pick[] } {
  const used: Deduction[] = [];
  const picks: Pick[] = [];
  const taken = new Set<string>();
  for (const u of answer.used) {
    const options = [...new Set(u.options)].map((n) => items[n]).filter((it) => it && !taken.has(it.id));
    if (!options.length) continue;
    if (options.length > 1 && ask && picks.length < MAX_PICKS) {
      const shown = options.slice(0, MAX_OPTIONS);
      for (const it of shown) taken.add(it.id);
      const food = u.food.trim().toLowerCase().replace(/[^\p{L}\p{N} '-]/gu, "").slice(0, 30) || "one";
      picks.push({ no: picks.length, food, amount: u.amount, options: shown.map((it) => ({ id: it.id, name: shortName(it.name) })) });
      continue;
    }
    const it = options[0];
    taken.add(it.id);
    used.push({ id: it.id, name: shortName(it.name).toLowerCase(), amount: u.amount, prev: it.status });
  }
  return { used, picks };
}

async function estimate(pid: string, text: string, previous?: string) {
  const items = await sql`
    select id, name, status from items
    where participant_id = ${pid} and status <> 'gone' and storage <> 'freezer'
    order by est_use_by nulls last`;
  if (!items.length) return null;
  const list = items.map((i, n) => `${n}: ${shortName(i.name)}`).join("\n");
  const { small } = await models();
  const answer = await askJson<Answer>({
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
  const dish = answer.dish.trim().slice(0, 40).replace(/[^\p{L}\p{N} '-]/gu, "") || null;
  return { dish, cuisine: dish && answer.cuisine || null, answer, items: items as unknown as { id: string; name: string; status: string }[] };
}

// A meal they typed: "all" uses the whole pack, "some" a standard portion per
// person (LARN) against the pack size. Less sure than a tapped recipe.
async function apply(pid: string, used: Deduction[], servings = 1) {
  for (const d of used) {
    const [it] = await sql`select est_left from items where id = ${d.id}`;
    d.prevLeft = it?.est_left ?? null;
  }
  await useUp(pid, used.map((d) => ({ itemId: d.id, all: d.amount === "all", servings })), 0.75);
  await moveOpenedToFridge(used.map((d) => d.id));
}

// "I took off the eggs and some of the spinach."
export function describe(used: Deduction[]): string {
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

// "Which pasta did you use?" with one button per pack, and [None of these].
function pickButtons(mealId: string, pick: Pick) {
  return [
    ...pick.options.map((o, n) => [{ text: o.name.slice(0, 40), callback_data: `cp:${mealId}:${pick.no}:${n}` }]),
    [{ text: T.noneOfThese, callback_data: `cp:${mealId}:${pick.no}:none` }],
  ];
}

async function tellWhatWasTaken(chatId: number, mealId: string, used: Deduction[]) {
  if (!used.length) return sendMessage(chatId, T.cookedOtherNoMatch);
  return sendMessage(chatId, T.tookOff(describe(used)), confirmButtons(mealId));
}

// The answer to "What did you make?".
export async function cookedOtherAnswer(pid: string, chatId: number, text: string, servings: number) {
  await logEvent(pid, "cooked_other_text"); // a yes/no flag, never the words
  // Only which meal it was, read in code.
  const slot = /\b(breakfast|colazione)\b/i.test(text) ? "breakfast" : /\b(lunch|pranzo)\b/i.test(text) ? "lunch"
    : /\b(dinner|supper|cena|tonight|last night|stasera|ieri sera)\b/i.test(text) ? "dinner" : null;
  const est = await estimate(pid, text);
  const { used, picks } = est ? sortAnswer(est.answer, est.items, true) : { used: [], picks: [] };
  if (!used.length && !picks.length) {
    await sql`
      insert into meal_log (participant_id, dish_name, servings, ingredients_deducted, assumed, confirmed, foods_before, slot, cuisine)
      values (${pid}, ${est?.dish ?? null}, ${servings}, '[]', true, 'not_asked', null, ${slot}, ${est?.cuisine ?? null})`;
    return sendMessage(chatId, T.cookedOtherNoMatch);
  }
  await apply(pid, used, servings);
  const entries: Entry[] = [...used, ...picks];
  const [m] = await sql`
    insert into meal_log (participant_id, dish_name, servings, ingredients_deducted, assumed, confirmed, foods_before, slot, cuisine)
    values (${pid}, ${est!.dish}, ${servings}, ${sql.json(entries)}, true, 'not_asked', null, ${slot}, ${est?.cuisine ?? null})
    returning id`;
  if (picks.length) {
    await logEvent(pid, "cooked_other_pick_asked", { foods: picks.length });
    return sendMessage(chatId, T.whichOne(picks[0].food), pickButtons(m.id, picks[0]));
  }
  return tellWhatWasTaken(chatId, m.id, used);
}

// A tap on "Which pasta did you use?". Takes that pack off, then asks about
// the next food with several packs, or shows the usual "I took off …" with
// [Sounds right] [Not quite]. Only the first tap on each question counts.
export async function cookedOtherPicked(pid: string, chatId: number, mealId: string, no: number, choice: string) {
  const [m] = await sql`select ingredients_deducted from meal_log where id = ${mealId} and participant_id = ${pid}`;
  if (!m) return;
  const entries: Entry[] = m.ingredients_deducted ?? [];
  const pick = entries.find(isPick);
  if (!pick || pick.no !== no) return;
  const used = entries.filter((e): e is Deduction => !isPick(e));
  const rest = entries.filter(isPick).slice(1);
  const chosen = choice === "none" ? null : pick.options[Number(choice)];
  if (chosen) {
    const [it] = await sql`select status from items where id = ${chosen.id} and participant_id = ${pid} and status <> 'gone'`;
    if (it) {
      const d: Deduction = { id: chosen.id, name: chosen.name.toLowerCase(), amount: pick.amount, prev: it.status };
      await apply(pid, [d]);
      used.push(d);
    }
  }
  await sql`update meal_log set ingredients_deducted = ${sql.json([...used, ...rest])} where id = ${mealId}`;
  await logEvent(pid, "cooked_other_picked", { none: !chosen });
  if (rest.length) return sendMessage(chatId, T.whichOne(rest[0].food), pickButtons(mealId, rest[0]));
  return tellWhatWasTaken(chatId, mealId, used);
}

// The answer to "What should I change?": undo the first guess, apply the
// corrected one. No further questions: a food with several packs takes the
// one that goes off soonest.
export async function cookedOtherCorrection(pid: string, chatId: number, mealId: string, text: string) {
  const [m] = await sql`select ingredients_deducted from meal_log where id = ${mealId} and participant_id = ${pid}`;
  if (!m) return;
  const before = ((m.ingredients_deducted ?? []) as Entry[]).filter((e): e is Deduction => !isPick(e));
  for (const d of before) {
    await sql`update items set status = ${d.prev}, est_left = ${d.prevLeft ?? null} where id = ${d.id}`;
  }
  const est = await estimate(pid, text, describe(before) || "nothing");
  const used = est ? sortAnswer(est.answer, est.items, false).used : [];
  await apply(pid, used);
  await sql`
    update meal_log set ingredients_deducted = ${sql.json(used)}, confirmed = 'corrected',
      dish_name = coalesce(${est?.dish ?? null}, dish_name)
    where id = ${mealId}`;
  await logEvent(pid, "cooked_other_corrected");
  // Say exactly what changed: what went back, and what is taken off now.
  const back = before.filter((b) => !used.some((u) => u.id === b.id)).map((b) => b.name);
  const parts = [T.fridgeFixed];
  if (back.length) parts.push(T.putBack([...new Set(back)].join(", ")));
  if (used.length) parts.push(T.nowTakenOff(describe(used)));
  return sendMessage(chatId, parts.join(" "));
}

// [Sounds right]: the guess stands.
export async function cookedOtherConfirmed(pid: string, mealId: string) {
  await sql`update meal_log set confirmed = 'sounds_right' where id = ${mealId} and participant_id = ${pid}`;
  await logEvent(pid, "cooked_other_confirmed");
}
