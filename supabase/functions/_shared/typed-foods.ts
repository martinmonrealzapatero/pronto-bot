// Foods someone types while their list has nothing to cook with ("milk, eggs, rice").
// Sign-up promises "See what Pronto cooks from them", so Pronto cooks from those words.
// Everything here is code, no AI: what the person avoids (allergies, diet, dislikes) is taken
// out of their words BEFORE they go to the AI, and typed-dinner.ts checks what comes back.
// Pure: tested in tests/typed-foods.test.ts. Nothing typed is stored.
import { namesLimit as anyLimit } from "./limits.ts";
import { FOOD_KEYS } from "./food-keys.ts";
import { takeDates } from "./typed-dates.ts";
import { allergensIn, allergenWords, type Blocklist, dietWords, isBlocked } from "./safety.ts";
import { dislikeWords } from "./dislikes.ts";

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Longest first, so "cherry tomatoes" is never read as "tomatoes".
const FOOD = new RegExp(
  `(?<!\\p{L})(?:${[...new Set(FOOD_KEYS.flatMap((f) => f.terms))].sort((a, b) => b.length - a.length).map(esc).join("|")})(?:e?s)?(?!\\p{L})`, "giu");
const SPLIT = /[,;:\n.!?&+/]+|\s(?:and|or|plus|with|also|n|'n'?|e|con|anche)\s/i;
// Words before a food that aren't part of its name ("I have eggs", "some rice").
const FILLER = new Set(("a an the my our some any few of i i've ive we we've have has got there is are only just still left with without no " +
  "from in at fridge home make cook need use using using bit bag pack packs tin can cans jar ho abbiamo solo frigo ancora un una dei delle del della").split(" "));

const foodsIn = (text: string) => [...text.matchAll(FOOD)].map((m) => ({ at: m.index!, end: m.index! + m[0].length }));

// Every food named in the text.
export const foodsNamed = (text: string): string[] => [...text.matchAll(ANY_FOOD)].map((m) => m[0]);
// How many foods Pronto knows are named in the text.
export const countFoods = (text: string): number => foodsIn(text).length;

