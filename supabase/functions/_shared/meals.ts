// Meal ideas (scripts section 5, basic version for Release 1).
// 1. Code removes every fridge item the person must not have (safety.ts).
// 2. Claude gets only the safe items, numbered, and picks by number.
// 3. Code checks every option again: only listed items (plus salt, pepper,
//    oil and water), nothing blocked in its title or reason, no raw meat.
// 4. The option using the most urgent item comes first and is marked.
import { stored } from "./stored.ts";
import { nameOf, tastesLine } from "./signup-app.ts";
import { mentionsRefused, refusedFoods } from "./refusals.ts";
import { sql } from "./db.ts";
import { askJson, models } from "./claude.ts";
import { PRINCIPLES } from "./principles.ts";
import { editMessage, escapeHtml, sendMessage } from "./telegram.ts";
import { logEvent } from "./events.ts";
import { moveOpenedToFridge } from "./opened.ts";
import { defrostCandidate } from "./freezer.ts";
import { T } from "./texts.ts";
import { allergenWords, blocklist, isBlocked, littleHeat } from "./safety.ts";
import { HOT_POINTS, isHot } from "./dislikes.ts";
import { FOOD_STYLES, foodWord, mealPush, SHOP_STYLES, type PushDish } from "./meal-push.ts";
import { closest, pairOf, plainFood, tierOf } from "./starter-pick.ts";
import { mustStay, namesLimit } from "./limits.ts";
import { extraFood } from "./recipe-only.ts";
import { type FullRecipe, readyRecipe } from "./ready-recipe.ts";
import { atHome, cantWords, fitsWish, readAs, usable, type Wish, wishAsk } from "./wish.ts";
import { PHOTO_SEEN } from "./photo-seen.ts";
import { foodsNamed, saidLimits } from "./typed-foods.ts";
import { quickTastePoints, withTastes, type Tastes } from "./quick-taste.ts";
import { pairPoints } from "./meal-pairs.ts";
import { decrypt } from "./crypto.ts";
import { portionsLeft, recipeUses, stockQuestion, useUp } from "./stock.ts";
import { beliefs, confirmGone, confirmHave, ideasCheck, missingButton, questionBudget } from "./belief.ts";
import { dueSoon, expiryLine } from "./expiry.ts";
import { feed, isAppChat, withPush } from "./app-channel.ts";
import { cut, ideasPush, type Push } from "./push-text.ts";
import { byWhen, shortName } from "./fridge-view.ts";
import { logError } from "./log.ts";
import { planFor, planLine, today } from "./plan.ts";
import { daysUntil, type Plan } from "./plan-core.ts";
import { freezeButtons } from "./freezer.ts";
import { canCook, dishFits, kitchenLine, stepsFit, stepsLine, toolsOf } from "./equipment.ts";
import { baseLines, cuisinesAsked, foodKeys, pickBase, recipeText, skeletonLines, foodLabel, type KitchenFood, type BaseAsk, type BasePick, type BaseRecipe } from "./base-recipes.ts";
import { dishPhotos, type PhotoRecipe } from "./dish-photo.ts";
import { BRIEF, fitsNeed, namesFeeling, needOf, needsCare, quietReason, suits } from "./feeling.ts";
import { asksForDish, comesBack, isOut as tasteOut, learn, likes, ratingOf, sameDish, tasteLines, tastePoints, type Rated } from "./taste.ts";
import { choose, fastest, lovedCuisines, realMinutes, needs as scoringNeeds, scoringFrom, withGoals, type Answers, type Candidate, type Context, type PastMeal, type Tags, balanceScore } from "./scoring.ts";
import { CUISINES, LABELS } from "./cuisines.ts";
import { cuisineOf, proper, surprises, type SurpriseDish } from "./surprise.ts";
import { isMainDish, wantsSweetOrBreakfast } from "./main-dish.ts";
import { cooksFromFrozen, frozenRecipe, roughMinutes, type Frozen } from "./frozen-ready.ts";
import { servingsAsked } from "./servings-asked.ts";
export { servingsAsked };

type P = {
  id: string; telegram_chat_id: number; time_zone: string | null;
  default_servings: number | null; weekday_cook_minutes: number | null;
};
type Item = {
  id: string; name: string; raw_text: string | null; food_group: string; storage: string;
  est_use_by: Date | null; is_staple: boolean;
};
// What a button asks for besides speed, and the cookbook moods that are really that.
export type Lean = "light" | "filling" | "warm";
const LEAN: Record<Lean, string[]> = { light: ["light", "fresh"], filling: ["filling", "hearty", "comfort"], warm: ["warm"] };
// A protein with a carb is filling, whatever its moods say ("chicken with mash" had none).
export const isLean = (r: Pick<BaseRecipe, "moods" | "protein" | "carb">, l: Lean) => r.moods.some((m) => LEAN[l].includes(m))
  || l === "filling" && !["none", "dairy", undefined].includes(r.protein) && !["none", undefined].includes(r.carb);
export type Option = {
  title: string; emoji: string; minutes: number; reason: string; item_ids: string[];
  uses_urgent: boolean; may_have: string[]; note?: string; hedge?: string;
  to_buy?: { item: string; why: string }[];
  // Scoring facts (meal-scoring design, Martin 2 Dec), kept with the suggestion for the week's memory.
  kind?: string; cuisine?: string; tags?: Tags; balance?: number; use_today?: boolean; score?: number;
  base?: string; // id of the cookbook recipe it was built on, if any
  starter?: boolean; // the one dish of a notification, picked in code; two more are made when it is opened
  english?: string; // a few plain English words for a dish named in another language
  ask?: { id: string; name: string }; // the food Pronto isn't sure they still have: asked on the dish (26 Dec)
  longer?: boolean; // a ready dish that isn't quite the button they tapped, next to at least one that is (1 Jan)
  why?: string; // Surprise me: what makes it one, shown on its photo
  surprise?: boolean; // Surprise me: a real one; the others are only different from what they usually cook
  lean?: Lean; // which button that was; none: Quick, so it takes a bit longer
  asked?: boolean; // made for a special wish ("no nuts, a guest is allergic"): only an idea of the same round may replace it
  out?: boolean; // a food for it is gone and nothing could replace it: never shown again
  recipe?: { ingredients: { name: string; amount: string }[]; steps: string[]; doneness: string; cards?: any[] }; recipe_servings?: number; // written once, kept with the idea
};
type RawOption = {
  title: string; emoji: string; minutes: number; reason: string; ingredients: number[]; to_buy?: { item: string; why: string }[];
  kind?: string; cuisine?: string; veg?: number; protein?: string; carb?: string; fried?: boolean; rich?: boolean;
  base?: string; english?: string;
};

const SYSTEM = `${PRINCIPLES}

Your job now: you suggest home meals from what is already in someone's kitchen.
You get a numbered list of the foods they have, with days left before each should be used, and which are only "may have" (they may have run out).
Always suggest the number of different meals asked for in the input (it says how many), for the given meal and servings, each within the cooking time (a hard limit: never over it). If the list is short, simple meals are fine (for example toast with ham, or an omelette).
Rules:
- The request comes first (Martin, 2 Dec). If a request is given, it is the brief, not a hint: every one of the meals meets every part of it. Read all of it: cuisine ("Asian", "Mexican"), mood or feel ("cosy", "fresh", "comfort food"), time and effort ("10 minutes", "lazy", "no oven"), a food to use or avoid, texture or temperature ("crunchy", "something warm"), occasion ("date night", "after the gym"). "Quick Thai with the chicken" means quick, Thai and chicken, all three. Only the safety rules, the food list and their refusals rank above it.
- If their foods can't make what they asked for properly, still stay as close as honestly possible (for example "Thai-style" with what they have), and say so plainly in that meal's reason ("Thai-style: no fish sauce or lime at home"). Never quietly swap to something else. When one of their foods stands in for a missing one (pasta for noodles, piadina for tortillas), say so in the reason, and the title never names a food they don't have (no "noodles" when it is pasta).
- If the request names a diet (vegan, vegetarian, gluten-free and so on), use only foods that clearly fit it. Where a food's name can't tell (fresh pasta may contain egg, a ready soup may contain dairy), leave it out, or say "check the pack" in the reason.
- Write everything in English, even if the request is in Italian or another language.
- Use only foods from the list, by number, plus salt, pepper, oil and water. Never anything else, unless buying is allowed below; then put each extra food in to_buy. Otherwise to_buy is empty.
- Using food up: if a plan is given, build meals around its main foods for tonight (Pronto plans the whole week so nothing goes off) and use the sides it lists, wherever that fits the request. Without a plan, use the most urgent food (fewest days left) in at least one meal where it fits the request. Using food up never overrides the request, and not every meal needs the same urgent food: spread the main foods across the meals. If a food expires today, at least 2 meals use it wherever it fits the request.
- For lunch and dinner, every meal is a savoury main dish. Never a dessert, sweet, drink, snack, dip, breakfast cereal or porridge, unless the request asks for it. If the foods can't make one, return fewer meals.
- Portions are rough estimates of what is left: the main foods of a meal must have about enough portions for the servings (or be combined so together they do).
- Meat and eggs are always fully cooked: never soft-boiled, jammy, runny or "to your liking". Never suggest raw meat or beef tartare served raw. For dishes usually made with raw egg (tiramisu, mousse, mayonnaise), only an egg-free version or one with cooked eggs, and say so in the title.
- Avoid the recent dishes listed, and the ideas already shown recently, including close variants (the same main food cooked the same way under a new name).
- Variety, inside the request (Martin, 1-2 Dec: ideas felt repetitive and too Italian): the meals are all different kinds of dish (not 4 pasta dishes, not the same base twice), with different cooking methods (pan, oven, simmered, no-cook) and different main foods. Without a cuisine in the request, take them from different cuisines and at most 1 in 4 Italian: Mediterranean, Middle Eastern, Indian, Thai, Chinese, Japanese, Korean, Mexican, French, Spanish, Greek, North African and others, cooked simply with what they have. With a cuisine in the request, all of them are that cuisine, spread across its countries or regions (for "Asian": for example Thai, Japanese, Korean, Indian). Name the dish as it is known (shakshuka, fried rice, bibimbap), never claim an ingredient they don't have. When that name is not English (larb gai, aglio e olio), english is 2 to 6 plain English words saying what it is ("warm minced chicken salad"); otherwise english is "".
- For each meal also give facts about the dish for Pronto's code (never shown to the person): kind (one of: pasta, filled_pasta, gnocchi, risotto, rice, noodles, soup, stew, curry, salad, bowl, stir_fry, eggs, omelette, sandwich, wrap, tacos, flatbread, pizza, toast, tart, pie, tray_bake, roast, grill, burger, meatballs, fritters, skewers, gratin, pancakes, dumplings, porridge, dip, dessert, cutlet, fish_plate, meat_plate, legumes, quesadilla, other); cuisine (the one it truly belongs to; everyday if it belongs to none in particular); veg (0 none, 1 some, 2 half the plate or more); protein (the main one: plant, fish, poultry, egg, dairy, red, processed, none); carb (whole, refined, potato, none); fried (deep or shallow fried, or breaded and fried); rich (a cream, butter or cheese sauce base, or pastry).
- Be creative. Known dishes are welcome, and so are new ones you invent for exactly the foods they have: with only 3 or 4 foods, invent a dish that makes the most of those few rather than a plain fallback. Aim for meals that make them curious to cook tonight.
- Dish names are said plainly: never name what isn't in it ("garlic-free", "dairy-free", "without onion"), except for the raw-egg dishes above.
- title: a short dish name. emoji: one food emoji that fits the dish (for example 🍝 for pasta). reason: one short line that ties the meal to what they asked for and to their kitchen (for example "Ready in 15 minutes, uses your chicken" or "Korean-style, uses the spinach before Friday").
- Do not give medical or nutrition advice.`;

const SCHEMA = {
  type: "object",
  properties: {
    options: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          emoji: { type: "string" },
          minutes: { type: "integer" },
          reason: { type: "string" },
          ingredients: { type: "array", items: { type: "integer" } },
          kind: { type: "string" },
          cuisine: { type: "string", enum: LABELS },
          veg: { type: "integer", enum: [0, 1, 2] },
          protein: { type: "string", enum: ["plant", "fish", "poultry", "egg", "dairy", "red", "processed", "none"] },
          carb: { type: "string", enum: ["whole", "refined", "potato", "none"] },
          fried: { type: "boolean" },
          rich: { type: "boolean" },
          base: { type: "string" },
          english: { type: "string" },
          to_buy: {
            type: "array",
            items: {
              type: "object",
              properties: { item: { type: "string" }, why: { type: "string" } },
              required: ["item", "why"],
              additionalProperties: false,
            },
          },
        },
        required: ["title", "emoji", "minutes", "reason", "ingredients", "to_buy", "kind", "cuisine", "veg", "protein", "carb", "fried", "rich", "base", "english"],
        additionalProperties: false,
      },
    },
  },
  required: ["options"],
  additionalProperties: false,
};

const RAW_WORDS = /\braw\b|\bcrud[oa]\b|tartare|carpaccio/i;
// Dishes usually made with raw egg: allowed only when the idea says the
// eggs are cooked or left out.
export const RAW_EGG = /tiramis|\braw eggs?\b|uova crude|mayonnaise|maionese|zabaglione|eggnog|mousse/i;
export const EGG_SAFE = /egg[- ]free|without eggs?|no eggs?|senza uova|cooked eggs?|pasteuri[sz]ed/i;
// Wording that leaves eggs or meat not fully cooked ("yolks to your liking",
// "runny", "medium-rare"): a recipe with it is rejected and written again.
const UNDERCOOKED =
  /to your liking|runny|soft[- ]?(boiled|yolk|set)|jammy|dippy|sunny[- ]side|over[- ]easy|\brare\b|medium[- ]rare|still pink|slightly pink|a little pink|pink in the (middle|centre|center)/i;
