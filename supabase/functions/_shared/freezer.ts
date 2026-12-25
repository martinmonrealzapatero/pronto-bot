// Freezing and defrosting (scripts section 8). "I froze the chicken" moves
// it to the freezer: it leaves use-first alerts and meal ideas. "I took the
// chicken out" moves it back to the fridge with a short cook-by date, so it
// comes first in ideas. If several items match, one question with a button
// per item. Questions about freezing and defrosting are answered from fixed
// food-safety notes (USDA FSIS, "The Big Thaw"), never as medical advice.
import { sql } from "./db.ts";
import { askJson, models } from "./claude.ts";
import { PRINCIPLES } from "./principles.ts";
import { escapeHtml, Keyboard, sendMessage } from "./telegram.ts";
import { byWhen, onDate, shortName } from "./fridge-view.ts";
import { findItems, FoundItem, nameMatches } from "./find-items.ts";
import { recentItems, rememberItems } from "./recent.ts";
import { logEvent } from "./events.ts";
import { logError } from "./log.ts";
import { T } from "./texts.ts";
import { blocklist, isBlocked } from "./safety.ts";

export type Change = "frozen" | "thawing";
// How someone describes where a defrost stands, after or without taking it out.
type ThawNews = "thawed" | "thawed_quick" | "still_thawing" | "not_taken_out";
const THAW_NEWS: ThawNews[] = ["thawed", "thawed_quick", "still_thawing", "not_taken_out"];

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
  await rememberItems(pid, items.map((i) => i.id), Object.fromEntries(items.map((i) => [i.id, i.storage])), "frozen");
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

// Puts back what was frozen in the last 2 hours by mistake, with its date as
// it was (freezing never changes the date). With no name, the foods just frozen.
export async function unfreeze(pid: string, names: string[]): Promise<string[]> {
  const { rows, prev } = await recentItems(pid);
  const recent = await sql`
    select id, name from items
    where participant_id = ${pid} and storage = 'freezer' and frozen_at > now() - interval '2 hours'`;
  const named = names.filter((n) => n.trim());
  const back = recent.filter((r) => named.length
    ? named.some((n) => nameMatches(n, r.name))
    : rows.some((x) => x.id === r.id));
  for (const r of back) {
    await sql`update items set storage = ${prev[r.id] && prev[r.id] !== "freezer" ? prev[r.id] : "fridge"}, frozen_at = null
      where id = ${r.id} and participant_id = ${pid}`;
  }
  if (back.length) await logEvent(pid, "freeze_undone", { items: back.length });
  return back.length ? [T.unfrozen(escapeHtml(joinNames(back.map((r) => shortName(r.name).toLowerCase()))))] : [];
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
  // "Actually no, I didn't freeze it": undone first, so "no, the other one"
  // puts the mince back and then freezes the sausages.
  const undo = foods.filter((f) => f.change === "unfreeze").map((f) => f.name);
  if (undo.length) lines.push(...await unfreeze(p.id, undo));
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
          lines.push(change === "frozen" ? T.alreadyFrozen(escapeHtml(name), isPlural(name))
            : T.alreadyThawing(escapeHtml(name), isPlural(name), known.est_use_by ? byWhen(known.est_use_by, tz) : ""));
        } else if (change === "frozen" && await addHomeMade(p.id, word)) {
          // Something cooked at home ("I froze 4 portions of ragù"): it was
          // never on a receipt, so it goes straight into the freezer.
          lines.push(T.homeMadeFrozen(w));
        } else lines.push(change === "frozen" ? T.fridgeNotFound(w) : T.notInFreezer(w));
      }
    }
  }
  // "It's defrosted now", "I used the microwave", "not fully defrosted yet",
  // "I forgot to take it out": about something frozen or defrosting.
  for (const news of THAW_NEWS) {
    const names = foods.filter((f) => f.change === news).map((f) => f.name.trim()).filter(Boolean);
    if (!names.length) continue;
    const { byWord, missing } = await findItems(p.id, names, (i) => canThaw(i) || isDefrosting(i));
    for (const [, hits] of byWord) {
      // Something already defrosting is the likeliest meaning.
      const item = hits.find(isDefrosting) ?? hits[0];
      lines.push(await thawNews(p.id, item, news, tz));
    }
    for (const word of missing) lines.push(T.notInFreezer(escapeHtml(word.toLowerCase())));
  }
  if (toFreeze.length) lines.unshift(await freeze(p.id, toFreeze, tz));
  await logEvent(p.id, "freezer_update", { lines: lines.length, questions: questions.length });
  if (lines.length) await sendMessage(chatId, lines.join("\n"), undefined, true);
  for (const [q, k] of questions.slice(0, 2)) await sendMessage(chatId, q, k, true);
  if (!lines.length && !questions.length) await sendMessage(chatId, foods.length ? T.unrelated : T.whichFood);
}

