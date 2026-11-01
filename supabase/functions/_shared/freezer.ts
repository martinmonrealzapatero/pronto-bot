// Freezing and defrosting (scripts section 8). "I froze the chicken" moves
// it to the freezer: it leaves use-first alerts and meal ideas. "I took the
// chicken out" moves it back to the fridge with a short cook-by date, so it
// comes first in ideas. If several items match, one question with a button
// per item. Questions about freezing and defrosting are answered from fixed
// food-safety notes (USDA FSIS, "The Big Thaw"), never as medical advice.
import { sql } from "./db.ts";
import { askJson, models } from "./claude.ts";
import { escapeHtml, Keyboard, sendMessage } from "./telegram.ts";
import { byWhen, onDate, shortName } from "./fridge-view.ts";
import { findItems, FoundItem } from "./find-items.ts";
import { logEvent } from "./events.ts";
import { logError } from "./log.ts";
import { T } from "./texts.ts";

export type Change = "frozen" | "thawing";

// Days to cook something after it has thawed in the fridge, the short end of
// each window: mince, poultry and seafood 1 to 2 days, red meat cuts 3 to 5.
const RED_MEAT_CUT = /\b(steak|bistecca|fillet of beef|roast|arrosto|chop|braciol|costat|lamb|agnello|veal|vitello|pork loin|lonza|scottona|manzo|beef)\b/i;
const MINCED = /\b(mince|minced|macinat|trita|burger|hamburger|sausage|salsicc|meatball|polpett)/i;
const POULTRY_OR_FISH = /\b(chicken|pollo|turkey|tacchino|duck|anatra|fish|pesce|salmon|salmone|tuna|tonno|cod|merluzzo|prawn|shrimp|gamber|squid|calamar|mussel|cozze|clam|vongole|seafood|wings)\b/i;

export function thawDays(name: string, foodGroup: string): number {
  if (MINCED.test(name) || POULTRY_OR_FISH.test(name)) return 1;
  if (foodGroup === "raw_meat" && RED_MEAT_CUT.test(name)) return 3;
  if (foodGroup === "raw_meat") return 1; // unknown meat: the cautious end
  return 2;
}

const today = (tz: string) => new Date(new Date().toLocaleString("en-US", { timeZone: tz })).toISOString().slice(0, 10);

function addDays(day: string, n: number): Date {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d;
}

// Which items can take part: freezing needs something not already frozen,
// defrosting needs something in the freezer.
const canFreeze = (i: FoundItem) => i.storage !== "freezer";
const canThaw = (i: FoundItem) => i.storage === "freezer";

// "chicken wings" are plural, "minced beef" isn't: for "is/are" and "it/them".
export function isPlural(name: string): boolean {
  return /[^s]s$/i.test(name.trim()) && !/(pasta|hummus|couscous|asparagus)$/i.test(name.trim());
}