// "until there is no runny egg left" is the safe instruction, not the unsafe
// one, so a negated mention is removed before the check (month-1 personas:
// a fully cooked omelette was blocked for saying "no runny egg").
const NEGATED =
  /\b(?:no|not|never|without|nothing|none|\w+n't)\b(?:\s+(?:longer|any|more|trace|sign|of|the|a|bit|is|are|still|left|liquid|or))*\s+(?:runny|jammy|pink|rare)\b/gi;
export const NOT_FULLY_COOKED = {
  test: (text: string) => UNDERCOOKED.test(text.replace(NEGATED, " ")),
};
export const SERVED_RAW = /\b(serve[sd]?|eat(en)?|enjoy(ed)?)\s+(it\s+)?raw\b|\bcrud[oa]\b|carpaccio/i;

// Open answers (open-reply.ts): raw meat, fish or egg dishes, by name or by
// description. Stricter than the meal filter, because an open answer has no
// food list to check against (independent review, 11 November).
export const RAW_DISH =
  /tartare|tartar\b|carpaccio|\bcrud[oa]\b|sushi|sashimi|ceviche|poke\b|raw (meat|beef|steak|mince|chicken|pork|fish|salmon|tuna|egg|eggs|yolk)/i;

// Whole calendar days in the person's own time zone. Counting hours made a food that
// expires tomorrow look like "today" from early afternoon (fixed 24 Dec).
function daysFrom(d: Date | null, tz: string): number | null {
  const n = daysUntil(d, today(tz));
  return n === null ? null : Math.max(0, n);
}

// Breakfast only on request ("what should I have for breakfast tomorrow?").
export type Slot = "breakfast" | "lunch" | "dinner";

// What the night run gets to work with: the same foods, rules and weights as the ideas in the app.
export type ReadyCand = ReturnType<typeof baseCands>[number] & { pictured: true };
export type NightKitchen = {
  safe: Item[]; blocked: string[]; ctx: Context; scoring: ReturnType<typeof scoringFrom>; tools: string[] | null; servings: number; minutes: number;
  basics: string[]; loved: string[]; ready: ReadyCand[]; waiting: ReadyCand[]; seen: ReadyCand[]; left: (d: Date | null) => number | null; health: number; isOut: (text: string) => boolean;
};

// Sends meal ideas. With scheduled = true, an empty fridge sends nothing
// (low-fridge handling comes in Release 2). Returns true if ideas were sent.
// What they typed, as filters (wish.ts). Null when the small model can't be reached: then code reads what it can and the
// main model makes the dishes.
async function readWish(pid: string, said: string): Promise<Wish | null> {
  try {
    const book = await loadCookbook(), { small } = await models();
    const q = wishAsk([...new Set(book.map((r) => r.cuisine))].sort(), [...new Set(book.map((r) => r.kind))].sort());
    const w = await askJson<Wish>({ purpose: "free_text", model: small, system: q.system, user: said, schema: q.schema, effort: "low", maxTokens: 500, participantId: pid });
    return w ? atHome(w, w.home ? (await nameOf(pid)).country : null) : null;
  } catch (e) { logError("read wish", e); return null; }
}

export async function sendIdeas(
  p: P,
  slot: Slot,
  opts: {
    request?: string; scheduled?: boolean; servings?: number; minutes?: number; longer?: boolean;
    avoid?: string[]; allowBuying?: boolean; tomorrow?: boolean; lead?: string;
    mood?: "anything" | "quick" | "light" | "custom";
    unlike?: boolean; // Surprise me with words of their own: the AI hears what they usually cook
    surprise?: boolean; // Surprise me under Tweak: picked in code (surprise.ts), the AI only as the backup
    lean?: Lean[]; // the Light button, or Lighter, More filling, Something warm under Tweak
    // The dish of the notification they opened: it stays first and two more join it (24 Dec).
    complete?: { id: string; first: Option };
    // Nothing on the list to cook with: do this instead of saying so (foods they typed, typed-dinner.ts).
    onEmpty?: () => Promise<unknown>;
    // One new dish in the place of idea `index` of this suggestion, with no message (26 Dec).
    replace?: { id: string; index: number };
    // The sentence was about changes too ("I froze the mince, ideas?"): frozen food in it isn't a wish.
    noFrozen?: boolean;
    // The foods a notification named (26 Dec): dishes with those, made when it is opened.
    foods?: string[];
    // Hears the line above the dishes, so the ideas screen can show it too (Quick, 31 Dec).
    said?: (line: string) => void;
    // Typed words that get no dishes but one line (the doctor message, "which food should stay out?"): the ideas
    // screen shows it itself. Without this it is sent as a message.
    stop?: (line: string) => void;
    // The chat's router took it for something about health: with no style of food for it, only the doctor message.
    health?: boolean;
    // The night run (night.ts, 30 Dec): works out tomorrow's dishes and sends nothing.
    night?: (k: NightKitchen) => Promise<unknown>;
    // Night run only: 1 before midnight (it cooks tomorrow), 0 after it (that day has begun).
    ahead?: number;
  } = {},
): Promise<boolean> {
  const chatId = p.telegram_chat_id;
  const tz = p.time_zone ?? "Europe/Rome";
  const ahead = opts.night ? opts.ahead ?? 1 : 0; // the night run counts the days from tomorrow
  const daysLeft = (d: Date | null, zone: string) => { const n = daysFrom(d, zone); return n === null ? null : Math.max(0, n - ahead); };
  // A request ("cooking for 3", "only 15 minutes") overrides for this message.
  const servings = opts.servings ?? p.default_servings ?? 1;
  // Breakfast is quick: at most 15 minutes unless they say otherwise.
  const minutes = opts.minutes ?? (slot === "breakfast" ? Math.min(15, p.weekday_cook_minutes ?? 15) : p.weekday_cook_minutes ?? 30);

  // Frozen food waits for the defrosting flow (Release 2). Food past its
  // use-by date is never suggested (pantry food and drinks keep).
  // Items of a receipt waiting for "Same receipt?" are left out.
  const items: Item[] = await sql`
    select i.id, i.name, i.raw_text, i.food_group, i.storage, i.est_use_by, i.is_staple,
      i.pack_size, i.pack_count, i.est_left from items i
    left join receipts r on r.id = i.receipt_id
    where i.participant_id = ${p.id} and i.status <> 'gone' and i.storage <> 'freezer'
      and r.status is distinct from 'needs_review'
      -- Waiting for "expiry date or purchase date?" (date-ask.ts), or past the date they read from the pack: never.
      and i.shelf_life_source is distinct from 'date_asked'
      and (i.est_use_by is null or i.est_use_by >= (now() at time zone ${tz})::date + ${ahead}::int
           or (i.food_group in ('pantry', 'drink') and i.shelf_life_source is distinct from 'pack_date'))
    order by i.est_use_by nulls last`;
  // Several Tweak buttons at once: a dish fits when it is all of them (Martin, 1 Jan).
  const leans: Lean[] = opts.lean?.length ? opts.lean : opts.mood === "light" ? ["light"] : [];
  const button = opts.mood === "quick" || !!leans.length || !!opts.surprise;
  // Typed words are first turned into filters by the small model (Martin, 1 Jan): code looks for the dishes, and the
  // main model only makes the ones that are missing. If it can't be reached, the word lists in code still hold.
  const typed = !!opts.request && !button, own = typed ? opts.request!.replace(/^What I want:\s*/, "") : "";
  const wish = typed && !needsCare(own) ? await readWish(p.id, own) : null;
  // Serious signs count when either of the two readers sees them: the doctor message, never dishes (feeling.ts).
  const feltNeed = !typed || needsCare(own) ? null : wish ? (wish.need === "none" || wish.need === "care" ? null : wish.need) : needOf(own);
  const stopWith = async (line: string) => { if (opts.stop) opts.stop(line); else await sendMessage(chatId, line); return false; };
  if (typed && (needsCare(own) || wish?.need === "care" || opts.health && !feltNeed)) return stopWith(T.healthConcern);
  // Their own avoid list, and what someone at the table can't have according to this request: as code reads it and as
  // the small model does. No dish gets past it, ready or made by the AI.
  const cant = [...saidLimits(opts.request ?? ""), ...cantWords(wish?.cant ?? [])];
  // Someone can't have something, and nothing says what: asked, never guessed.
  if (wish?.cant_unclear && !cant.length) return stopWith(T.whichToLeaveOut);
  const blocked = [...await blocklist(p.id), ...cant];
  // Shown once above the dishes in the app and not stored; in the chat it is the first line.
  const lead0 = feltNeed && !opts.said ? opts.lead ?? T.gentleLead : opts.lead;
  if (feltNeed) opts.said?.(T.gentleLead);
  // Meals they saved as favourites: ideas lean towards them (Martin, 18 Nov).
  const saved: string[] = (await sql`
    select dish_name, max(logged_at) as at from meal_log where participant_id = ${p.id} and favourite and dish_name is not null
    group by dish_name order by at desc limit 10`).map((r) => r.dish_name as string);
  // How they rated the meals they cooked (taste.ts, Martin 24 Dec): 5 and 4 stars bring a dish
  // back after a week, 2 stars push it down, 1 star takes it out for good; the reasons steer the rest.
  const taste = learn(await ratedMeals(p.id));
  const favourites = [...new Set([
    ...taste.rated.filter((r) => comesBack(taste, r)).map((r) => r.title),
    ...saved.filter((t) => { const r = ratingOf(taste, { title: t }); return !r || r.stars >= 3 && r.daysAgo >= 7; }),
  ])].slice(0, 10);
  // Ingredients of a planned meal not yet confirmed as cooked are kept for it.
  const reserved = await reservedItemIds(p.id);
  const filtered = items.filter((i) => !reserved.has(i.id) && !isBlocked(`${i.name} ; ${i.raw_text ?? ""}`, blocked));
  // How sure Pronto is that each food is still there (belief.ts). Runs after
  // the allergy, diet and date filters, and can only remove or hedge a food.
  // Probably-gone foods are never used. Unsure ones only when there's little
  // else, and then the idea says "if you still have".
  const belief = await beliefs(p.id);
  // Foods they said no to in this request ("not pasta"): left out entirely (refusals.ts).
  const refused = refusedFoods(opts.request ?? "");
  const notRefused = (i: { name: string; raw_text: string | null }) => !refused.length || !mentionsRefused(`${i.name} ${i.raw_text ?? ""}`, refused);
  const known = filtered.filter((i) => belief.get(i.id)?.belief !== "probably_gone" && notRefused(i));
  const firm = known.filter((i) => ["sure", "probably"].includes(belief.get(i.id)?.belief ?? "sure"));
  const firmFresh = firm.filter((i) => !["pantry", "drink"].includes(i.food_group) && !i.is_staple);
  let safe = firmFresh.length >= 4 ? firm : known;
  // A food the person names ("what can I cook with the rocket?") is always
  // offered, hedged if Pronto is unsure (UI round 4: rocket was left out).
  // Not when the sentence names something someone can't have ("my guest is allergic to peanuts"):
  // that food could be the one to keep out (27 Dec). The AI still gets the whole sentence.
  // "Something light and fresh" is the Light button: no food is named in it.
  const asked = button || opts.noFrozen || namesLimit(opts.request ?? "") ? "" : (opts.request ?? "").toLowerCase();
  const askedFor = asked ? known.filter((i) => asksFor(asked, i.name)) : opts.foods?.length ? known.filter((i) => opts.foods!.includes(i.id)) : [];
  // A frozen food they ask for ("a quick recipe with the shrimp") is used too,
  // as if defrosted, and the message asks if it is (Martin, 17 Nov). Same
  // allergy and diet filter in code as every other food.
  const frozenAsked: Item[] = [];
  if (asked && !askedFor.length && !opts.noFrozen) {
    const frozen: Item[] = await sql`
      select id, name, raw_text, food_group, storage, est_use_by, is_staple, pack_size, pack_count, est_left
      from items where participant_id = ${p.id} and status <> 'gone' and storage = 'freezer'
        and shelf_life_source is distinct from 'date_asked' and not (shelf_life_source is not distinct from 'pack_date' and est_use_by < (now() at time zone ${tz})::date)`;
    for (const i of frozen) {
      if (isBlocked(`${i.name} ; ${i.raw_text ?? ""}`, blocked) || !notRefused(i)) continue;
      if (asksFor(asked, i.name)) frozenAsked.push(i);
    }
    askedFor.push(...frozenAsked);
  }
  if (askedFor.length) safe = [...askedFor.filter((i) => !safe.includes(i)), ...safe];
  const askedIds = new Set(askedFor.map((i) => i.id));
  const unsureIds = new Set([...known, ...frozenAsked].filter((i) => belief.get(i.id)?.belief === "unsure").map((i) => i.id));

  // "Tartare with a raw yolk", "steak rare": said plainly once, instead of
  // ideas that quietly ignore the request (month-1 personas).
  if (opts.request && /\b(raw|rare|medium[- ]rare|tartare|carpaccio|runny|crud[oa]|sushi)\b/i.test(opts.request)) {
    await sendMessage(chatId, T.cookedThroughOnly);
  }
  if (!safe.length) {
    if (opts.replace || opts.night) return false;
    if (await sendFrozen(p, slot, servings, tz, blocked, opts)) return true;
    if (opts.onEmpty) { await opts.onEmpty(); return false; }
    if (!opts.scheduled) await sendMessage(chatId, await whyNothing(p.id, tz, blocked));
    return false;
  }

  // Breakfast is never built around raw meat or fish, however urgent.
  const urgent = safe.filter((i) => !i.is_staple && i.est_use_by && !(slot === "breakfast" && i.food_group === "raw_meat"))[0] ?? null;
  const recent = await sql`
    select dish_name from meal_log
    where participant_id = ${p.id} and logged_at > now() - interval '3 days' and dish_name is not null`;
  // Ideas shown in the last 2 days, so the next ones are new (titles only).
  const shownAt = (await sql`
    select options, sent_at from suggestions where participant_id = ${p.id} and sent_at > now() - interval '2 days'
    order by sent_at desc limit 6`.catch(() => [] as any[]))
    .flatMap((r: any) => (r.options ?? []).map((o: any) => ({ title: String(o.title ?? ""), at: new Date(r.sent_at ?? 0).getTime() }))).filter((x) => x.title).slice(0, 18);
  const shown = shownAt.map((x) => x.title);
  // The use-up plan (plan-core.ts, Martin 18 Nov): tonight's ideas are built
  // around foods that keep the whole week working. Not for breakfast, and not
  // when they asked about a particular food.
  // How they feel, read as a style of food (feeling.ts, Martin 18 Dec). Then what needs
  // using up doesn't lead: plain food that suits them does.
  const plan: Plan | null = slot !== "breakfast" && !askedFor.length && !feltNeed
    ? await planFor(p as any, safe as any).catch((e) => { logError("plan", e); return null; })
    : null;
  const planIds = new Set((plan?.tonight ?? []).map((i) => i.id));

  // Weighted scoring with a memory of the week (meal-scoring design, Martin 2 Dec).
  // The onboarding answers (24 Dec): cuisines they love, how they feel about cooking, and their goals.
  const answers: Answers & { basics?: string[] } = stored((await sql`select assessment from participants where id = ${p.id}`.catch(() => [] as any[]))[0]?.assessment) ?? {};
  const loved = lovedCuisines(answers.cuisines);
  // What they cook with (Martin, 28 Dec): a hard rule, like the time. null = they haven't said.
  const tools = toolsOf(answers);
  // The quick taste answers and "a little spice is fine" (24 Dec): used here in code, never sent to the AI.
  const tastesNow: Tastes = await tastesOf(p.id);
  const mild = await littleHeat(p.id).catch(() => false);
  const bookNow = tastesNow.picks?.length ? new Map((await loadCookbook()).map((r) => [r.id, r])) : new Map<string, BaseRecipe>();
  const extraPoints = (x: { title: string; kind?: string; cuisine?: string; minutes?: number; tags?: Tags }, moods?: string[]) =>
    (mild && isHot(x.title, moods) ? HOT_POINTS : 0) + (specific ? 0 : quickTastePoints(tastesNow, x) + pairPoints(tastesNow.picks, bookNow, { ...x, minutes: x.minutes ?? 0 }));
  const base0 = withTastes(withGoals(scoringFrom((await sql`select scoring from settings limit 1`.catch(() => [] as any[]))[0]?.scoring), answers.goals), tastesNow);
  // Only two more are needed next to a dish already chosen, so fewer are asked for.
  const first0 = opts.complete?.first;
  const keep = first0 && first0.item_ids.every((id) => safe.some((i) => i.id === id)) ? first0 : null;
  let scoring = keep ? { ...base0, candidates: Math.min(4, base0.candidates) } : base0;
  const week = await weekMemory(p.id);
  const mood = opts.mood ?? (opts.request ? "custom" : "anything");
  const dayNow = new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "short" }).format(new Date());
  // Variety is the default; asking for a cuisine, a kind of dish, a food or their favourites
  // overrides it (Martin, 24 Dec).
  const specific = !!opts.request && (askedFor.length > 0 || asksForDish(opts.request)
    || cuisinesAsked(opts.request, [...new Set((await loadCookbook()).map((r) => r.cuisine))]).list.length > 0);
  const lately = specific ? [] : week.meals;
  const moodsOf = new Map((await loadCookbook()).map((r) => [r.id, r.moods]));
  const ctx: Context = {
    urgentDays: safe.filter((i) => !i.is_staple && !["pantry", "drink"].includes(i.food_group)).map((i) => daysLeft(i.est_use_by, tz)),
    week: week.meals, mood, typedRequest: mood === "custom",
    weekend: dayNow === "Sat" || dayNow === "Sun",
    lazy: /\b(lazy|tired|exhausted|stanc[oa]|pigro)\b/i.test(opts.request ?? ""),
    favourites: favourites.map((f) => f.toLowerCase()), cooked: week.cooked, limit: minutes,
    taste: (x) => tastePoints(taste, x, minutes, lately) + extraPoints(x, moodsOf.get(x.base ?? "")),
    loved, feel: answers.feel, ratings: taste.rated.length,
    specific,
    // Ratings steer; unless they ask for something specific, one idea always comes from outside what they usually like.
    ...(taste.rated.length ? { familiar: (x: Candidate) => likes(taste, x) > 0.3 || (ratingOf(taste, x)?.stars ?? 0) >= 4 } : {}),
  };
  const need = scoringNeeds(ctx, scoring);
  const todayFoods = safe.filter((i) => !i.is_staple && !["pantry", "drink"].includes(i.food_group) && daysLeft(i.est_use_by, tz) === 0);

  // Base recipes from the cookbook as inspiration (meal-scoring design, section 5): picked in
  // code from the safe foods only, with the blocklist and refusals applied to each recipe.
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date());
  const kitchenOf = (l: Item[]) => l.map((i) => ({
    name: i.name, food_group: i.food_group, days: i.is_staple ? null : daysLeft(i.est_use_by, tz), staple: i.is_staple,
  }));
  const kitchenNow = kitchenOf(safe);
  const baseAsk: BaseAsk = {
    slot, minutes, request: opts.request ?? "", mood, allowBuying: !!opts.allowBuying,
    avoidTitles: [...recent.map((r) => String(r.dish_name)), ...shown, ...(opts.avoid ?? []),
      // A dish they liked may come back after a week; other cooked dishes stay out as before.
      ...week.cooked.filter((t) => !comesBack(taste, { title: t }))],
    skip: (r) => !canCook(r.needs, tools, servings) || tasteOut(taste, { title: r.title, base: r.id }),
    boost: (r) => (!specific && loved.includes(r.cuisine) ? 2 : 0) + tastePoints(taste, { title: r.title, base: r.id, kind: r.kind, cuisine: r.cuisine, minutes: r.minutes, difficulty: r.difficulty,
      tags: recipeTags(r) }, minutes, lately) / 4 + extraPoints({ title: r.title, kind: r.kind, cuisine: r.cuisine, tags: recipeTags(r) }, r.moods) / 4,
    isOut: (t) => isBlocked(t, blocked) || (refused.length > 0 && mentionsRefused(t, refused)),
    allergenWord: (tag) => allergenWords(tag)[0] ?? tag,
    day, need: feltNeed,
  };
  // Finished dishes first (Martin, 30 Dec): cookbook dishes with their own photo and full steps that
  // they have everything for, ticked basics included. The AI is only the backup.
  const basics = (answers as { basics?: string[] }).basics ?? [];
  // "My guest can't have nuts" also holds for the next ideas of this meal.
  const limited = !!opts.request && (mustStay(opts.request) || !!wish?.cant.length);
  const mayBeReady = slot !== "breakfast" && !opts.allowBuying && !opts.longer && !frozenAsked.length && (!typed || usable(wish));
  // Each search once per request: going through the cookbook is what takes the server's time.
  const searched = new Map<string, Promise<ReadyCand[]>>();
  const readyFrom = (list: Item[], within = minutes, strict = true): Promise<ReadyCand[]> => {
    const key = `${list === safe ? "safe" : list === known ? "known" : searched.size}:${within}:${strict}`, was = searched.get(key) ?? findReady(list, within, strict);
    searched.set(key, was);
    return was;
  };
  const findReady = async (list: Item[], within: number, strict: boolean): Promise<ReadyCand[]> => {
    try {
      // The night run also sees the dishes that only wait for their photo, so it never has the same one written twice.
      const book = opts.night ? [...await loadCookbook(), ...await loadCookbook(true)] : await loadCookbook();
      const cooked = [...recent.map((r) => String(r.dish_name)), ...(opts.avoid ?? []), ...week.cooked.filter((t) => !comesBack(taste, { title: t }))];
      const picks = await readyPicks(book, kitchenOf(list), list, basics, tools, servings, blocked, { ...baseAsk, minutes: within, request: typed ? opts.request! : "", avoidTitles: cooked }, async (all) => {
        const w = wish;
        return all.filter((b) => (!askedFor.length || b.have.some((h) => askedIds.has(list[h.index].id)))
          && (!strict || leans.every((l) => isLean(b.recipe, l))) && (!typed || usable(w) && fitsWish(b.recipe, w)));
      });
      return baseCands(picks, list, tz, daysLeft).map((c) => ({ ...c, pictured: true as const }));
    } catch (e) { logError("ready dishes", e); return []; }
  };
  const sureCands = mayBeReady ? await readyFrom(safe) : [];
  const justNow = new Set(shownAt.filter((x) => Date.now() - x.at < 12 * 3600_000).map((x) => x.title.toLowerCase()));
  // Too few with the foods Pronto is sure of: also the ones it isn't sure of. The dish then says "if you still have…".
  const more = mayBeReady && !opts.night && !opts.scheduled && !opts.replace && known.length > safe.filter((i) => known.includes(i)).length && sureCands.filter((c) => !justNow.has(c.title.toLowerCase())).length < 3
    ? (await readyFrom(known)).filter((c) => !sureCands.some((x) => x.base === c.base)) : [];
  const readyCands: ReadyCand[] = [...sureCands, ...more];
  const offOf: Lean = leans.length === 1 ? leans[0] : "warm"; // the tag of a dish that misses it; "warm" reads "Also ready"
  let slow: Option[] = []; // Quick: the fastest ready dishes over the limit, for when the AI finds too few inside it
  const old = new Set(shown.map((t) => t.toLowerCase()));
  const unseen = readyCands.filter((c) => !old.has(c.title.toLowerCase()));
  if (opts.night) {
    const later = new Set((await loadCookbook(true)).map((r) => r.id));
    await opts.night({ seen: readyCands.filter((c) => old.has(c.title.toLowerCase()) && !later.has(c.base)), waiting: unseen.filter((c) => later.has(c.base)), safe, blocked, ctx, scoring: base0, tools, servings, minutes, basics, loved, ready: unseen.filter((c) => !later.has(c.base)), left: (d) => daysLeft(d, tz), health: need.health, isOut: baseAsk.isOut });
    return true;
  }
  // The dishes of last night's list first, then the rest of the cookbook, then ones shown yesterday or
  // earlier. Never one from the last 12 hours: "3 more" means three others.
  const pickReady = async (n: number, not: Option | null): Promise<{ picked: Option[]; rest: Option[]; how: string }> => {
    const mine = new Set((await sql`select recipe_id from prepared_dishes where participant_id = ${p.id} and for_day = (now() at time zone ${tz})::date`.catch(() => [] as any[])).map((r) => String(r.recipe_id)));
    const other = (c: ReadyCand) => !not || !sameDish(c, not) && c.kind !== not.kind;
    const pools: [string, ReadyCand[]][] = [["list", unseen.filter((c) => mine.has(c.base) && other(c))], ["cookbook", unseen.filter(other)],
      ["again", readyCands.filter((c) => !justNow.has(c.title.toLowerCase()) && other(c))]];
    const [how, pool] = pools.find(([, x]) => x.length >= n) ?? pools[2];
    if (!pool.length) return { picked: [], rest: [], how };
    // Both foods of the notification they opened, where a dish has both.
    const both = askedFor.length > 1 ? pool.filter((c) => askedFor.every((f) => c.used.includes(f))) : [];
    const first = both.length ? choose(both, ctx, n, scoring).picked : [];
    const picked = first.length >= n ? first : [...first, ...choose(pool.filter((c) => !first.some((f) => f.base === c.base)), ctx, n - first.length, first.length ? { ...scoring, balancedMin: 0 } : scoring).picked];
    const rest = unseen.filter((c) => !picked.some((x) => x.base === c.base) && !(not && sameDish(c, not)));
    const out = (x: (typeof picked)[number]) => { const o = withDoubts(fromCookbook(x, urgent), x.used, unsureIds, belief, basics); if (typed) o.asked = true;
      const it = o.use_today ? todayFoods.find((i) => o.item_ids.includes(i.id)) : undefined; if (it) o.reason = `${T.usesToday(shortName(it.name).toLowerCase())} ${o.reason}`; return o; };
    return { picked: picked.map(out), rest: rest.length ? choose(rest, ctx, 6, { ...scoring, balancedMin: 0 }).picked.map(out) : [], how };
  };

  // The scheduled idea (Martin, 24 Dec): one dish picked from the cookbook in code, with no AI
  // call. The other two are only made when the person opens it.
  if (opts.scheduled && isAppChat(chatId)) {
    return await sendStarter(p, slot, servings, tz, {
      picks: unseen.length ? unseen.map((c) => c.pick) : pickBase(await loadCookbook(), kitchenNow, { ...baseAsk, wide: true }, 400), safe, unsureIds, planIds, plan, urgent, ctx, scoring, taste,
      today: todayFoods, basics: ((answers as { basics?: string[] }).basics ?? []),
      belief, loved: favourites.filter((t) => !isBlocked(t, blocked) && !week.cooked.includes(t)),
    });
  }
  // A dish to replace one that lost its food: a cookbook dish they have everything for comes
  // first, with no AI call.
  if (opts.replace) {
    const cands = unseen.length ? unseen : baseCands(pickBase(await loadCookbook(), kitchenNow, { ...baseAsk, exact: true }, 40), safe, tz, daysLeft);
    const best = cands.length ? choose(cands, ctx, 1, { ...scoring, balancedMin: 0 }).picked[0] : undefined;
    if (best) return await putInPlace(p, opts.replace, withDoubts(fromCookbook(best, urgent), safe, unsureIds, belief, answers.basics), "cookbook");
  }
  // Enough finished dishes: nothing to write, no AI. With one or two, the AI only fills up to three.
  const wanted3 = keep ? 2 : 3;
  let got = readyCands.length && !opts.surprise ? await pickReady(wanted3, keep) : { picked: [] as Option[], rest: [] as Option[], how: "none" };
  // Surprise me (Martin, 1 Jan), alone or with other Tweak buttons: ready dishes that fit the others, the most
  // surprising first; then ready ones that miss one of them, and say so. One real surprise is enough, with two that are at least
  // different next to it, or fewer in a small kitchen. The AI only when code finds no real surprise: it makes one.
  let history: { cooked: { title: string; cuisine?: string; kind?: string }[] } = { cooked: [] };
  if (opts.surprise && mayBeReady) {
    const book = await loadCookbook(), byTitle = new Map(book.map((r) => [r.title.toLowerCase(), r]));
    history = { cooked: (await sql`select m.dish_name as title, m.cuisine as label, (select o->>'cuisine' from suggestions s, jsonb_array_elements(s.options) o
        where s.participant_id = m.participant_id and lower(o->>'title') = lower(m.dish_name) and o->>'cuisine' is not null limit 1) as cuisine
      from meal_log m where m.participant_id = ${p.id} and m.dish_name is not null order by m.logged_at desc`).map((r) => {
      const b = byTitle.get(String(r.title).toLowerCase()); return { title: String(r.title), cuisine: r.label ?? b?.cuisine ?? r.cuisine ?? undefined, kind: b?.kind };
    }) };
    type S = SurpriseDish & { c: ReadyCand };
    const keyed = (i: Item | undefined, key: string) => !!i && foodKeys(i.name, i.food_group).includes(key);
    const asDish = (c: ReadyCand): S => ({ c, base: c.base, title: c.title, cuisine: c.cuisine, kind: c.kind, urgent: c.foodsDays.some((d) => d !== null && d <= 1),
      foods: c.pick.have.filter((x) => c.used.some((i) => keyed(i, x.key))).map((x) => ({ key: x.key, name: foodLabel(x.key) })) });
    const all = async (within: number, strict: boolean) => {
      const a = await readyFrom(safe, within, strict), b = known.length > safe.length ? await readyFrom(known, within, strict) : [];
      return [...a, ...b.filter((c) => !a.some((x) => x.base === c.base))].filter((c) => !justNow.has(c.title.toLowerCase())).map(asDish);
    };
    const inBook = (c: string) => book.filter((r) => r.cuisine === c).length;
    const option = ({ dish, why, real }: { dish: SurpriseDish; why: string; real: boolean }): Option => {
      const c = (dish as S).c, o = withDoubts(fromCookbook({ ...c, usesToday: c.foodsDays.includes(0), score: 0 }, urgent), c.used, unsureIds, belief, basics);
      return { ...o, why, ...(real ? { surprise: true } : {}), reason: `${why} ${o.reason}` };
    };
    const fit = surprises(await all(minutes, true), { cooked: history.cooked, shown: week.meals }, inBook);
    if (fit.length < 3 && (leans.length || mood === "quick")) {
      const usual = Math.max(minutes, p.weekday_cook_minutes ?? 30), has = new Set(fit.map((x) => x.dish.base));
      const near = (await all(usual, false)).filter((d) => !has.has(d.base));
      slow = surprises(near, { cooked: history.cooked, shown: [...week.meals, ...fit.map((x) => x.dish)] }, inBook, 3 - fit.length)
        .map((x) => ({ ...option({ ...x, real: false }), longer: true, ...((x.dish as S).c.minutes > minutes ? {} : { lean: offOf }) }));
    }
    const ready = fit.map(option);
    got = { picked: [], rest: [], how: "surprise" };
    if (ready.some((o) => o.surprise)) {
      await logEvent(p.id, "ideas_ready", { mood: "surprise", lean: leans.join("+"), ready: fit.length, real: ready.filter((o) => o.surprise).length, shown: ready.length + slow.length, how: "surprise", filled: false, near: slow.length });
      return await sendOptions(p, slot, servings, tz, [...ready, ...slow], urgent, true, false, !!opts.tomorrow, opts.lead, plan, {});
    }
    slow = [...ready, ...slow];
  }
  // The Quick button with too few dishes inside its limit (Martin, 31 Dec): the fastest ready ones after that,
  // with their real time and a line that says so. With fewer than three in all, the AI fills up to three within the
  // limit (Martin, 31 Dec: "why is there only 1 recommendation?").
  if (mood === "quick" && !opts.surprise && mayBeReady && !keep && !opts.scheduled && got.picked.length < wanted3) {
    const usual = p.weekday_cook_minutes ?? 30, has = new Set(got.picked.map((o) => o.base));
    const free = (l: ReadyCand[]) => l.filter((c) => c.minutes > minutes && !has.has(c.base) && !justNow.has(c.title.toLowerCase()));
    let slower = usual > minutes ? free(await readyFrom(safe, usual)) : [];
    if (usual > minutes && got.picked.length + slower.length < wanted3 && known.length > safe.length) {
      const sure = new Set(slower.map((c) => c.base));
      slower = [...slower, ...free(await readyFrom(known, usual)).filter((c) => !sure.has(c.base))];
    }
    const best = (same: ReadyCand[], k: number) => choose(same, { ...ctx, limit: usual }, k, { ...scoring, balancedMin: 0 }).picked;
    const next = fastest(slower, wanted3 - got.picked.length, usual, best) as ReturnType<typeof best>;
    const all = [...got.picked, ...next.map((x) => withDoubts(fromCookbook(x, urgent), x.used, unsureIds, belief, basics))];
    slow = all.slice(got.picked.length);
    for (const o of slow) o.longer = true;
    // At least one dish must really be quick (Martin, 1 Jan): with none, the AI makes one and the fastest ready ones
    // go next to it.
    if (all.length >= wanted3 && got.picked.length) {
      await logEvent(p.id, "ideas_ready", { mood, ready: readyCands.length, shown: all.length, how: "fastest", filled: false, slower: next.length });
      const note = T.quickNote(minutes, all.map((o) => o.minutes), !!opts.avoid?.length || readyCands.some((c) => justNow.has(c.title.toLowerCase())));
      if (note) opts.said?.(note);
      return await sendOptions(p, slot, servings, tz, all, urgent, true, false, !!opts.tomorrow, note ?? opts.lead, plan, { spares: got.rest });
    }
  }
  // The other buttons the same way (Martin, 1 Jan): always 3, at least one really light (or filling, or warm). Ready
  // dishes fill up, for Light the ones that aren't rich or fried first, and say so. The AI only when none is.
  // With Quick as well, dishes that only take a bit longer come before ones that aren't what the other button says.
  if (leans.length && !opts.surprise && mayBeReady && !keep && !opts.scheduled && !opts.replace && got.picked.length + slow.length < wanted3) {
    const has = new Set([...got.picked, ...slow].map((o) => o.base)), need3 = wanted3 - got.picked.length - slow.length;
    const free = (l: ReadyCand[]) => l.filter((c) => !has.has(c.base) && !readyCands.some((x) => x.base === c.base) && !justNow.has(c.title.toLowerCase()));
    let near = free(await readyFrom(safe, minutes, false));
    if (near.length < need3 && known.length > safe.length) near = [...near, ...free(await readyFrom(known, minutes, false)).filter((c) => !near.some((x) => x.base === c.base))];
    const pick = (l: ReadyCand[], k: number) => k > 0 && l.length ? choose(l, ctx, k, { ...scoring, balancedMin: 0 }).picked : [];
    const close = leans.includes("light") ? near.filter((c) => !c.tags.rich && !c.tags.fried) : near, a = pick(close, need3);
    const next = [...a, ...pick(near.filter((c) => !close.includes(c)), need3 - a.length)];
    slow.push(...next.map((x) => ({ ...withDoubts(fromCookbook(x, urgent), x.used, unsureIds, belief, basics), longer: true, lean: offOf })));
    if (got.picked.length && got.picked.length + slow.length >= wanted3) {
      await logEvent(p.id, "ideas_ready", { mood, lean: leans.join("+"), ready: readyCands.length, shown: wanted3, how: "near", filled: false, near: slow.length });
      return await sendOptions(p, slot, servings, tz, [...got.picked, ...slow], urgent, true, false, !!opts.tomorrow, opts.lead, plan, { spares: got.rest });
    }
  }
  if (mayBeReady) await logEvent(p.id, "ideas_ready", { mood, ready: readyCands.length, shown: got.picked.length, how: got.how, filled: got.picked.length < wanted3, ...(typed ? { understood: true } : {}) });
  // A vague sentence ("like my grandmother's"): what Pronto took it to mean, so they can correct it.
  const took = typed && wish && got.picked.length && !feltNeed ? readAs(wish, proper) : "";
  if (took) opts.said?.(T.readAs(took));
  if (got.picked.length >= wanted3) {
    return await sendOptions(p, slot, servings, tz, got.picked, urgent, !!opts.request, false, !!opts.tomorrow, lead0, plan,
      { ...(keep && opts.complete ? { into: opts.complete.id, first: keep } : {}), spares: got.rest, limited });
  }
  const fixed: Option[] = [...(keep ? [keep] : []), ...got.picked];
  // Quick with nothing quick ready: how many the AI makes. Three are asked for, so one or two can fail a check.
  const aiMakes = opts.surprise ? 1 : slow.length && !fixed.length ? Math.max(1, wanted3 - slow.length) : wanted3;
  if (fixed.length) scoring = { ...scoring, candidates: Math.min(4, scoring.candidates) };
  if (aiMakes < wanted3) scoring = { ...scoring, candidates: Math.min(aiMakes + 2, scoring.candidates) };
  let basePicks = pickBase(await loadCookbook(), kitchenNow, baseAsk);
  // When they asked about a food, only recipes that use it.
  if (askedFor.length) basePicks = basePicks.filter((b) => b.have.some((h) => askedIds.has(safe[h.index]?.id)));
  const baseIds = new Set(basePicks.map((b) => b.recipe.id));

  const list = safe
    .map((i, n) => {
      const days = daysLeft(i.est_use_by, tz);
      // Roughly how many portions are left, so ideas for 3 use foods there's enough of.
      const portions = portionsLeft(i as any);
      const amount = portions !== null && !["pantry", "drink"].includes(i.food_group) ? `, about ${portions} portion${portions === 1 ? "" : "s"}` : "";
      return `${n}: ${shortName(i.name)}${i.is_staple ? " (may have)" : days !== null ? ` (${days} days left${amount})` : amount ? ` (${amount.slice(2)})` : ""}`;
    })
    .join("\n");
  const usual: string[] = opts.surprise || opts.unlike ? (await sql`select dish_name from meal_log where participant_id = ${p.id} and dish_name is not null group by dish_name order by max(logged_at) desc limit 25`).map((r) => String(r.dish_name)) : [];
  const tastes = await tastesLine(p.id).catch(() => "");
  const user = [
    `Meal: ${slot}${opts.tomorrow ? " (tomorrow)" : ""}. Servings: ${servings}. Cooking time: up to ${minutes} minutes (hard limit). Meals to suggest: ${scoring.candidates}.`,
    todayFoods.length && !feltNeed ? `Expires today: ${todayFoods.map((i) => safe.indexOf(i)).join(", ")}. At least 2 meals use it wherever that fits the request.` : "",
    need.health >= 6 ? "This week has had few balanced meals: where the request allows, lean towards dishes with plenty of vegetables and a lean protein (never say so to them)." : "",
    slot === "breakfast" ? "Breakfast: simple morning food (for example yoghurt with fruit, eggs on toast, porridge), from their usual breakfast foods where possible. No raw meat or fish dishes; ham or eggs are fine." : "",
    plan && planIds.size
      ? `Plan: build each meal around one of these main foods: ${[...planIds].map((id) => safe.findIndex((i) => i.id === id)).join(", ")}.${plan.tonightSides.length ? ` Sides due now, use where they fit: ${plan.tonightSides.map((i) => safe.findIndex((x) => x.id === i.id)).filter((n) => n >= 0).join(", ")}.` : ""}`
      : urgent && !feltNeed ? `Most urgent food: ${safe.indexOf(urgent)}.` : "",
    recent.length ? `Recent dishes: ${recent.map((r) => r.dish_name).join(", ")}.` : "",
    shown.length ? `Ideas already shown recently: ${[...new Set(shown)].join(", ")}.` : "",
    kitchenLine(tools, servings),
    tastes,
    tasteLines(taste, !specific),
    usual.length ? `What they have cooked (surprise them with something unlike these, from a cuisine that isn't here, or with a daring pairing that still tastes good): ${usual.join(", ")}.` : "",
    favourites.length && !opts.surprise && !opts.unlike ? `Their favourite dishes: ${favourites.join(", ")}. When their food allows one that isn't a recent dish, make it one of the ideas (at most one per message).` : "",
    opts.request ? `Request (the brief: every meal meets all of it): ${opts.request}` : "",
    feltNeed ? `What that means for the food (this comes before variety, creativity and using food up): ${BRIEF[feltNeed]}` : "",
    refused.length ? `They don't want: ${refused.join(", ")}. No idea may contain it, not even as a small side; this beats the plan.` : "",
    askedFor.length ? `They asked about ${askedFor.map((i) => shortName(i.name).toLowerCase()).join(", ")}: every idea uses at least one of these (list it in item_ids), ${opts.foods && askedFor.length > 1 ? "and at least 4 ideas use both, as different kinds of dish (for example a pasta, a salad, a soup). Simple dishes are fine" : "not all of them"}.` : "",
    opts.longer ? "They have more time today: dishes that take longer (oven, slow-cooked, homemade) are welcome." : "",
    fixed.length ? `Already chosen: ${fixed.map((o) => `${o.title} (${(o.kind ?? "dish").replace(/_/g, " ")})`).join(", ")}. Suggest different kinds of dish to go next to ${fixed.length > 1 ? "them" : "it"}.` : "",
    opts.avoid?.length ? `Do not suggest these dishes again: ${opts.avoid.join(", ")}.` : "",
    opts.allowBuying
      ? "Buying is allowed: each meal may add up to 3 foods to buy (to_buy), each with one short line on why it makes the meal better. The main ingredients still come from the list."
      : "",
    baseLines(basePicks),
    `Foods:\n${list}`,
  ].filter(Boolean).join("\n");

  const { main } = await models();
  const ask = (extra: string) =>
    askJson<{ options: RawOption[] }>({
      purpose: opts.request ? "free_text" : "daily_ideas",
      model: main,
      system: SYSTEM,
      user: user + extra,
      schema: SCHEMA,
      effort: "medium",
      maxTokens: 8000,
      participantId: p.id,
    }).catch((e) => {
      logError("meal ideas", e);
      return null;
    });

  // Ideas never stop because the fridge is low (scripts 5c): if no idea
  // passes the checks, ask once more for the simplest possible meal.
  // Four are asked for so one can fail a check and three still go out.
  const first = (await ask(""))?.options ?? [];
  // An idea that still names a food they said no to is dropped.
  // So is one that doesn't suit how they feel, and no idea's words say how they feel.
  // And one they gave 1 star, whatever it is called this time.
  // And for lunch and dinner, one that is no main dish (main-dish.ts), unless they asked for
  // something sweet or a breakfast food, or need plain food today.
  const anyDish = slot === "breakfast" || !!feltNeed || wantsSweetOrBreakfast(opts.request ?? "", askedFor);
  const wanted = (os: Option[]) => os.filter((o) => anyDish || isMainDish(o.kind ?? "", safe.filter((i) => o.item_ids.includes(i.id))))
    .filter((o) => !refused.length || !mentionsRefused(o.title, refused))
    .filter((o) => !tasteOut(taste, o))
    .filter((o) => {
      const used = safe.filter((i) => o.item_ids.includes(i.id)), base = o.base ? basePicks.find((b) => b.recipe.id === o.base) : undefined;
      // Built on a cookbook dish they can cook (pickBase): fine as it is, unless its name says oven.
      return base ? dishFits({ title: "", reason: `${o.title} ; ${o.reason}` }, tools && [...tools, "hob"], servings) : dishFits(o, tools, servings, used.some((i) => i.food_group === "raw_meat"));
    })
    .filter((o) => !feltNeed || (!namesFeeling(o.title) && fitsNeed(feltNeed, o as any, safe.filter((i) => o.item_ids.includes(i.id)).map((i) => shortName(i.name)))))
    .map((o) => feltNeed ? { ...o, reason: quietReason(o.reason) } : o);
  let options = wanted(checkOptions(first, safe, blocked, urgent, !!opts.allowBuying));
  if (first.length !== options.length) await logEvent(p.id, "ideas_dropped", { returned: first.length, kept: options.length });
  // Not when fast ready dishes are waiting (Quick): those go out, without a second paid call.
  if (!options.length && !slow.length) {
    options = wanted(checkOptions(
      (await ask("\nSuggest the single simplest meal possible from these foods, even just one or two of them (for example toast with ham)."))?.options ?? [],
      safe, blocked, urgent, !!opts.allowBuying,
    ));
  }
  // A base id is kept only if it was one of the recipes listed.
  for (const o of options) if (o.base && !baseIds.has(o.base)) o.base = undefined;
  // All ideas follow the plan (Martin: all 3). If none does, the ideas still go out.
  let planFirst: Set<string> | null = null; // the few ideas with the food that has to go now
  let benched: Option[] = []; // good ideas not shown for that reason: still fine as spares
  if (planIds.size) {
    const onPlan = options.filter((o) => o.item_ids.some((id) => planIds.has(id)));
    if (onPlan.length < options.length) await logEvent(p.id, "ideas_off_plan", { kept: onPlan.length, of: options.length });
    // Next to a dish already chosen (it follows the plan), two others matter more than the plan.
    // Three dishes matter more than the plan: with fewer than that on it, those go first and the others fill up
    // (31 Dec: 3 good ideas were left out and one dish was shown).
    if (onPlan.length && onPlan.length < (opts.replace ? 1 : 3 - fixed.length)) planFirst = new Set(onPlan.map((o) => o.title));
    else if (onPlan.length) { benched = options.filter((o) => !onPlan.includes(o)); options = onPlan; }
  }
  // Ideas with the food they asked about come first, and if some do, only those
  // (Martin's panel: "ideas with rocket" gave lasagne without rocket).
  if (askedIds.size) {
    const withIt = options.filter((o) => o.item_ids.some((id) => askedIds.has(id)));
    if (withIt.length) options = withIt;
  }
  // Never the same idea twice in one message (UI round 3: "Pan of jam and
  // oats" as 1 and 2). Same name, or the same set of foods, counts as the same.
  const seen = new Set<string>();
  options = options.filter((o: any) => {
    // Asked for two foods, a pasta and a salad with both are different dishes (26 Dec).
    const keys = [String(o.title ?? "").toLowerCase().trim(), [...(o.item_ids ?? [])].map((x: unknown) => String(x).toLowerCase()).sort().join("|") + (opts.foods ? `|${o.kind ?? ""}` : "")];
    if (keys.some((k) => k && seen.has(k))) return false;
    keys.forEach((k) => k && seen.add(k));
    return true;
  });
  // Score and pick (scoring.ts): the time limit is a hard rule; then the best 3 that differ,
  // with at least 2 using a food that expires today wherever any can.
  const difficulty = new Map(basePicks.map((b) => [b.recipe.id, b.recipe.difficulty]));
  const asCand = (o: Option) => ({
    ...o, difficulty: o.base ? difficulty.get(o.base) : undefined, kind: o.kind ?? "other", cuisine: o.cuisine ?? "", main: o.item_ids[0] ?? "",
    tags: o.tags ?? { veg: 0, protein: "none", carb: "none", fried: false, rich: false } as Tags,
    foodsDays: o.item_ids.map((id) => { const it = safe.find((i) => i.id === id); return it && !it.is_staple ? daysLeft(it.est_use_by, tz) : null; }),
  }) as Option & Candidate;
  const cands = options.map(asCand);
  // Ideas with a photo of that very dish come first (Martin, 27 Dec). Matched as on the ideas screen.
  try {
    const no = await avoidedDishes(blocked);
    const pics = dishPhotos(cands.map((o) => ({ title: String(o.title ?? ""), kind: o.kind, base: o.base, ...(o.english ? { english: String(o.english) } : {}),
      words: [...o.item_ids.map((id) => safe.find((i) => i.id === id)?.name ?? ""), ...(o.to_buy ?? []).map((b: any) => String(b.item ?? ""))].join(" ; ") })),
      (await sql`select id, title, kind, foods, photo_key from recipes` as unknown as PhotoRecipe[]).filter((r) => !no.has(r.id)), (f) => isBlocked(f, blocked), true);
    cands.forEach((o, i) => { o.pictured = !!pics[i]; });
  } catch (e) { logError("photo first", e); }
  // If scoring ever fails, the ideas still go out in the model's order (within the time limit).
  let res: ReturnType<typeof choose<(Option & Candidate)>>;
  try {
    const others = cands.filter((x) => !fixed.some((f) => sameDish(x, f)));
    const unlike = others.filter((x) => !fixed.some((f) => x.kind === f.kind));
    res = choose(unlike.length >= 2 ? unlike : others, ctx, opts.replace ? 1 : 3 - fixed.length, opts.replace ? { ...scoring, balancedMin: 0 } : scoring);
    if (planFirst) {
      const pool = unlike.length >= 2 ? unlike : others, on = pool.filter((x) => planFirst!.has(x.title)), k = 3 - fixed.length;
      const a = on.length ? choose(on, ctx, k, scoring).picked : [], rest = pool.filter((x) => !a.some((y) => y.title === x.title));
      if (a.length) res = { ...res, picked: [...a, ...(a.length < k && rest.length ? choose(rest, ctx, k - a.length, scoring).picked : [])] };
    }
    // They came for these two foods: dishes with both go first, the rest only fill up to three.
    if (opts.foods && askedFor.length > 1 && !fixed.length) {
      const both = others.filter((x) => askedFor.every((f) => x.item_ids.includes(f.id)));
      const a = both.length ? choose(both, ctx, 3, scoring) : null;
      if (a?.picked.length) {
        const left = 3 - a.picked.length, rest = others.filter((x) => !both.includes(x));
        res = { ...res, picked: [...a.picked, ...(left && rest.length ? choose(rest, ctx, left, scoring).picked : [])] };
      }
    }
  } catch (e) {
    logError("scoring", e);
    res = { picked: cands.filter((x) => x.minutes <= minutes).slice(0, opts.replace ? 1 : 3 - fixed.length).map((x) => ({ ...x, score: 0, usesToday: false })), dropped: [] };
  }
  const { picked, dropped } = res;
  await logEvent(p.id, "ideas_scored", {
    candidates: first.length, kept: options.length, shown: picked.length, over_time: dropped.length,
    today_food: todayFoods.length > 0, today_shown: picked.filter((x) => x.usesToday).length,
    health_need: need.health, balanced_shown: picked.filter((x) => balanceScore(x.tags) >= scoring.balancedAt).length,
    pictured: cands.filter((x) => x.pictured).length, pictured_shown: picked.filter((x) => x.pictured).length,
    base_listed: basePicks.length, base_used: options.filter((o) => o.base).length, base_shown: picked.filter((x) => x.base).length,
  });
  // The good ones that aren't shown wait with the suggestion, best first: one takes the place of
  // a dish whose food turns out to be gone, without another AI call (Martin, 26 Dec).
  const left = [...cands, ...benched.filter((o) => !options.some((x) => x.title === o.title)).map(asCand)].filter((x) => x.minutes <= minutes && !picked.some((k) => k.title === x.title) && !fixed.some((f) => sameDish(x, f)));
  const spares: Option[] = left.length ? choose(left, ctx, left.length, { ...scoring, balancedMin: 0 }).picked
    .map(({ main: _m, foodsDays: _f, usesToday: _u, pictured: _p, ...o }) => withDoubts(o as Option, safe, unsureIds, belief, answers.basics)) : [];
  if (opts.request) for (const o of spares) o.asked = true;
  const chosen: Option[] = picked.map(({ main: _m, foodsDays: _f, pictured: _p, usesToday, score, ...o }) => {
    const opt = { ...o, score, balance: balanceScore(o.tags as Tags), use_today: usesToday, ...(opts.request ? { asked: true } : {}) } as Option;
    if (usesToday) {
      const it = todayFoods.find((i) => opt.item_ids.includes(i.id));
      if (it && !/expires today/i.test(opt.reason)) opt.reason = `${T.usesToday(shortName(it.name).toLowerCase())} ${opt.reason}`;
    }
    return opt;
  });
  // What the AI made for Surprise me says why too, when it is true.
  if (opts.surprise) for (const o of chosen) o.surprise = true;
  if (opts.surprise) for (const o of chosen) if (o.cuisine && CUISINES.includes(o.cuisine) && !history.cooked.some((c) => cuisineOf(c.title, c.cuisine) === o.cuisine)) o.why = `Something ${proper(o.cuisine)} for a change.`;
  if (chosen.length > aiMakes) spares.unshift(...chosen.splice(aiMakes));
  if (!chosen.length && !got.picked.length && !slow.length) {
    if (opts.replace) return false;
    if (await sendFrozen(p, slot, servings, tz, blocked, opts)) return true;
    if (!opts.scheduled) await sendMessage(chatId, T.noIdeas);
    return false;
  }
  // An idea using a food Pronto isn't sure of says so, once per idea.
  for (const o of chosen) withDoubts(o, safe, unsureIds, belief, answers.basics);
  if (opts.replace) return await putInPlace(p, opts.replace, chosen[0], "ai");
  chosen.unshift(...got.picked);
  // Still fewer than three inside Quick's limit: the fastest ready dishes after it, with their real time and the line.
  let lead = lead0;
  if (slow.length && chosen.length < wanted3) {
    chosen.push(...slow.filter((o) => !chosen.some((c) => sameDish(c, o))).slice(0, wanted3 - chosen.length));
    const note = opts.surprise ? (chosen.some((o) => o.surprise) ? null : T.leanNote("really surprising"))
      : leans.length ? (chosen.every((o) => o.longer) ? T.leanNote(leans.length === 1 && mood !== "quick" ? leans[0] : "that fits all of it") : null) : T.quickNote(minutes, chosen.map((o) => o.minutes), !!opts.avoid?.length);
    if (note) { opts.said?.(note); lead = note; }
  }
  const sent = await sendOptions(p, slot, servings, tz, chosen, urgent, !!opts.request, !!opts.scheduled, !!opts.tomorrow, lead, plan,
    { ...(keep && opts.complete ? { into: opts.complete.id, first: keep } : {}), spares, limited });
  const usedFrozen = frozenAsked.filter((i) => chosen.some((o) => o.item_ids.includes(i.id)));
  if (usedFrozen.length) await sendMessage(p.telegram_chat_id, T.askedFrozen(usedFrozen.map((i) => shortName(i.name).toLowerCase()).join(" and ")));
  return sent;
}