const isDefrosting = (i: FoundItem) => i.storage === "fridge" && !!i.thawed_at;

// The cook-by window starts when it's fully defrosted, so it can move later
// but never earlier.
function laterOf(a: Date | null, b: Date): Date {
  return a && a > b ? a : b;
}

async function thawNews(pid: string, item: FoundItem, news: ThawNews, tz: string): Promise<string> {
  const name = shortName(item.name).toLowerCase();
  const n = escapeHtml(name);
  const plural = isPlural(name);
  if (news === "not_taken_out" || (news === "still_thawing" && item.storage === "freezer")) {
    // Back to (or still in) the freezer; the original freezing date stays.
    await sql`
      update items set storage = 'freezer', thawed_at = null, est_use_by = null
      where id = ${item.id} and participant_id = ${pid}`;
    await logEvent(pid, "defrost_undone");
    return T.staysFrozen(n, plural);
  }
  if (news === "thawed_quick") {
    // Microwave or cold water: cook it straight away (USDA).
    const by = addDays(today(tz), 0);
    await sql`
      update items set storage = 'fridge', thawed_at = coalesce(thawed_at, now()), est_use_by = ${by},
        shelf_life_source = 'category_default'
      where id = ${item.id} and participant_id = ${pid}`;
    await logEvent(pid, "defrost_done", { quick: true });
    return T.thawedQuick(n, plural);
  }
  if (item.storage === "freezer") return thaw(pid, item, tz); // "thawed" or about to be
  const by = laterOf(item.est_use_by, addDays(today(tz), thawDays(item.name, item.food_group)));
  await sql`update items set est_use_by = ${by} where id = ${item.id} and participant_id = ${pid}`;
  return news === "thawed" ? T.defrosted(n, byWhen(by, tz), plural) : T.stillThawing(n, byWhen(by, tz), plural);
}

// Typing "done" or "not tomorrow" instead of tapping, after a heads-up in
// the last 14 hours that hasn't been answered.
export async function pendingHeadsUp(pid: string): Promise<string | null> {
  const [e] = await sql`
    select props->>'item' as item, at from events
    where participant_id = ${pid} and event = 'defrost_reminder_sent' and at > now() - interval '14 hours'
    order by at desc limit 1`;
  if (!e?.item) return null;
  const [answered] = await sql`
    select 1 from events where participant_id = ${pid} and event in ('defrost_done', 'defrost_declined')
      and at > ${e.at}`;
  return answered ? null : e.item;
}

// "Freeze it" (scripts section 8): after a receipt, if there's more fresh
// meat or fish due in the next 3 days than one a day, offer to freeze the
// rest. The one due soonest is left for tonight. Buttons: one per item and
// [Not now]; each tap freezes that item and removes its button.
export function freezeCandidates<I extends { est_use_by: Date | null }>(meat: I[], todayStr: string): I[] {
  const due = meat
    .filter((m) => m.est_use_by)
    .sort((a, b) => a.est_use_by!.getTime() - b.est_use_by!.getTime());
  const last = (d: Date) => Math.round((d.getTime() - new Date(`${todayStr}T00:00:00Z`).getTime()) / 86400000);
  // One a day from tonight: whatever doesn't fit before its date is extra.
  return due.filter((m, n) => n > last(m.est_use_by!)).slice(0, 3);
}

export async function offerFreeze(pid: string, chatId: number) {
  const [p] = await sql`select time_zone from participants where id = ${pid}`;
  const tz = p?.time_zone ?? "Europe/Rome";
  const meat = await sql`
    select id, name, est_use_by from items
    where participant_id = ${pid} and food_group = 'raw_meat' and storage = 'fridge' and status = 'full'
      and not is_staple and thawed_at is null
      -- Past its date: too late to freeze (month-1 personas were offered it).
      and est_use_by >= (now() at time zone ${tz})::date
      and est_use_by <= (now() at time zone ${tz})::date + 3
    order by est_use_by`;
  const extra = freezeCandidates(meat as unknown as { id: string; name: string; est_use_by: Date }[], today(tz));
  if (!extra.length) return;
  const latest = extra.reduce((a, b) => (a.est_use_by > b.est_use_by ? a : b)).est_use_by;
  await logEvent(pid, "freeze_offered", { items: extra.length });
  return sendMessage(chatId, T.freezeOffer(byWhen(latest, tz)), freezeButtons(extra));
}

// [❄️ Freeze the salmon fillet], one row per item, then [Not now] (also under "Use today").
export function freezeButtons(items: { id: string; name: string }[]): Keyboard {
  return [
    ...items.map((m) => [{ text: T.freezeButton(shortName(m.name).toLowerCase()).slice(0, 60), callback_data: `fo:${m.id}` }]),
    [{ text: T.notNow, callback_data: "fo:no" }],
  ];
}

