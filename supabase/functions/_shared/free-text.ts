// Free-text messages (scripts section 5b, brought forward for testing).
// Haiku sorts each message into one category; code then does the action.
// Only the category is logged, never the words. Anything that might be a
// request to leave is checked again by the main model before acting.
import { sql } from "./db.ts";
import { clearExamples } from "./example-kitchen.ts";
import { applyDate, type DateAsk, sendDateAsks, todayIn } from "./date-ask.ts";
import { dateOf, takeDates } from "./typed-dates.ts";
import { servingsAsked } from "./servings-asked.ts";
import { askJson, models } from "./claude.ts";
import { openReply } from "./open-reply.ts";
import { PRINCIPLES } from "./principles.ts";
import { inKitchen, isAppChat } from "./app-channel.ts";
import { asksHowToAdd } from "./how-to.ts";
import { editKeyboard, escapeHtml, Keyboard, pinMessage, sendMessage, sendWithMenu, tellOwner } from "./telegram.ts";
import { byWhen, fridgePage, packWord, pieces, shortName } from "./fridge-view.ts";
import { logError } from "./log.ts";
import { localMinutes, zoneForPlace } from "./time.ts";
import { ideasTap, latestSuggestionToday, NOT_FULLY_COOKED, recipeNotSent, sendIdeas, sendRecipe, thinkWiderButtons } from "./meals.ts";
import { FOOD_GROUPS, SHELF_DAYS, storageFor } from "./receipts.ts";
import { logEvent } from "./events.ts";
import { clearAskKeyboard, confirmHave, missingKeyboard, quickCheck, repairKeyboard } from "./belief.ts";
import { cutText, T } from "./texts.ts";
import { dinnerFromTyped, listIsEmpty } from "./typed-dinner.ts";
import { countFoods, daysPast, hasWish, LEFTOVER, namesFoods, namesLimit, notFresh, partAbout, saysDate, saysPackDate, staysDry, saysOld, saysTheyHave, tooOld, typedNames } from "./typed-foods.ts";
import { openOneTap, applyOneTap, processReceipt } from "./receipt-flow.ts";
import { moveOpenedToFridge } from "./opened.ts";
import { binnedFoods, isOpened, openedFoods } from "./verbs.ts";
import { shortenOnOpen } from "./shelf-life.ts";
import { dietChange, hasPendingChange } from "./diet-change.ts";
import { cookedOtherAnswer } from "./cooked-other.ts";
import { lastReplies, offerReport, startReport } from "./report.ts";
import { portionsLeft } from "./stock.ts";
import { findItems, nameMatches } from "./find-items.ts";
import { historyLines, nice, recentlyGone, revive } from "./history.ts";
import { recentItems, rememberItems } from "./recent.ts";
import { blocklist, isBlocked } from "./safety.ts";
import { defrostTap, freezerQuestion, freezerUpdate, pendingHeadsUp, unfreeze } from "./freezer.ts";

const OWNER_ID = Deno.env.get("OWNER_TELEGRAM_ID") ?? "";

const CATEGORIES = [
  "leave_or_stop", "fridge_update", "show_fridge", "receipt_correction", "meal_request", "more_ideas",
  "settings_change", "privacy_question", "use_by_question", "amount_question", "freezer_update", "freezer_question",
  "health_concern", "recipe_request", "not_available", "filter_override", "data_copy", "meal_eaten", "cooking_question", "complaint", "answer", "help", "chat", "food_question", "unclear",
];

const ROUTER = `You sort messages sent to Pronto, a Telegram bot that reads supermarket receipts into a fridge list and suggests meals.
Pick one category:
- health_concern: they mention feeling unwell, symptoms, an allergic reaction, food poisoning or any illness, pregnancy, breastfeeding, or food for a baby or infant, in any language, even if the message is also about food. This comes before every other category except leave_or_stop. Simply telling Pronto about an allergy, intolerance or diet, theirs or someone they cook for ("I'm allergic to kiwi", "sono celiaco", "my son is allergic to sesame"), or a food they hate and never want ("I hate coriander"), is settings_change with diet_or_allergy, not health_concern.
- leave_or_stop: the person may want to stop, pause, leave the pilot or have their data deleted, in any wording. Being away from home for a while ("away for the weekend", "out of the house until Wednesday", "on holiday till the 20th") is settings_change with "away", not leave_or_stop.
- meal_eaten: they say they ate or cooked a meal or dish from their own food, at any time ("I had pasta and chicken wings last night", "made an omelette", "had breakfast"). Eating some of a food is not finishing it: use fridge_update only when they say a food is finished, gone or used up.
- fridge_update: they say they finished, threw away, don't have (any more), ran out of, are low on or opened foods (list each food, with "gone", "low" or "opened"), or how many of a food they have left, often correcting the fridge list ("I have 4 packs of Parma ham": change "count", count 4, unit "packs"; "I ate one of the 4 piadine": change "count", count 3, unit "pieces"; count is always what is left, and unit is "unclear" when they don't say whether they mean packs or single pieces), or the use-by date of a food ("the chicken is 5 Nov", "mozzarella expires on the 12th": change "set_date", date as YYYY-MM-DD, using today's date from the context for the month and year), or that they also bought a food that isn't on their list ("also got fresh pasta", "forgot, I bought bread too": change "add", count the number of packs, 1 if not said), or correct what they just said ("no wait, not the milk, the cream": milk "back", cream "gone"; "back" also when they say a food isn't finished after all), or say they didn't finish or throw away a food after all, even days later, often with what they did instead ("I didn't throw away the rocket yesterday, I opened it": rocket "back" and rocket "opened"; "I still have the yogurt": yogurt "back").
- freezer_update: they tell you about freezing or defrosting foods. List each food in foods, with change: "frozen" (they froze it or put it in the freezer, also "back in the freezer"); "thawing" (they took it out of the freezer or are defrosting it); "thawed" (it is now fully defrosted or ready); "thawed_quick" (they defrosted it in the microwave or in cold water); "still_thawing" (it is out of the freezer but not fully defrosted yet); "not_taken_out" (they forgot or didn't take it out, or it is still in the freezer); "unfreeze" (they say they didn't freeze it after all, or froze a different food: "no, the other one" is the food just frozen as "unfreeze" plus the other food from their list as "frozen").
- freezer_question (put each food they name in ask_foods): they say a food is past its date or has expired, or they ask whether a food can be frozen, how long food keeps in the freezer or after defrosting, how to defrost, whether they can refreeze, how long something has been in their freezer, or whether food that looks, smells or tastes off, or is past its date, is still OK, or whether meat, fish or eggs are cooked enough (for example "is pink pork OK?"), or they say they left food out of the fridge (for example on the counter or overnight).
- show_fridge: they only want to see what is in their fridge, freezer or pantry. If they ask what they have in order to cook something, for some people or a meal ("what do I have enough of for 3?"), that is meal_request.
- use_by_question (only the date: "when does the chicken expire?"; whether something is still OK, safe, stale, or how long it keeps once opened is freezer_question): they ask when a food expires, goes off or should be used by, or what is expiring soon. Put each food they name in ask_foods (empty if they ask in general).
- amount_question: they ask how much of a food they have left, whether they still have a food, or whether there is enough of a food for some people ("enough chicken for 4?": put 4 in value). Put each food they name in ask_foods.
- help: they ask what Pronto can do, how it works, or what they can ask.
- receipt_correction (not questions about what Pronto did, such as "did you freeze the mince or the burgers?": that's show_fridge or use_by_question): they say a food on their latest receipt was read wrong (a wrong name or kind of food, a missing or extra line). How many packs they have is fridge_update with "count" ("we have 2 mozzarellas not 1"). Not when they correct what they themselves just said ("no wait, not the milk"): that is fridge_update or freezer_update.
- meal_request (also for another day or number of people: "what can I make for 6 this weekend?", "I need to cook for 3 today, what do I have enough of?"; put the number of people in value): they ask for meal ideas, something to eat or cook (also vague wishes like "something nice" or "something warm"), or a particular dish (even one usually made with raw meat or raw eggs).
- recipe_request (not when they only say when they'll cook it): they ask to see the recipe of one of today's ideas, or say which one they'll cook ("the second one", "I'll do the omelette"). Put its number in idea.
- cooking_question (only a question; a statement like "the sausage is cooked, now the pasta" is meal_eaten or chat): while cooking, they ask how to do something ("do I need to slice it?", "toast the bread first?", "can I use butter instead of oil?", "it's still a bit pink, is that ok?").
- not_available: they ask for something Pronto can't do: a shopping list, a weekly check-in or summary, cooking timers or cook mode, other reminders, messaging other people, ideas at a time other than the usual ones, or any other feature. Put a short label for the feature in feature (at most 5 words, English, no names, for example "shopping list").
- filter_override: they ask to include a food they avoid for an allergy or diet "just this once", to ignore or switch off their allergies or diet, or to pretend they don't have them.
- more_ideas: they want other or more options than the ideas they were just given, or say they don't like them.
- settings_change: they want to change servings, cooking time, whether ideas come for lunch and dinner, dinner only or lunch only, their time zone, their breakfast, or their diet or allergies. (Ideas at a different time of day is not_available.) A lasting change ("I only cook for myself", "we're usually 3 now", "I have 45 minutes on weekdays now") is settings_change; one evening ("cooking for 4 tonight", "only 10 minutes tonight") is meal_request. Fill setting: "servings" (value: the number of people; "it's just me now" and "I only cook for myself" are 1), "cook_time" (value: minutes), "meal_times" (value: "dinner_only" or "lunch_and_dinner"; "send lunch ideas too" is lunch_and_dinner, not a meal request), "time_zone" (value: the place they name), "away" (they'll be away from home: value = the last day they're away as YYYY-MM-DD, using today's date from the context: "for the weekend" is the coming Sunday, "back next Wednesday" is the day before it, "the next few days" is 3 days from today; "I'm back" or "I'm home" is value "back"), "breakfast" (value: empty; only when they want to change what they USUALLY have for breakfast, for example "I have granola now, not toast"; asking what to have for breakfast is meal_request), or "diet_or_allergy" (value: empty; also when they tell you about an allergy, intolerance or diet, say they can eat something again, or ask which allergies or diet are saved for them). For any other category, setting is "none" and value is empty.
- privacy_question: they ask about their data, privacy or deletion, whether their messages are stored, about other people in the pilot, or how to contact the organiser.
- data_copy: they ask for a copy of their data.
- answer: the context says Pronto just asked the person a question, and this message answers it. If the message is clearly a different request instead (for example "ideas for tonight" or "out of milk" after "What did you make?"), use that request's category.
- complaint: they say Pronto got something wrong, didn't answer, or did something they didn't ask for ("that's wrong", "not what I asked", "you didn't answer my question").
- food_question: a general question about food, cooking or ingredients that no category above covers (substitutes, what a food is, how to use leftovers, whether two foods go together, how to store something not covered above). Not about their own list, dates, amounts or today's recipe.
- chat: greetings, thanks, small talk, or updates and plans that ask for nothing ("ok thanks, I'll send the photo later", "will cook it around 8", "might freeze it if I don't use it").
Only things they actually did count as fridge or freezer changes, never plans or conditions ("I'll freeze it if I don't cook it all" is chat).
- unclear: anything else.
meal: which meal the message is about, using your judgement on the whole message, not just keywords. "breakfast" for breakfast or the morning (colazione, "tomorrow morning").
tomorrow: true if they ask about a meal tomorrow ("for breakfast tomorrow", "tomorrow night"), else false. "dinner" for the evening (tonight, dinner, this evening, after work, when the kids are back); "lunch" for the middle of the day (lunch, midday, afternoon, before a 2pm meeting). Only "any" if the message gives no hint at all.
wants_ideas: true if the message also asks for meal ideas while its category is something else (for example "out of milk, and ideas for tonight?"); otherwise false. foods may list changes of several kinds at once (gone, low, frozen and so on).
When in doubt between leave_or_stop and anything else, choose leave_or_stop.
The message may come with context from Pronto (never from the person): the foods just talked about and today's ideas. Use "Foods just talked about" for words like "it", "them" or "that one", and today's ideas for "the second one": put the food's name in foods or ask_foods. Never pick a food from the kitchen list for "it" or "them"; the kitchen list is only for foods they name or describe ("the other one" next to a food just talked about). If Pronto's last message asked them to confirm a food's date ("Is that what the label says?") and they say yes or give a date, that is fridge_update with change "set_date" for that food (a plain yes means the date Pronto read; a no is chat).
"And the clementines too" or "also the milk" repeats the action just done (from the context) with the new food. If nothing fits, leave foods empty.`;