// Nothing safe to cook with: an empty list, or food that is frozen or past its date. Foods
// they avoid are left out, so no message ever names one as something to cook.
async function whyNothing(pid: string, tz: string, blocked: string[]): Promise<string> {
  const rows = await sql`
    select i.name, i.raw_text, i.storage,
      (i.est_use_by < (now() at time zone ${tz})::date and i.food_group not in ('pantry', 'drink')) as past
    from items i left join receipts r on r.id = i.receipt_id
    where i.participant_id = ${pid} and i.status <> 'gone' and r.status is distinct from 'needs_review'
    order by i.est_use_by nulls last`;
  if (!rows.length) return T.fridgeEmpty;
  const names = (l: any[]) => [...new Set(l.filter((r) => !isBlocked(`${r.name} ; ${r.raw_text ?? ""}`, blocked)).map((r) => shortName(r.name).toLowerCase()))];
  return T.nothingReady(names(rows.filter((r) => r.storage === "freezer")), names(rows.filter((r) => r.storage !== "freezer" && r.past)));
}

const recipeTags = (r: BaseRecipe): Tags => ({ veg: (r.veg ?? 0) as Tags["veg"], protein: (r.protein ?? "none") as Tags["protein"],
  carb: (r.carb ?? "refined") as Tags["carb"], fried: !!r.fried, rich: !!r.rich });

