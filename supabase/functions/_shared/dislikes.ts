// Foods a person said they'd rather not eat, as words to block (Martin, 24 Dec 2026:
// dishes must steer very far away from them). Six types of food to tick, plus any food
// typed. Pure: no database, tested in tools/scoring/dislikes.test.ts.
// Saved as text in signups.dislikes (encrypted): "type:fish, type:spicy_little, coriander".
// Allergies never come through here: they have their own, stricter lists in safety.ts.
import { FOOD_KEYS } from "./food-keys.ts";

// Hot food, by any name it goes by in a dish, a product or a recipe.
export const HOT = ["spicy", "chilli", "chili", "chiles", "peperoncin", "pepperoncin", "jalape", "sriracha", "harissa", "gochu", "nduja", "habanero", "piccant",
  "cayenne", "hot sauce", "hot pepper", "red pepper flakes", "tabasco", "arrabbiata", "diavola", "vindaloo", "madras", "jalfrezi", "chipotle", "kimchi", "wasabi", "sichuan",
  "szechuan", "green curry", "red curry", "curry paste", "jerk", "berbere", "sambal", "buffalo sauce", "kung pao", "mapo", "tom yum"];
// "A little is fine": only what is really hot stays out; the rest loses points (HOT_POINTS).
const VERY_HOT = ["very spicy", "extra spicy", "very hot", "extra hot", "habanero", "scotch bonnet", "vindaloo", "nduja", "molto piccante"];
const FISH = ["fish", "pesce", "salmon", "tuna", "tonno", "cod", "merluzzo", "anchov", "acciug", "alici", "sardin", "sarde", "trout", "trota", "sea bass", "seabass", "branzino", "spigola",
  "orata", "bream", "sgombr", "mackerel", "hake", "nasell", "sogliol", "platess", "haddock", "halibut", "herring", "aringa", "baccal", "stoccafiss", "bottarga", "caviar", "swordfish",
  "surimi", "monkfish", "plaice", "pollock"];
const SEAFOOD = ["seafood", "shellfish", "frutti di mare", "shrimp", "prawn", "gamber", "crab", "granchi", "lobster", "astice", "aragosta", "scampi", "mazzancoll", "langoust", "crayfish", "surimi",
  "mussel", "cozze", "clam", "vongole", "squid", "calamar", "octopus", "polpo", "polipo", "oyster", "ostric", "scallop", "capesante", "cuttlefish", "seppi", "totan", "moscardin"];
const STRONG_CHEESE = ["blue cheese", "gorgonzola", "roquefort", "stilton", "taleggio", "goat", "caprino", "chevre", "chèvre", "feta", "pecorino", "camembert", "munster", "limburger", "gruyere", "gruyère"];
const MUSHROOMS = ["mushroom", "funghi", "champignon", "porcini", "shiitake", "chiodini", "finferli", "chanterelle", "truffle", "tartuf"];
const PULSES = ["bean", "fagioli", "borlotti", "cannellini", "chickpea", "ceci", "hummus", "falafel", "lentil", "lenticchi", "dal", "dhal", "legume", "legumi", "edamame", "lupin"];

export const TYPES: Record<string, string[]> = {
  fish: FISH, seafood: SEAFOOD, spicy: HOT, spicy_little: VERY_HOT, strong_cheese: STRONG_CHEESE, mushrooms: MUSHROOMS, pulses: PULSES,
};
export const TICKS = ["spicy", "fish", "seafood", "strong_cheese", "mushrooms", "pulses"];

// "Pepper" alone in a dish name is the vegetable ("Chickpea and Pepper Skillet"), in a method it is
// usually the spice ("season with salt and pepper"): see namesBellPepper.
const BELL = "pepper (vegetable)";