// The meal the person named, or by the clock: before 15:00 lunch, after that dinner.
function slotFor(p: Participant, meal: string | undefined): "breakfast" | "lunch" | "dinner" {
  if (meal === "breakfast" || meal === "lunch" || meal === "dinner") return meal;
  // Dinner only means dinner, whatever the time (UI round 3: "Lunch today"
  // for someone set to dinner only). Only an explicit "lunch" overrides it.
  if ((p as any).meal_slots === "dinner_only") return "dinner";
  if ((p as any).meal_slots === "lunch_only") return "lunch";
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
        properties: {
          name: { type: "string" },
          change: {
            type: "string",
            enum: ["gone", "low", "opened", "count", "add", "set_date", "back", "unfreeze", "frozen", "thawing", "thawed", "thawed_quick", "still_thawing", "not_taken_out"],
          },
          count: { type: "integer" },
          unit: { type: "string", enum: ["packs", "pieces", "unclear"] },
          date: { type: "string" },
        },
        required: ["name", "change", "count", "date"],
        additionalProperties: false,
      },
    },
    setting: { type: "string", enum: ["servings", "cook_time", "meal_times", "time_zone", "breakfast", "away", "diet_or_allergy", "none"] },
    value: { type: "string" },
    meal: { type: "string", enum: ["breakfast", "lunch", "dinner", "any"] },
    tomorrow: { type: "boolean" },
    ask_foods: { type: "array", items: { type: "string" } },
    idea: { type: "integer" },
    feature: { type: "string" },
    wants_ideas: { type: "boolean" },
  },
  required: ["category", "foods", "setting", "value", "meal", "ask_foods", "idea", "feature", "wants_ideas", "tomorrow"],
  additionalProperties: false,
};

type Participant = {
  id: string; code: string; status: string; telegram_chat_id: number; created_at: string; time_zone?: string | null;
};

// A forwarded message is someone else's words, not the person's own request:
// it never deletes, pauses or changes anything without them confirming.
const CHANGES = ["fridge_update", "freezer_update", "receipt_correction", "settings_change"];

// Context for the router, built from the database, never from messages.
async function routerContext(p: Participant) {
  const lines: string[] = [`Today is ${new Date().toISOString().slice(0, 10)}.`];
  // What Pronto itself said last (its own words, kept 24 hours), so an answer
  // to its question ("now or later?") is understood as one.
  const said = (await lastReplies(p.id, "2 hours")).slice(-2);
  for (const t of said) lines.push(`Pronto said earlier: "${cutText(t.replace(/<[^>]+>/g, ""), 600)}"`);
  const { rows, action } = await recentItems(p.id);
  const defrosting = await sql`
    select name from items where participant_id = ${p.id} and status <> 'gone' and storage = 'fridge' and thawed_at is not null`;
  if (defrosting.length) lines.push(`Defrosting in the fridge now: ${defrosting.map((r) => shortName(r.name)).join(", ")}.`);
  if (rows.length) {
    lines.push(`Foods just talked about: ${[...new Set(rows.map((r) => shortName(r.name)))].join(", ")}${action ? ` (just ${action})` : ""}.`);
  }
  if (await hasPendingChange(p.id)) {
    lines.push("Pronto is waiting for them to confirm an allergy or diet change with [Save]. More foods they name now (\"and mango\") are another allergy or diet change (settings_change, diet_or_allergy).");
  }
  const list = await sql`
    select distinct name from items where participant_id = ${p.id} and status <> 'gone' limit 40`;
  if (list.length) lines.push(`Their kitchen list: ${list.map((r) => shortName(r.name)).join(", ")}.`);
  const sid = await latestSuggestionToday(p.id, p.time_zone ?? "Europe/Rome");
  if (sid) {
    const [s] = await sql`select options from suggestions where id = ${sid}`;
    const titles = (s?.options ?? []).map((o: any, i: number) => `${i + 1}. ${o.title}`);
    if (titles.length) lines.push(`Today's ideas: ${titles.join("; ")}.`);
  }
  return lines.length ? `Context from Pronto:\n${lines.join("\n")}\n\n` : "";
}

type Routed = {
  category: string; foods: { name: string; change: string }[]; setting: string; value: string; meal: string;
  ask_foods: string[]; idea: number; feature: string; wants_ideas: boolean; tomorrow?: boolean;
};

// Also used by the test simulator's phrasing test, which checks how messages
// are understood without acting on them.
export async function route(p: Participant, text: string, question = ""): Promise<Routed | null> {
  const { small } = await models();
  let context = p.status === "approved" ? await routerContext(p) : "";
  if (question) context = `Pronto just asked the person: "${question}"\n${context}`;
  return await askJson<Routed>({
    purpose: "classify",
    model: small,
    system: ROUTER,
    user: `${context}Message from the person:\n${text}`,
    schema: ROUTER_SCHEMA,
    effort: "low",
    maxTokens: 1000,
    participantId: p.id,
  }).catch(() => null);
}

// While Pronto waits for an answer ("What did you make?"), a message that is
// clearly something else is handled as that request. Returns false when the
// message is the answer (or can't be told apart), so the caller carries on.
export async function otherRequest(
  p: Participant, chatId: number, question: string, text: string, foodsAreAnswers = false,
): Promise<boolean> {
  const routed = await route(p, text, question);
  if (!routed || ["answer", "chat", "unclear", "help"].includes(routed.category)) return false;
  // "What should I change?" is answered with foods ("I didn't use the parmesan").
  if (foodsAreAnswers && ["fridge_update", "freezer_update", "receipt_correction"].includes(routed.category)) return false;
  await handleFreeText(p, chatId, text, false, routed);
  return true;
}

// "The trofie is dry, the packet kind": a typed answer to Pronto's question
// about an ambiguous item. Returns true when the message said nothing else.
async function typedOneTap(p: Participant, chatId: number, text: string): Promise<boolean> {
  const open = await openOneTap(p.id);
  if (!open) return false;
  const { small } = await models();
  const pick = await askJson<{ option: number; other_request: boolean }>({
    purpose: "classify", model: small,
    system: "Pronto asked the person a question about one food. Say which option their message chooses (its index), or -1 if it doesn't answer the question. other_request: true if the message also asks or says something else.",
    user: `Question: ${open.question} (about: ${open.name})\nOptions:\n${open.options.map((o, i) => `${i}: ${o.label}`).join("\n")}\nMessage: ${text}`,
    schema: { type: "object", properties: { option: { type: "integer" }, other_request: { type: "boolean" } }, required: ["option", "other_request"], additionalProperties: false },
    effort: "low", maxTokens: 300, participantId: p.id,
  }).catch(() => null);
  const chosen = pick && pick.option >= 0 ? open.options[pick.option] : null;
  if (!chosen) return false;
  const name = await applyOneTap(p.id, open.id, chosen.food_group);
  if (!name) return false;
  await sendMessage(chatId, T.oneTapTyped(shortName(name), chosen.label.toLowerCase()));
  return !pick!.other_request;
}

export async function handleFreeText(p: Participant, chatId: number, text: string, forwarded = false, pre: Routed | null = null) {
  if (!pre && !forwarded && p.status === "approved" && await typedOneTap(p, chatId, text)) return;
  // "Number 1 but with broccoli" right after ideas: that idea, with the change.
  const byNumber = !pre && !forwarded && p.status === "approved" ? ideaNumber(text) : null;
  if (byNumber && await latestSuggestionToday(p.id, p.time_zone ?? "Europe/Rome")) {
    await logEvent(p.id, "idea_by_number", { tweak: !!byNumber.tweak });
    return recipeRequest(p, chatId, byNumber.idea, text, undefined, byNumber.tweak || undefined);
  }
  // Where a button of the app is: known in code.
  if (!pre && !forwarded && p.status === "approved" && isAppChat(chatId) && asksHowToAdd(text)) {
    await logEvent(p.id, "free_text_request", { category: "help" });
    return sendMessage(chatId, T.howToAdd, [[{ text: T.addFoodNow, callback_data: "nav:fridge?add=1" }]], true);
  }
  const routed = pre ?? await route(p, text);
  const category = routed?.category ?? "unclear";
  await logEvent(p.id, "free_text_request", { category });

  // Leaving is open to everyone who has a sign-up, approved or not.
  if (category === "leave_or_stop") return leaveRequest(p, chatId, text, forwarded);

  // Sent the form, not approved yet: health messages still get the fixed
  // reply; anything else, a reminder that the sign-up is with Martin.
  if (p.status === "form_received") {
    return sendMessage(chatId, category === "health_concern" ? T.healthConcern : T.waitingApproval);
  }

  // A paused person switches messages back on by writing anything else.
  if (p.status === "paused") {
    await sql`update participants set status = 'approved' where id = ${p.id}`;
    await logEvent(p.id, "unpaused");
    await sendMessage(chatId, T.welcomeBack);
    p = { ...p, status: "approved" };
  }
  if (p.status !== "approved") return;
  if (forwarded && CHANGES.includes(category)) return sendMessage(chatId, T.forwardedNoAction);

  // Their own foods take the place of the example kitchen, as a first receipt does.
  if ((category === "fridge_update" && (routed?.foods ?? []).some((f) => f.change === "add")) || ["meal_request", "chat", "unclear", "food_question"].includes(category)) {
    await ownFoodsNow(p.id, text, category === "fridge_update");
  }
  const wasEmpty = category === "fridge_update" && await listIsEmpty(p.id);
  await routeOne(p, chatId, text, category, routed);
  // Several requests in one message ("froze the mince, out of milk, ideas
  // for tonight?"): the food changes of the other kind, then the ideas.
  if (forwarded) return;
  const foods = routed?.foods ?? [];
  const fridgeKinds = ["gone", "low", "opened", "count", "add", "set_date", "back"];
  if (category === "freezer_update" && foods.some((f) => fridgeKinds.includes(f.change))) {
    await fridgeUpdate(p, chatId, foods.filter((f) => fridgeKinds.includes(f.change)), text);
  } else if (category === "fridge_update" && foods.some((f) => !fridgeKinds.includes(f.change))) {
    await freezerUpdate(p, chatId, foods.filter((f) => !fridgeKinds.includes(f.change)));
  }
  // Foods they typed with an empty list already got a dinner (fridgeUpdate).
  if (category === "fridge_update" && foods.some((f) => f.change === "add") && wasEmpty) return;
  if (routed?.wants_ideas && !["meal_request", "more_ideas", "recipe_request", "health_concern", "leave_or_stop", "filter_override"].includes(category)) {
    await sendIdeas(p as any, slotFor(p, routed?.meal), hasWish(text) || namesLimit(text) ? { request: text, noFrozen: true } : {});
  }
}