// Their quick taste answers (quick-taste.ts), kept encrypted.
export async function tastesOf(pid: string): Promise<Tastes> {
  try {
    const [r] = await sql`select tastes from participants where id = ${pid}`;
    return JSON.parse((await decrypt(r?.tastes)) ?? "{}");
  } catch (e) { logError("tastes", e); return {}; }
}

// Today's notification about foods of theirs ("Fusilli + tuna"), while nothing was made from it
// and no other dishes came after it (Martin, 26 Dec). names: only the foods still there.
export async function pendingNudge(pid: string, tz: string): Promise<{ id: string; slot: "lunch" | "dinner"; foods: { id: string; name: string }[] } | null> {
  const [e] = await sql`select id, props, at from events where participant_id = ${pid} and event = 'ideas_nudge'
    and (at at time zone ${tz})::date = (now() at time zone ${tz})::date order by at desc limit 1`;
  if (!e?.props?.items || e.props.opened) return null;
  const [later] = await sql`select 1 from suggestions where participant_id = ${pid} and sent_at > ${e.at} limit 1`;
  if (later) return null;
  const ids = String(e.props.items).split(",");
  // Not a food they avoid by now: an allergy can be added after the notification went out.
  const no = await blocklist(pid);
  const rows = (await sql`select id, name, raw_text from items where participant_id = ${pid} and id = any(${ids}::uuid[]) and status <> 'gone'`)
    .filter((r) => !isBlocked(`${r.name} ; ${r.raw_text ?? ""}`, no));
  const foods = ids.flatMap((id) => rows.filter((r) => r.id === id)).map((r) => ({ id: String(r.id), name: foodWord(shortName(r.name)) }));
  // A lunch notification opened in the evening is about dinner now (as Home's buttons, 16:30).
  const now = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date());
  return foods.length ? { id: String(e.id), slot: e.props.slot === "lunch" && now < "16:30" ? "lunch" : "dinner", foods } : null;
}