// A type typed in words instead of ticked, in English, Italian or Spanish.
const TYPED: [RegExp, string[]][] = [
  [/^(spicy|hot|piccante|picante)( food| things| dishes)?$/, HOT],
  [/^(fish|pesce|pescado)$/, FISH],
  [/^(seafood|marisco|mariscos|frutti di mare)$/, [...SEAFOOD, ...FISH]],
  [/^shellfish$/, SEAFOOD],
  [/^(strong|smelly|stinky|blue|mouldy|moldy) cheeses?$/, STRONG_CHEESE],
  [/^goat('s)? cheese$/, ["goat", "caprino", "chevre", "chèvre"]],
  [/^(pulses|legumes?|legumi|legumbres|beans( and lentils)?)$/, PULSES],
  [/^(cheese|formaggio|queso)s?$/, ["cheese", "formaggi", "mozzarella", "parmigiano", "parmesan", "grana", "ricotta", "mascarpone", "burrat", "stracchino", "scamorz", "provol", "fontina", "asiago", "cheddar",
    "emment", "gouda", "brie", "crescenza", "robiola", "halloumi", ...STRONG_CHEESE]],
  [/^(offal|organs?|organ meats?|frattaglie|liver|fegato)$/, ["liver", "fegat", "kidney pie", "rognon", "tripe", "trippa", "offal", "frattagli", "animell", "sweetbread", "pâté", "paté"]],
  // Bell peppers in any colour or language, never black pepper (Martin, 28 Dec: "red bell peppers" blocked nothing).
  [/^(?:(?:bell|red|green|yellow|orange|sweet|mixed|fresh|raw|cooked|roast(?:ed)?|grilled|big|long) )*peppers?$|^capsicums?$|^peperon[ei](?: \p{L}+)?$|^pimientos?(?: \p{L}+)?$/u,
    ["bell pepper", "peppers", "peperon", "red pepper", "yellow pepper", "green pepper", "orange pepper", "sweet pepper", "capsicum", "pimiento", "piquillo", "friggitell", "ajvar", "romesco", BELL]],
  // A dish only says "mushrooms" or "prawns", so naming one sort means the food.
  [/^(?:button|white|brown|chestnut|cremini|portobello|cup|closed cup) mushrooms?$/, MUSHROOMS],
];
// Names the shop or the cookbook uses that food-keys.ts doesn't list.
const ALSO: string[][] = [
  ["coriander", "cilantro", "coriandolo"], ["chicken", "pollo"], ["beef", "manzo"], ["pork", "maiale"], ["turkey", "tacchino"],
  ["prawn", "shrimp", "gamber"], ["aubergine", "eggplant", "melanzan"], ["courgette", "zucchin"], ["rocket", "arugula", "rucola"], ["beetroot", "barbabietol", "beets"],
  ["caper", "capperi"], ["raisin", "sultana", "uvetta", "uva passa"], ["coconut", "cocco"], ["ginger", "zenzero"], ["tomato", "tomate", "pomodor", "passata", "ketchup", "polpa di pomodoro"],
  ["onion", "cipoll", "shallot", "scalogno"], ["olives", "olive nere", "olive verdi", "olive tapenade", "black olive", "green olive", "taggiasc", "kalamata", "tapenade"], ["celery", "sedano"], ["mint", "menta"],
  ["mayonnaise", "maionese", "mayo"], ["avocado", "guacamole"], ["pumpkin", "zucca", "squash"], ["strawberry", "fragol", "fresa"], ["cherry", "ciliegi", "cereza"], ["peach", "pesche", "melocot"], ["apple", "manzana"], ["banana", "plátano", "platano"], ["garlic", "aglio", "ajo"], ["blueberry", "mirtill"], ["raspberry", "lampon"], ["kiwi", "kiwifruit"], ["corn", "sweetcorn", "mais"],
];

// Foods whose name holds another food's word: "olive oil" isn't olives, "green beans" aren't
// pulses. Taken out before looking, unless the person named that very thing.
const NOT_THAT: [string, RegExp][] = [
  ["olive oil", /olive[- ]oil|olio (?:extra ?vergine )?(?:d['’]|di )oliva/g], ["green bean", /(?:green|runner|string|french) beans?/g], ["coffee bean", /(?:coffee|vanilla|cocoa) beans?/g],
  ["bean sprout", /bean ?sprouts?/g], ["butternut", /butternut/g], ["peanut butter", /(?:peanut|almond|nut) butter/g], ["butter bean", /butter ?beans?/g], ["eggplant", /eggplants?/g],
  ["oyster mushroom", /oyster mushrooms?/g], ["nutmeg", /nutmeg/g], ["coconut milk", /coconut (?:milk|cream)/g], ["ice cream", /ice[- ]cream/g], ["peperoncin", /pepp?eroncin\w*/g], ["red pepper flakes", /(?:crushed )?red pepper (?:flakes|powder)|crushed red pepper/g], ["pineapple", /pineapples?/g], ["pepper", /(?:black|white|ground) pepper\b/g],
];

const SPICE = [
  /(?:black|white|pink|ground|cracked|cayenne|lemon|sichuan|szechuan|jamaica|aleppo|chill?i|hot|milled) pepper\b/g,
  /salt(?:,| and| &| \+|\/)? ?(?:freshly |some |a little )*pepper\b/g,
  /(?:pinch|grind|grinding|twist|crack|plenty|lots|touch|bit|dash|sprinkle|teaspoon|tsp) of pepper\b/g,
  /\bpepper[- ](?:flakes|powder|jack|mill|to taste|sauce|crust(?:ed)?|gravy)\b/g,
  /(?:oil|lemon|juice|parmesan|pecorino|grana|butter|vinegar|bay|oregano|thyme|paprika|cumin|nutmeg|herbs),?(?: and| &)? pepper(?=\s*(?:$|,))/g,
];
const METHOD = /^(?:then |and )?(?:season|add|finish|serve|taste|toss|stir|mix|sprinkle|top|drizzle|dress|grind|cook|fry|boil|simmer|whisk|beat|rub|pat|heat|put|bring|roast|bake|mash|blend|loosen|check|adjust)\b/;
export function namesBellPepper(text: string): boolean {
  if (!/pepper/i.test(text)) return false;
  return text.toLowerCase().split(/[;\n:|]|[.!?](?:\s|$)/).some((part) => {
    const t = SPICE.reduce((x, re) => x.replace(re, " "), part).trim();
    if (!/\bpepper\b/.test(t) || t === "pepper") return false;
    if (/\bpepper (?:strips?|pieces?|slices?|halves|half|cubes?|rings?)\b|\b(?:sliced|diced|chopped|roasted|grilled|stuffed) pepper\b/.test(t)) return true;
    return !METHOD.test(t) && t.split(/\s+/).length <= 12;
  });
}

const singular = (w: string) => w.length > 4 && /ies$/.test(w) ? w.replace(/ies$/, "y") : /oes$/.test(w) ? w.slice(0, -2)
  : /(sh|ch|x|ss)es$/.test(w) ? w.slice(0, -2) : /[^su]s$/.test(w) && w.length > 3 ? w.slice(0, -1) : w;
const tidy = (w: string) => w.trim().replace(/^(?:i\s+)?(?:really\s+)?(?:hate|dislike|(?:don['’]?t|do not|won['’]?t|never) (?:like|eat|want)|can['’]?t stand|no|not|any|all|odio|niente)\s+/i, "").replace(/[.!]+$/, "").trim();

// Every word one typed food should block: its singular, and its other names.
export function wordsFor(typed: string): string[] {
  const t = tidy(typed.toLowerCase());
  if (t.length < 3) return t.length === 2 ? [] : t ? [t] : [];
  const type = TYPED.find(([re]) => re.test(t));
  if (type) return [...type[1]];
  const one = singular(t);
  if (one === "olive") return ALSO.find((g) => g[0] === "olives")!;
  const out = new Set([one]);
  for (const f of FOOD_KEYS) {
    const names = f.terms.filter((x) => x !== "chopped" && x !== "peppers");
    if ([...names, f.label.toLowerCase()].some((n) => singular(n) === one)) names.forEach((n) => out.add(singular(n)));
  }
  for (const g of ALSO) if (g.some((n) => n === one || singular(n) === one || (one.length > 5 && one.startsWith(n)))) g.forEach((n) => out.add(n));
  return [...out];
}

const COLOUR = /^(?:red|green|yellow|orange|white|black|brown|purple)$/;
// The saved text as words for the blocklist, each marked "~" (see blockedByDislike).
export function dislikeWords(saved: string): string[] {
  const parts = saved.toLowerCase().split(/,|;|\n|\band\b|\be\b/).map((w) => w.trim()).filter(Boolean);
  const out = new Set<string>();
  for (const p of parts) {
    if (COLOUR.test(p)) continue; // "red and green peppers" was split at "and"
    const m = p.match(/^type:([a-z_]+)$/);
    for (const w of m ? TYPES[m[1]] ?? [] : wordsFor(p)) out.add(`~${w}`);
  }
  return [...out];
}

// Is this text about a food they dislike? Short words match whole, longer ones anywhere.
// The cookbook is checked against every word, several times per request, so the text is made ready once for all words
// that take nothing out (31 Dec: checking it anew for each word used up the server's time, and dishes never came).
let last: { text: string; all: string } | null = null;
// The cookbook's own texts stay ready between requests: nothing in them is about a person. Any other text isn't kept.
const bookTexts = new Map<string, string>();
export const fromTheBook = (text: string) => { if (bookTexts.size < 5000 && !bookTexts.has(text)) bookTexts.set(text, stripped(text)); };
const stripped = (text: string) => NOT_THAT.reduce((x, [, re]) => x.replace(re, " "), ` ${text.toLowerCase()} `);
// A whole list of words at once; what is worked out per word is dropped with the list, like in safety.ts.
const lists = new WeakMap<string[], { easy: string[]; rest: string[] }>();
export function blockedByAny(text: string, words: string[]): boolean {
  let l = lists.get(words);
  if (!l) {
    const easy = words.map((w) => w.replace(/^~/, "")).filter((w) => w !== BELL && w.length > 4 && !w.endsWith("y") && plainWord(w));
    lists.set(words, l = { easy, rest: words.filter((w) => !easy.includes(w.replace(/^~/, ""))) });
  }
  if (l.easy.length) {
    if (last?.text !== text) last = { text, all: bookTexts.get(text) ?? stripped(text) };
    const t = last.all;
    if (l.easy.some((w) => t.includes(w))) return true;
  }
  return l.rest.some((w) => blockedByDislike(text, w));
}
const plainWord = (w: string) => !NOT_THAT.some(([name]) => w.includes(name));
export function blockedByDislike(text: string, word: string): boolean {
  const w = word.replace(/^~/, "");
  if (w === BELL) return namesBellPepper(text);
  let t: string;
  if (plainWord(w)) {
    if (last?.text !== text) last = { text, all: bookTexts.get(text) ?? stripped(text) };
    t = last.all;
  } else {
    t = ` ${text.toLowerCase()} `;
    for (const [name, re] of NOT_THAT) if (!w.includes(name)) t = t.replace(re, " ");
  }
  if (w.length <= 4) return t.includes(w) && new RegExp(`[^a-zà-ù]${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}s?[^a-zà-ù]`).test(t);
  // "strawberry" is also in "strawberries".
  return t.includes(w) || (w.endsWith("y") && t.includes("ies") && t.replace(/ies\b/g, "y").includes(w));
}

// "A little is fine": spicy dishes stay possible but come up less.
export const HOT_POINTS = -8;
export const likesLittleHeat = (saved: string) => /type:spicy_little/.test(saved);
export const isHot = (text: string, moods: string[] = []) => moods.includes("spicy") || HOT.some((w) => blockedByDislike(text, w));
