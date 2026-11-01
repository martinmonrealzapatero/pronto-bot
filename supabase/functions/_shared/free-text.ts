// Free-text messages (scripts section 5b, brought forward for testing).
// Haiku sorts each message into one category; code then does the action.
// Only the category is logged, never the words. Anything that might be a
// request to leave is checked again by the main model before acting.
import { sql } from "./db.ts";
import { askJson, models } from "./claude.ts";
import { escapeHtml, pinMessage, sendMessage, sendWithMenu } from "./telegram.ts";
import { byWhen, fridgeMessage, pieces, shortName } from "./fridge-view.ts";
import { logError } from "./log.ts";
import { localMinutes, zoneForPlace } from "./time.ts";
import { latestSuggestionToday, sendIdeas, thinkWiderButtons } from "./meals.ts";
import { logEvent } from "./events.ts";
import { T } from "./texts.ts";
import { processReceipt } from "./receipt-flow.ts";
import { moveOpenedToFridge } from "./opened.ts";
import { dietChange } from "./diet-change.ts";

const OWNER_ID = Deno.env.get("OWNER_TELEGRAM_ID") ?? "";

const CATEGORIES = [
  "leave_or_stop", "fridge_update", "show_fridge", "receipt_correction", "meal_request", "more_ideas",
  "settings_change", "privacy_question", "use_by_question", "amount_question", "help", "chat", "unclear",
];

const ROUTER = `You sort messages sent to Pronto, a Telegram bot that reads supermarket receipts into a fridge list and suggests meals.
Pick one category:
- leave_or_stop: the person may want to stop, pause, leave the pilot or have their data deleted, in any wording.
- fridge_update: they say they finished, threw away, ran out of or are low on foods (list each food, with "gone" or "low").
- show_fridge: they ask what is in their fridge or what they have.
- use_by_question: they ask when a food expires, goes off or should be used by, or what is expiring soon. Put each food they name in ask_foods (empty if they ask in general).
- amount_question: they ask how much of a food they have left, or whether they still have a food. Put each food they name in ask_foods.
- help: they ask what Pronto can do, how it works, or what they can ask.
- receipt_correction: they say something on their latest receipt or fridge list was read wrong.
- meal_request: they ask for meal ideas or something to cook.
- more_ideas: they want other or more options than the ideas they were just given, or say they don't like them.
- settings_change: they want to change servings, cooking time, when ideas arrive, their time zone, or their diet or allergies. Fill setting: "servings" (value: the number of people), "cook_time" (value: minutes), "meal_times" (value: "dinner_only" or "lunch_and_dinner"), "time_zone" (value: the place they name), or "diet_or_allergy" (value: empty; also when they tell you about an allergy, intolerance or diet, say they can eat something again, or ask which allergies or diet are saved for them). For any other category, setting is "none" and value is empty.
- privacy_question: they ask about their data, privacy or deletion.
- chat: greetings, thanks or small talk.
- unclear: anything else.
meal: which meal the message is about, using your judgement on the whole message, not just keywords. "dinner" for the evening (tonight, dinner, this evening, after work, when the kids are back); "lunch" for the middle of the day (lunch, midday, afternoon, before a 2pm meeting). Only "any" if the message gives no hint at all.
When in doubt between leave_or_stop and anything else, choose leave_or_stop.`;

// The meal the person named, or by the clock: before 15:00 lunch, after that dinner.
function slotFor(p: Participant, meal: string | undefined): "lunch" | "dinner" {
  if (meal === "lunch" || meal === "dinner") return meal;
  return localMinutes(p.time_zone ?? "Europe/Rome") < 15 * 60 ? "lunch" : "dinner";
}

const ROUTER_SCHEMA = {
  type: "object",
  properties: {
    category: { type: "string", enum: CATEGORIES },
    foods: {
      type: "array",
      items: {
        type: "object",
        properties: { name: { type: "string" }, change: { type: "string", enum: ["gone", "low"] } },
        required: ["name", "change"],
        additionalProperties: false,
      },
    },
    setting: { type: "string", enum: ["servings", "cook_time", "meal_times", "time_zone", "diet_or_allergy", "none"] },
    value: { type: "string" },
    meal: { type: "string", enum: ["lunch", "dinner", "any"] },
    ask_foods: { type: "array", items: { type: "string" } },
  },
  required: ["category", "foods", "setting", "value", "meal", "ask_foods"],
  additionalProperties: false,
};