// The dish of the lunch or dinner notification (Martin, 24 Dec): the best cookbook dish for
// what they have, by the same rules and scoring as every idea, and no AI call. With little food
// left (Martin, 26 Dec): a dish with one swap, then one that is a single food away, then a line about
// their own foods, favourites or last receipt; never a general line, and nothing
// when there is none. Allergies, diet and dislikes were applied in pickBase.
const STARTER_EMOJI: Record<string, string> = { soup: "🍲", stew: "🍲", curry: "🍛", salad: "🥗", pasta: "🍝", filled_pasta: "🍝", gnocchi: "🍝", noodles: "🍜", rice: "🍚", risotto: "🍚",
  eggs: "🍳", omelette: "🍳", toast: "🍞", sandwich: "🥪", wrap: "🌯", tacos: "🌮", pizza: "🍕", fish_plate: "🐟", burger: "🍔", bowl: "🥣", stir_fry: "🥘" };
// What counts as at home without being on a list.
const ALWAYS = /^(salt|pepper|black pepper|olive oil|oil|water|salt and pepper)$/i;
const DRY_SPICES = /^(cumin|oregano|paprika|smoked paprika|sweet paprika|cinnamon|turmeric|curry powder|thyme|garam masala)$/i;
const daysFrom0 = (d: Date | null, tz: string) => { const n = daysFrom(d, tz); return n === null ? null : Math.max(0, n); };
// The basics they ticked at setup, as foods. Not on the list, so never in "uses your…".
const TICKED: Record<string, string> = { garlic: "Garlic", onions: "Onion", rice: "Rice", pasta: "Pasta", lemons: "Lemon", eggs: "Eggs", flour: "Flour", passata: "Passata" };
// Every cookbook dish that can be served as it is: all its foods at home, its full steps for their
// tools, and the finished text checked against what they avoid. Best first, at most 60 looked at.
async function readyPicks(book: BaseRecipe[], kitchen: KitchenFood[], safe: Item[], basics: string[], tools: string[] | null, servings: number, blocked: string[], ask: BaseAsk,
  fits: (all: BasePick[]) => Promise<BasePick[]>): Promise<BasePick[]> {
  const has = new Set(kitchen.flatMap((k) => foodKeys(k.name, k.food_group)));
  const more = basics.map((b) => TICKED[b]).filter((n) => n && !isBlocked(n, blocked) && !foodKeys(n, "pantry").some((k) => has.has(k)));
  const picks = (await fits(pickBase(book, [...kitchen, ...more.map((name) => ({ name, food_group: "pantry", days: null, staple: true }))], { ...ask, exact: true, wide: true }, 400)
    .map((b) => ({ ...b, have: b.have.filter((h) => h.index < safe.length) })))).slice(0, 60);
  if (!picks.length) return [];
  const steps = new Map((await sql`select id, full_steps from recipes where id = any(${picks.map((b) => b.recipe.id)})`).map((r) => [String(r.id), r.full_steps as FullRecipe]));
  return picks.flatMap((b) => {
    const used = [...new Set(b.have.map((h) => h.index))].map((n) => safe[n]);
    if (!isMainDish(b.recipe.kind, used)) return [];
    const r = readyRecipe(b.recipe, steps.get(b.recipe.id), { title: b.recipe.title, items: used.map((i) => ({ name: i.name, food_group: i.food_group, short: shortName(i.name) })), buy: [], tools, people: servings, basics });
    const ok = !!r && (!ask.need || suits(ask.need, [...r.ingredients.map((i) => i.name), ...r.steps].join(" ; "))) && !isBlocked([...r.ingredients.flatMap((i) => [i.name, i.amount]), ...r.cards.map((c) => c.title), ...r.steps, r.doneness].join(" ; "), blocked) && stepsFit(r, tools, servings);
    if (!ok) return [];
    // The time they see is the real one (scoring.ts realMinutes); over their limit it is no longer a pick.
    const minutes = realMinutes(b.recipe.minutes, r!.steps);
    return minutes > ask.minutes ? [] : [{ ...b, recipe: { ...b.recipe, minutes } }];
  });
}
// The cookbook's picks as candidates for scoring, and one of them as an idea.
function baseCands(picks: BasePick[], safe: Item[], tz: string, daysLeft = daysFrom0) {
  return picks.map((b) => {
    const used = [...new Set(b.have.map((h) => h.index))].map((n) => safe[n]);
    const fresh = used.filter((i) => !i.is_staple && !["pantry", "drink"].includes(i.food_group));
    return { pick: b, used, title: b.recipe.title, minutes: b.recipe.minutes, kind: b.recipe.kind, cuisine: b.recipe.cuisine, base: b.recipe.id,
      difficulty: b.recipe.difficulty, tags: recipeTags(b.recipe), main: (fresh[0] ?? used[0]).id,
      foodsDays: used.map((i) => i.is_staple ? null : daysLeft(i.est_use_by, tz)) };
  });
}
function fromCookbook(best: ReturnType<typeof baseCands>[number] & { usesToday: boolean; score: number }, urgent: Item | null): Option {
  const names = best.used.slice(0, 3).map((i) => shortName(i.name).toLowerCase());
  return {
    title: best.title, emoji: STARTER_EMOJI[best.kind] ?? "🍽️", minutes: best.minutes,
    reason: `Uses your ${names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0]}.`,
    item_ids: best.used.map((i) => i.id), uses_urgent: !!urgent && best.used.some((i) => i.id === urgent.id),
    may_have: best.used.filter((i) => i.is_staple).map((i) => shortName(i.name).toLowerCase()), to_buy: [], kind: best.kind, cuisine: best.cuisine,
    tags: best.tags, balance: balanceScore(best.tags), use_today: best.usesToday, score: best.score, base: best.base,
  };
}

// An idea that rests on a food Pronto isn't sure of says so ("if you still have"), and asks about
// one of them on the dish itself: the one it doubts most, cupboard food included (Martin, 26 Dec:
// "I ran out of bulgur and it still gave me bulgur"). Never about the basics they always have.
function withDoubts(o: Option, safe: Item[], unsureIds: Set<string>, belief: Map<string, { p: number; belief: string }>, basics: string[] = []): Option {
  const used = safe.filter((i) => o.item_ids.includes(i.id));
  const unsure = used.filter((i) => unsureIds.has(i.id));
  if (unsure.length) o.hedge = T.ifStillHave(unsure.map((i) => shortName(i.name).toLowerCase()).join(" and the "));
  const always = (i: Item) => i.is_staple || ALWAYS.test(shortName(i.name)) || basics.some((b) => shortName(i.name).toLowerCase() === b.replace(/_/g, " "));
  const [doubt] = used.filter((i) => !always(i) && (unsureIds.has(i.id) || (["pantry", "drink"].includes(i.food_group) && belief.get(i.id)?.belief === "probably")))
    .sort((a, b) => (belief.get(a.id)?.p ?? 1) - (belief.get(b.id)?.p ?? 1));
  if (doubt) o.ask = { id: doubt.id, name: shortName(doubt.name).toLowerCase() };
  return o;
}
const noteOf = (o: Option, main: string) => [o.may_have?.length ? `${main} ${T.mayHaveNote(o.may_have.join(", "))}` : main, o.hedge].filter(Boolean).join(" ");

// A new dish in the place of one: same number, so its buttons keep working. The row is locked, so a
// dish chosen in the meantime is never swapped away.
async function putInPlace(p: P, at: { id: string; index: number }, o: Option, how: string): Promise<boolean> {
  o.note = noteOf(o, sentence(o.reason));
  const [s] = await sql`update suggestions set options = jsonb_set(options, ${[String(at.index)]}::text[], ${sql.json(o as any)})
    where id = ${at.id} and participant_id = ${p.id} and tapped_option is null returning id`;
  if (s) await logEvent(p.id, "dish_replaced", { how });
  return !!s;
}

// The answer to "Still have the bulgur?". Yes: Pronto is sure again. No: it leaves the list and
// each idea that needs it is replaced: by a spare of the same round, else a cookbook dish, else a
// new AI idea (5 a day at most). Every candidate passes the allergy, diet and dislike filter as it
// is today, not as it was when the idea was made. Returns how, or null if there is nothing to answer.
export async function stillHave(p: P & { id: string }, sid: string, n: number, have: boolean, item: string): Promise<string | null> {
  const read = async () => (await sql`select id, slot, servings, options, spares, tapped_option from suggestions where id = ${sid} and participant_id = ${p.id}`)[0];
  let s = await read();
  const food = (s?.options?.[n - 1] as Option | undefined)?.ask;
  // The food they were asked about, not one that took its place in the meantime (two quick taps).
  if (!s || !food || food.id !== item || s.tapped_option) return null;
  if (have) {
    await confirmHave(p.id, food.id);
    const sure = (l: Option[]) => l.map(({ ask, ...o }) => ask?.id === food.id ? { ...o, note: o.hedge ? String(o.note ?? "").replace(o.hedge, "").trim() : o.note, hedge: undefined } : { ...o, ...(ask ? { ask } : {}) });
    // Read and written under a lock, so a dish replaced at the same moment stays replaced.
    await sql.begin(async (tx: any) => {
      const [now] = await tx`select options, spares from suggestions where id = ${sid} and participant_id = ${p.id} and tapped_option is null for update`;
      if (now) await tx`update suggestions set options = ${tx.json(sure(now.options) as any)}, spares = ${tx.json(sure(now.spares ?? []) as any)} where id = ${sid}`;
    });
    return "kept";
  }
  // The question is taken away first, by one tap only: a second one finds nothing to answer.
  const [mine] = await sql`update suggestions set options = options #- ${[String(n - 1), "ask"]}::text[]
    where id = ${sid} and participant_id = ${p.id} and tapped_option is null and options #>> ${[String(n - 1), "ask", "id"]}::text[] = ${food.id} returning id`;
  if (!mine) return null;
  await confirmGone(p.id, food.id);
  let how = "none";
  for (let i = 0; i < (s.options as Option[]).length; i++) {
    if (!(s.options[i] as Option).item_ids.includes(food.id) || (s.options[i] as Option).out) continue;
    const spares = (s.spares ?? []) as Option[];
    const here = new Set((await sql`select id from items where participant_id = ${p.id} and status <> 'gone' and storage <> 'freezer' and shelf_life_source is distinct from 'date_asked'
      and (est_use_by is null or est_use_by >= (now() at time zone ${p.time_zone ?? "Europe/Rome"})::date or (food_group in ('pantry', 'drink') and shelf_life_source is distinct from 'pack_date'))`).map((r) => String(r.id)));
    const no = await avoidedNow(p.id, spares);
    const titles = new Set((s.options as Option[]).map((o) => o.title.toLowerCase()));
    const k = spares.findIndex((o, j) => !no[j] && o.item_ids.every((id) => here.has(id)) && !titles.has(o.title.toLowerCase()));
    let done = false;
    if (k >= 0) {
      done = await putInPlace(p, { id: sid, index: i }, spares[k], "spare");
      if (done) await sql`update suggestions set spares = ${sql.json(spares.filter((_, j) => j !== k) as any)} where id = ${sid}`;
      if (done) how = "spare";
    } else if (!(s.options as Option[]).some((o) => o.asked)) {
      const [{ c }] = await sql`select count(*)::int as c from events where participant_id = ${p.id} and event = 'dish_replaced' and props->>'how' = 'ai' and at > now() - interval '1 day'`;
      if (c < 5) done = await sendIdeas(p, s.slot, { servings: s.servings, avoid: [...titles], replace: { id: sid, index: i } }).catch((e) => { logError("replace dish", e); return false; });
      if (done) how = "new";
    }
    // Nothing fits: the dish goes, the others keep their numbers.
    if (!done) await sql`update suggestions set options = jsonb_set(options, ${[String(i), "out"]}::text[], 'true') where id = ${sid} and participant_id = ${p.id} and tapped_option is null`;
    s = await read();
  }
  // The same ideas in the chat follow, so both say the same.
  if (isAppChat(p.telegram_chat_id)) {
    const recent = (await sql`select id from app_messages where participant_id = ${p.id} order by id desc limit 40`).map((r) => Number(r.id));
    const msg = (await feed(p.id, recent)).filter((m) => m.buttons.flat().some((b) => b.data?.startsWith(`s:${sid}:`))).pop();
    if (msg) await editMessage(p.telegram_chat_id, msg.id, ideasText(s.slot, s.servings, s.options), ideasButtons(sid, s.options.length), true);
  }
  return how;
}

// Ready food from the freezer, only when nothing fresh or in the cupboard makes a dinner
// (frozen-ready.ts). Not for breakfast, not for a scheduled message, not with a special wish.
async function sendFrozen(p: P, slot: Slot, servings: number, tz: string, blocked: string[], opts: { scheduled?: boolean; complete?: unknown; request?: string; mood?: string; lead?: string; tomorrow?: boolean }): Promise<boolean> {
  if (opts.scheduled || opts.complete || opts.request || slot === "breakfast") return false;
  // A date read from the pack counts in the freezer too.
  const rows = await sql`select i.id, i.name, i.raw_text, i.food_group, i.frozen_at from items i left join receipts r on r.id = i.receipt_id
    where i.participant_id = ${p.id} and i.status <> 'gone' and i.storage = 'freezer' and r.status is distinct from 'needs_review'
      and i.shelf_life_source is distinct from 'date_asked' and not (i.shelf_life_source is not distinct from 'pack_date' and i.est_use_by < (now() at time zone ${tz})::date) order by i.created_at`;
  const seen = new Set<string>();
  const foods = rows.filter((i) => cooksFromFrozen(i as unknown as Frozen) && !isBlocked(`${i.name} ; ${i.raw_text ?? ""}`, blocked)
    && isMainDish("other", [i as any]) && !seen.has(shortName(i.name)) && seen.add(shortName(i.name))).slice(0, 3);
  const made: Option[] = foods.map((i) => {
    const name = shortName(i.name), recipe = frozenRecipe(name);
    return { title: name, emoji: "🍽️", minutes: roughMinutes(i.name), reason: T.fromFreezer, item_ids: [i.id], uses_urgent: false, may_have: [], to_buy: [],
      kind: "other", tags: { veg: 0, protein: "none", carb: "none", fried: false, rich: false } as Tags, recipe, recipe_servings: servings };
  }).filter((o) => !isBlocked([o.title, ...frozenRecipe(o.title).steps].join(" ; "), blocked));
  if (!made.length) return false;
  await logEvent(p.id, "frozen_offered", { items: made.length });
  return await sendOptions(p, slot, servings, tz, made, null, false, false, !!opts.tomorrow, opts.lead);
}