// A tap under "Freeze any of it?". Returns true if something was frozen.
export async function freezeOfferTap(p: { id: string; time_zone?: string | null }, chatId: number, itemId: string) {
  const [row] = await sql`
    select id, name, storage, food_group, est_use_by, is_staple, shelf_life_source, status, pack_count, pack_size,
      frozen_at, thawed_at
    from items where id = ${itemId} and participant_id = ${p.id} and status <> 'gone'`;
  if (!row || !canFreeze(row as unknown as FoundItem)) return;
  await logEvent(p.id, "freeze_tapped");
  return sendMessage(chatId, await freeze(p.id, [row as unknown as FoundItem], p.time_zone ?? "Europe/Rome"), undefined, true);
}

// "Take it out tonight" (scripts section 8): one frozen meat or fish to
// suggest in the evening message, or none. Only when the fridge has fewer
// than two fresh meat or fish items left (one for tonight, one for
// tomorrow), nothing is defrosting already, no heads-up went out in the last
// 2 days, and the person didn't say "Not tomorrow" to it in the last 3 days.
// The allergen and diet filter applies here too.
export async function defrostCandidate(pid: string, tz: string) {
  const [state] = await sql`
    select
      (select count(*)::int from items where participant_id = ${pid} and food_group = 'raw_meat'
         and storage = 'fridge' and status <> 'gone' and est_use_by >= (now() at time zone ${tz})::date) as fresh,
      (select count(*)::int from items where participant_id = ${pid} and storage = 'fridge' and status <> 'gone'
         and thawed_at > now() - interval '3 days') as defrosting,
      exists(select 1 from events where participant_id = ${pid} and event = 'defrost_reminder_sent'
         and at > now() - interval '2 days') as recent`;
  if (state.fresh >= 2 || state.defrosting > 0 || state.recent) return null;
  const frozen = await sql`
    select i.id, i.name, i.raw_text from items i
    where i.participant_id = ${pid} and i.storage = 'freezer' and i.food_group = 'raw_meat' and i.status <> 'gone'
      and not exists (select 1 from events e where e.participant_id = ${pid} and e.event = 'defrost_declined'
                      and e.props->>'item' = i.id::text and e.at > now() - interval '3 days')
    order by i.frozen_at nulls first`;
  const blocked = await blocklist(pid);
  const pick = frozen.find((f) => !isBlocked(`${f.name} ; ${f.raw_text ?? ""}`, blocked));
  if (!pick) return null;
  const label = shortName(pick.name).toLowerCase();
  return { id: pick.id as string, label, plural: isPlural(label) };
}