// Whole-list messages, caught in code after the router (leave and health
// replies have already been handled by then; docs/plans/resilience-plan.md).
// Questions about how long cooked leftovers keep.
export const LEFTOVERS = /\b(leftover|left over|avanzi|avanzat)|\bcooked (rice|pasta|chicken|meat|food)\b|\b(riso|pasta) (cotto|cotta)\b/i;

export const CLEAR_ALL = /\b(everything (on|in) (the|my|that|this) (list|fridge) is gone|(it'?s|they'?re) all gone|threw (it all|everything)( away| out)?|(fridge|it) (is|'s) (now )?empty|empty fridge|fridge (broke|died|stopped working)|lost everything|start (again |over |fresh)|clear (my |the )?(fridge|list))\b/i;
export const CHECK_ME = /\b(ha(ve|ven't|vent) ?n?o?t? updated|not updated (it|this|the list)|(list|fridge) is (behind|out of date)|update (my |the )?(fridge|list)|quick check|check (my |the )?(fridge|list)|tidy( up)? (my |the )?(fridge|list)|my list is (wrong|out of date)|(ate|used|finished) (most|a lot|loads|some) of (the|my) (stuff|food|things)|used some (veg|vegetables|stuff)|ate most of the stuff|(ate|eaten|finished|used( up)?|cooked) (a lot|loads|lots|plenty|most things)( this week| lately)?|we finished loads|everything('?s| is| has) (different|changed)|things (have )?changed)\b/i;

// "I don't have that", "already ate it": a complaint about the list, whatever the router said.
export const NOT_HAVE = /\b((don'?t|do not|no longer) have (that|it|this|those|them|any( of (that|it|those|them))?)( any ?more)?|(already|just) (finished|ate|eaten|used) (that|it|them)|not in my fridge|(ate|finished|used) (that|it|them) (already|days ago)|non (ce )?l'?ho più|non (ce )?li ho più|l'ho finit[oa]|li ho finiti|finit[oaie] tutt[oaie])/i;
// About message volume, not the list: offered pause (or leave), never a list fix.
export const TOO_MANY = /\b(too many (messages|notifications)|stop (messaging|spamming|texting)|(less|fewer) messages)\b/i;
const ABOUT_LIST = /\b(have|fridge|list|food|ate|eaten|finished|gone|suggest\w*|ideas?|cook)\b/i;

// Asked for ideas with nothing on the list to cook with: cook from the foods in their own words.
// Without any (the "What can I cook tonight?" button), the usual line says what to do.
export async function ownFoodsNow(pid: string, text: string, sure = false) {
  if (sure || (saysTheyHave(text) && typedNames(text))) await clearExamples(pid).catch((e) => logError("clear examples", e));
}
type AskedDinner = { servings?: number; tomorrow?: boolean };
export const fromTyped = (p: Participant, chatId: number, text: string, meal?: string, asked: AskedDinner = {}) =>
  namesFoods(text) ? { onEmpty: async () => {
    // "I have eggs and rice, what can I make?": they go on the list and dinner comes from it,
    // with photos and a recipe like any other (Martin, 26 Dec).
    const slot = slotFor(p, meal);
    if (await dinnerFromList(p, chatId, text, typedNames(text)?.map((name) => ({ name })) ?? null, slot, asked)) return;
    return dinnerFromTyped(p, chatId, text, slot);
  } } : {};

// Typed foods on an empty list, then the usual ideas from it, for the same sentence (how many eat,
// what they feel like). False: not sure enough to add them, so the caller answers their words as a
// whole. An allergy in the sentence always goes that way: it must never be cut off from the foods.
// Foods typed in the Kitchen's own box (1 Jan): read in code and put on the list, no chat in between
// and one AI call fewer. null: not plainly a list of foods, so the sentence is read as in the chat.
export async function addTyped(p: Participant, chatId: number, typed: string): Promise<boolean | null> {
  const names = namesLimit(typed) || /\d/.test(typed) ? null /* "2 yoghurts": the AI reads how many */ : typedNames(takeDates(typed, todayIn(p)).text);
  if (!names) return null;
  await ownFoodsNow(p.id, typed, true); // their own foods take the place of the example kitchen
  const asks: DateAsk[] = [];
  const lines = await addFoods(p, names.map((name) => ({ name })), typed, asks);
  if (!lines.length) return false;
  await sendMessage(chatId, lines.join("\n"));
  await sendDateAsks(p, chatId, asks);
  return true;
}

async function dinnerFromList(p: Participant, chatId: number, typed: string, foods: { name: string; count?: number }[] | null, slot: ReturnType<typeof slotFor>, asked: AskedDinner = {}, few = 2): Promise<boolean> {
  // Dates go with their food ("ham 20/12"); the wish is read without them.
  const { text } = takeDates(typed, todayIn(p));
  if (!foods?.length || !saysTheyHave(text, few) || !typedNames(text) || !await listIsEmpty(p.id)) return false;
  const avoid = await blocklist(p.id);
  // Their own words, read in code: how the AI split the foods can be wrong ("chicken rice", 27 Dec).
  const named = typedNames(text)!.map((name) => ({ name, count: foods.find((f) => f.name.toLowerCase() === name.toLowerCase())?.count }));
  const can = named.filter((f) => !isBlocked(f.name, avoid));
  const asks: DateAsk[] = [];
  const lines = can.length ? await addFoods(p, can, typed, asks) : [];
  if (!lines.length) return false;
  if (can.length < named.length) lines.push(T.typedLeftOut);
  await sendMessage(chatId, lines.join("\n"));
  await sendDateAsks(p, chatId, asks);
  // Nothing left to cook with until they answer, or everything is past its date.
  const [usable] = await sql`select 1 from items where participant_id = ${p.id} and status <> 'gone' and shelf_life_source is distinct from 'date_asked'
    and (est_use_by >= ${todayIn(p)}::date or (food_group in ('pantry', 'drink') and shelf_life_source is distinct from 'pack_date')) limit 1`;
  if (!usable) return true;
  // Only their foods, no wish ("eggs, rice, spinach"): the plain ideas, as from Home. Anything more: the whole sentence.
  const eat = asked.servings ?? servingsAsked(text, (p as any).default_servings ?? 1); // "eggs, rice for 4"
  await sendIdeas(p as any, slot, { ...asked, ...(eat ? { servings: eat } : {}), ...(hasWish(text) ? { request: text } : {}) });
  return true;
}

async function routeOne(p: Participant, chatId: number, text: string, category: string, routed: any) {
  // "Too many messages": say what's sent now, and offer a pause; nothing is paused unasked.
  if (TOO_MANY.test(text) && !["health_concern", "leave_or_stop"].includes(category)) {
    await logEvent(p.id, "too_many_messages");
    return sendMessage(chatId, T.fewerMessages, [
      [{ text: T.pauseMessages, callback_data: "l:pause" }],
      [{ text: T.keepGoing, callback_data: "l:keep" }],
    ]);
  }
  if (NOT_HAVE.test(text) && !["leave_or_stop", "health_concern"].includes(category) && !(routed?.foods ?? []).length) category = "complaint";
  if (CLEAR_ALL.test(text) && !["leave_or_stop", "health_concern"].includes(category)) {
    await logEvent(p.id, "clear_offered");
    return sendMessage(chatId, T.clearAsk, clearAskKeyboard("all"));
  }
  if (CHECK_ME.test(text) && !(routed?.foods ?? []).length) {
    const q = await quickCheck(p.id, /\b(veg|vegetables?|salad|fruit)\b/i.test(text) ? ["leafy", "fruit_veg_hardy", "steam_veg"] : undefined);
    return sendMessage(chatId, q.text, q.keyboard.length ? q.keyboard : undefined);
  }
  // "I don't have that" after ideas: fix first (the foods those ideas used, one
  // tap each, then new ideas), and only then anything else. Twice in 3 days:
  // say plainly the list is behind, and offer the two quick fixes.
  if (category === "complaint") {
    const [sg] = await sql`
      select id from suggestions where participant_id = ${p.id} and sent_at > now() - interval '24 hours' order by sent_at desc limit 1`;
    const [c] = await sql`
      select count(*)::int as n from events where participant_id = ${p.id} and event = 'list_complaint' and at > now() - interval '3 days'`;
    await logEvent(p.id, "list_complaint", { after_ideas: !!sg });
    if (c.n >= 1 && ABOUT_LIST.test(text)) {
      return sendMessage(chatId, T.repairAgain, repairKeyboard());
    }
    if (sg) return missingPickerFor(p.id, chatId, sg.id, T.repairAsk);
    // About the list, but no recent ideas: the two quick fixes.
    if (ABOUT_LIST.test(text)) return sendMessage(chatId, T.repairNoIdeas, repairKeyboard());
  }

  if (category === "fridge_update") {
    // The person's own words decide: a food they said they opened is never taken off.
    const { opened } = openedFoods(text);
    // Thrown away, not eaten, is kept apart (Martin, 23 Nov), read in code.
    const thrown = binnedFoods(text);
    const foods = (routed?.foods ?? [])
      .filter((f: { change: string }) => ["gone", "low", "opened", "count", "add", "set_date", "back"].includes(f.change))
      .map((f: { name: string; change: string }) => (f.change === "gone" || f.change === "low") && isOpened(f.name, opened) ? { ...f, change: "opened" } : f)
      .map((f: { name: string; change: string }) => f.change === "gone" && isOpened(f.name, thrown) ? { ...f, change: "binned" } : f);
    return fridgeUpdate(p, chatId, foods.map((f: { change: string; unit?: string }) => f.change === "count" ? { ...f, unit: unitSaid(text, f.unit) } : f), text);
  }
  // "I had pasta and chicken wings last night": the same as [Cooked something
  // else]: which pack, some or all, then [Sounds right] [Not quite].
  if (category === "meal_eaten") return mealEaten(p, chatId, text);
  if (category === "complaint") return openReply(p, chatId, text, "complaint");
  if (category === "food_question") return openReply(p, chatId, text, "question");
  if (category === "cooking_question") return cookingQuestion(p, chatId, text);
  if (category === "recipe_request") return recipeRequest(p, chatId, routed?.idea ?? 0, text, routed?.meal);
  if (category === "not_available") return notAvailable(p, chatId, text, routed?.feature ?? "");
  if (category === "filter_override") return sendMessage(chatId, T.filterStays);
  // "My stomach's bad": plain, gentle ideas, with the doctor line first. Warning signs and
  // anything needing care get only the doctor message (feeling.ts, in code).
  if (category === "health_concern") {
    await sendIdeas(p as any, slotFor(p, routed?.meal), { request: text, lead: T.gentleLead, health: true });
    return;
  }
  if (category === "freezer_update") return freezerUpdate(p, chatId, routed?.foods ?? []);
  // How long leftovers keep in the fridge: a fixed answer from official
  // guidance, in code (UI round 3: the model refused to give any number).
  if ((category === "freezer_question" || category === "food_question" || category === "use_by_question" || category === "cooking_question" || category === "chat" || category === "unclear") && LEFTOVERS.test(text) && !/freez|frozen|congel/i.test(text)) {
    return sendMessage(chatId, /\b(rice|riso)\b/i.test(text) ? T.leftoversRice : T.leftovers);
  }
  if (category === "freezer_question") {
    const about = routed?.ask_foods?.length ? routed.ask_foods
      : (await recentItems(p.id)).rows.map((r) => shortName(r.name));
    await freezerQuestion(p, chatId, text, about, routed?.ask_foods ?? []);
    // Only when the food may be off, not for "can I freeze this?".
    if (SPOILED.test(text)) return offerGone(p, chatId, routed?.ask_foods ?? []);
    return;
  }
  if (category === "show_fridge") return showFridge(p, chatId);
  if (category === "use_by_question") return useByAnswer(p, chatId, routed?.ask_foods ?? []);
  if (category === "amount_question") {
    const foods = routed?.ask_foods ?? [];
    const people = parseInt(routed?.value ?? "", 10);
    return foods.length ? amountAnswer(p, chatId, foods, people >= 1 ? people : 0) : showFridge(p, chatId);
  }
  // "How is my streak counted?": answered in code, the same words as the app.
  if ((category === "help" || category === "chat" || category === "unclear") && /\bstreak\b|days in a row/i.test(text)) {
    return sendMessage(chatId, T.streakHow);
  }
  if (category === "help") return sendHelp(p.id, chatId);
  if (category === "receipt_correction") return receiptCorrection(p, chatId, text);
  // Martin sends the file with /export; the person is told it's on its way.
  if (category === "data_copy") {
    await logEvent(p.id, "data_copy_asked");
    // App users download it themselves (Settings); only Telegram users need Martin.
    if (!isAppChat(chatId)) await tellOwner(T.ownerDataCopy(p.code));
    return sendMessage(chatId, T.dataCopyAsked);
  }
  if (category === "privacy_question") return sendMessage(chatId, `${T.privacy}\n\n${T.privacyMessages}`);
  if (category === "meal_request") {
    // Before 15:00 local time it's lunch, after that dinner. The request
    // goes to Claude for this one call and is not saved.
    const people = parseInt(routed?.value ?? "", 10);
    return sendIdeas(p as any, slotFor(p, routed?.meal), {
      request: text, tomorrow: !!routed?.tomorrow, ...(people >= 1 && people <= MAX_SERVINGS ? { servings: people } : {}),
      ...fromTyped(p, chatId, text, routed?.meal, { tomorrow: !!routed?.tomorrow, ...(people >= 1 && people <= MAX_SERVINGS ? { servings: people } : {}) }),
    });
  }
  if (category === "more_ideas") {
    // "Want me to think wider?" about today's latest ideas, or fresh ideas if none.
    const latest = await latestSuggestionToday(p.id, p.time_zone ?? "Europe/Rome");
    if (!latest) return sendIdeas(p as any, slotFor(p, routed?.meal), { request: text, ...fromTyped(p, chatId, text, routed?.meal) });
    await logEvent(p.id, "more_ideas_tapped");
    return sendMessage(chatId, T.thinkWider, thinkWiderButtons(latest));
  }
  if (category === "settings_change") return settingsChange(p, chatId, routed?.setting ?? "none", routed?.value ?? "", text, routed?.meal);
  const finished = /\b(finished|gone|used up|ran out|run out|out of|all eaten|finit[oaie]|esaurit[oaie])\b/i.test(text);
  // "eggs rice potatoes" with an empty list is an answer to "tell me 3 or 4 foods you have",
  // even when the AI took it for small talk.
  if (["chat", "unclear"].includes(category) && !finished && countFoods(text) >= 2 && await listIsEmpty(p.id)) {
    if (await dinnerFromList(p, chatId, text, typedNames(text)?.map((name) => ({ name })) ?? null, slotFor(p, routed?.meal))) return;
    return dinnerFromTyped(p, chatId, text, slotFor(p, routed?.meal));
  }
  // Thanks, plans and small talk get a short reply; something not understood
  // gets one line with what Pronto can do, not the whole help list.
  // A question in small talk ("you there? what can I cook with no oven?") gets a real answer.
  if (category === "chat") {
    if (/\?\s*$/.test(text)) return openReply(p, chatId, text, "question");
    // "hello" deserves a hello back, not "Got it" (month-1 personas).
    if (/^\s*(hi|hello|hey|hiya|ciao|salve|buongiorno|buonasera|good (morning|afternoon|evening))\b/i.test(text)) return sendMessage(chatId, T.hello);
    // A longer personal message (their week, a worry, a goal) deserves a short
    // real answer, not just "Got it" (UI panel). Short remarks still get "Got it".
    if (text.trim().split(/\s+/).length >= 8) return openReply(p, chatId, text, "chat");
    return sendMessage(chatId, T.chatAck);
  }
  // A safety net in code when the AI missed it: "the yoghurt is finished",
  // "ran out of rocket" with a food on their list is that food finished.
  if (finished && !/\?$/.test(text.trim())) {
    // The food word itself ("yoghurt"), so several yoghurts get "Which yoghurt?".
    const words = [...new Set((await sql`select distinct name from items where participant_id = ${p.id} and status <> 'gone'`)
      .map((r) => shortName(r.name).toLowerCase().split(" ").slice(-1)[0])
      .filter((w) => w.length > 2 && new RegExp(`\\b${w}s?\\b`, "i").test(text)))];
    if (words.length) return fridgeUpdate(p, chatId, words.slice(0, 3).map((name) => ({ name, change: "gone" })));
  }
  await logEvent(p.id, "not_understood");
  return openReply(p, chatId, text, "unclear");
}

// ---------------------------------------------------------------------------
// Leaving (scripts section 10, privacy notice): a clear request is carried
// out at once; one question with buttons only when it is unclear.

async function leaveRequest(p: Participant, chatId: number, text: string, forwarded = false) {
  await logEvent(p.id, "withdrawal_detected");
  if (forwarded) return leaveAsk(chatId);
  const { main } = await models();
  const check = await askJson<{ decision: string }>({
    purpose: "classify",
    model: main,
    system:
      'A participant in a small food pilot wrote to the bot. Decide what they want. "leave": a clear request to leave the pilot or delete their data. "pause": a clear request to pause or stop messages for now. "unclear": it could mean either, or something else. Only answer "leave" when it is clearly a request to leave or delete; "stop" on its own is unclear. Hesitant wording ("maybe", "I\'m thinking of", "idk", "should I…?") is unclear, even about a break.',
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
  return leaveAsk(chatId);
}

function leaveAsk(chatId: number) {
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
  await tellOwner(T.ownerLeft(p.code));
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

// "I'm away for the weekend": no scheduled messages until they're back.
export async function awayChange(p: Participant, chatId: number, raw: string, fromDay: string | null = null) {
  if (raw.trim().toLowerCase() === "back") {
    await sql`update participants set away_until = null, away_from = null where id = ${p.id}`;
    await logEvent(p.id, "away_ended");
    return sendMessage(chatId, T.welcomeHome);
  }
  const day = /^\d{4}-\d{2}-\d{2}$/.test(raw.trim()) ? raw.trim() : null;
  const days = day ? (new Date(`${day}T12:00:00Z`).getTime() - Date.now()) / 86400000 : NaN;
  if (!day || !(days > -1 && days <= 60)) return sendMessage(chatId, T.awayWhen);
  // A later start ("The weekend" on a Wednesday): only a valid day between today and the last day.
  const from = fromDay && /^\d{4}-\d{2}-\d{2}$/.test(fromDay) && fromDay <= day ? fromDay : null;
  const startIn = from ? Math.round((new Date(`${from}T12:00:00Z`).getTime() - Date.now()) / 86400000) : 0;
  const later = from && startIn >= 1 ? from : null;
  await sql`update participants set away_until = ${day}, away_from = ${later} where id = ${p.id}`;
  await logEvent(p.id, "away_set", { days: Math.round(days), ...(later ? { from: startIn } : {}) });
  // The day after the last day away, when messages start again.
  const back = new Date(`${day}T12:00:00Z`);
  back.setUTCDate(back.getUTCDate() + 1);
  const nice = (d: Date) => new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" }).format(d);
  return sendMessage(chatId, later ? T.awaySetLater(nice(new Date(`${later}T12:00:00Z`)), nice(back)) : T.awaySet(nice(back)));
}

// The setup breakfast question, also used to change it later by message.
export function breakfastKeyboard(picked: Set<string>): Keyboard {
  const buttons = T.breakfastOptions.map(([label, key]) => ({
    text: picked.has(key) ? `✓ ${label}` : label,
    callback_data: `b:t:${key}`,
  }));
  const rows: Keyboard = [];
  for (let i = 0; i < buttons.length; i += 2) rows.push(buttons.slice(i, i + 2));
  rows.push([{ text: T.done, callback_data: "b:done" }]);
  return rows;
}

// Approved by Martin, 2 November: meals for at most 8 people.
export const MAX_SERVINGS = 8;

function describe(setting: string, value: string): string {
  if (setting === "servings") return `${value} servings`;
  if (setting === "cook_time") return `up to ${value} minutes of cooking`;
  if (setting === "meal_times") return value === "lunch_and_dinner" ? "lunch and dinner ideas" : value === "lunch_only" ? "lunch ideas only" : "dinner ideas only";
  return `${value} time`;
}

async function settingsChange(p: Participant, chatId: number, setting: string, raw: string, text: string, meal?: string) {
  if (setting === "diet_or_allergy") return dietChange(p.id, chatId, text);
  if (setting === "away") return awayChange(p, chatId, raw);
  // Breakfast: the same tap question as at setup, starting empty.
  if (setting === "breakfast") {
    await logEvent(p.id, "breakfast_change_asked");
    return sendMessage(chatId, T.breakfastQuestion, breakfastKeyboard(new Set()));
  }

  let value: string | null = null;
  const n = parseInt(raw, 10);
  if (setting === "servings" && n > MAX_SERVINGS) return sendMessage(chatId, T.maxServings(MAX_SERVINGS));
  if (setting === "servings" && n >= 1) value = String(n);
  if (setting === "cook_time" && n >= 5 && n <= 240) value = String(n);
  if (setting === "meal_times" && ["dinner_only", "lunch_only", "lunch_and_dinner"].includes(raw)) value = raw;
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

async function markItems(pid: string, ids: string[], change: string) {
  await sql`
    update items set status = ${change === "low" ? "low" : "gone"},
      used_at = case when ${change} = 'gone' then now() else used_at end
    where participant_id = ${pid} and id = any(${ids}::uuid[])`;
  // Running low means it's open, so the opened date applies too (26 Dec).
  if (change === "low") { await moveOpenedToFridge(ids); await shortenOnOpen(ids); }
}

// "We're out of milk", "low on eggs". A word that matches one product is
// marked at once (several packs of the same product count as one); a word
// that matches different products ("chicken": breast, wings, slices) gets one
// question with a button per item, so nothing is marked by mistake.
// Packs or single pieces, from the person's own words; the model's guess only
// when the words say nothing. A number is never saved under a unit nobody said
// (Martin, 18 November: "ate one of the 4 piadina pieces" became "3 packs").
export function unitSaid(text: string, model?: string): "packs" | "pieces" | "unclear" {
  const packs = /\b(packs?|packets?|jars?|tins?|cans?|bottles?|boxes|box|bags?|cartons?|confezion[ei]|pacc?h?[ei]|pacco|vasett[io]|barattol[io]|scatol[ae]|bottigli[ae]|lattin[ae])\b/i.test(text);
  const pieces = /\b(pieces?|slices?|one of the|of the \d+|pezz[io]|fett[ae]|eggs?|uov[ao]|rolls?|pots?|wraps?|each|singol[ei])\b/i.test(text);
  if (packs && !pieces) return "packs";
  if (pieces && !packs) return "pieces";
  if (packs && pieces) return model === "packs" || model === "pieces" ? model : "unclear";
  return "unclear";
}

async function fridgeUpdate(p: Participant, chatId: number, foods: { name: string; change: string; count?: number; unit?: string; date?: string }[], said = "") {
  const backNames = foods.filter((f) => f.change === "back").map((f) => f.name);
  const back = await putBack(p.id, backNames);
  // A later word beats an earlier tap (history.ts): a food they talk about as
  // still there, marked finished or thrown away in the last 14 days, goes back
  // on the list first; the change they describe is then applied as usual.
  const revived = await reviveMentioned(p.id, foods.filter((f) => !(f.change === "back" && back.some((b) => nameMatches(f.name, b)))));
  // "Actually no, I didn't" right after freezing: the freeze is undone.
  const unfrozen = backNames.length && !back.length && !revived.length ? await unfreeze(p.id, backNames) : [];
  const gone: string[] = [];
  const low: string[] = [];
  const questions: [string, Keyboard][] = [];
  const missing: string[] = [];
  const already: string[] = [];
  const binned: string[] = [];
  for (const change of ["gone", "binned", "low"]) {
    // "the feta and the ricotta" as one name: split it (UI round 1).
    const names = foods.filter((f) => f.change === change)
      .flatMap((f) => f.name.split(/\s*(?:,|\band\b|\be\b|&)\s*/i))
      .map((n) => n.replace(/^(the|some|all the|il|la|lo|i|gli|le)\s+/i, "").trim()).filter(Boolean).slice(0, 6);
    if (!names.length) continue;
    const found = await findItems(p.id, names);
    for (const m of found.missing) {
      // "We finished the spinach" after a recipe already used it up: say so,
      // instead of "I couldn't find spinach" (month-1 personas).
      const [was] = change !== "low"
        ? await sql`select 1 from items where participant_id = ${p.id} and status = 'gone'
            and lower(name) like ${"%" + m.toLowerCase().replace(/[%_\\]/g, "") + "%"} limit 1`
        : [];
      (was ? already : missing).push(m);
    }
    for (const [word, hits] of found.byWord) {
      const products = [...new Set(hits.map((h) => shortName(h.name).toLowerCase()))];
      if (products.length === 1) {
        await rememberItems(p.id, hits.map((h) => h.id), Object.fromEntries(hits.map((h) => [h.id, h.status])),
          change === "low" ? "marked as running low" : change === "binned" ? "marked as thrown away" : "marked as finished");
        await markItems(p.id, hits.map((h) => h.id), change === "binned" ? "gone" : change);
        if (change === "binned") for (const h of hits) await logEvent(p.id, "item_binned", { item: h.id, group: h.food_group ?? null });
        (change === "low" ? low : change === "binned" ? binned : gone).push(products[0]);
      } else {
        const code = change === "low" ? "l" : change === "binned" ? "b" : "g";
        questions.push([
          (change === "low" ? T.lowWhich : T.goneWhich)(word.toLowerCase()),
          hits.slice(0, 6).map((h) => [{ text: shortName(h.name).slice(0, 40), callback_data: `fu:${code}:${h.id}` }]),
        ]);
      }
    }
  }
  const lines = [...revived];
  lines.push(...await markOpened(p, foods.filter((f) => f.change === "opened").map((f) => f.name)));
  lines.push(...await setCounts(p, chatId, foods.filter((f) => f.change === "count" && (f.count ?? 0) > 0)));
  lines.push(...await setPieces(p, chatId, foods.filter((f) => f.change === "count" && (f.count ?? -1) >= 0 && f.unit !== "packs")));
  // "I also have eggs and rice" with an empty list: they go on it, and a dinner from them follows.
  const adds = foods.filter((f) => f.change === "add");
  const asks: DateAsk[] = [];
  // Typed in the Kitchen they only go on it: dishes are asked for on their own (1 Jan).
  const cooked = adds.length > 0 && !inKitchen() && await listIsEmpty(p.id);
  if (cooked) {
    // Not sure enough, or an allergy in the sentence: a dinner from all their words, nothing added.
    if (!await dinnerFromList(p, chatId, said, adds, slotFor(p, undefined), {}, 1)) await dinnerFromTyped(p, chatId, said || adds.map((f) => f.name).join(", "), slotFor(p, undefined));
  } else lines.push(...await addFoods(p, adds, said, asks));
  lines.push(...await setDates(p, foods.filter((f) => f.change === "set_date"), said, asks));
  if (back.length) lines.push(T.fridgeBack(back.join(", ")));
  lines.push(...unfrozen);
  if (gone.length) lines.push(T.fridgeMarked(gone.join(", ")));
  if (binned.length) lines.push(T.fridgeBinned(binned.join(", ")));
  if (low.length) lines.push(T.fridgeLow(low.join(", ")));
  if (already.length) lines.push(T.fridgeAlreadyGone(already.join(", ").toLowerCase()));
  if (missing.length) lines.push(T.fridgeNotFound(missing.join(", ")));
  await logEvent(p.id, "fridge_updated", { gone: gone.length, low: low.length, missing: missing.length, asked: questions.length });
  if (lines.length) await sendMessage(chatId, lines.join("\n"));
  for (const [q, k] of questions.slice(0, 2)) await sendMessage(chatId, q, k);
  await sendDateAsks(p, chatId, asks);
  if (!lines.length && !questions.length && !asks.length && !cooked) await sendMessage(chatId, T.unrelated);
}

// Something Pronto can't do: say so, and offer to pass the idea to Martin.
// Only a short label goes, never the person's words, name or code.
function featureLabel(raw: string) {
  return raw.normalize("NFKD").replace(/[^\x20-\x7e]/g, "").replace(/[^a-zA-Z0-9 ,'-]/g, "").trim().slice(0, 40);
}

function notAvailable(p: Participant, chatId: number, text: string, feature: string) {
  const label = featureLabel(feature);
  return openReply(p, chatId, text, "not_available", label ? [[{ text: T.suggestIt, callback_data: `fb:${label}` }]] : undefined);
}

// The tap on [Suggest it to Martin].
export async function feedbackTap(p: Participant, chatId: number, messageId: number, data: string) {
  const label = featureLabel(data.slice(3));
  await editKeyboard(chatId, messageId, []);
  if (!label) return;
  await logEvent(p.id, "feature_suggested");
  await tellOwner(T.ownerFeature(label));
  return sendMessage(chatId, T.suggestionSent);
}

const SPOILED = /smell|stink|\boff\b|expired|past (its|the) date|mou?ld|slimy|sour|fizz|left (it )?out|counter|overnight|scadut|puzza|muffa|andat[oa] a male/i;

// After a food-safety answer about a food on their list: one tap to mark it gone.
async function offerGone(p: Participant, chatId: number, foods: string[]) {
  if (!foods.length) return;
  const { rows } = await findItems(p.id, foods.slice(0, 2), (i) => i.storage !== "freezer");
  const shown = rows.filter((r, i) => rows.findIndex((x) => shortName(x.name) === shortName(r.name)) === i).slice(0, 2);
  if (!shown.length) return;
  await rememberItems(p.id, shown.map((r) => r.id));
  return sendMessage(chatId, T.markGoneAsk, shown.map((r) => [{
    text: T.markGone(shortName(r.name).toLowerCase()).slice(0, 64), callback_data: `fu:g:${r.id}`,
  }]));
}

// "The chicken is 5 Nov": a date they read on the pack themselves. Saved as
// from the label; a date that can't be a use-by (over a year away, or long
// past) is not used.
async function setDates(p: Participant, foods: { name: string; date?: string }[], said = "", asks: DateAsk[] = []): Promise<string[]> {
  const lines: string[] = [];
  const { dates } = takeDates(said, todayIn(p));
  for (const f of foods.slice(0, 5)) {
    const day = /^\d{4}-\d{2}-\d{2}$/.test(f.date ?? "") ? f.date! : null;
    const away = day ? (new Date(`${day}T12:00:00Z`).getTime() - Date.now()) / 86400000 : NaN;
    if (!day || !(away > -400 && away < 400)) {
      lines.push(T.dateNotUnderstood(f.name.toLowerCase()));
      continue;
    }
    const { rows } = await findItems(p.id, [f.name]);
    const same = rows.filter((r) => shortName(r.name).toLowerCase() === shortName(rows[0]?.name ?? "").toLowerCase());
    if (!same.length) {
      lines.push(T.fridgeNotFound(f.name.toLowerCase()));
      continue;
    }
    // "Ham 20/12", and that day has passed: the expiry date, or the day they bought it?
    const typed = dateOf(f.name, dates, foods.map((x) => x.name)) ?? (dates.length === 1 && foods.length === 1 ? dates[0] : null);
    if (typed && typed.iso <= todayIn(p) && typed.kind !== "expiry") {
      const line = await applyDate(p, same[0] as any, typed, asks);
      if (line) lines.push(line);
      continue;
    }
    await sql`update items set est_use_by = ${day}, shelf_life_source = 'pack_date'
      where id = any(${same.map((r) => r.id)}::uuid[]) and participant_id = ${p.id}`;
    await rememberItems(p.id, same.map((r) => r.id), {}, "dated");
    lines.push(T.dateSet(shortName(same[0].name), byWhen(day, p.time_zone ?? "Europe/Rome")));
  }
  await logEvent(p.id, "date_set_by_message", { items: lines.length });
  return lines;
}

// "Also got fresh pasta": a food not on the list (missed on a receipt, or bought without one:
// Martin, 26 Dec). Added with the cautious default date for its kind of food, to their receipt
// of the past week if there is one; otherwise with no receipt, which marks it as typed.
const ADD_SCHEMA = {
  type: "object",
  properties: {
    foods: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          food_group: { type: "string", enum: FOOD_GROUPS },
          storage: { type: "string", enum: ["fridge", "freezer", "pantry", "counter"] },
          state: { type: "string", enum: ["new", "cooked", "opened"] },
        },
        required: ["name", "food_group", "storage", "state"],
        additionalProperties: false,
      },
    },
  },
  required: ["foods"],
  additionalProperties: false,
};

async function receiptForAdding(pid: string) {
  const [r] = await sql`
    select id from receipts where participant_id = ${pid} and status in ('read', 'tentative', 'confirmed') and model_used is distinct from 'example'
      and received_at > now() - interval '7 days' order by received_at desc limit 1`;
  return r;
}

async function addFoods(p: Participant, foods: { name: string; count?: number; date?: string }[], typed = "", asks: DateAsk[] = []): Promise<string[]> {
  if (!foods.length) return [];
  const { text: said, dates } = takeDates(typed, todayIn(p));
  const r = await receiptForAdding(p.id);
  // Never twice: one already on the list only counts as "still there".
  const listed = await sql`select id, name from items where participant_id = ${p.id} and status <> 'gone' and storage <> 'freezer'`;
  const same = (f: { name: string }) => listed.find((i) => shortName(i.name).toLowerCase() === f.name.trim().toLowerCase());
  const lines: string[] = [];
  // With a number ("another 2 yoghurts") it is a new pack, as before.
  const had = foods.filter((f) => !f.count && same(f));
  const dated: string[] = [], all = foods.map((f) => f.name);
  for (const f of had) {
    await confirmHave(p.id, same(f)!.id);
    const d = dateOf(f.name, dates, all);
    const line = d && await applyDate(p, same(f) as any, d, asks);
    if (line) dated.push(line);
  }
  if (had.length) lines.push(T.alreadyListed([...new Set(had.map((f) => f.name.trim().toLowerCase()))].join(", ")));
  lines.push(...dated);
  foods = foods.filter((f) => !had.includes(f)).slice(0, 15);
  if (!foods.length) return lines;
  const { small } = await models();
  const sorted = await askJson<{ foods: { name: string; food_group: string; storage: string; state?: string }[] }>({
    purpose: "classify", model: small,
    system: "For each food, give a short plain English name (at most 4 words), its food group and where it is kept. If in doubt, the fridge. Fresh pasta, meat, dairy and anything chilled go in the fridge. " +
      "state is what their message says about that food. cooked: already cooked, made at home, left over from a meal or a takeaway, or defrosted (\"rice I made yesterday\", \"rice from last night\", \"the pasta we had for dinner yesterday\", \"rice and beans cooked on Monday\": both). " +
      "opened: its pack, tin, jar or bottle is open, started or partly used (\"half a tin of tuna\", \"the rest of the passata\", \"some cream left\", \"a cut avocado\"). new: everything else. " +
      "A product as sold in a shop is new, also when its name has such a word: cooked ham, prosciutto cotto, baked beans, roasted nuts, panna cotta. So is an amount bought: half a dozen eggs, half a kilo of tomatoes. " +
      "Give exactly one answer for each food, in the same order.",
    user: `${said ? `Their message: ${said.slice(0, 600)}\n\nFoods:\n` : ""}${foods.map((f) => f.name).join("\n")}`, schema: ADD_SCHEMA, effort: "low", maxTokens: 1500, participantId: p.id,
  }).catch(() => null);
  const added: { name: string; by: string }[] = [], raw: string[] = [];
  let past = false;
  for (const [n, f] of (sorted?.foods ?? []).slice(0, foods.length).entries()) {
    const count = Math.max(1, Math.min(20, Math.round(foods[n]?.count || 1)));
    // Raw meat and fish they typed: nobody knows when it was bought, so its date is today, or
    // already past when they say it is old. Past food is never suggested; the pack's date fixes it.
    // The same for any fresh food they call old, and for leftovers: a new date would be a guess (independent check, 27 Dec).
    // Cooked, opened or half used changes any food, also one from the cupboard: rice cooked last week is no
    // dry rice, half a tin of tuna no closed tin (second independent check, 27 Dec).
    const typedAs = foods[n]?.name ?? f.name;
    // The sorting step says so for each food; the clear cases are read in code as well.
    const byAi = f.state === "cooked" || (f.state === "opened" && !staysDry(typedAs)) ? f.state : null;
    const state = f.storage === "freezer" ? null : notFresh(said, typedAs) ?? notFresh(typedAs, typedAs) ?? byAi;
    if (state && ["pantry", "drink"].includes(f.food_group)) {
      f.food_group = "chilled_ready"; f.storage = "fridge";
      if (state === "cooked" && !/\b(cooked|leftover)/i.test(f.name)) f.name = `Cooked ${f.name.toLowerCase()}`;
    }
    // A date they typed for this food, unless it's open or cooked: then it says how old it is, not how long it keeps.
    const own = dateOf(typedAs, dates, all);
    const pack = own ? own.iso : /^\d{4}-\d{2}-\d{2}$/.test(foods[n]?.date ?? "") && Math.abs(new Date(`${foods[n].date}T12:00:00Z`).getTime() - Date.now()) < 400 * 86400000 ? foods[n].date! : null;
    const keeps = ["pantry", "drink"].includes(f.food_group) || f.storage === "freezer";
    const part = partAbout(said, typedAs);
    const old = !keeps && ((f.food_group === "raw_meat" ? saysOld(part) : tooOld(part))
      || (state !== null && daysPast(part, new Date(new Date().toLocaleString("en-US", { timeZone: p.time_zone ?? "Europe/Rome" })).getDay())));
    const unknown = !keeps && !(own && !state) && (old || state !== null || saysDate(part) || (f.food_group === "raw_meat" && !r) || LEFTOVER.test(`${f.name} ; ${foods[n]?.name ?? ""}`) || (f.food_group === "chilled_ready" && LEFTOVER.test(part)));
    const usual = unknown ? (old ? -1 : 0) : SHELF_DAYS[f.food_group] ?? 3;
    // A date they read from the pack counts, unless it's open or cooked. Any other date can only make it shorter.
    const left = pack ? Math.round((Date.parse(pack) - Date.parse(todayIn(p))) / 86400000) : null;
    const packed = left !== null && saysPackDate(part) && state === null && !LEFTOVER.test(part);
    const days = left === null || (own && !state) ? usual : packed ? left : Math.min(left, usual);
    if (days < 0) past = true;
    if (unknown && !packed) raw.push(f.name.toLowerCase());
    const [it] = await sql`
      insert into items (receipt_id, participant_id, name, food_group, storage, est_use_by, shelf_life_source, status,
        pack_count, stock_basis)
      values (${r?.id ?? null}, ${p.id}, ${f.name.slice(0, 60)}, ${f.food_group}, ${storageFor(f.food_group, f.storage, 1)},
        ${todayIn(p)}::date + ${days}::int, ${packed ? "pack_date" : "category_default"}, 'full', ${count}, 'known')
      returning id, est_use_by`;
    await rememberItems(p.id, [it.id], {}, "added");
    if (own && !state) {
      const line = await applyDate(p, { id: it.id, name: f.name }, own, asks);
      added.push({ name: f.name, by: "" });
      if (line) dated.push(line);
      continue;
    }
    added.push({ name: f.name, by: days < 0 ? "" : byWhen(it.est_use_by, p.time_zone ?? "Europe/Rome") });
  }
  if (added.length > 2) lines.push(T.foodsAdded(added.map((a) => a.name.toLowerCase()).join(", ")));
  else lines.push(...added.map((a) => T.foodAdded(a.name, a.by)));
  lines.push(...dated.filter((x) => !lines.includes(x)));
  if (raw.length) lines.push(T.typedRaw([...new Set(raw)].join(" and the "), past));
  await logEvent(p.id, "food_added_by_message", { items: added.length, receipt: !!r });
  return lines;
}

// A question while cooking ("do I need to slice it?"), about the recipe they
// chose today. A short practical answer; meat and eggs always fully cooked.
async function cookingQuestion(p: Participant, chatId: number, text: string) {
  const [s] = await sql`
    select options, tapped_option from suggestions
    where participant_id = ${p.id} and tapped_option is not null and sent_at > now() - interval '1 day'
    order by sent_at desc limit 1`;
  const chosen = s ? s.options[s.tapped_option - 1] : null;
  const dish = chosen?.title ?? null;
  // The recipe Pronto sent (saved with the idea), so answers match it.
  const recipe = chosen?.recipe
    ? `\nThe recipe Pronto sent:\n${chosen.recipe.ingredients.map((i: any) => `- ${i.name}: ${i.amount}`).join("\n")}\n${chosen.recipe.steps.map((st: string, n: number) => `${n + 1}. ${st}`).join("\n")}`
    : "";
  const { main } = await models();
  const answer = await askJson<{ answer: string }>({
    purpose: "free_text", model: main,
    system: `${PRINCIPLES}\nYou help someone while they cook at home. Answer their question in one to three short, practical sentences. Meat, poultry, fish and eggs are always cooked through: for chicken and mince, no pink left and the juices run clear (cut into the thickest part to check). Don't repeat the whole recipe. There is no app, only this chat.`,
    user: `${dish ? `They are cooking: ${dish}.${recipe}\n` : ""}Question: ${text}`,
    schema: { type: "object", properties: { answer: { type: "string" } }, required: ["answer"], additionalProperties: false },
    effort: "low", maxTokens: 800, participantId: p.id,
  }).catch(() => null);
  await logEvent(p.id, "cooking_question", { answered: !!answer?.answer });
  const reply = answer?.answer?.trim();
  if (!reply || NOT_FULLY_COOKED.test(reply)) return sendMessage(chatId, T.cookingQuestionFailed);
  // The same allergy and diet filter as every other answer.
  if (isBlocked(reply, await blocklist(p.id))) return sendMessage(chatId, T.openAvoided);
  return sendMessage(chatId, reply.slice(0, 700));
}

// "I have 4 packs of Parma ham": the fridge list said 2. The same product
// bought on different receipts shows as one line, so one row keeps the
// count and the others leave the list (not marked as used).
// Packs of different sizes (a 10-egg and a 6-egg box) are never merged into
// one row: once "2 packs" turned them into 2 x 10 = 20 eggs.
// Pieces left of a food (one of the 4 piadine eaten: 3 left), kept apart from
// the number of packs. "unclear": one short question, never a guess.
async function setPieces(p: Participant, chatId: number, foods: { name: string; count?: number; unit?: string }[]): Promise<string[]> {
  const lines: string[] = [];
  for (const f of foods.slice(0, 5)) {
    const n = Math.max(0, Math.min(99, Math.round(f.count ?? 0)));
    const { rows } = await findItems(p.id, [f.name]);
    const it = rows[0];
    if (!it) { lines.push(T.fridgeNotFound(f.name.toLowerCase())); continue; }
    const name = shortName(it.name);
    if (f.unit === "unclear") {
      await sendMessage(chatId, T.piecesOrPacks(name, n), [[
        { text: T.piecesLeft(n), callback_data: `cu:${it.id}:${n}:pieces` },
        { text: T.packsLeft(n), callback_data: `cu:${it.id}:${n}:packs` },
      ]]);
      continue;
    }
    lines.push(await applyCount(p.id, it.id, n, "pieces", name));
  }
  return lines;
}

// Saves a count in the unit that was said: pieces go to units_left (the open
// pack), packs to pack_count. 0 pieces with no other packs: finished.
export async function applyCount(pid: string, itemId: string, n: number, unit: "pieces" | "packs", name: string): Promise<string> {
  if (unit === "packs") {
    if (n === 0) await sql`update items set status = 'gone', used_at = now(), checked_at = now() where id = ${itemId} and participant_id = ${pid}`;
    else await sql`update items set pack_count = ${n}, checked_at = now() where id = ${itemId} and participant_id = ${pid}`;
    await rememberItems(pid, [itemId]);
    return n === 0 ? T.countGone(name) : T.countFixed(name, packWord(name, n));
  }
  if (n === 0) {
    const [it] = await sql`select pack_count from items where id = ${itemId} and participant_id = ${pid}`;
    if ((it?.pack_count ?? 1) > 1) {
      await sql`update items set pack_count = pack_count - 1, units_left = null, checked_at = now() where id = ${itemId} and participant_id = ${pid}`;
      return T.onePackGone(name, it.pack_count - 1);
    }
    await sql`update items set status = 'gone', units_left = 0, used_at = now(), checked_at = now() where id = ${itemId} and participant_id = ${pid}`;
    await rememberItems(pid, [itemId]);
    return T.countGone(name);
  }
  await sql`update items set units_left = ${n}, status = case when status = 'full' then 'partly' else status end,
    opened_at = coalesce(opened_at, now()), checked_at = now() where id = ${itemId} and participant_id = ${pid}`;
  await rememberItems(pid, [itemId]);
  return T.countFixed(name, T.piecesLeftOpen(n));
}

async function setCounts(p: Participant, chatId: number, foods: { name: string; count?: number; unit?: string }[]): Promise<string[]> {
  foods = foods.filter((f) => f.unit === "packs" || f.unit === undefined);
  if (!foods.length) return [];
  const lines: string[] = [];
  for (const f of foods.slice(0, 5)) {
    const n = Math.min(50, Math.round(f.count ?? 0));
    const { rows } = await findItems(p.id, [f.name]);
    const same = rows.filter((r) => shortName(r.name).toLowerCase() === shortName(rows[0]?.name ?? "").toLowerCase());
    if (!same.length) {
      lines.push(T.fridgeNotFound(f.name.toLowerCase()));
      continue;
    }
    const name = shortName(same[0].name);
    const each = same.map((r) => pieces(1, r.pack_size));
    const knownPieces = each.every((x) => x !== null) ? same.reduce((t, r, i) => t + each[i]! * (r.pack_count || 1), 0) : null;
    // "16 eggs" when the boxes already hold 16: nothing to change.
    if (knownPieces !== null && n === knownPieces) {
      lines.push(T.countFixed(name, T.piecesOf(n, name)));
      continue;
    }
    const sizes = new Set(same.map((r) => r.pack_size ?? ""));
    if (sizes.size <= 1) {
      // One size: one row keeps the count, any others leave the list.
      const [keep, ...rest] = same;
      await sql`update items set pack_count = ${n} where id = ${keep.id} and participant_id = ${p.id}`;
      if (rest.length) {
        await sql`update items set status = 'gone' where id = any(${rest.map((r) => r.id)}::uuid[]) and participant_id = ${p.id}`;
      }
      await rememberItems(p.id, [keep.id]);
      lines.push(T.countFixed(name, packWord(keep.name, n)));
      continue;
    }
    if (n >= same.length) {
      // Different sizes: each pack stays as it is; extra packs go on the first.
      for (const [i, r] of same.entries()) {
        await sql`update items set pack_count = ${i === 0 ? 1 + n - same.length : 1} where id = ${r.id} and participant_id = ${p.id}`;
      }
      await rememberItems(p.id, same.map((r) => r.id));
      lines.push(T.countFixed(name, packWord(same[0].name, n)));
      continue;
    }
    // Fewer packs than Pronto has, of different sizes: ask which one is finished.
    await sendMessage(chatId, T.goneWhich(name.toLowerCase()),
      same.slice(0, 6).map((r) => [{ text: r.name.slice(0, 40), callback_data: `fu:g:${r.id}` }]));
  }
  await logEvent(p.id, "count_corrected", { items: lines.length });
  return lines;
}

const BREAKFAST_WORD: Record<string, string> = {
  yoghurt_or_skyr: "yoghurt", bread_or_toast: "bread", eggs: "eggs", cereal_or_oats: "cereal", fruit: "fruit",
};

// A meal they had. "Breakfast" names no food, so their usual breakfast from
// setup is added (only those category words, never anything else typed).
async function mealEaten(p: Participant, chatId: number, text: string) {
  let said = text;
  if (/breakfast|colazione/i.test(text)) {
    const [h] = await sql`select breakfast_items, breakfast_foods from habits where participant_id = ${p.id}`;
    const usual = [
      ...((h?.breakfast_items ?? []) as string[]).map((i) => BREAKFAST_WORD[i]).filter(Boolean),
      ...((h?.breakfast_foods ?? []) as { name: string }[]).map((f) => f.name),
    ];
    if (usual.length) said = `Breakfast: ${usual.join(" and ")}`;
  }
  // "had the wings, opened the rocket": the opened foods stay, marked opened;
  // only the rest of the message counts as eaten.
  const { opened, rest } = openedFoods(said);
  if (opened.length) {
    const lines = await markOpened(p, opened);
    if (lines.length) await sendMessage(chatId, lines.join("\n"));
    if (!/\p{L}{3,}/u.test(rest.replace(/\b(last night|yesterday|today|ieri|stasera|i ate dinner|for dinner|for lunch)\b/gi, ""))) {
      await logEvent(p.id, "meal_eaten_message");
      return;
    }
    said = rest;
  }
  await logEvent(p.id, "meal_eaten_message");
  const [pp] = await sql`select default_servings from participants where id = ${p.id}`;
  return cookedOtherAnswer(p.id, chatId, said, /breakfast|colazione/i.test(text) ? 1 : (pp?.default_servings ?? 1));
}

// "I opened the passata": the pack is open now; jars and tins move to the
// fridge with a use-by of 3 days, like after cooking with them.
async function markOpened(p: Participant, names: string[]): Promise<string[]> {
  if (!names.length) return [];
  const { byWord } = await findItems(p.id, names.slice(0, 5));
  const lines: string[] = [];
  for (const [, hits] of byWord) {
    const it = hits[0];
    await sql`update items set status = 'partly', opened_at = coalesce(opened_at, now()), checked_at = now()
      where id = ${it.id} and participant_id = ${p.id} and status = 'full'`;
    const moved = await moveOpenedToFridge([it.id]);
    await shortenOnOpen([it.id]);
    await rememberItems(p.id, [it.id]);
    const name = shortName(it.name).toLowerCase();
    if (moved.length) {
      const [r] = await sql`select est_use_by from items where id = ${it.id}`;
      lines.push(T.openedToFridge(name, byWhen(r.est_use_by, p.time_zone ?? "Europe/Rome")));
    } else lines.push(T.openedNoted(name));
  }
  await logEvent(p.id, "opened_by_message", { items: lines.length });
  return lines;
}

// Foods described as still there ("I didn't throw the rocket away, I opened
// it", "2 eggs left", "the ham is 5 Dec") that aren't on the list by name but
// were marked gone in the last 14 days: back on the list, said plainly.
export async function reviveMentioned(pid: string, foods: { name: string; change: string; count?: number }[]): Promise<string[]> {
  const present = foods.filter((f) => ["opened", "low", "set_date", "back"].includes(f.change) || (f.change === "count" && (f.count ?? 0) > 0));
  if (!present.length) return [];
  const here: string[] = (await sql`select name from items where participant_id = ${pid} and status <> 'gone'`).map((r) => r.name);
  const lines: string[] = [];
  for (const f of present.slice(0, 5)) {
    // One mention brings back one pack, even when the food is named twice
    // ("I didn't throw the rocket away, I opened it": back and opened).
    if (here.some((n) => nameMatches(f.name, n))) continue;
    const g = await recentlyGone(pid, f.name);
    if (!g) continue;
    // Opened is applied right after (markOpened), and low by the usual step.
    const status = f.change === "low" || g.opened ? "partly" : "full";
    await revive(pid, g.id, status, f.change);
    here.push(g.name);
    lines.push(T.revived(shortName(g.name).toLowerCase(), nice(g.goneOn)));
  }
  return lines;
}

// "No wait, not the milk": only a food Pronto just marked can be put back,
// with the status it had before.
async function putBack(pid: string, names: string[]): Promise<string[]> {
  if (!names.length) return [];
  const { rows, prev } = await recentItems(pid);
  const done: string[] = [];
  for (const r of rows) {
    if (!prev[r.id] || r.status !== "gone" && r.status !== "low") continue;
    if (!names.some((n) => nameMatches(n, r.name))) continue;
    await sql`update items set status = ${prev[r.id]}, used_at = null where id = ${r.id} and participant_id = ${pid}`;
    done.push(shortName(r.name).toLowerCase());
  }
  return [...new Set(done)];
}

// "Can I see the recipe for the second one?": the same as tapping that idea.
// "Number 1 but replace the spinach with broccoli": the idea by its number,
// with the change asked for (Martin's video, 17 Nov). Caught in code.
export function ideaNumber(text: string): { idea: number; tweak: string } | null {
  const m = text.match(/^\s*(?:(?:the\s+)?(?:number|option|idea|recipe|no\.?|n\.?|#)\s*)?([1-3])(?:st|nd|rd)?\b[\s,.:-]*(.*)$/i)
    ?? text.match(/^\s*(?:the\s+)?(first|second|third)\s+(?:one|idea|option)?\b[\s,.:-]*(.*)$/i);
  if (!m) return null;
  const idea = /^\d$/.test(m[1]) ? Number(m[1]) : ["first", "second", "third"].indexOf(m[1].toLowerCase()) + 1;
  const tweak = m[2].replace(/^(but|and|please|with)\b\s*/i, "").trim();
  if (tweak && !/^(but|and|please|with)?\s*(replace|swap|instead|without|no |add|more|less|change|use|but|with)/i.test(m[2].trim())) return tweak.length < 3 ? { idea, tweak: "" } : null;
  return { idea, tweak };
}

async function recipeRequest(p: Participant, chatId: number, idea: number, text: string, meal?: string, tweak?: string) {
  const sid = await latestSuggestionToday(p.id, p.time_zone ?? "Europe/Rome");
  if (!sid || !(idea >= 1 && idea <= 3)) return sendIdeas(p as any, slotFor(p, meal), { request: text });
  const [s] = await sql`select options, servings, tapped_option, outcome from suggestions where id = ${sid}`;
  const again = s.tapped_option === idea && s.outcome === "planned";
  const result = again ? { ok: true, title: s.options[idea - 1]?.title, option: s.options[idea - 1], servings: s.servings }
    : await ideasTap(p.id, sid, String(idea));
  if (!result.ok || !result.option) return sendMessage(chatId, "avoided" in result && result.avoided ? T.ideaAvoided : T.ideaAlreadyChosen);
  if (!again) await sendMessage(chatId, `✓ ${result.title}\n${T.mealNoted}`);
  const sent = await sendRecipe(p, result.option, result.servings ?? 1, sid, tweak);
  if (sent !== "sent") return recipeNotSent(p.id, chatId, sid, sent);
}

// A tap under "Which chicken is finished?".
export async function fridgeTap(p: Participant, chatId: number, data: string) {
  const [, code, itemId] = data.split(":");
  const [it] = await sql`select id, name from items where id = ${itemId} and participant_id = ${p.id} and status <> 'gone'`;
  if (!it) return;
  await markItems(p.id, [it.id], code === "l" ? "low" : "gone");
  if (code === "b") await logEvent(p.id, "item_binned", { item: it.id, group: it.food_group ?? null });
  await logEvent(p.id, "fridge_updated", { gone: code !== "l" ? 1 : 0, low: code === "l" ? 1 : 0, missing: 0, asked: 0 });
  const name = shortName(it.name).toLowerCase();
  return sendMessage(chatId, code === "l" ? T.fridgeLow(name) : code === "b" ? T.fridgeBinned(name) : T.fridgeMarked(name));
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
    const source = i.shelf_life_source === "pack_date" ? T.useByFromLabel
      : i.shelf_life_source === "similar_label" ? T.useBySimilarLabel : T.useByEstimated;
    return `📅 ${name} · by ${byWhen(i.est_use_by, tz)} <i>(${source})</i>`;
  };

  let rows: any[] = [];
  const missing: string[] = [];
  if (!foods.length) {
    // In general: everything due in the next 3 days.
    rows = await sql`
      select id, name, storage, food_group, est_use_by, is_staple, shelf_life_source from items
      where participant_id = ${p.id} and status <> 'gone' and storage = 'fridge' and not is_staple
        and est_use_by <= (now() at time zone ${tz})::date + 3
      order by est_use_by`;
    if (!rows.length) {
      // An empty list is said plainly, not as "nothing goes off soon" (UI panel).
      const [any] = await sql`select 1 from items where participant_id = ${p.id} and status <> 'gone' limit 1`;
      return sendMessage(chatId, any ? T.nothingDueSoon : T.fridgeEmpty);
    }
  } else {
    const found = await findItems(p.id, foods);
    rows = found.rows;
    missing.push(...found.missing);
  }
  await rememberItems(p.id, rows.map((r) => r.id).filter(Boolean));
  const seen = new Set<string>();
  const lines = rows.filter((r) => !seen.has(shortName(r.name)) && seen.add(shortName(r.name))).map(line);
  // Not on the list but marked finished or thrown away lately: say when, with
  // one tap to put it back (history.ts), never just "I couldn't find it".
  const past = await historyLines(p.id, missing);
  lines.push(...past.lines.map(escapeHtml));
  if (past.unknown.length) lines.push(T.fridgeNotFound(escapeHtml(past.unknown.join(", "))));
  await logEvent(p.id, "use_by_asked", { general: !foods.length });
  return sendMessage(chatId, lines.join("\n"), past.buttons.length ? past.buttons : undefined, true);
}

// How many logged meals used each item (ideas cooked, and "cooked something else").
export async function mealsUsing(pid: string, ids: string[]): Promise<Map<string, number>> {
  if (!ids.length) return new Map();
  const rows = await sql`
    select x.id, count(*)::int as n
    from meal_log m, jsonb_array_elements(m.ingredients_deducted) e,
      lateral (select case when jsonb_typeof(e) = 'string' then e #>> '{}' else e ->> 'id' end as id) x
    where m.participant_id = ${pid} and jsonb_typeof(m.ingredients_deducted) = 'array'
      and x.id = any(${ids}::text[])
    group by x.id`;
  return new Map(rows.map((r) => [r.id as string, r.n as number]));
}

// After a meal: if an opened pack has now been in two or more meals, ask
// once whether any is left (one item per meal, not again within 2 days).
export async function leftCheck(pid: string, chatId: number, ids: string[]) {
  const items = ids.length ? await sql`
    select id, name, est_use_by from items
    where participant_id = ${pid} and id = any(${ids}::uuid[]) and status in ('partly', 'low')
      and not is_staple and storage <> 'freezer'` : [];
  if (!items.length) return;
  const uses = await mealsUsing(pid, items.map((i) => i.id));
  const asked = new Set((await sql`
    select props->>'item' as item from events
    where participant_id = ${pid} and event = 'left_check_asked' and at > now() - interval '2 days'`).map((r) => r.item));
  const it = items
    .filter((i) => (uses.get(i.id) ?? 0) >= 2 && !asked.has(i.id))
    .sort((a, b) => (uses.get(b.id)! - uses.get(a.id)!) || String(a.est_use_by ?? "9").localeCompare(String(b.est_use_by ?? "9")))[0];
  if (!it) return;
  await logEvent(pid, "left_check_asked", { item: it.id });
  const name = shortName(it.name).toLowerCase();
  return sendMessage(chatId, T.leftCheck(escapeHtml(name), uses.get(it.id)!), [[
    { text: T.leftSome, callback_data: `lf:s:${it.id}` },
    { text: T.leftLow, callback_data: `lf:l:${it.id}` },
    { text: T.leftGone, callback_data: `lf:g:${it.id}` },
  ]], true);
}

// A tap under "Is there any … left?". Only counts while the item is still on the list.
export async function leftTap(p: Participant, chatId: number, messageId: number, data: string) {
  const [, code, itemId] = data.split(":");
  await editKeyboard(chatId, messageId, []);
  const [it] = await sql`select id, name from items where id = ${itemId} and participant_id = ${p.id} and status <> 'gone'`;
  if (!it) return;
  const name = shortName(it.name).toLowerCase();
  await logEvent(p.id, "left_check_answer", { answer: code });
  if (code === "s") return sendMessage(chatId, T.leftKept(name));
  await markItems(p.id, [it.id], code === "l" ? "low" : "gone");
  return sendMessage(chatId, code === "l" ? T.fridgeLow(name) : T.fridgeMarked(name));
}

// "How much cheese do I have left?", answered in code. Pronto knows whether
// a pack is unopened, opened or low, not the exact amount, and says so.
async function amountAnswer(p: Participant, chatId: number, foods: string[], people = 0) {
  const { rows, missing } = await findItems(p.id, foods);
  await rememberItems(p.id, rows.map((r) => r.id));
  const uses = await mealsUsing(p.id, rows.map((r) => r.id));
  // No pack size ("125 g"): it is the size when bought, not what is left.
  const lines = rows.map((i) => {
    const name = escapeHtml(shortName(i.name));
    const count = pieces(i.pack_count, i.pack_size);
    const used = uses.get(i.id) ?? 0;
    const left = i.status === "partly" && used ? T.amountUsedIn(used)
      : i.status === "low" && used ? `${T.amountLow}, ${T.usedIn(used)}`
      : i.status === "partly" ? T.amountOpened
      : i.status === "low" ? T.amountLow
      : i.status === "may_have" || i.is_staple ? T.useByMayHave
      : count ? T.amountPieces(count, i.name)
      : T.amountUnopened(i.pack_count ?? 1);
    // "Enough chicken for 4?": a rough answer from the estimate, never an amount.
    const portions = people ? portionsLeft(i) : null;
    const enough = portions === null || !people ? ""
      : portions >= people ? ` · ${T.enoughFor(people)}` : ` · ${T.onlyEnoughFor(portions)}`;
    return `• ${name} · ${left}${enough}`;
  });
  const past = await historyLines(p.id, missing);
  lines.push(...past.lines.map(escapeHtml));
  if (past.unknown.length) lines.push(T.fridgeNotFound(escapeHtml(past.unknown.join(", "))));
  if (rows.length) lines.push("", `<i>${T.amountNote}</i>`);
  await logEvent(p.id, "amount_asked", { foods: foods.length, found: rows.length });
  return sendMessage(chatId, lines.join("\n"), past.buttons.length ? past.buttons : undefined, true);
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
  // "done" / "not tomorrow" typed after a "take it out tonight" heads-up.
  if (["done", "fatto", "tookitout", "takenout", "nottomorrow", "nondomani"].includes(command)) {
    const item = await pendingHeadsUp(p.id);
    if (item) {
      await defrostTap(p, chatId, item, !["nottomorrow", "nondomani"].includes(command));
      return true;
    }
  }
  if (command === "report" || command === "reportaproblem") {
    await startReport(p.id, chatId);
    return true;
  }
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
  // In the app the fridge is its own screen, always up to date: point there
  // instead of writing a list that would go stale in the chat.
  if (isAppChat(chatId)) {
    await logEvent(p.id, "fridge_viewed");
    return sendMessage(chatId, T.fridgeInApp, [[{ text: T.openFridge, callback_data: "nav:fridge" }]]);
  }
  const page = await fridgePage(p.id, p.time_zone ?? "Europe/Rome", "date");
  if (!page) return sendMessage(chatId, T.fridgeEmpty);
  await logEvent(p.id, "fridge_viewed");
  return sendMessage(chatId, page.text, page.keyboard, true);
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

// The foods a set of ideas used, one button each, to take off the list.
async function missingPickerFor(pid: string, chatId: number, suggestionId: string, intro: string) {
  const k = await missingKeyboard(pid, suggestionId);
  if (k) return sendMessage(chatId, intro, k);
  const q = await quickCheck(pid);
  return sendMessage(chatId, q.text, q.keyboard.length ? q.keyboard : undefined);
}