async function sendStarter(p: P, slot: Slot, servings: number, tz: string, o: {
  picks: BasePick[]; safe: Item[]; unsureIds: Set<string>; planIds: Set<string>; plan: Plan | null; urgent: Item | null;
  ctx: Context; scoring: ReturnType<typeof scoringFrom>; taste: ReturnType<typeof learn>; today: Item[]; basics: string[]; loved: string[]; belief: Map<string, { p: number; belief: string }>;
}): Promise<boolean> {
  const name = (i: Item) => foodWord(shortName(i.name));
  const recent = (await sql`select props->>'style' as style from events where participant_id = ${p.id} and event in ('daily_sent', 'ideas_nudge')
    and props ? 'style' order by at desc limit 6`).map((r) => String(r.style));
  const seed = `${p.id}:${slot}:${today(tz)}`;
  const ask = { slot: slot === "lunch" ? "lunch" as const : "dinner" as const, today: o.today.map(name), recent, seed };

  // Not a dish a notification already offered in the last 10 days, while there are others.
  const offered = new Set((await sql`select options->0->>'base' as base from suggestions where participant_id = ${p.id}
    and options->0 ? 'starter' and sent_at > now() - interval '10 days'`).map((r) => String(r.base)));
  // A food going off today comes before a dish with a swap or a food to buy that doesn't use it.
  const usesToday = (b: BasePick) => [...b.have, ...b.standIns].some((h) => o.today.includes(o.safe[h.index]));
  const picks = o.today.length ? o.picks.filter((b) => tierOf(b) === "exact" || usesToday(b)) : o.picks;
  const bought = (await sql`select 1 from suggestions where participant_id = ${p.id} and options->0 ? 'starter'
    and jsonb_array_length(coalesce(options->0->'to_buy', '[]'::jsonb)) > 0 and sent_at > now() - interval '3 days' limit 1`).length > 0;
  // Never "buy this" on top of a food Pronto isn't sure is still there.
  const firm = (b: BasePick) => b.have.every((h) => !o.unsureIds.has(o.safe[h.index].id) && !o.safe[h.index].is_staple);
  let cands = closest(picks.filter((b) => tierOf(b) !== "need" || firm(b)), offered, !bought).map((b) => {
    const used = [...new Set([...b.have, ...b.standIns].map((h) => h.index))].map((n) => o.safe[n]);
    const fresh = used.filter((i) => !i.is_staple && !["pantry", "drink"].includes(i.food_group));
    return { pick: b, used, title: b.recipe.title, minutes: b.recipe.minutes, kind: b.recipe.kind, cuisine: b.recipe.cuisine, base: b.recipe.id,
      difficulty: b.recipe.difficulty, tags: recipeTags(b.recipe), main: (fresh[0] ?? used[0]).id,
      foodsDays: used.map((i) => i.is_staple ? null : daysFrom0(i.est_use_by, tz)) };
  });
  // Tonight's food from the week's plan first, as for every idea.
  if (o.planIds.size && cands.some((c) => c.used.some((i) => o.planIds.has(i.id)))) cands = cands.filter((c) => c.used.some((i) => o.planIds.has(i.id)));
  if (cands.some((c) => !offered.has(c.base))) cands = cands.filter((c) => !offered.has(c.base));
  // One dish: the best one, without the "one of three is balanced" promise, which the next two keep.
  const best = cands.length ? choose(cands, o.ctx, 1, { ...o.scoring, balancedMin: 0 }).picked[0] : undefined;
  if (!best) {
    // Foods Pronto is sure of first.
    const sure = o.safe.filter((i) => !o.unsureIds.has(i.id) && !i.is_staple);
    const turn = Math.floor(Date.now() / 86400000) * 2 + (slot === "lunch" ? 0 : 1);
    const pair = pairOf(sure, turn).length ? pairOf(sure, turn) : pairOf(o.safe, turn);
    const [r] = await sql`select (select max(received_at) from receipts where participant_id = ${p.id}) as last,
      exists(select 1 from events where participant_id = ${p.id} and event = 'ideas_nudge' and props->>'style' = any(${SHOP_STYLES}) and at > now() - interval '4 days') as asked`;
    const old = r?.last && !r.asked && Date.now() - new Date(r.last).getTime() >= 14 * 86400000;
    const n = mealPush({ ...ask, dish: null, fallback: {
      pair: pair.map(name), unsure: pair.some((i) => o.unsureIds.has(i.id)), loved: o.loved.length ? o.loved[turn % o.loved.length] : undefined,
      ...(old ? { lastReceipt: new Intl.DateTimeFormat("en-GB", { timeZone: tz, day: "numeric", month: "long" }).format(new Date(r.last)) } : {}),
    } });
    if (!n) return false;
    const shop = SHOP_STYLES.includes(n.style);
    // The foods it named: opening it makes dishes with them (nudgeFoods), and not before.
    const named = FOOD_STYLES.includes(n.style) ? (ask.today.length ? o.today.slice(0, 1) : pair) : [];
    await logEvent(p.id, "ideas_nudge", { slot, style: n.style, ...(named.length ? { items: named.map((i) => i.id).join(",") } : {}) });
    await withPush({ kind: "ideas", title: n.title, body: n.body, style: n.style, url: shop ? "/fridge" : named.length ? "/dishes" : "/" }, () => sendMessage(p.telegram_chat_id, `<b>${escapeHtml(n.title)}</b>\n${escapeHtml(n.body)}`, undefined, true));
    return true;
  }
  const byDate = [...best.used].filter((i) => !i.is_staple).sort((a, b) =>
    Number(["pantry", "drink"].includes(a.food_group)) - Number(["pantry", "drink"].includes(b.food_group)) || (daysFrom0(a.est_use_by, tz) ?? 999) - (daysFrom0(b.est_use_by, tz) ?? 999));
  const foods = byDate.length ? byDate : best.used;
  const unsure = best.used.find((i) => o.unsureIds.has(i.id) || i.is_staple);
  const recipe = best.pick.recipe;
  const has = new Set(best.pick.have.map((h) => h.key));
  const standIn = best.pick.standIns[0];
  const swap = standIn ? { have: name(o.safe[standIn.index]), for: plainFood(standIn.key).replace(/^an? /, "") } : undefined;
  const need = best.pick.missing.length ? plainFood(best.pick.missing[0]) : undefined;
  const everything = !unsure && !swap && !need && recipe.foods.every((f) => has.has(f) || o.basics.includes(f) || o.basics.includes(`${f}s`))
    && recipe.extras.every((x) => ALWAYS.test(x.trim()) || (o.basics.includes("spices") && DRY_SPICES.test(x.trim())) || (o.basics.includes("chilli_flakes") && /^chilli flakes$/i.test(x.trim())));
  const rated = ratingOf(o.taste, { title: best.title, base: best.base });
  const dish: PushDish = { title: best.title, minutes: best.minutes, moods: recipe.moods, kind: recipe.kind, foods: foods.map(name), everything,
    ...(rated ? { stars: rated.stars } : {}), ...(unsure ? { unsure: name(unsure) } : {}), ...(swap ? { swap } : {}), ...(need ? { need } : {}) };
  // Every wording too long for a lock screen: the plain one, just as honest.
  const n = mealPush({ ...ask, dish }) ?? { style: "plain", title: cut(dish.title, 40),
    body: cut(need ? `One thing to buy: ${need}. ${dish.minutes} min.` : unsure ? `If you still have the ${name(unsure)}. ${dish.minutes} min.` : `Ready in ${dish.minutes} min.`, 90) };
  const names = foods.slice(0, 3).map(name);
  const option: Option = {
    title: best.title, emoji: STARTER_EMOJI[recipe.kind] ?? "🍽️", minutes: best.minutes,
    reason: `Uses your ${names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0]}.${swap ? ` The ${swap.have} stands in for the ${swap.for}.` : ""}`,
    item_ids: best.used.map((i) => i.id), uses_urgent: !!o.urgent && best.used.some((i) => i.id === o.urgent!.id),
    may_have: best.used.filter((i) => i.is_staple).map(name), to_buy: need ? [{ item: foodLabel(best.pick.missing[0]).split(/ \/ | \(/)[0], why: "not in your kitchen yet" }] : [], kind: recipe.kind, cuisine: recipe.cuisine, tags: best.tags,
    balance: balanceScore(best.tags), use_today: best.usesToday, score: best.score, base: recipe.id, starter: true,
  };
  withDoubts(option, o.safe, o.unsureIds, o.belief, o.basics); // "if you still have", and the question on the dish
  return await sendOptions(p, slot, servings, tz, [option], o.urgent, false, true, false, undefined, o.plan,
    { starter: { kind: "ideas", title: n.title, body: n.body, style: n.style, url: "/dishes" } });
}

// Cooking time named in a typed request: "ready in 10 minutes" → 10, "quick"
// → 20, as the Quick button (request-match check, Martin 2 Dec).
export function minutesAsked(text: string): number | undefined {
  const t = text.toLowerCase();
  const n = t.match(/\b(\d{1,3})\s*(?:minutes|minute|mins|min)\b/);
  if (n) return Math.max(5, Math.min(180, Number(n[1])));
  if (/\b(quick|quickly|fast|rapid|in a hurry|no time|veloce|rapido)\b/.test(t)) return 20;
  return undefined;
}

// A food counts as asked for when the request names it as something to use
// ("with the prawns", "use the minced beef", or just "chicken"), not when a
// dish name shares a word with a product: "Thai green curry" is not a request
// for the prawn curry onigiri (request-match check, Martin 2 Dec).
export function asksFor(request: string, name: string): boolean {
  const asked = request.toLowerCase().replace(/^what i want:\s*/, "").trim();
  return name.toLowerCase().split(/[^\p{L}]+/u).some((w) => w.length > 3 &&
    new RegExp(`(?:^|\\b(?:with|use|using|the|my|some|up|of|and|cook|con)\\s+(?:[\\p{L}-]+\\s+)?)${w}`, "u").test(asked));
}

// "Garlic-free Prawn Pesto Trofie" → "Prawn Pesto Trofie": a dish name says
// what's in it. "X-free" stays only for something they avoid, or eggs (for
// dishes normally made with raw egg).
export function plainTitle(title: string, blocked: string[]): string {
  const out = title.replace(/\b([A-Za-z]+)-free\s+/gi, (m, w: string) => {
    const word = w.toLowerCase();
    // "Gluten-free" for a coeliac: their list holds "wheat", "pasta"…, not "gluten".
    const group = allergenWords({ dairy: "milk", lactose: "milk", nut: "tree_nuts" }[word] ?? word);
    // Only the first word: the lists share others ("pancake" is under gluten, eggs and milk).
    const avoided = blocked.some((b) => b.includes(word)) || (group.length > 0 && blocked.includes(group[0]));
    return word === "egg" || avoided ? m : "";
  }).trim();
  return out ? out[0].toUpperCase() + out.slice(1) : title;
}

// Checks every option in code and drops any that fails.
function checkOptions(
  raw: RawOption[],
  safe: Item[],
  blocked: string[],
  urgent: Item | null,
  allowBuying = false,
): Option[] {
  const options: Option[] = [];
  for (const o of raw) {
    const used = [...new Set(o.ingredients)].map((n) => safe[n]);
    if (!used.length || used.some((u) => !u)) continue; // something not on the list
    // Items to buy only when the person chose that, at most 3, and checked
    // against the allergen and diet list like everything else.
    const toBuy = (o.to_buy ?? []).filter((b) => b.item?.trim());
    if (toBuy.length && (!allowBuying || toBuy.length > 3)) continue;
    // Kept apart with " ; ", so two foods never read as one ("coconut", "milk").
    if (isBlocked([o.title, o.english ?? "", o.reason, ...toBuy.flatMap((b) => [b.item, b.why])].join(" ; "), blocked)) continue;
    if (used.some((u) => u.food_group === "raw_meat") && RAW_WORDS.test(`${o.title} ${o.reason}`)) continue;
    if (RAW_EGG.test(`${o.title} ${o.reason}`) && !EGG_SAFE.test(`${o.title} ${o.reason}`)) continue;
    if (NOT_FULLY_COOKED.test(`${o.title} ${o.reason}`)) continue;
    options.push({
      title: plainTitle(o.title.trim(), blocked),
      // One short emoji only; anything else falls back to a plate.
      emoji: o.emoji && [...o.emoji.trim()].length <= 3 && !/[\p{L}\p{N}]/u.test(o.emoji) ? o.emoji.trim() : "🍽️",
      minutes: o.minutes,
      reason: o.reason.trim(),
      item_ids: used.map((u) => u.id),
      uses_urgent: !!urgent && used.includes(urgent),
      may_have: used.filter((u) => u.is_staple).map((u) => shortName(u.name).toLowerCase()),
      to_buy: toBuy.map((b) => ({ item: b.item.trim(), why: b.why.trim() })),
      kind: String(o.kind ?? "other").toLowerCase().trim(),
      cuisine: String(o.cuisine ?? "").toLowerCase().trim().replace(/[\s-]+/g, "_"),
      tags: guardTags(o, used, `${o.title} ${o.reason}`),
      base: String(o.base ?? "").trim() || undefined,
      english: String(o.english ?? "").replace(/\s+/g, " ").trim().slice(0, 60) || undefined,
    });
  }
  return options;
}

async function sendOptions(
  p: P, slot: Slot, servings: number, tz: string, chosen: Option[], urgent: Item | null, onRequest: boolean,
  scheduled = false, tomorrow = false, lead?: string, plan: Plan | null = null,
  // starter: its notification, already written. into: add these to the dish of that suggestion.
  more: { starter?: Push; into?: string; first?: Option; spares?: Option[]; limited?: boolean } = {},
): Promise<boolean> {
  const chatId = p.telegram_chat_id;
  chosen.forEach((o, n) => {
    // "Most urgent" only when it really is close (month-1 personas saw
    // "the pasta (cook by 3 May)" marked urgent).
    const close = !!urgent?.est_use_by && new Date(urgent.est_use_by).getTime() - Date.now() < 5 * 86400000;
    const main = o.uses_urgent && !o.use_today && n === 0 && urgent && close
      ? T.urgentNote(shortName(urgent.name).toLowerCase(), byWhen(urgent.est_use_by!, tz))
      : sentence(o.reason);
    o.note = noteOf(o, main);
  });
  // The same suggestion grows from one dish to three, so a dish already picked or a recipe
  // already written stays.
  const [s] = more.into
    ? await sql`update suggestions set options = jsonb_build_array(options->0) || ${sql.json(chosen)}
        where id = ${more.into} and participant_id = ${p.id} returning id, options`
    : await sql`
    insert into suggestions (participant_id, slot, servings, options, meal_on)
    values (${p.id}, ${slot}, ${servings}, ${sql.json(chosen)}, (now() at time zone ${tz})::date + ${tomorrow ? 1 : 0}::int)
    returning id`;
  if (!s) return false;
  // Something someone can't have was named (only that it was, never what): recipe-only.ts keeps to it.
  if (more.limited) await sql`update suggestions set limited = true where id = ${s.id}`;
  if (more.spares?.length) await sql`update suggestions set spares = ${sql.json(more.spares as any)} where id = ${s.id}`;
  if (more.into) chosen = s.options as Option[];
  // Anything going off today or tomorrow, said plainly at the top.
  const due = await expiryLine(p.id, tz);
  let text = `${lead ? `${escapeHtml(lead)}\n\n` : ""}${due ? `${due}\n\n` : ""}${ideasText(slot, servings, chosen, tomorrow, !!more.starter)}`;
  const buttons = ideasButtons(s.id, chosen.length);
  // The plan in a line, and what to freeze today because it won't fit before
  // its date (Martin: suggest freezing when there's more than can be eaten).
  if (plan) {
    const line = planLine(plan, tz);
    if (line) text += `\n\n${escapeHtml(line)}`;
    const freeze = plan.freeze.filter((i) => !chosen.some((o) => o.item_ids.includes(i.id)));
    if (freeze.length) {
      text += `\n${T.planFreeze(freeze.map((i) => escapeHtml(shortName(i.name).toLowerCase())).join(" and the "))}`;
      buttons.push(...(freezeButtons(freeze.slice(0, 3)).slice(0, -1) as typeof buttons));
      await logEvent(p.id, "plan_freeze_offered", { items: freeze.length });
    }
  }
  // The evening message may carry one "take it out tonight" heads-up
  // (scripts section 8), so there is still only one scheduled message.
  const thaw = scheduled && slot === "dinner" ? await defrostCandidate(p.id, tz) : null;
  if (thaw) {
    text += `\n\n${T.defrostHeadsUp(escapeHtml(thaw.label), thaw.plural)}`;
    buttons.push([
      { text: T.defrostDoneButton, callback_data: `dh:${thaw.id}:y` },
      { text: T.notTomorrow, callback_data: `dh:${thaw.id}:n` },
    ]);
    await logEvent(p.id, "defrost_reminder_sent", { item: thaw.id });
  }
  // At most one line, from the weekly question budget (belief.ts): "Not sure
  // you still have the spinach", about at most 2 foods these ideas rely on,
  // or else "Still got the mince?" about an opened pack. Never before the
  // ideas, never instead of them.
  const used = chosen.flatMap((o) => o.item_ids);
  const q = thaw ? null : (await ideasCheck(p.id, used)) ?? ((await questionBudget(p.id)) ? await stockQuestion(p.id, tz, used) : null);
  if (q) {
    text += `\n\n${escapeHtml(q.text)}`;
    buttons.push(...(q.keyboard as typeof buttons));
  }
  // The notification names the top dish (push-text.ts); only for the scheduled ideas.
  const push = more.starter ?? (scheduled ? ideasPush({
    slot, tomorrow, useToday: (await dueSoon(p.id, tz)).today.map((d) => shortName(d.name).toLowerCase()),
    dishes: chosen.map((o) => ({ title: o.title, minutes: o.minutes, uses: o.item_ids.length })),
  }) : null);
  await (push ? withPush(push, () => sendMessage(chatId, text, buttons, true)) : sendMessage(chatId, text, buttons, true));
  await logEvent(p.id, "daily_sent", { slot, on_request: onRequest, options: chosen.length, ...(more.starter?.style ? { style: more.starter.style } : {}) });
  return true;
}

// A reason always ends as a full sentence, so a following note reads well.
export function sentence(text: string): string {
  const t = text.trim();
  return /[.!?)]$/.test(t) ? t : `${t}.`;
}