type Participant = {
  id: string; code: string; status: string; telegram_chat_id: number; created_at: string; time_zone?: string | null;
};

export async function handleFreeText(p: Participant, chatId: number, text: string) {
  const { small } = await models();
  const routed = await askJson<{
    category: string; foods: { name: string; change: string }[]; setting: string; value: string; meal: string;
    ask_foods: string[];
  }>({
    purpose: "classify",
    model: small,
    system: ROUTER,
    user: text,
    schema: ROUTER_SCHEMA,
    effort: "low",
    maxTokens: 1000,
    participantId: p.id,
  }).catch(() => null);
  const category = routed?.category ?? "unclear";
  await logEvent(p.id, "free_text_request", { category });

  // Leaving is open to everyone who has a sign-up, approved or not.
  if (category === "leave_or_stop") return leaveRequest(p, chatId, text);

  // A paused person switches messages back on by writing anything else.
  if (p.status === "paused") {
    await sql`update participants set status = 'approved' where id = ${p.id}`;
    await logEvent(p.id, "unpaused");
    await sendMessage(chatId, T.welcomeBack);
    p = { ...p, status: "approved" };
  }
  if (p.status !== "approved") return;

  if (category === "fridge_update") return fridgeUpdate(p, chatId, routed?.foods ?? []);
  if (category === "show_fridge") return showFridge(p, chatId);
  if (category === "use_by_question") return useByAnswer(p, chatId, routed?.ask_foods ?? []);
  if (category === "amount_question") {
    const foods = routed?.ask_foods ?? [];
    return foods.length ? amountAnswer(p, chatId, foods) : showFridge(p, chatId);
  }
  if (category === "help") return sendHelp(p.id, chatId);
  if (category === "receipt_correction") return receiptCorrection(p, chatId, text);
  if (category === "privacy_question") return sendMessage(chatId, T.privacy);
  if (category === "meal_request") {
    // Before 15:00 local time it's lunch, after that dinner. The request
    // goes to Claude for this one call and is not saved.
    return sendIdeas(p as any, slotFor(p, routed?.meal), { request: text });
  }
  if (category === "more_ideas") {
    // "Want me to think wider?" about today's latest ideas, or fresh ideas if none.
    const latest = await latestSuggestionToday(p.id, p.time_zone ?? "Europe/Rome");
    if (!latest) return sendIdeas(p as any, slotFor(p, routed?.meal), { request: text });
    await logEvent(p.id, "more_ideas_tapped");
    return sendMessage(chatId, T.thinkWider, thinkWiderButtons(latest));
  }
  if (category === "settings_change") return settingsChange(p, chatId, routed?.setting ?? "none", routed?.value ?? "", text, routed?.meal);
  // Not understood: show what Pronto can do, rather than a dead end.
  return sendHelp(p.id, chatId);
}

// ---------------------------------------------------------------------------
// Leaving (scripts section 10, privacy notice): a clear request is carried
// out at once; one question with buttons only when it is unclear.

async function leaveRequest(p: Participant, chatId: number, text: string) {
  await logEvent(p.id, "withdrawal_detected");
  const { main } = await models();
  const check = await askJson<{ decision: string }>({
    purpose: "classify",
    model: main,
    system:
      'A participant in a small food pilot wrote to the bot. Decide what they want. "leave": a clear request to leave the pilot or delete their data. "pause": a clear request to pause or stop messages for now. "unclear": it could mean either, or something else. Only answer "leave" when it is clearly a request to leave or delete; "stop" on its own is unclear.',
    user: text,
    schema: {
      type: "object",
      properties: { decision: { type: "string", enum: ["leave", "pause", "unclear"] } },
      required: ["decision"],
      additionalProperties: false,
    },
    effort: "medium",
    maxTokens: 2000,
    participantId: p.id,
  }).catch(() => null);
  const decision = check?.decision ?? "unclear";

  if (decision === "leave") return leaveNow(p, chatId);
  if (decision === "pause" && p.status === "approved") return pauseNow(p, chatId);
  return sendMessage(chatId, T.leaveAsk, [
    [{ text: T.pauseMessages, callback_data: "l:pause" }],
    [{ text: T.leaveAndDelete, callback_data: "l:leave" }],
    [{ text: T.keepGoing, callback_data: "l:keep" }],
  ]);
}

export async function pauseNow(p: Participant, chatId: number) {
  await sql`update participants set status = 'paused' where id = ${p.id}`;
  await logEvent(p.id, "withdrawal_choice", { choice: "pause" });
  return sendMessage(chatId, T.paused);
}