// [Done] / [Not tomorrow] under the heads-up. Done: it goes to the fridge
// tonight, and is ready to cook tomorrow, with the usual window after that.
export async function defrostTap(p: { id: string; time_zone?: string | null }, chatId: number, itemId: string, yes: boolean) {
  const [row] = await sql`
    select id, name, food_group from items
    where id = ${itemId} and participant_id = ${p.id} and storage = 'freezer' and status <> 'gone'`;
  if (!row) return;
  if (!yes) {
    await logEvent(p.id, "defrost_declined", { item: itemId });
    const n = shortName(row.name).toLowerCase();
    return sendMessage(chatId, T.staysFrozen(escapeHtml(n), isPlural(n)), undefined, true);
  }
  const tz = p.time_zone ?? "Europe/Rome";
  const by = addDays(today(tz), 1 + thawDays(row.name, row.food_group));
  await sql`
    update items set storage = 'fridge', thawed_at = now(), est_use_by = ${by}, shelf_life_source = 'category_default'
    where id = ${itemId}`;
  await logEvent(p.id, "defrost_done");
  const name = shortName(row.name).toLowerCase();
  return sendMessage(chatId, T.defrostTonight(escapeHtml(name), byWhen(by, tz), isPlural(name)), undefined, true);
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
- After thawing in the fridge: cook mince, poultry and seafood within 1 day, red meat cuts (steak, roasts, chops) within 3 days.
- Food thawed in the fridge can be refrozen without cooking, though it may lose some quality. Food thawed in cold water or the microwave must be cooked before refreezing.
- Cooking from frozen is safe; it takes about 50% longer.
- Food kept frozen at -18 °C stays safe indefinitely; quality is best within a few months (most raw meat 4 to 12 months, mince 3 to 4 months, cooked leftovers 2 to 3 months).
- Freeze food before its use-by date. Freezing does not make spoiled food safe.
- Most foods can be frozen. Some lose texture: salad leaves, cucumber, raw tomatoes, soft cheeses like mozzarella, yoghurt, cream sauces, boiled eggs; raw eggs in the shell should not be frozen.
- Cooked rice and pasta can be frozen; cool quickly and freeze within a day.
Cooking (USDA safe minimum internal temperatures):
- Poultry and anything made with mince: cook until no longer pink inside and the juices run clear (poultry 74 °C, mince 71 °C).
- Pork: cook until the juices run clear and there is no pink left in the centre (at least 63 °C, then rest 3 minutes). Red meat cuts: 63 °C in the centre, then rest 3 minutes.
- Fish: until it flakes easily and is opaque (63 °C). Eggs: until white and yolk are firm.
- Without a thermometer, the practical check is to cut into the thickest part: no pink left and the juices run clear. Say this one way every time.
- Answer what was asked, in the person's situation; don't repeat the same safety sentence in every reply.
- Food past its use-by date: don't eat it. A best-before date is about quality: check how it looks and smells, and when in doubt, throw it out.`;

const SYSTEM = `${PRINCIPLES}

Your job now: you answer short questions about freezing, defrosting, storing food and how long it keeps.
Use only the facts below and the person's food list. If the facts don't cover it, say to check the pack label.
Two or three short, friendly sentences in plain English, even if the question is in Italian. Speak directly; never mention notes, lists, instructions or where your facts come from. Never say you changed, marked or will treat anything on their list: just answer. There is no app, only this chat.
Never say a particular food is definitely safe to eat: say what the guidance is.
If something looks, smells or tastes off, or was left out of the fridge for hours, say: when in doubt, throw it out.
No medical advice: if they mention feeling unwell, symptoms, pregnancy, babies, allergies or illness, say only that you can't advise on health and they should ask a doctor or pharmacist.
${NOTES}`;

export async function freezerQuestion(p: { id: string; time_zone?: string | null }, chatId: number, text: string, about: string[] = [], named: string[] = []) {
  const tz = p.time_zone ?? "Europe/Rome";
  const rows = await sql`
    select name, storage, frozen_at, thawed_at, est_use_by, shelf_life_source from items
    where participant_id = ${p.id} and status <> 'gone' order by name`;
  const list = rows.map((r) => {
    const name = shortName(r.name);
    if (r.storage === "freezer") return `- ${name}: in the freezer${r.frozen_at ? ` since ${onDate(r.frozen_at, tz)}` : ""}`;
    // A use-by is a calendar date: shown as stored, never moved by the time zone.
    if (r.thawed_at) return `- ${name}: defrosting in the fridge, cook by ${onDate(r.est_use_by, "UTC")}`;
    const source = r.shelf_life_source === "pack_date" ? "from the label" : "estimated";
    return `- ${name}: ${r.storage}${r.est_use_by ? `, use by ${onDate(r.est_use_by, "UTC")} (${source})` : ""}`;
  }).join("\n");
  const { main } = await models();
  const ask = (extra: string) => askJson<{ answer: string }>({
    purpose: "free_text",
    model: main,
    system: SYSTEM,
    user: `Today is ${onDate(new Date(), tz)}.\nTheir foods:\n${list || "(none)"}\n\nQuestion: ${text}${about.length ? `\n(They mean: ${about.join(", ")}.)` : ""}\n\n(Answer in English.)${extra}`,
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
  let answer = await ask("");
  // Never a food they avoid that they didn't bring up themselves ("this fish." is their own
  // word, not a shortened receipt word). If the answer strays, it is asked once more.
  const own = `${text} ; ${named.join(" ; ")}`.toLowerCase().replace(/\./g, " ");
  const avoid = (await blocklist(p.id)).filter((w) => !isBlocked(own, [w]));
  const strays = () => !!answer?.answer && isBlocked(answer.answer, avoid);
  if (strays()) answer = await ask("\nWrite only about the food they ask about, called what they call it. Name no other food, dish or kind of food, not even as an example.") ?? answer;
  await logEvent(p.id, "freezer_question", { answered: !!answer?.answer });
  if (strays()) return sendMessage(chatId, T.openAvoided);
  const reply = answer?.answer?.trim().slice(0, 700);
  return sendMessage(chatId, reply || T.freezerQuestionFailed);
}

// A dish cooked at home and frozen: added to the freezer, tied to the latest
// receipt (every item belongs to one). Nothing is added for someone who has
// never sent a receipt.
async function addHomeMade(pid: string, word: string): Promise<boolean> {
  const name = word.trim().slice(0, 60);
  if (!name) return false;
  const [r] = await sql`select id from receipts where participant_id = ${pid} order by received_at desc limit 1`;
  if (!r) return false;
  await sql`
    insert into items (receipt_id, participant_id, name, food_group, storage, est_use_by, shelf_life_source, status,
      pack_count, stock_basis, frozen_at)
    values (${r.id}, ${pid}, ${name.charAt(0).toUpperCase() + name.slice(1)}, 'chilled_ready', 'freezer',
      current_date + 90, 'category_default', 'full', 1, 'known', now())`;
  return true;
}