function ideasText(slot: Slot, servings: number, options: Option[], tomorrow = false, starter = false): string {
  const lines = options.map((o, n) => {
    const buy = o.to_buy?.length
      ? `\n🛒 ${T.buyLine(o.to_buy.map((b) => `${escapeHtml(b.item)} (${escapeHtml(b.why)})`).join(", "))}`
      : "";
    return o.out ? "" : `${n + 1}. ${o.emoji} <b>${escapeHtml(o.title)}</b>, about ${o.minutes} min.\n<i>${escapeHtml(o.note ?? sentence(o.reason))}</i>${buy}`;
  });
  return `<b>${T.ideasHeader(slot, servings, tomorrow)}</b>\n\n${lines.filter(Boolean).join("\n\n")}\n\n${starter ? T.starterPick : T.ideasPick}\n${T.ideasDisclaimer}`;
}

function ideasButtons(suggestionId: string, count: number) {
  return [
    Array.from({ length: count }, (_, n) => ({ text: String(n + 1), callback_data: `s:${suggestionId}:${n + 1}` })),
    [{ text: T.ateOut, callback_data: `s:${suggestionId}:out` }, { text: T.skipped, callback_data: `s:${suggestionId}:skip` }],
    [{ text: T.cookedOther, callback_data: `s:${suggestionId}:other` }],
    [{ text: T.moreIdeas, callback_data: `s:${suggestionId}:more` }, missingButton(suggestionId)],
  ];
}

// "Want me to think wider?" (scripts 5a), after [More ideas] or "other options".
export function thinkWiderButtons(suggestionId: string) {
  return [
    [{ text: T.stayWithFridge, callback_data: `x:${suggestionId}:stay` }],
    [{ text: T.openToBuying, callback_data: `x:${suggestionId}:buy` }],
    [
      { text: T.moreTime, callback_data: `x:${suggestionId}:more` },
      { text: T.lessTime, callback_data: `x:${suggestionId}:less` },
    ],
  ];
}

// Cooking time for "I have more time" / "Something quicker", from the
// person's usual time: at least 30 minutes more (up to 90), or 15 minutes.
export function widerMinutes(usual: number, choice: string): number | undefined {
  if (choice === "more") return Math.min(90, Math.max(usual + 30, usual * 2));
  if (choice === "less") return usual <= 15 ? 10 : 15;
  return undefined;
}

// New ideas after "think wider": never the dishes already shown; with
// buying allowed, up to 3 extra items per meal.
export async function moreIdeas(p: P, suggestionId: string, choice: string): Promise<boolean> {
  const [s] = await sql`select slot, servings, options from suggestions where id = ${suggestionId} and participant_id = ${p.id}`;
  if (!s) return false;
  const event = { buy: "open_to_buying", more: "more_time", less: "less_time" }[choice] ?? "stay_with_fridge";
  await logEvent(p.id, event);
  return sendIdeas(p, s.slot, {
    servings: s.servings,
    avoid: (s.options as Option[]).map((o) => o.title),
    allowBuying: choice === "buy",
    minutes: widerMinutes(p.weekday_cook_minutes ?? 30, choice),
    longer: choice === "more",
  });
}

// Does an idea hold a food the person now avoids? The ideas were checked when they were made;
// an allergy, diet or dislike added since then counts from that moment too. Read: everything
// the person sees (the kept recipe with its steps too), its foods, and the cookbook dish it follows.
type Shown = Partial<Option> & { english?: string | null; recipe?: { ingredients?: { name: string; amount?: string }[]; steps?: string[]; doneness?: string; cards?: { title?: string }[] } };
export const ideaText = (o: Shown, foods: string[], base?: BaseRecipe): string =>
  [o.title ?? "", o.english ?? "", o.reason ?? "", ...foods, ...(o.to_buy ?? []).flatMap((b) => [b.item, b.why ?? ""]),
    ...(o.recipe?.ingredients ?? []).flatMap((i) => [i.name, i.amount ?? ""]), ...(o.recipe?.cards ?? []).map((c) => c.title ?? ""),
    ...(o.recipe?.steps ?? []), o.recipe?.doneness ?? "", ...(base ? [baseText(base)] : [])].join(" ; ");
const baseText = (r: BaseRecipe) => recipeText(r, (tag) => allergenWords(tag)[0] ?? tag);
// The cookbook dishes this person can't have, by id: never an idea's base, never its photo.
export async function avoidedDishes(avoid: string[]): Promise<Set<string>> {
  return new Set(avoid.length ? (await loadCookbook()).filter((r) => isBlocked(baseText(r), avoid)).map((r) => r.id) : []);
}
// One answer per idea, in the same order.
export async function avoidedNow(pid: string, options: Option[], list?: string[]): Promise<boolean[]> {
  const avoid = list ?? await blocklist(pid);
  if (!avoid.length || !options.length) return options.map(() => false);
  const ids = [...new Set(options.flatMap((o) => o.item_ids ?? []))];
  const rows = ids.length ? await sql`select id, name, raw_text from items where id = any(${ids}::uuid[]) and participant_id = ${pid}` : [];
  const food = new Map(rows.map((r) => [r.id as string, `${r.name} ; ${r.raw_text ?? ""}`]));
  const bases = options.some((o) => o.base) ? new Map((await loadCookbook()).map((r) => [r.id, r])) : new Map<string, BaseRecipe>();
  return options.map((o) => isBlocked(ideaText(o, (o.item_ids ?? []).map((id) => food.get(id) ?? ""), o.base ? bases.get(o.base) : undefined), avoid));
}
export const holdsAvoided = async (pid: string, options: Option[]) => (await avoidedNow(pid, options)).includes(true);

// The most recent ideas sent today, for a typed "other options". None if they can't have any
// of them now; a dish already chosen counts alone, so it never disappears for another's sake.
export async function latestSuggestionToday(pid: string, tz: string): Promise<string | null> {
  const [s] = await sql`
    select id, options, tapped_option from suggestions
    where participant_id = ${pid}
      and (sent_at at time zone ${tz})::date = (now() at time zone ${tz})::date
    order by sent_at desc limit 1`;
  if (!s) return null;
  const out = await avoidedNow(pid, s.options ?? []);
  return (s.tapped_option ? out[s.tapped_option - 1] : out.length > 0 && out.every(Boolean)) ? null : s.id;
}

// Item ids reserved by planned meals that aren't confirmed yet.
async function reservedItemIds(pid: string): Promise<Set<string>> {
  const rows = await sql`
    select options, tapped_option from suggestions
    where participant_id = ${pid} and outcome = 'planned' and tapped_option is not null`;
  const ids = new Set<string>();
  for (const r of rows) for (const id of r.options[r.tapped_option - 1]?.item_ids ?? []) ids.add(id);
  return ids;
}

// [Back] under a recipe: the meal is no longer planned, and the same ideas
// are shown again to choose from.
export async function showIdeasAgain(pid: string, chatId: number, suggestionId: string): Promise<boolean> {
  const [s] = await sql`
    update suggestions set tapped_option = null, tapped_at = null, outcome = null
    where id = ${suggestionId} and participant_id = ${pid} and outcome = 'planned'
    returning slot, servings, options`;
  if (!s) return false;
  await logEvent(pid, "recipe_back");
  if (await holdsAvoided(pid, s.options)) { await sendMessage(chatId, T.ideasAvoided, [[{ text: T.moreIdeas, callback_data: `s:${suggestionId}:more` }]]); return true; }
  await sendMessage(chatId, ideasText(s.slot, s.servings, s.options), ideasButtons(suggestionId, s.options.length), true);
  return true;
}

// [Cooked] under a recipe, or 12 hours without an answer (assumed = true):
// the meal goes into the meal log and its fresh ingredients are partly used.
export async function confirmCooked(pid: string, suggestionId: string, assumed: boolean, day: string | null = null): Promise<string | null> {
  const [s] = await sql`
    update suggestions set outcome = 'cooked'
    where id = ${suggestionId} and participant_id = ${pid} and outcome = 'planned'
    returning slot, servings, options, tapped_option, meal_on::text as meal_on`;
  if (!s) return null;
  const o: Option = s.options[s.tapped_option - 1];
  // A guess can turn out wrong: what the foods were is kept, so "No, I didn't cook it" puts them back (cook-ask.ts).
  const foods = () => sql`select id, est_left::float as est_left, confidence::float as confidence, status, opened_at, used_at, storage, food_group, est_use_by::text as est_use_by, shelf_life_source
    from items where id = any(${o.item_ids}::uuid[]) and participant_id = ${pid}`;
  const before = assumed ? await foods() : [];
  const [meal] = await sql`
    insert into meal_log (participant_id, dish_name, servings, ingredients_deducted, assumed, slot, cuisine)
    values (${pid}, ${o.title}, ${s.servings}, ${sql.json(o.item_ids)}, ${assumed}, ${s.slot}, ${o.cuisine || null}) returning id`;
  // How much each pack lost: the recipe's amounts against the pack size (or
  // standard portions). Less sure when the meal was only assumed.
  const recipe = (o as Option & { recipe?: { ingredients: { name: string; amount: string }[] } }).recipe;
  await useUp(pid, await recipeUses(o.item_ids, recipe, s.servings), assumed ? 0.5 : 0.9);
  await moveOpenedToFridge(o.item_ids, assumed ? s.meal_on : day);
  if (assumed) {
    const after = new Map((await foods()).map((f) => [f.id, f]));
    await sql`update meal_log set foods_before = ${sql.json(before.map((f) => {
      const a = after.get(f.id);
      return { ...f, after_left: a?.est_left ?? null, after_status: a?.status, after_storage: a?.storage ?? null, after_use_by: a?.est_use_by ?? null };
    }) as any)} where id = ${meal.id}`;
  }
  await logEvent(pid, assumed ? "cooked_assumed" : "cooked_confirmed");
  return o.title;
}

// A tap under the ideas. A chosen meal is "planned": its recipe is sent and
// its ingredients are reserved until [Cooked] (or 12 hours) or [Back].
export async function ideasTap(
  pid: string, suggestionId: string, choice: string,
): Promise<{ ok: boolean; avoided?: boolean; title?: string; option?: Option; servings?: number }> {
  const [s] = await sql`select * from suggestions where id = ${suggestionId} and participant_id = ${pid}`;
  // A different idea tapped while one is planned (not cooked yet): switch to
  // it. Only one recipe is planned at a time, so the first one's foods are freed.
  const switching = s?.outcome === "planned" && ["1", "2", "3"].includes(choice) && Number(choice) !== s.tapped_option;
  if (!s || (s.tapped_at && !switching)) return { ok: false };

  if (["1", "2", "3"].includes(choice)) {
    const o: Option | undefined = s.options[Number(choice) - 1];
    if (!o || o.out) return { ok: false };
    if (await holdsAvoided(pid, [o])) return { ok: false, avoided: true };
    // Only if it is still the dish they saw: one can be replaced at the same moment (stillHave).
    const [ok] = await sql`update suggestions set tapped_option = ${Number(choice)}, tapped_at = now(), outcome = 'planned'
      where id = ${s.id} and options #>> ${[String(Number(choice) - 1), "title"]}::text[] = ${o.title} returning id`;
    if (!ok) return { ok: false };
    await logEvent(pid, "option_tapped", { option: Number(choice) });
    return { ok: true, title: o.title, option: o, servings: s.servings };
  }
  const outcome = choice === "out" ? "ate_out" : choice === "skip" ? "skipped" : "other";
  await sql`update suggestions set tapped_at = now(), outcome = ${outcome} where id = ${s.id}`;
  await logEvent(pid, outcome === "other" ? "cooked_other" : outcome);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Recipe on tap (scripts section 6). Written only for the chosen dish, from
// that idea's own foods, then checked in code like the ideas themselves.

// Cook with me shows each step as a card (Martin, 21 Dec, canvas A3 · 2): a
// title, the foods that go in now (their photos) and one part per place
// ("In the pan · low heat"). The chat and every check keep using plain steps,
// made here from the cards, so nothing else changes.
export type Card = { title: string; uses: string[]; parts: { place: string; heat: string; text: string }[] };
export function fromCards(r: { ingredients: { name: string; amount: string }[]; steps: Card[]; doneness: string }) {
  const cards = (r.steps ?? []).filter((c) => c && Array.isArray(c.parts) && c.parts.some((x) => x?.text?.trim()))
    .slice(0, 8)
    .map((c) => ({
      title: String(c.title ?? "").slice(0, 40),
      uses: (c.uses ?? []).filter((u) => r.ingredients.some((i) => i.name === u)).slice(0, 3),
      parts: c.parts.filter((x) => x?.text?.trim()).slice(0, 2).map((x) => ({ place: x.place, heat: x.heat, text: x.text.trim() })),
    }));
  return { ingredients: r.ingredients, steps: cards.map((c) => c.parts.map((x) => x.text).join(" ")), doneness: r.doneness, cards };
}

const RECIPE_SYSTEM = `${PRINCIPLES}

Your job now: you write short, clear home recipes.
Use only the listed foods, plus salt, pepper, oil and water. Scale the amounts to the servings, in metric units.
Meat, poultry, fish and eggs are always fully cooked: give a simple doneness check (for example "until no longer pink inside"). Never raw meat.
All cooking times and temperatures are estimates, and the steps should say so:
- For anything that comes in a package with its own instructions (pasta, rice, couscous, ready meals, sauces, pre-cooked or frozen vegetables), tell the person to follow the packet and give your time only as a guide, for example "Cook for about 9–10 minutes (check the packet, times vary)."
- For fresh food (meat, fish, eggs, vegetables), give an approximate time and let the doneness check decide, for example "about 4 minutes per side, until no longer pink inside".
At most 8 short steps. Do not give medical or nutrition advice.
In savoury dishes, say when to add salt ("a pinch of salt"), unless a food in the dish is already salty. If meat or fish is salted only at the end, say so in the step where it cooks.
Write every step so someone who rarely cooks can follow it (Martin, 21 Dec):
- Say where it happens (which pan, pot, bowl, board, tray or the oven) and how hot (low, medium or high heat, or the oven temperature).
- Say roughly how long and how to tell it's done.
- Explain a cooking word in plain words the first time it comes up, for example "simmer (bubbling gently on low heat)".
- If two things happen at the same time in different places (sauce in a pan, pasta in a pot), give each its own part, with its own place.
- Keep the method of the recipe you were given; only make it clearer.
For each step give a short title (2 to 4 words), the listed foods that go in at that step (their names exactly as in your ingredients list, none if nothing new goes in), and its parts: one part per place, each with the place, the heat and the instruction.`;

const RECIPE_SCHEMA = {
  type: "object",
  properties: {
    ingredients: {
      type: "array",
      items: {
        type: "object",
        properties: { name: { type: "string" }, amount: { type: "string" } },
        required: ["name", "amount"],
        additionalProperties: false,
      },
    },
    steps: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          uses: { type: "array", items: { type: "string" } },
          parts: {
            type: "array",
            items: {
              type: "object",
              properties: {
                place: { type: "string", enum: ["pan", "pot", "oven", "air_fryer", "microwave", "tray", "bowl", "board", "grill", "blender", "plate", "none"] },
                heat: { type: "string", enum: ["off", "low", "medium", "high", "oven"] },
                text: { type: "string" },
              },
              required: ["place", "heat", "text"],
              additionalProperties: false,
            },
          },
        },
        required: ["title", "uses", "parts"],
        additionalProperties: false,
      },
    },
    doneness: { type: "string" },
  },
  required: ["ingredients", "steps", "doneness"],
  additionalProperties: false,
};