// Deletes everything about the person. Only anonymous counts survive: the
// daily event counts and one leaver row (weeks active and receipts sent).
export async function leaveNow(p: Participant, chatId: number) {
  const [r] = await sql`select count(*)::int as n from receipts where participant_id = ${p.id}`;
  const weeks = Math.max(1, Math.ceil((Date.now() - new Date(p.created_at).getTime()) / (7 * 86400000)));
  await logEvent(p.id, "withdrawal_choice", { choice: "leave" });
  await sql`insert into metrics_leavers (weeks_active, receipts_sent) values (${weeks}, ${r.n})`;
  await sql`delete from participants where id = ${p.id}`;
  await sendMessage(chatId, T.leaveDone);
  await sendMessage(Number(OWNER_ID), T.ownerLeft(p.code));
}

// ---------------------------------------------------------------------------
// Settings changes (scripts 5b): the request applies to this message, and is
// saved only after [From now on]. Allergies and diet need the form's consent
// wording, so they are not changed by message.

const SETTING_COLUMNS: Record<string, string> = {
  servings: "default_servings",
  cook_time: "weekday_cook_minutes",
  meal_times: "meal_slots",
  time_zone: "time_zone",
};

function describe(setting: string, value: string): string {
  if (setting === "servings") return `${value} servings`;
  if (setting === "cook_time") return `up to ${value} minutes of cooking`;
  if (setting === "meal_times") return value === "lunch_and_dinner" ? "lunch and dinner ideas" : "dinner ideas only";
  return `${value} time`;
}

async function settingsChange(p: Participant, chatId: number, setting: string, raw: string, text: string, meal?: string) {
  if (setting === "diet_or_allergy") return dietChange(p.id, chatId, text);

  let value: string | null = null;
  const n = parseInt(raw, 10);
  if (setting === "servings" && n >= 1 && n <= 12) value = String(n);
  if (setting === "cook_time" && n >= 5 && n <= 240) value = String(n);
  if (setting === "meal_times" && ["dinner_only", "lunch_and_dinner"].includes(raw)) value = raw;
  if (setting === "time_zone" && raw.trim()) value = await zoneForPlace(p.id, raw);
  if (!value) return sendMessage(chatId, T.unrelated);

  // Servings and cooking time shape tonight's ideas straight away.
  if (setting === "servings" || setting === "cook_time") {
    await sendIdeas(p as any, slotFor(p, meal), {
      request: text,
      ...(setting === "servings" ? { servings: Number(value) } : { minutes: Number(value) }),
    });
  }
  return sendMessage(chatId, T.scopeAsk, [[
    { text: T.justOnce, callback_data: `st:${setting}:${value}:once` },
    { text: T.fromNowOn, callback_data: `st:${setting}:${value}:now` },
  ]]);
}

// [Just this once] / [From now on]. Returns the reply to send.
export async function applySetting(pid: string, data: string): Promise<string | null> {
  const parts = data.split(":");
  const setting = parts[1];
  const scope = parts[parts.length - 1];
  const value = parts.slice(2, -1).join(":");
  const column = SETTING_COLUMNS[setting];
  if (!column) return null;
  if (scope !== "now") {
    await logEvent(pid, "scope_once", { setting });
    return T.onceOk;
  }
  const v = setting === "servings" || setting === "cook_time" ? Number(value) : value;
  await sql`update participants set ${sql(column)} = ${v} where id = ${pid}`;
  await logEvent(pid, "scope_from_now_on", { setting });
  return T.settingSaved(describe(setting, value));
}

// ---------------------------------------------------------------------------
// Fridge

async function fridgeUpdate(p: Participant, chatId: number, foods: { name: string; change: string }[]) {
  const gone: string[] = [];
  const low: string[] = [];
  const missing: string[] = [];
  for (const f of foods.slice(0, 10)) {
    const name = f.name.trim().toLowerCase();
    if (!name) continue;
    // Whole words in the item name only, so "egg" doesn't touch "eggplant".
    // The reply names exactly which items changed, so a too-wide match shows.
    const word = `\\m${name.replace(/[^\p{L}\p{N} ]/gu, "").replace(/s$/, "")}s?\\M`;
    const rows = await sql`
      update items set status = ${f.change === "low" ? "low" : "gone"},
        used_at = case when ${f.change} = 'gone' then now() else used_at end
      where participant_id = ${p.id} and status <> 'gone' and name ~* ${word}
      returning id, name`;
    if (f.change === "low") await moveOpenedToFridge(rows.map((r) => r.id));
    if (!rows.length) missing.push(name);
    else (f.change === "low" ? low : gone).push(...[...new Set(rows.map((r) => shortName(r.name).toLowerCase()))]);
  }
  const lines = [];
  if (gone.length) lines.push(T.fridgeMarked(gone.join(", ")));
  if (low.length) lines.push(T.fridgeLow(low.join(", ")));
  if (missing.length) lines.push(T.fridgeNotFound(missing.join(", ")));
  await logEvent(p.id, "fridge_updated", { gone: gone.length, low: low.length, missing: missing.length });
  return sendMessage(chatId, lines.join("\n") || T.unrelated);
}