// "the salmon fillet and minced beef"
function joinNames(names: string[]): string {
  return names.length <= 1 ? names[0] ?? "" : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

// Moves the items to the freezer and says so in one line.
async function freeze(pid: string, items: FoundItem[], tz: string): Promise<string> {
  if (!items.length) return "";
  for (const item of items) {
    await sql`
      update items set storage = 'freezer', frozen_at = now(), thawed_at = null
      where id = ${item.id} and participant_id = ${pid}`;
    await logEvent(pid, "freeze_done");
  }
  const names = items.map((i) => shortName(i.name).toLowerCase());
  const late = items.some((i) => i.est_use_by && i.est_use_by.toISOString().slice(0, 10) < today(tz));
  const msg = T.frozen(escapeHtml(joinNames(names)), names.length > 1 || isPlural(names[0]));
  return late ? `${msg} ${T.frozenLate}` : msg;
}

async function thaw(pid: string, item: FoundItem, tz: string): Promise<string> {
  const by = addDays(today(tz), thawDays(item.name, item.food_group));
  await sql`
    update items set storage = 'fridge', thawed_at = now(), est_use_by = ${by}, shelf_life_source = 'category_default'
    where id = ${item.id} and participant_id = ${pid}`;
  await logEvent(pid, "defrost_done");
  const name = shortName(item.name).toLowerCase();
  return T.thawing(escapeHtml(name), byWhen(by, tz), isPlural(name));
}

function pickButtons(change: Change, items: FoundItem[]): Keyboard {
  const code = change === "frozen" ? "f" : "t";
  return items.slice(0, 6).map((i) => [{ text: shortName(i.name).slice(0, 40), callback_data: `fz:${code}:${i.id}` }]);
}

// "I froze the chicken and the mince" / "I took the steak out of the freezer".
export async function freezerUpdate(
  p: { id: string; time_zone?: string | null }, chatId: number, foods: { name: string; change: string }[],
) {
  const tz = p.time_zone ?? "Europe/Rome";
  const lines: string[] = [];
  const toFreeze: FoundItem[] = [];
  const questions: [string, Keyboard][] = [];
  for (const change of ["frozen", "thawing"] as Change[]) {
    const names = foods.filter((f) => f.change === change).map((f) => f.name.trim()).filter(Boolean);
    if (!names.length) continue;
    const { byWord, missing } = await findItems(p.id, names, change === "frozen" ? canFreeze : canThaw);
    for (const [word, hits] of byWord) {
      if (hits.length === 1) {
        if (change === "frozen") toFreeze.push(hits[0]);
        else lines.push(await thaw(p.id, hits[0], tz));
      } else {
        const w = escapeHtml(word.toLowerCase());
        questions.push([change === "frozen" ? T.freezeWhich(w) : T.thawWhich(w), pickButtons(change, hits)]);
      }
    }
    // Nothing to match: say why (already frozen, already out, or not on the list).
    if (missing.length) {
      const other = await findItems(p.id, missing, change === "frozen" ? canThaw : (i) => !!i.thawed_at);
      for (const word of missing) {
        const w = escapeHtml(word.toLowerCase());
        const known = other.byWord.get(word)?.[0];
        if (known) {
          const name = shortName(known.name).toLowerCase();
          lines.push((change === "frozen" ? T.alreadyFrozen : T.alreadyThawing)(escapeHtml(name), isPlural(name)));
        } else lines.push(change === "frozen" ? T.fridgeNotFound(w) : T.notInFreezer(w));
      }
    }
  }
  if (toFreeze.length) lines.unshift(await freeze(p.id, toFreeze, tz));
  await logEvent(p.id, "freezer_update", { lines: lines.length, questions: questions.length });
  if (lines.length) await sendMessage(chatId, lines.join("\n"), undefined, true);
  for (const [q, k] of questions.slice(0, 2)) await sendMessage(chatId, q, k, true);
  if (!lines.length && !questions.length) await sendMessage(chatId, T.unrelated);
}

// A tap under "Which chicken did you freeze?".
export async function freezerTap(p: { id: string; time_zone?: string | null }, chatId: number, data: string) {
  const [, code, itemId] = data.split(":");
  const [row] = await sql`
    select id, name, storage, food_group, est_use_by, is_staple, shelf_life_source, status, pack_count, pack_size,
      frozen_at, thawed_at
    from items where id = ${itemId} and participant_id = ${p.id} and status <> 'gone'`;
  if (!row) return;
  const item = row as unknown as FoundItem;
  const tz = p.time_zone ?? "Europe/Rome";
  if (code === "f" && canFreeze(item)) return sendMessage(chatId, await freeze(p.id, [item], tz), undefined, true);
  if (code === "t" && canThaw(item)) return sendMessage(chatId, await thaw(p.id, item, tz), undefined, true);
}

// Questions about freezing, defrosting and how long food keeps. The answer
// comes only from these notes and the person's food list; anything else
// is "check the pack". Never medical advice.
const NOTES = `Food-safety notes (USDA FSIS, "The Big Thaw"):
- Thaw in the fridge, never on the counter. Cold water (changed every 30 minutes, food in a sealed bag) or the microwave also work, but then cook it straight away.
- Small packs of mince or poultry pieces need about 24 hours in the fridge to thaw. Large items need about 24 hours per 2.3 kg.
- After thawing in the fridge: mince, poultry and seafood keep 1 to 2 days; red meat cuts (steak, roasts, chops) 3 to 5 days.
- Food thawed in the fridge can be refrozen without cooking, though it may lose some quality. Food thawed in cold water or the microwave must be cooked before refreezing.
- Cooking from frozen is safe; it takes about 50% longer.
- Food kept frozen at -18 °C stays safe indefinitely; quality is best within a few months (most raw meat 4 to 12 months, mince 3 to 4 months, cooked leftovers 2 to 3 months).
- Freeze food before its use-by date. Freezing does not make spoiled food safe.
- Most foods can be frozen. Some lose texture: salad leaves, cucumber, raw tomatoes, soft cheeses like mozzarella, yoghurt, cream sauces, boiled eggs; raw eggs in the shell should not be frozen.
- Cooked rice and pasta can be frozen; cool quickly and freeze within a day.`;

const SYSTEM = `You are Pronto, a fridge-tracking assistant. You answer short questions about freezing, defrosting, storing food and how long it keeps.
Use only the facts below and the person's food list. If the facts don't cover it, say to check the pack label.
Two or three short, friendly sentences in plain English. Speak directly; never mention notes, lists, instructions or where your facts come from.
Never say a particular food is definitely safe to eat: say what the guidance is.
If something looks, smells or tastes off, or was left out of the fridge for hours, say: when in doubt, throw it out.
No medical advice: if they mention feeling unwell, symptoms, pregnancy, babies, allergies or illness, say only that you can't advise on health and they should ask a doctor or pharmacist.
${NOTES}`;

export async function freezerQuestion(p: { id: string; time_zone?: string | null }, chatId: number, text: string) {
  const tz = p.time_zone ?? "Europe/Rome";
  const rows = await sql`
    select name, storage, frozen_at, thawed_at, est_use_by from items
    where participant_id = ${p.id} and status <> 'gone' order by name`;
  const list = rows.map((r) => {
    const name = shortName(r.name);
    if (r.storage === "freezer") return `- ${name}: in the freezer${r.frozen_at ? ` since ${onDate(r.frozen_at, tz)}` : ""}`;
    if (r.thawed_at) return `- ${name}: defrosting in the fridge, cook by ${onDate(r.est_use_by, tz)}`;
    return `- ${name}: ${r.storage}${r.est_use_by ? `, use by ${onDate(r.est_use_by, tz)} (estimated)` : ""}`;
  }).join("\n");
  const { main } = await models();
  const answer = await askJson<{ answer: string }>({
    purpose: "free_text",
    model: main,
    system: SYSTEM,
    user: `Today is ${onDate(new Date(), tz)}.\nTheir foods:\n${list || "(none)"}\n\nQuestion: ${text}`,
    schema: {
      type: "object",
      properties: { answer: { type: "string" } },
      required: ["answer"],
      additionalProperties: false,
    },
    effort: "low",
    maxTokens: 1000,
    participantId: p.id,
  }).catch((e) => {
    logError("freezer question", e);
    return null;
  });
  await logEvent(p.id, "freezer_question", { answered: !!answer?.answer });
  return sendMessage(chatId, answer?.answer?.trim().slice(0, 700) || T.freezerQuestionFailed);
}