type Written = NonNullable<Option["recipe"]>;
// Writes the recipe and keeps it with the idea, or takes the one already kept. Nothing is chosen
// and nothing is sent: the dish page shows it before "Cook this" (Martin, 28 Dec).
export async function writeRecipe(
  p: { id: string }, o: Option, servings: number, suggestionId: string, tweak?: string,
): Promise<Written | "unavailable" | "blocked"> {
  const items: Item[] = await sql`
    select id, name, raw_text, food_group, storage, est_use_by, is_staple from items
    where id = any(${o.item_ids}::uuid[])`;
  if (!items.length || await holdsAvoided(p.id, [o])) return "blocked";
  const { main } = await models();
  const answers = stored((await sql`select assessment from participants where id = ${p.id}`.catch(() => [] as any[]))[0]?.assessment);
  const tools = toolsOf(answers);
  const gear = stepsLine(tools, servings);
  // "Number 1, but my guest can't have eggs": that counts for this recipe too.
  const blocked = [...await blocklist(p.id), ...saidLimits(tweak ?? "")];
  const [asked] = await sql`select limited from suggestions where id = ${suggestionId}`;
  const only = !!asked?.limited || mustStay(tweak ?? "");
  const kitchenNames = tweak ? (await sql`select name from items where participant_id = ${p.id} and status <> 'gone' and storage <> 'freezer'`).map((r) => shortName(r.name).toLowerCase()) : [];
  // Items to buy (only after "I'm open to buying a few things") are part of the recipe.
  const toBuy = o.to_buy ?? [];
  const foods = [...items.map((i) => `- ${shortName(i.name)}`), ...toBuy.map((b) => `- ${b.item} (to buy)`)].join("\n");
  // The tested recipe this idea was built on gives the method (skeletons, Martin 18 Dec).
  // Never one that names a food on their blocklist, and not in the strict retries below.
  const base = o.base ? (await loadCookbook()).find((r) => r.id === o.base) : undefined;
  const shape = base && !isBlocked([base.title, ...base.foods.map((f) => f.replace(/_/g, " ")), ...base.extras, ...base.steps].join(" ; "), blocked)
    ? `\n${skeletonLines(base)}` : "";
  const write = (extra: string) =>
    askJson<{ ingredients: { name: string; amount: string }[]; steps: Card[]; doneness: string }>({
      purpose: "daily_ideas",
      model: main,
      system: RECIPE_SYSTEM,
      user: `Dish: ${o.title}\nServings: ${servings}\nCooking time: about ${o.minutes} minutes\nFoods:\n${foods}${tweak ? `\nThe person asked for this change: ${tweak.slice(0, 200)}. Make it if the food they name is in their kitchen (${kitchenNames.slice(0, 40).join(", ")}) or a basic like salt, oil or water; otherwise keep the dish and say in the first step that it isn't on their list.` : ""}${extra}${gear}`,
      schema: RECIPE_SCHEMA,
      effort: "low",
      maxTokens: 4000,
      participantId: p.id,
    }).then((r) => (r ? fromCards(r) : null)).catch((e) => {
      logError("recipe", e);
      return null;
    });
  // The same checks as the ideas: nothing blocked, no meat served raw
  // ("until no longer raw inside" is fine).
  // why: which check failed, for the log only. Never the word, so nothing about anyone's allergies is kept.
  let why = "";
  const fail = (x: string) => { why = x; return false; };
  const passes = (r: { ingredients: { name: string; amount?: string }[]; steps: string[]; doneness: string; cards?: Card[] } | null) => {
    if (!r?.steps?.length) return fail("empty");
    const text = [...r.ingredients.map((i) => i.name), ...r.steps, r.doneness].join(" ");
    // Everything the person reads: amounts and step titles too.
    const shown = [...r.ingredients.flatMap((i) => [i.name, i.amount ?? ""]), ...(r.cards ?? []).map((c) => c.title), ...r.steps, r.doneness];
    if (isBlocked(shown.join(" ; "), blocked)) return fail("food");
    if (NOT_FULLY_COOKED.test(text)) return fail("doneness");
    if (!stepsFit(r, tools, servings)) return fail("tool"); // a tool they don't have
    // Someone at the table can't have something: only the dish's own foods (and what the change asked for).
    if (only && extraFood(r, o.title, [...items.map((i) => shortName(i.name)), ...toBuy.map((b) => String(b.item)), ...foodsNamed(tweak ?? "").filter((f) => !isBlocked(f, blocked))])) return fail("extra");
    // "Prosciutto crudo" is a cured ham, not raw meat: saltimbocca keeps its name.
    if (items.some((i) => i.food_group === "raw_meat") && SERVED_RAW.test(text.replace(/\bprosciutto crudo\b/gi, "prosciutto"))) return fail("raw");
    return true;
  };

  // If the recipe fails, it almost always added something that isn't in the
  // idea (butter, cream, a garnish). Ask once more, strictly. Claude is never
  // told which word failed, so no one's allergies are revealed.
  const STRICT =
    "\nUse strictly only the foods listed above, plus salt, pepper, oil and water. Do not mention any other food at all, not even as an option, a swap or a garnish.";
  // The same recipe each time it's shown: written once, kept with the idea.
  type Recipe = { ingredients: { name: string; amount: string }[]; steps: string[]; doneness: string; cards?: Card[] };
  const [row] = await sql`select options from suggestions where id = ${suggestionId}`;
  const index = ((row?.options ?? []) as Option[]).findIndex((x) => x.title === o.title);
  const kept = index >= 0 ? (row.options[index] as Option & { recipe?: Recipe; recipe_servings?: number }) : null;
  const reuse = !tweak && kept?.recipe && kept.recipe_servings === servings && passes(kept.recipe) ? kept.recipe : null;
  // A cookbook dish made from their own foods opens with its saved steps (Martin, 30 Dec): no AI, no wait.
  // Every check above still runs on it; if one fails, or it isn't quite that dish, the AI writes it as before.
  const ready = !reuse && !tweak && base ? readyRecipe(base, (await sql`select full_steps from recipes where id = ${base.id}`.catch((e) => { logError("ready", e); return [] as any[]; }))[0]?.full_steps, {
    title: o.title, items: items.map((i) => ({ name: i.name, food_group: i.food_group, short: shortName(i.name) })), buy: toBuy.map((b) => String(b.item)), tools, people: servings, basics: (answers as { basics?: string[] } | null)?.basics ?? [],
  }) : null;
  const saved = passes(ready) ? ready as Recipe : null;
  if (saved) await logEvent(p.id, "recipe_ready");
  let recipe: Recipe | null = reuse ?? saved ?? await write(only ? `${shape}${STRICT}` : shape);
  if (!passes(recipe)) {
    await logEvent(p.id, "recipe_rewritten", { why });
    recipe = await write(STRICT);
  }
  // Last try: the plainest possible version.
  if (!passes(recipe)) recipe = await write(`${STRICT} Keep it very simple: at most 4 short steps.`);
  if (!recipe) {
    await logEvent(p.id, "recipe_unavailable"); // the AI service didn't answer
    return "unavailable";
  }
  if (!passes(recipe)) {
    await logEvent(p.id, "recipe_blocked");
    return "blocked";
  }
  if (!reuse && index >= 0) {
    // Only on the same dish: another may have taken its place while this was being written (stillHave).
    await sql`
      update suggestions set options = jsonb_set(jsonb_set(options, ${[String(index), "recipe"]}::text[], ${sql.json(recipe)}),
        ${[String(index), "recipe_servings"]}::text[], ${sql.json(servings)})
      where id = ${suggestionId} and options #>> ${[String(index), "title"]}::text[] = ${o.title}`;
  }
  return recipe;
}

// The recipe as a chat message, with [Cooked] [Back]. Says why if none could be written safely.
export async function sendRecipe(
  p: { id: string; telegram_chat_id: number }, o: Option, servings: number, suggestionId: string, tweak?: string,
): Promise<"sent" | "unavailable" | "blocked"> {
  const recipe = await writeRecipe(p, o, servings, suggestionId, tweak);
  if (typeof recipe === "string") return recipe;
  const toBuy = o.to_buy ?? [];

  const KEYCAPS = ["1️⃣", "2️⃣", "3️⃣", "4️⃣", "5️⃣", "6️⃣", "7️⃣", "8️⃣"];
  const have = recipe.ingredients.map((i) => `▫️ ${escapeHtml(i.name)} · <i>${escapeHtml(i.amount)}</i>`).join("\n");
  const steps = recipe.steps.slice(0, 8).map((st, n) => `${KEYCAPS[n]} ${escapeHtml(st)}`).join("\n\n");
  const text = [
    `${o.emoji} <b>${escapeHtml(o.title)}</b>\n⏱️ ${o.minutes} min · 👤 ${servings} serving${servings === 1 ? "" : "s"}`,
    `🧺 <b>${T.youHave}</b>\n${have}`,
    toBuy.length
      ? `🛒 <b>${T.youNeedToBuy}</b>\n${toBuy.map((b) => `▫️ ${escapeHtml(b.item)}`).join("\n")}`
      : `🛒 <b>${T.youNeedToBuy}</b> ${T.nothing}`,
    `👩‍🍳 <b>${T.steps}</b>\n\n${steps}`,
    recipe.doneness ? `✅ <i>${escapeHtml(recipe.doneness)}</i>` : "",
    T.ideasDisclaimer,
  ].filter(Boolean).join("\n\n");
  await sendMessage(p.telegram_chat_id, text, recipeButtons(suggestionId), true);
  await logEvent(p.id, "recipe_sent");
  return "sent";
}

// After a recipe couldn't be sent: a [Try again] button if the AI service
// didn't answer, or straight back to the other ideas if no safe version
// exists (the person never gets a dead end).
export async function recipeNotSent(
  pid: string, chatId: number, suggestionId: string, result: "unavailable" | "blocked",
) {
  if (result === "unavailable") {
    return sendMessage(chatId, T.recipeRetry, [[{ text: T.tryAgain, callback_data: `k:${suggestionId}:again` }]]);
  }
  const [now] = await sql`select options from suggestions where id = ${suggestionId} and participant_id = ${pid}`;
  if (!now || !await holdsAvoided(pid, now.options ?? [])) await sendMessage(chatId, T.recipeSwap);
  return showIdeasAgain(pid, chatId, suggestionId);
}

// [Try again] after the AI service didn't answer.
export async function recipeAgain(p: { id: string; telegram_chat_id: number }, suggestionId: string) {
  const [s] = await sql`
    select options, tapped_option, servings from suggestions
    where id = ${suggestionId} and participant_id = ${p.id} and outcome = 'planned'`;
  if (!s) return;
  const result = await sendRecipe(p, s.options[s.tapped_option - 1], s.servings ?? 1, suggestionId);
  if (result !== "sent") await recipeNotSent(p.id, p.telegram_chat_id, suggestionId, result);
}

// Under a recipe: confirm it was cooked, or go back to the other ideas.
export function recipeButtons(suggestionId: string) {
  return [[
    { text: T.cookedButton, callback_data: `k:${suggestionId}:cooked` },
    { text: T.backButton, callback_data: `k:${suggestionId}:back` },
  ]];
}


// The cookbook (recipes table), read once per server instance for 10 minutes.
// It holds no personal data. If it can't be read, ideas go out without it.
let cookbook: { at: number; rows: BaseRecipe[]; waiting: BaseRecipe[] } | null = null;
export async function loadCookbook(waiting = false): Promise<BaseRecipe[]> {
  if (cookbook && Date.now() - cookbook.at < 10 * 60_000) return waiting ? cookbook.waiting : cookbook.rows;
  try {
    const rows = await sql`select id, title, cuisine, kind, minutes, moods, foods, extras, allergens, steps, needs, difficulty, veg, protein, carb, fried, rich, photo_key from recipes`;
    // Every dish shown has its own photo (Martin, 30 Dec): a new dish waits in the table until its photo is described.
    const all = rows as unknown as (BaseRecipe & { photo_key: string })[];
    cookbook = { at: Date.now(), rows: all.filter((r) => PHOTO_SEEN[r.photo_key]), waiting: all.filter((r) => !PHOTO_SEEN[r.photo_key]) };
  } catch (e) {
    logError("cookbook", e);
    cookbook = { at: Date.now(), rows: [], waiting: [] };
  }
  return waiting ? cookbook.waiting : cookbook.rows;
}

// Balance tags from the model, held back by what code can see (meal-scoring design):
// no veg claimed without a vegetable used, fried words mean fried.
function guardTags(o: RawOption, used: Item[], text: string): Tags {
  const vegUsed = used.filter((u) => ["fruit_veg_hardy", "leafy", "steam_veg", "fruit_veg"].includes(u.food_group)).length;
  const tomato = /tomat|passata|pomodor/i.test(used.map((u) => u.name).join(" "));
  let veg = [0, 1, 2].includes(Number(o.veg)) ? Number(o.veg) as 0 | 1 | 2 : 0;
  if (!vegUsed && !tomato) veg = 0;
  if (vegUsed < 2 && veg === 2 && !/salad|insalata/i.test(text)) veg = 1;
  const protein = (["plant", "fish", "poultry", "egg", "dairy", "red", "processed", "none"].includes(String(o.protein)) ? o.protein : "none") as Tags["protein"];
  const carb = (["whole", "refined", "potato", "none"].includes(String(o.carb)) ? o.carb : "none") as Tags["carb"];
  const fried = !!o.fried || /\b(fried|crispy|breaded|tempura|schnitzel|cutlet|katsu|fritter|fritti?|frittura)\b/i.test(o.title) && !/stir[- ]?fr/i.test(o.title);
  return { veg, protein, carb, fried, rich: !!o.rich };
}

// Meals they rated in the last 6 months, for taste.ts. A dish cooked again since counts from its
// latest cooking. Five stars later taken off the favourites counts as four.
async function ratedMeals(pid: string): Promise<Rated[]> {
  const rows = await sql`
    select dish_name, rating, rating_tags, dish_facts, favourite, logged_at from meal_log
    where participant_id = ${pid} and dish_name is not null and logged_at > now() - interval '180 days'
    order by logged_at desc limit 200`.catch((e) => { logError("ratings", e); return [] as any[]; });
  const ago = (t: string | Date) => Math.floor((Date.now() - new Date(t).getTime()) / 86400000);
  return rows.filter((r: any) => r.rating).map((r: any) => ({
    title: String(r.dish_name), stars: r.rating === 5 && !r.favourite ? 4 : Number(r.rating), tags: r.rating_tags ?? [],
    daysAgo: ago((rows.find((x: any) => sameDish({ title: String(x.dish_name) }, { title: String(r.dish_name) })) ?? r).logged_at),
    kind: r.dish_facts?.kind, cuisine: r.dish_facts?.cuisine, base: r.dish_facts?.base,
    protein: r.dish_facts?.protein, rich: r.dish_facts?.rich, fried: r.dish_facts?.fried,
  }));
}

// The last 14 days for scoring: ideas shown (seen), ideas picked and dishes cooked (eaten).
// Read from suggestions and meal_log, which are already kept; nothing new is stored.
async function weekMemory(pid: string): Promise<{ meals: PastMeal[]; cooked: string[] }> {
  const rows = await sql`
    select sent_at, options, tapped_option from suggestions
    where participant_id = ${pid} and sent_at > now() - interval '14 days' order by sent_at desc limit 60`.catch(() => [] as any[]);
  const logs = await sql`
    select dish_name, logged_at from meal_log
    where participant_id = ${pid} and logged_at > now() - interval '60 days' and dish_name is not null`.catch(() => [] as any[]);
  const ago = (t: string | Date) => Math.floor((Date.now() - new Date(t).getTime()) / 86400000);
  const meals: PastMeal[] = [];
  const byTitle = new Map<string, any>();
  for (const r of rows) {
    (r.options ?? []).forEach((o: any, i: number) => {
      const t = String(o.title ?? "").toLowerCase();
      if (o.kind) byTitle.set(t, o);
      meals.push({ kind: o.kind, cuisine: o.cuisine, main: o.item_ids?.[0], protein: o.tags?.protein, daysAgo: ago(r.sent_at),
        eaten: r.tapped_option === i + 1, balanced: typeof o.balance === "number" && r.tapped_option === i + 1 ? o.balance >= 7 : undefined });
    });
  }
  for (const l of logs) {
    const d = ago(l.logged_at);
    if (d >= 14) continue;
    const o = byTitle.get(String(l.dish_name).toLowerCase());
    // A dish cooked from a picked idea is already counted once.
    if (o && meals.some((m) => m.eaten && m.daysAgo === d && m.kind === o.kind)) continue;
    meals.push({ kind: o?.kind, cuisine: o?.cuisine, main: o?.item_ids?.[0], protein: o?.tags?.protein, daysAgo: d, eaten: true,
      balanced: typeof o?.balance === "number" ? o.balance >= 7 : undefined });
  }
  return { meals, cooked: [...new Set(logs.map((l: any) => String(l.dish_name).toLowerCase()))] };
}