// "When does the chicken expire?" or "what's expiring soon?", answered in
// code from the fridge list. Dates are labelled as read from the label or
// estimated, so nobody relies on an estimate as if it were printed.
async function useByAnswer(p: Participant, chatId: number, foods: string[]) {
  const tz = p.time_zone ?? "Europe/Rome";
  const line = (i: any) => {
    const name = escapeHtml(shortName(i.name));
    if (i.storage === "freezer") return `❄️ ${name} · ${T.useByFrozen}`;
    if (i.is_staple) return `🥣 ${name} · ${T.useByMayHave}`;
    if (!i.est_use_by || ["pantry", "drink"].includes(i.food_group)) return `🥫 ${name} · ${T.useByKeeps}`;
    const source = i.shelf_life_source === "pack_date" ? T.useByFromLabel : T.useByEstimated;
    return `📅 ${name} · by ${byWhen(i.est_use_by, tz)} <i>(${source})</i>`;
  };

  let rows: any[] = [];
  const missing: string[] = [];
  if (!foods.length) {
    // In general: everything due in the next 3 days.
    rows = await sql`
      select name, storage, food_group, est_use_by, is_staple, shelf_life_source from items
      where participant_id = ${p.id} and status <> 'gone' and storage = 'fridge' and not is_staple
        and est_use_by <= (now() at time zone ${tz})::date + 3
      order by est_use_by`;
    if (!rows.length) return sendMessage(chatId, T.nothingDueSoon);
  } else {
    const found = await findItems(p.id, foods);
    rows = found.rows;
    missing.push(...found.missing);
  }
  const seen = new Set<string>();
  const lines = rows.filter((r) => !seen.has(shortName(r.name)) && seen.add(shortName(r.name))).map(line);
  if (missing.length) lines.push(T.fridgeNotFound(escapeHtml(missing.join(", "))));
  await logEvent(p.id, "use_by_asked", { general: !foods.length });
  return sendMessage(chatId, lines.join("\n"), undefined, true);
}

// The foods someone asks about, matched to their fridge list. A name match
// in code first ("chicken" -> "Chicken slices"); for words that match no name
// ("cheese" -> mozzarella, parmesan), one small-model call on the numbered list.
const MATCH = `Match each food word to the numbered list of foods in someone's kitchen. Include every food on the list that the word could mean (for example "cheese" matches mozzarella and parmesan). Only use numbers from the list; an empty list if nothing fits.`;
const MATCH_SCHEMA = {
  type: "object",
  properties: {
    matches: {
      type: "array",
      items: {
        type: "object",
        properties: { word: { type: "string" }, items: { type: "array", items: { type: "integer" } } },
        required: ["word", "items"],
        additionalProperties: false,
      },
    },
  },
  required: ["matches"],
  additionalProperties: false,
};

