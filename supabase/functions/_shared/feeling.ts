// What someone needs from dinner when they say how they feel (Martin, 18 Dec 2026):
// "my stomach's bad" should bring plain, gentle food such as rice, not a refusal.
// Pronto only picks a STYLE of food. It never explains, treats or advises on health.
// Warning signs, and anyone who needs particular care (pregnancy, a baby, a condition,
// medicines), never get ideas from this: they get the fixed doctor message, in code.
// The words are read here and go to the model with the request; nothing is stored,
// and what Pronto writes back never names how the person feels (quietReason).
// Pure: no database, tested in tools/recipes/feeling.test.ts.

export type Need = "gentle" | "soft" | "warming" | "simple";

const CARE =
  /\b(blood|bleeding|sangue|sangre|severe|unbearable|terrible pain|fort[ei] dolor[ei]|really bad pain|can'?t (stop|keep|breathe|swallow)|faint\w*|svenut\w*|dizzy|chest|petto mi|breath\w*|fever|febbre|fiebre|vomit\w*|throw(n|ing)? up|threw up|poison\w*|intossicazion\w*|intoxicaci\w*|allergic|allergy|allergi[ac]\w*|reaction|swell\w*|swollen|rash|hives|pregnan\w*|incinta|embaraz\w*|breastfe\w*|allatt\w*|baby|infant|toddler|neonat\w*|(my|our) (son|daughter|child|kid|kids|children)|mi[oa] figli[oa]|for days|for a week|for weeks|days now|since (last week|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|da giorni|getting worse|ulcer\w*|crohn\w*|colitis|ibs|coeliac|celiac|diabet\w*|gastritis|gastrite|kidney|liver|cancer|chemo\w*|surgery|operation|operated|medication|medicine|antibiotic\w*|hospital|diagnos\w*|appendi\w*|dehydrat\w*|lost weight|something i ate|after (eating|i ate)|(since|because) i ate|ate (something|bad|off)|suicid\w*|self[- ]harm|overdos\w*|starv(e|ing) myself|purg\w*|bing(e|ed|ing))\b/i;

const GENTLE =
  /\b(stomach|tummy|belly|gut|stomaco|pancia|est[oó]mago|barriga|tripa)\b|\b(nause\w*|queasy|indigestion|indigestione|heartburn|acid reflux|bloat\w*|gonfi[oa]|diarrh?o?ea|diarrea|digest\w* (problem|trouble|issue)s?|upset digestion)\b/i;
// "My stomach is rumbling", "fill my belly": hungry, not unwell.
const HUNGRY = /\b(rumbl\w*|growl\w*|empty stomach|fill (my|the|our) (stomach|belly|tummy)|hungry|starving|pork belly|flat (stomach|belly|tummy))\b/i;
const SOFT = /\b(sore throat|mal di gola|dolor de garganta|throat hurts|toothache|mal di denti|tooth (hurts|out|pulled)|teeth hurt|dentist|braces|wisdom (tooth|teeth)|hard to chew|can'?t chew)\b/i;
const WARMING = /\b((have|got|getting|with) (a |an? (bad|awful) )?(cold(?! (day|evening|night|drink|beer|salad|pasta|soup|plate|dish|meal|lunch|dinner|food|cut|meat|snack|dessert|breakfast|morning|winter|weather)\w*)|flu)|head cold|raffreddat\w*|raffreddore|influenza|resfriad[oa]|gripe|blocked nose|stuffy nose|under the weather|run ?down|cramps|period pain|feel(ing)? (ill|sick|unwell|poorly|rough|awful)|not feeling (well|great|good)|don'?t feel (well|great|good)|sto male|non (mi sento|sto) bene|me siento mal|no me encuentro bien)\b/i;
const SIMPLE = /\b(hungover|hang ?over|post[- ]?sbornia|dopo sbornia|resaca)\b/i;

// true: the fixed doctor message, never ideas.
export function needsCare(text: string): boolean {
  return CARE.test(text) && (GENTLE.test(text) || SOFT.test(text) || WARMING.test(text) || SIMPLE.test(text) || STRONG.test(text));
}
// Signs that are never about dinner, whatever else is said.
const STRONG = /\b(chest pain|can'?t breathe|blood in|vomiting blood|fainted|food poison\w*|overdos\w*|suicid\w*|allergic reaction|anaphyla\w*)\b/i;

export function needOf(text: string): Need | null {
  if (!text || needsCare(text)) return null;
  if (GENTLE.test(text) && !HUNGRY.test(text)) return "gentle";
  if (SOFT.test(text)) return "soft";
  if (WARMING.test(text)) return "warming";
  if (SIMPLE.test(text)) return "simple";
  return null;
}

const COMMON = " Never mention their body, how they feel, illness or what food does for health, in any title or reason: describe the food only (\"Plain rice with tender chicken, ready in 20 minutes\").";
export const BRIEF: Record<Need, string> = {
  gentle: "They want very plain, gentle food today. Read it as: small, simple, mild dishes with few ingredients, built on plain rice, potato, toast, plain pasta, oats, banana or clear broth, with a little plain cooked chicken, turkey, white fish or well-cooked egg, and soft, well-cooked veg such as carrot, courgette or pumpkin. Boiled, steamed, poached, baked or simmered. Leave out anything spicy, fried, fatty, creamy, cheesy, smoked or cured, very acidic (tomato sauce, citrus, vinegar), alcohol, raw veg, onion, garlic, cabbage, beans and lentils, even if it needs using up. Plain is right here: don't make it creative." + COMMON,
  soft: "They want soft food that is easy to eat: soup, mash, soft rice, porridge, well-cooked egg, soft fish, yogurt, banana. Warm, not very hot. Nothing crunchy, dry, spicy, sharp or chewy." + COMMON,
  warming: "They want something warm, simple and comforting with little effort: soups, broths, stews, soft rice or noodles, mild flavours, plenty of veg, few steps. Nothing heavy or fried." + COMMON,
  simple: "They want something simple and filling with almost no effort: eggs (fully cooked), toast, potatoes, rice, soup, banana. Mild, not greasy, no alcohol." + COMMON,
};

const NOT_GENTLE = /\b(spic\w*|chill?i\w*|chile|peperoncin\w*|curry|harissa|gochujang|kimchi|jerk|paprika|hot sauce|fried|crispy|crunchy|creamy|cream|cheesy|bacon|pancetta|salami|salame|sausages?|salsiccia|chorizo|speck|mortadella|nduja|burger|gorgonzola|mascarpone|onions?|garlic|cabbage|beans?|lentils?|chickpeas?|tomato\w*|passata|lemon|orange|vinegar|wine|chocolate)\b/i;
const NOT_SOFT = /\b(crunchy|crispy|crackers?|taralli|nuts?|spic\w*|chill?i\w*|raw|salad|lemon|vinegar|toast)\b/i;
const FRIED_HEAVY = /\b(deep[- ]fried|fried (?!rice|egg)\w+|crispy)\b/i;

// Checked in code after the model: does this idea fit what they need?
export function fitsNeed(need: Need, o: { title: string; reason: string; tags?: { fried: boolean; rich: boolean } }, foods: string[]): boolean {
  if (o.tags?.fried || (need !== "simple" && o.tags?.rich)) return false;
  const text = `${o.title} ${foods.join(" ; ")}`;
  if (need === "gentle") return !NOT_GENTLE.test(text.replace(/\bgreen beans?\b/gi, " "));
  if (need === "soft") return !NOT_SOFT.test(text);
  return !FRIED_HEAVY.test(text);
}

// Ideas are kept with the suggestion, so their words must not say how someone feels.
const TELLS = /\b(stomach|tummy|belly|digest\w*|nause\w*|ill|illness|sick\w*|unwell|poorly|flu|throat|tooth|teeth|recover\w*|sooth\w*|settl\w*|heal\w*|hung ?over|hangover|symptom\w*|under the weather|feel(ing)? (better|rough|bad)|easy on|gentle on)\b/i;
export function quietReason(reason: string): string {
  return TELLS.test(reason) ? "Plain and simple, from what you have." : reason;
}
export const namesFeeling = (text: string) => TELLS.test(text);

// Foods a gentle skeleton may be made of (garlic, onion and lemon are left out when cooking it).
const PLAIN = new Set(["rice", "potato", "carrot", "courgette", "pumpkin", "peas", "spinach", "green_beans", "chicken_breast",
  "chicken_thighs", "turkey", "white_fish", "eggs", "bread", "sliced_bread", "dry_pasta", "couscous", "oats", "banana", "stock",
  "garlic", "onion", "lemon", "parsley", "basil", "celery", "flour", "honey"]);
// A stand-in must be plain too.
export const standInFits = (need: Need, key: string) => need !== "gentle" || PLAIN.has(key);
// Which cookbook skeletons fit (base-recipes.ts): mild kinds and foods only.
export function skeletonFits(need: Need, r: { title: string; kind: string; moods: string[]; foods: string[]; extras: string[] }): boolean {
  if (["fritters", "cutlet", "burger", "gratin", "pie", "tart", "pizza"].includes(r.kind)) return false;
  if (r.moods.includes("spicy") || r.moods.includes("crunchy")) return false;
  if (need === "gentle") {
    return r.foods.every((f) => PLAIN.has(f)) && !NOT_GENTLE.test(r.title.replace(/\b(garlic|onion|lemon)\w*|\bgreen beans?\b/gi, " ")) &&
      !/coconut|curry|paste|chil|pepper|kimchi|fish sauce|miso|paprika|cumin/i.test(r.extras.join(" ; "));
  }
  if (need === "soft") return ["soup", "porridge", "risotto", "stew", "rice", "eggs", "omelette", "fish_plate"].includes(r.kind);
  return true;
}