// "I have", or a list: worth reading as foods even when Pronto knows none of them ("okra, plantain").
export const namesFoods = (text: string): boolean =>
  countFoods(text) > 0 || text.split(",").length >= 3 || /\b(i(?:'ve| have) got|i have|we have|i've|ho (?:solo|del|della|dei|delle))\b/i.test(text);

// Their words without anything they avoid. A part of the sentence that names an avoided food goes
// whole; only other foods in it that stand on their own are kept ("milk eggs rice" → "eggs, rice",
// but "peanut butter" never becomes "butter"). leftOut: something was taken out.
export function withoutAvoided(text: string, avoid: Blocklist): { text: string; leftOut: boolean } {
  const kept: string[] = [];
  let leftOut = false;
  for (const part of text.split(SPLIT).map((x) => x.trim()).filter(Boolean)) {
    if (!isBlocked(part, avoid)) { kept.push(part); continue; }
    leftOut = true;
    let from = 0;
    for (const f of foodsIn(part)) {
      // Words just before it belong to its name, unless they are filler or another food.
      const before = part.slice(from, f.at).split(/\s+/).filter((w) => w && !FILLER.has(w.toLowerCase().replace(/[^\p{L}']/gu, "")));
      const name = [...before, part.slice(f.at, f.end)].join(" ");
      if (!isBlocked(name, avoid)) kept.push(name);
      from = f.end;
    }
  }
  // Once more on the whole, in case two parts read as an avoided food together.
  const out = kept.join(", ");
  return isBlocked(out, avoid) ? { text: "", leftOut: true } : { text: out, leftOut };
}

// The foods in their words, one by one, for their list ("I have eggs and some rice" → eggs, rice).
// They must say they have them, or give a plain list: a wish ("something with eggs") adds nothing.
// Null unless EVERY word is known: a food Pronto knows, a word that describes it, or plain talk
// around it. Anything else ("my son can't have milk", "sono celiaco", "peanuts make me sick",
// "okra") adds nothing, and the whole sentence is answered instead, with nothing cut off.
const flat = (s: string) => s.replace(/[\u2018\u2019\u02BC\u00B4`]/g, "'"); // phones type ’ for '
const SAYS_HAVE = /\b(i(?:'ve| have) got|i(?: only| just| still| also)? have|we(?: only| just| still| also)? have|i've|there(?:'s| is| are)|ho|abbiamo)\b|^\s*got\b/i;
const UNSURE = /\b(allerg\w*|anaphyla\w*|anafila\w*|intoll?eran\w*|co?eliac\w*|celiac\w*|celiach\w*|vegan\w*|vegetarian\w*|halal|kosher|veggie|sin|al[eé]rgic\w*|(?<!\b(?:i|we|i've|we've) )only|avoid\w*|evit\w*|sick|ill|react\w*|can(?:'|no)?t|can not|don'?t|do not|doesn'?t|didn'?t|won'?t|isn'?t|aren'?t|haven'?t|no|not|never|without|free|finished|finish|gone|ate|eaten|ran|run|used|threw|thrown|binned|except|but|used to|senza|non|niente|finit\w*|buy|bought|need|want)\b/i;
const TALK = /\b(what|which|how|can|could|would|should|make|cook|dinner|lunch|tonight|today|ideas?|suggest|recipe|help|please|thanks|thank you|hi|hello|hey|ciao|cosa|cucin\w*|stasera|something|anything|feel|fancy|craving|qualcosa|with|con)\b/i;
// few: how many foods make a plain list (one, when the sorting step already says they are adding food).
export const saysTheyHave = (said: string, few = 2): boolean => { const text = clean(noDates(said)); return !UNSURE.test(text) && (SAYS_HAVE.test(text) || ([...text.matchAll(ANY_FOOD)].length >= few && text.split(CLAUSE).every((c) => ![...c.matchAll(ANY_FOOD)].length || !TALK.test(c)))); };
// Signs that carry a meaning of their own ("🚫 nuts", "nuts = ☠️"): never read as a plain list.
const SIGNS = /[^\p{L}\p{M}\p{N}\s,;:.!?&+/'"()%€–-]|(?:^|\s)!\s*\p{L}|[:;]-?[(/]|(?:^|\s)-\p{L}/u;
// Something someone can't or won't eat, named in the sentence: it always goes along with the wish.
// Everything limits.ts knows counts here too; a typed list is read more strictly on top.
export const namesLimit = (said: string): boolean => anyLimit(said) || SIGNS.test(flat(said)) ||
  /\b(allerg\w*|anaphyla\w*|anafila\w*|intoll?eran\w*|co?eliac\w*|celiac\w*|celiach\w*|vegan\w*|vegetarian\w*|halal|kosher|pregnan\w*|incinta|avoid\w*|evit\w*|sick|ill|react\w*|never|not|no (?!more\b|idea)\p{L}+|can(?:'|no)?t (?:have|eat|stand)|(?:don|doesn|won)'?t (?:eat|like|have)|hates?|dislikes?|without|senza|leave out|skip|except|minus|dangerous|harmful|rash|hives|swell\w*|pericolos\w*|niente|\p{L}+-free|non (?:pu[oò]|posso|mangia\w*))/iu.test(flat(said));
const set = (s: string) => new Set(s.split(" "));
// Friendly signs and list dots say nothing about a food.
const clean = (s: string) => {
  const t = flat(s).replace(/\bive\b/gi, "I've").replace(/(\S[ \t]+)[-–][ \t]+/g, "$1. ").replace(/[\u{1F600}-\u{1F607}\u{1F609}-\u{1F60B}\u{1F642}\u{1F643}\u{1F44B}\u{1F44D}\u{1F64F}\u{1F970}\u{1F924}\u2764\uFE0F]/gu, " ");
  const lines = t.split("\n").filter((l) => l.trim());
  return lines.length > 1 && lines.every((l) => /^\s*[-\u2022*]\s+\S/.test(l)) ? lines.map((l) => l.replace(/^\s*[-\u2022*]\s+/, "")).join("\n") : t;
};
// Cooked before, opened, defrosted or not from today: a date for a fresh pack would be wrong, so such
// a sentence never fills the list, wherever the word stands ("rice cooked last week").
const NOT_FRESH = /\b(cooked|boiled|roast(?:ed)?|grilled|fried|baked|steamed|leftovers?|over|old|yesterday|ago|last|weeks?|months?|days?|since|from (?:mon|tues|wednes|thurs|fri|satur|sun)day|started|rest of|made|takeaway|open|opened|half|homemade|home-made|expired|defrost\w*|thaw\w*|ieri|scors[aoie]|settiman\w*|giorn\w*|mes[ei]|cott[oaie]|avanz\w*|apert[oaie]|mezz[oa]|scongelat\w*|scadut\w*)\b/i;
const PRODUCTS = /\b(?:prosciutto cotto|panna cotta|baked beans|half an? (?:dozen|kilo|litre|liter|pound)|half (?:dozen|kilo)|mezz[oa] (?:chilo|litro|kg|dozzina)|cooked ham|roast(?:ed)? (?:peppers?|peanuts?|almonds?)|half[- ]fat)\b/gi;
// Words that belong to a food's name or say how it is.
const DESCRIBES = set("fresh frozen smoked whole wholewheat wholemeal white brown red green yellow black baby mixed plain natural greek skimmed semi-skimmed semi full-fat low-fat risotto sliced " +
  "chopped grated minced ground tinned canned dried raw organic large small big medium ripe sweet sour salted unsalted extra virgin olive sunflower free-range " +
  "basmati jasmine arborio long grain egg cherry plum spring new baked cotto cotta fresco fresca freschi fresche surgelati surgelato integrale");
// Everyday foods the cookbook's list doesn't name, or only as part of a longer name. Only for reading a typed list.
const MORE = ("chicken beef pork veal duck fish meat mince noodle quinoa bulgur cheese oil herb okra plantain ginger lime nut almond pizza soup sauce stock broth caper gyoza dumpling kimchi miso " +
  "cracker cereal granola pear grape peach peache melon mango pineapple coconut lasagne pollo manzo pesce carne formaggio patate cipolla cipolle carota carote chilli chili peperoncino veg veggies wrap mayo mayonnaise corn sweetcorn insalata prosciutto noci").split(" ");
export const ANY_FOOD = new RegExp(`${FOOD.source}|(?<!\\p{L})(?:${MORE.join("|")})(?:e?s)?(?!\\p{L})`, "giu");
// "chicken stock", "basmati rice", "cheese pizza" are one food, not two.
const HEAD = /^(stock|broth|soup|sauce|rice|pizza|pasta|salad|oil|butter|milk|cheese|bread|noodles?|burgers?|lasagne|wraps?|nuts?|dumplings?|cereal|crackers?|flour|cream|sausages?|juice)$/i;
// Plain talk around a list: asking for a meal, how many eat, when, how quick. Nothing about a person's body or rules.
const AROUND = set("what which how could should would you suggest ideas idea recipe recipes for dinner lunch breakfast tonight today now please thanks thank hi hello hey ciao pronto to with using these those this them it all " +
  "do me us people person persons adults kids friends one girlfriend boyfriend wife husband partner family friend flatmate flatmates guests two three four five six seven eight nine ten dozen couple cosa posso fare faccio cucino mangio cucinare whats stasera cena pranzo per persone in quick easy fast warm hot cold light healthy simple something anything " +
  "min mins minutes minute under about less than eat we're i'm there's here's let's cooking also too and or plus still lot lots bunch loaf piece pieces slices slice g kg ml l grams salt pepper water pls plz lol");
// In the same breath as a food only these: how much of it, a greeting, salt and pepper. "Easy chicken
// dinner please" or "something with chicken" is a wish, not a chicken they have.
const BESIDE = set("half mezzo mezza kilo kilos chilo litro litre dozzina di also too and or plus still lot lots bunch loaf piece pieces slices slice g kg ml l grams one two three four five six seven eight nine ten dozen couple those these them it all hi hello hey ciao pronto there's here's salt pepper water pls plz lol");
// A question after the foods starts a new thought ("I have eggs and rice what can I cook").
const CLAUSE = /[,;:\n.!?]+|(?=\b(?:whats?|which|how|can you|could you|any ideas|cosa|(?:for|per) (?:\d+|two|three|four|five|six|seven|eight|due|tre|quattro))\b)/i;
// Two foods side by side with nothing between. These make one food of it ("chicken stock"); the
// others can be either ("chicken rice"), so they only count apart in a row of three or more.
const ONE_FOOD = /^(stock|broth|soup|sauce|oil|juice|flour)$/i;
const NAMES_IT = /^(coconut|almonds?|nuts?|peanuts?|soya?|oats?|rice|goat|cheese|chicken|beef|pork|veal|duck|fish|turkey|salmon|tuna|garlic|egg|apple|lemon)$/i;
const APART = /^(rice|pasta|bread|noodles?)$/i;
// "basmati rice", "cheddar cheese", "penne pasta": the kind and then the food.
const KINDS = /^(basmati|jasmine|arborio|carnaroli) rice$|^(coconut|oat|almond|soya?|rice) milk$|^(cheddar|mozzarella|parmesan|feta|goat|gouda|brie|emmental|ricotta|halloumi) cheese$|^(penne|spaghetti|fusilli|rigatoni|farfalle|linguine|tagliatelle) pasta$/i;
export const keyOf = (w: string) => FOOD_KEYS.findIndex((f) => f.terms.some((t) => t === w.toLowerCase()));
const sameFood = (a: string, b: string) => KINDS.test(`${a} ${b}`) || (HEAD.test(b) && keyOf(a) >= 0 && keyOf(a) === keyOf(b));
// "ham 20/12", "milk 18.12", "ham 20 dec": a date Pronto would have to throw away. Then nothing is added.
const DATE = /\b\d{1,2}\/\d{1,2}\b|\b\d{1,2}-\d{1,2}\b(?!\s*\p{L}|-)|\b(?:0?[1-9]|[12]\d|3[01])\.(?:0?[1-9]|1[0-2])\b(?!\s*(?:%|€|(?:kg|kilos?|l|lt|lit\p{L}*|ml|cl|dl|g|gr|chil\p{L}*|lbs?|oz|pounds?|euros?)\b))|\b\d{1,2}(?:st|nd|rd|th)?\s+(?:of\s+)?(?:jan|january|gennaio|feb|february|febbraio|mar|march|marzo|apr|april|aprile|may|maggio|june?|giugno|july?|luglio|aug|august|agosto|sept?|september|settembre|oct|october|ottobre|nov|november|novembre|dec|december|dicembre|gen|mag|giu|lug|ago|set|ott|dic)\b|\b(?:best before|use[- ]by|expir\p{L}*|going off|goes off|scad\p{L}*)\b/iu;
export const saysDate = (said: string): boolean => DATE.test(flat(said));
// Only then is a date in the sentence the one on the pack: "chicken for Friday" says when they'll cook it.
export const saysPackDate = (said: string): boolean => /\b(?:best before|use[- ]by|expir\p{L}*|scad\p{L}*)\b/iu.test(flat(said));
// A food they ask for isn't one they have: "make pizza", "any soup", "rice or pasta", "Pizza?" on its own.
const ASKED = /\b(?:make|cook|need|use|using|get|any|into|maybe|or|o|fare|cucinare)\b/i;
const asksForOne = (text: string): boolean =>
  text.split(CLAUSE).some((c) => ASKED.test(c) && [...c.matchAll(ANY_FOOD)].length > 0)
  || (text.match(/[^.!?\n]+\?/g) ?? []).some((q) => !SAYS_HAVE.test(q) && [...q.matchAll(ANY_FOOD)].length === 1)
  // "... Chicken for dinner" after the list says what they feel like.
  || text.split(/[.!?\n]+/).slice(1).some((q) => /\b(?:for|per) (?:dinner|lunch|tonight|cena|pranzo)\b/i.test(q) && !SAYS_HAVE.test(q) && [...q.matchAll(ANY_FOOD)].length > 0);
// Is this food in the sentence cooked, left over or opened? The AI that sorts typed foods says so for each
// food (free-text.ts); these are the clear cases, read in code, so a miss there can't give old food a new
// date. A part without a food of its own ("open since Monday") belongs to the one before it.
const CLEAR_COOKED = new RegExp("(?<!\\p{L})(?:" + ["left[- ]?overs?", "avanz\\p{L}*", "homemade", "home-made", "defrost\\p{L}*", "thaw\\p{L}*", "scongelat\\p{L}*", "(?:i|we|i've|we've) (?:made|cooked|boiled|roasted|baked)",
  "(?:cooked|made|boiled) (?:it |them )?(?:yesterday|today|last|on|earlier|this|a|two|three|\\d+)", "(?:cooked|boiled) (?:rice|pasta|beans|lentils|potato(?:es)?|chicken|beef|pork|mince|fish|salmon|vegetables|veg)",
  "from (?:last night|yesterday|dinner|lunch|the takeaway)", "(?:we|i) (?:had|ate) (?:it |them )?(?:for|last|yesterday|on|at)", "(?:riso|pasta|pollo|carne|pesce|verdure|patate) (?:gi[aà] )?cott[oaie]", "(?:fatt|cott|cucinat)[oaie] (?:ieri|stamattina|domenica|luned.|marted.|mercoled.|gioved.|venerd.|sabato)", "di ieri"].join("|") + ")(?!\\p{L})", "iu");
const PACK = "(?:tin|can|jar|carton|pot|tub|pack|packet|bottle|bag|box|scatol\\p{L}*|barattolo|confezione|pacco|bottiglia|vasetto)";
const CLEAR_OPENED = new RegExp("(?<!\\p{L})(?:" + ["opened", "started", "an? (?:already )?open", "open (?:since|for)", `open ${PACK}`, "(?:the )?rest of", `half (?:of )?(?:an? |the )?(?:\\p{L}+ )?${PACK}`,
  `mezz[oa] ${PACK}`, "apert[oaie]", "iniziat[oaie]"].join("|") + ")(?!\\p{L})|,\\s*(?:already )?open\\s*$", "iu");
const DRY = /(?:^|\s)(rice|pasta|spaghetti|penne|fusilli|flour|sugar|salt|oats?|lentils?|cereals?|granola|noodles?|couscous|quinoa|bulgur|spices?|tea|coffee|crackers?|nuts?|riso|farina|zucchero|sale)$/i;
// Dry food keeps as well in an open bag as in a closed one.
export const staysDry = (name: string): boolean => DRY.test(name.trim()) && !/\bfresh|fresc/i.test(name);
export function notFresh(said: string, name: string): "cooked" | "opened" | null {
  const about = partAbout(said, name);
  if (CLEAR_COOKED.test(about)) return "cooked";
  return CLEAR_OPENED.test(about) && !(staysDry(name) && !/\b(tin|can|jar|carton|scatol\w*|barattolo)\b/i.test(about)) ? "opened" : null;
}
// The part of a sentence that is about this food (all of it when the food isn't named there).
// "The old one is finished" is about the pack before it.
export function partAbout(said: string, name: string): string {
  const text = clean(said).replace(PRODUCTS, " ").replace(/\b(?:the|my|our) (?:old|last|other) (?:ones?|packs?|cartons?|bottles?|tins?|jars?|\p{L}+)(?: (?:is|are|was|were|has|had|'s))?(?: \p{L}+)? (?:finished|gone|empty|expired|over|out|off|used up|binned)\b/giu, " ");
  const parts: string[] = [];
  let lead = ""; // "leftovers: rice and beans" is about all of them
  for (const x of text.split(SPLIT).map((y) => y.trim()).filter(Boolean)) {
    if ([...x.matchAll(ANY_FOOD)].length) parts.push(`${lead} ${x}`);
    else if (parts.length) parts[parts.length - 1] += `, ${x}`;
    else lead = x;
  }
  const words = name.toLowerCase().split(/[^\p{L}]+/u).filter((w) => w.length > 2 && !DESCRIBES.has(w)).map((w) => w.replace(/(es|s)$/, ""));
  const mine = parts.filter((x) => words.some((w) => x.toLowerCase().includes(w)));
  return (mine.length ? mine : [text]).join(" ");
}

// Something in the sentence makes someone ill ("my guest is allergic to nuts", "my son can't have milk",
// "vegetarian please"): what the dinner must not hold, on top of their own avoid list. The AI is told too,
// but like every allergy and diet this is also kept in code (independent check, 28 Dec).
const HARM = /(?<!\p{L})(?:all?[eé]rg\p{L}*|anaphyla\p{L}*|anafila\p{L}*|intoll?eran\p{L}*|(?:can|could)(?:'|no)?(?:n't|t| not| no longer) (?:have|eat|do|tolerate|touch|stand)|non (?:pu[oò]|possono|posso) (?:mangiare|avere)|reacts?|reaction|rash|hives|swell\p{L}*|itch\p{L}*|poison\p{L}*|kills?|dies?|hospital|bad for|dangerous|harmful|pericolos\p{L}*|(?:fa|fanno) male|\p{L}+[- ]free|co?eliac\p{L}*|celiac\p{L}*|celiach\p{L}*)(?!\p{L})/iu;
// "Milk makes me sick" blocks milk; "upset stomach, something with rice" asks for rice (28 Dec).
const FEELS = /(?<!\p{L})(?:makes?\s.*(?:sick|ill|unwell|bloated)|upsets?|hurts?|bloats?)(?!\p{L})/iu;
const causes = (part: string): boolean => { const v = part.search(FEELS); return v > 0 && [...part.slice(0, v).matchAll(ANY_FOOD), ...allergensIn(part.slice(0, v))].length > 0; };
const NO_HARM = /(?<!\p{L})(?:(?:not|isn't|aren't|no longer|nobody|no one|non [eè]|nessuno) (?:is |are )?(?:all?[eé]rg\p{L}*|intoll?eran\p{L}*|co?eliac)|no all?[eé]rg\p{L}*)/iu;
const DIET_SAID: [RegExp, string][] = [[/(?<!\p{L})vegan\p{L}*/iu, "vegan"], [/(?<!\p{L})(?:vegetarian\p{L}*|veggie(?!s))(?!\p{L})/iu, "vegetarian"], [/(?<!\p{L})pescatarian\p{L}*/iu, "pescatarian"], [/(?<!\p{L})(?:halal|muslim)/iu, "halal"], [/(?<!\p{L})kosher/iu, "kosher"]];
export function saidLimits(said: string): Blocklist {
  const parts = flat(said).split(/[,;.!?\n()]+|\s(?:but|ma|because|perch[eé]|so|and my|and our|e mi[oa])\s/i).map((x) => x.trim()).filter(Boolean);
  const words: string[] = [];
  const named = (part: string, last = false): string[] => {
    const keys = allergensIn(part), foods = [...part.matchAll(ANY_FOOD)].map((m) => m[0]);
    if (keys.length) return keys.flatMap(allergenWords);
    return foods.length ? (last ? foods.slice(-1) : foods).flatMap((f) => dislikeWords(f)) : [];
  };
  parts.forEach((part, i) => {
    for (const [re, diet] of DIET_SAID) if (re.test(part) && !/\b(?:not|nothing|isn't|aren't|non)\b/i.test(part)) words.push(...dietWords(diet));
    if (/(?:doesn't|don't|does not|do not|never|can't|non) (?:eats?|mangi\p{L}*) (?:any )?(?:meat|carne)/iu.test(part)) words.push(...dietWords("pescatarian"));
    if (causes(part)) words.push(...named(part.slice(0, part.search(FEELS))));
    if (!HARM.test(part) || NO_HARM.test(part)) return;
    const to = part.match(/(?:all?[eé]rgic\p{L}*|all?[eé]rgy|intoll?eran\p{L}*) (?:to|a|al|ai|alle|alla|agli) (.+)/iu)?.[1];
    const here = [...named(part), ...(to ? dislikeWords(to) : [])];
    // "Peanuts, my son is allergic": the food is in the part before it, or right after.
    words.push(...(here.length ? here : named(parts[i - 1] ?? "", true).length ? named(parts[i - 1], true) : named(parts[i + 1] ?? "", true)));
  });
  return [...new Set(words)];
}
// Dates are read on their own (typed-dates.ts); the year makes no difference here.
export const noDates = (said: string): string => takeDates(flat(said), new Date().toISOString().slice(0, 10)).text;
export function typedNames(given: string): string[] | null {
  const said = noDates(given);
  // "for dinner tonight" says when, not what.
  const text = clean(said).replace(/\s+(?:for|per) (?:dinner|lunch|tonight|today|cena|pranzo|stasera)(?: (?:tonight|today|stasera))?(?=\s*(?:$|[,;.!?\n]))/gi, "");
  if (DATE.test(text) || asksForOne(clean(said))) return null;
  // A dash in front of one line only can mean "without".
  if (/^\s*[-\u2022*]\s/m.test(text) || UNSURE.test(text) || SIGNS.test(text) || NOT_FRESH.test(text.replace(PRODUCTS, " "))) return null;
  const out: string[] = [];
  // The words beside a food: what describes it, or null when one of them isn't known.
  let around = AROUND;
  const beside = (s: string): string[] | null => {
    const keep: string[] = [];
    for (const w of s.split(/\s+/).map((x) => x.toLowerCase().replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, "")).filter(Boolean)) {
      if (/^\d+(-\d+)?(g|kg|ml|l|lt|cl|x|%)?$/.test(w) || /^(lt|cl|dl|gr|lbs?|oz)$/.test(w) || FILLER.has(w) || around.has(w)) continue;
      if (!DESCRIBES.has(w)) return null;
      keep.push(w);
    }
    return keep;
  };
  for (const clause of text.split(CLAUSE)) {
    around = [...clause.matchAll(ANY_FOOD)].length ? BESIDE : AROUND;
    for (const part of clause.split(SPLIT).map((x) => x.trim()).filter(Boolean)) {
      const foods = [...part.matchAll(ANY_FOOD)];
      let from = 0, last = "";
      for (const m of foods) {
        const f = { at: m.index!, end: m.index! + m[0].length };
        const between = part.slice(from, f.at), before = beside(between);
        if (!before) return null;
        if (from && !between.trim() && (ONE_FOOD.test(m[0]) || sameFood(last, m[0]))) out[out.length - 1] += ` ${m[0]}`;
        else if (from && !between.trim() && NAMES_IT.test(last) && HEAD.test(m[0]) && !(foods.length > 2 && APART.test(m[0]))) return null;
        else out.push([...before, m[0]].join(" ").trim());
        from = f.end; last = m[0];
      }
      if (!beside(part.slice(from))) return null;
    }
  }
  const seen = new Set<string>();
  const names = out.filter((n) => n && !seen.has(n.toLowerCase()) && seen.add(n.toLowerCase()));
  return names.length && names.length <= 15 ? names : null;
}
// More than a bare list of foods: a wish, how many eat, how quick. Then the ideas get the whole sentence too.
export const hasWish = (said: string): boolean => SIGNS.test(flat(said)) || flat(said).toLowerCase().replace(ANY_FOOD, " ").split(/[^\p{L}'-]+/u)
  .some((w) => w && !FILLER.has(w) && !DESCRIBES.has(w) && !/^(and|or|plus|also|too|still|e|con|anche)$/.test(w));
// "The salmon from last week": older than a food bought today, so its date can't be guessed.
// Planning ahead isn't old food ("dinner for the weekend", "ideas for this week", "per la settimana").
const AHEAD = /\b(?:for|this|next|coming|per|questa|prossima)\s+(?:(?:the|a|an|this|next|coming|whole|la|il|i|le|questa|questo|prossima|prossimo|prossimi|prossime|few|two|three|four|five|\d+)\s+)*(?:days?|weeks?|weekend|months?|settiman[ae]|giorn[oi]|mes[ei])\b/gi;
// But "open for 5 days", "in the fridge for two weeks" is.
const BEEN = /\b(been|open|opened|apert[oaie]|sitting|sat|there for|in the fridge|in frigo|kept|had (?:it|them)|da (?:\d+|due|tre|una?))\b/i;
export const saysOld = (text: string): boolean =>
  /\b(last (?:week|month|weekend|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|(?:days?|weeks?|months?|weekend)(?: ago)?|yesterday|old|a while|expired|out of date|past (?:its|the|their)|since|ieri|settiman[ae]|mes[ei]|giorn[oi]|vecchi[oaie]|scadut[oaie]|wks?|from (?:mon|tues|wednes|thurs|fri|satur|sun)day|(?:luned|marted|mercoled|gioved|venerd)[iì] scorso|sabato scorso|domenica scorsa)(?!\p{L})/iu.test(BEEN.test(text) ? text : text.replace(AHEAD, " "));

// Old enough that a food from the fridge can't be trusted (yesterday's shopping is fine), or leftovers.
export const tooOld = (text: string): boolean => saysOld(text.replace(/\b(yesterday|ieri)\b/gi, " "));
// "Cooked on Monday", said on a Sunday: six days. More than two days ago is too long for open or cooked food.
const WEEK = [["sunday", "domenica"], ["monday", "luned"], ["tuesday", "marted"], ["wednesday", "mercoled"], ["thursday", "gioved"], ["friday", "venerd"], ["saturday", "sabato"]];
export const daysPast = (said: string, today: number): boolean => WEEK.some((names, d) =>
  names.some((n) => flat(said).toLowerCase().includes(n)) && (((today - d + 7) % 7) || 7) > 2);
export const LEFTOVER = /\b(left[- ]?overs?|avanz\w*|(?:cooked|boiled|roasted) (?!ham\b|beetroots?\b|prawns?\b|shrimps?\b|chestnuts?\b)\p{L}+|\p{L}+ (?:cooked|boiled|roasted|left from)|(?:riso|pasta|pollo|carne|pesce) cott[oa])\b/iu;

const NEEDS_COOKING = /\b(eggs?|uova|chicken|pollo|turkey|tacchino|beef|manzo|mince\w*|macinat\w*|pork|maiale|lamb|agnello|veal|vitello|rabbit|sausages?|salsicc\w*|burgers?|steaks?|meat|carne|fish|pesce|salmon\w*|tuna|tonno|cod|merluzzo|prawns?|shrimps?|gamber\w*|squid|calamar\w*|mussels?|cozze|clams?|vongole)\b/i;
export const needsCooking = (text: string): boolean => NEEDS_COOKING.test(text);