async function findItems(pid: string, foods: string[]) {
  const all = await sql`
    select id, name, storage, food_group, est_use_by, is_staple, shelf_life_source, status, pack_count, pack_size
    from items where participant_id = ${pid} and status <> 'gone'
    order by est_use_by nulls last`;
  const rows: any[] = [];
  const unmatched: string[] = [];
  for (const f of foods.slice(0, 5)) {
    const stem = f.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, "").trim().replace(/s$/, "");
    if (!stem) continue;
    const word = new RegExp(`(?<![\\p{L}\\p{N}])${stem}s?(?![\\p{L}\\p{N}])`, "iu");
    const found = all.filter((i) => word.test(i.name));
    if (found.length) rows.push(...found);
    else unmatched.push(f);
  }
  const missing: string[] = [];
  if (unmatched.length && all.length) {
    const { small } = await models();
    const answer = await askJson<{ matches: { word: string; items: number[] }[] }>({
      purpose: "classify",
      model: small,
      system: MATCH,
      user: `Words: ${unmatched.join(", ")}\nFoods:\n${all.map((i, n) => `${n}: ${shortName(i.name)}`).join("\n")}`,
      schema: MATCH_SCHEMA,
      effort: "low",
      maxTokens: 500,
      participantId: pid,
    }).catch((e) => {
      logError("find items", e);
      return null;
    });
    for (const f of unmatched) {
      const m = answer?.matches.find((x) => x.word.toLowerCase() === f.toLowerCase());
      const found = (m?.items ?? []).map((n) => all[n]).filter(Boolean);
      if (found.length) rows.push(...found);
      else missing.push(f);
    }
  } else missing.push(...unmatched);
  const seen = new Set<string>();
  return { rows: rows.filter((r) => !seen.has(r.id) && seen.add(r.id)), missing };
}

// "How much cheese do I have left?", answered in code. Pronto knows whether
// a pack is unopened, opened or low, not the exact amount, and says so.
async function amountAnswer(p: Participant, chatId: number, foods: string[]) {
  const { rows, missing } = await findItems(p.id, foods);
  const lines = rows.map((i) => {
    const name = escapeHtml(shortName(i.name));
    const count = pieces(i.pack_count, i.pack_size);
    const size = i.pack_size && !count ? ` (${escapeHtml(i.pack_size)})` : "";
    const left = i.status === "partly" ? T.amountOpened
      : i.status === "low" ? T.amountLow
      : i.status === "may_have" || i.is_staple ? T.useByMayHave
      : count ? T.amountPieces(count, i.name)
      : T.amountUnopened(i.pack_count ?? 1);
    return `• ${name}${size} · ${left}`;
  });
  if (missing.length) lines.push(T.fridgeNotFound(escapeHtml(missing.join(", "))));
  if (rows.length) lines.push("", `<i>${T.amountNote}</i>`);
  await logEvent(p.id, "amount_asked", { foods: foods.length, found: rows.length });
  return sendMessage(chatId, lines.join("\n"), undefined, true);
}

// The help message, also setting the bottom buttons; pinned the first time,
// so "what I can do" stays at the top of the chat.
export async function sendHelp(pid: string, chatId: number) {
  const msg = await sendWithMenu(chatId, T.help, true);
  const [seen] = await sql`select 1 from events where participant_id = ${pid} and event = 'help_pinned'`;
  if (!seen && msg?.message_id) {
    await pinMessage(chatId, msg.message_id).catch((e) => logError("pin help", e));
    await logEvent(pid, "help_pinned");
  }
}

// The shortcuts: the bottom buttons ("🍽️ Ideas"), the menu's /help, /fridge,
// /ideas, or just the word on its own ("help", "Fridge", "ideas!").
// Returns false for anything else.
export async function handleCommand(p: Participant, chatId: number, text: string): Promise<boolean> {
  const command = text.trim().toLowerCase().replace(/@\S+$/, "").replace(/^\//, "").replace(/[^a-z]/g, "");
  if (command === "help") {
    await sendHelp(p.id, chatId);
    return true;
  }
  if (p.status !== "approved") return false;
  if (command === "fridge") {
    await showFridge(p, chatId);
    return true;
  }
  if (command === "ideas") {
    await sendIdeas(p as any, slotFor(p, undefined));
    return true;
  }
  return false;
}

// The full fridge, only when asked (scripts section 9).
async function showFridge(p: Participant, chatId: number) {
  const text = await fridgeMessage(p.id, p.time_zone ?? "Europe/Rome");
  if (!text) return sendMessage(chatId, T.fridgeEmpty);
  await logEvent(p.id, "fridge_viewed");
  return sendMessage(chatId, text, undefined, true);
}

// A correction typed without tapping "Something's off": applied to the
// latest receipt if its photo is still available, otherwise sent to Martin.
async function receiptCorrection(p: Participant, chatId: number, text: string) {
  const [r] = await sql`
    select id, telegram_file_id from receipts
    where participant_id = ${p.id} order by received_at desc limit 1`;
  if (r?.telegram_file_id) return processReceipt(p, r.id, { correction: text });
  await sql`
    insert into review_queue (kind, participant_id, receipt_id, note)
    values ('correction', ${p.id}, ${r?.id ?? null}, 'typed correction, photo no longer available')`;
  return sendMessage(chatId, T.totalMismatch);
}
