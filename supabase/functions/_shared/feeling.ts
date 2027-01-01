// What someone needs from dinner when they say how they feel (Martin, 18 Dec 2026):
// "my stomach's bad" should bring plain, gentle food such as rice, not a refusal.
// Pronto only picks a STYLE of food. It never explains, treats or advises on health.
// Warning signs, and anyone who needs particular care (pregnancy, a baby, a condition,
// medicines), never get ideas from this: they get the fixed doctor message, in code.
// The words are read here and go to the model with the request; nothing is stored,
// and what Pronto writes back never names how the person feels (quietReason).
// Pure: no database, tested in tools/recipes/feeling.test.ts.
// Two readers (Martin, 1 Jan 2027): the small model says which style a sentence asks for (wish.ts), and the words
// below are the safety net for when it can't be reached. Serious signs count when either of the two sees them.
// Which dishes suit a style is never the model's choice: fixed lists here, checked against NHS food guidance.

export type Need = "gentle" | "soft" | "warming" | "simple";

const CARE =
  /\b(blood|bleeding|sangue|sangre|severe|unbearable|terrible pain|fort[ei] dolor[ei]|really bad pain|can'?t (stop|keep|breathe|swallow)|faint\w*|svenut\w*|dizzy|chest|petto mi|breath\w*|fever|febbre|fiebre|vomit\w*|throw(n|ing)? up|threw up|poison\w*|intossicazion\w*|intoxicaci\w*|allergic|allergy|allergi[ac]\w*|reaction|swell\w*|swollen|rash|hives|pregnan\w*|incinta|embaraz\w*|breastfe\w*|allatt\w*|baby|infant|toddler|neonat\w*|(my|our) (son|daughter|child|kid|kids|children)|mi[oa] figli[oa]|for days|for a week|for weeks|days now|since (last week|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|da giorni|getting worse|ulcer\w*|crohn\w*|colitis|ibs|coeliac|celiac|diabet\w*|gastritis|gastrite|kidney|liver|cancer|chemo\w*|surgery|operation|operated|medication|medicine|antibiotic\w*|hospital|diagnos\w*|appendi\w*|dehydrat\w*|lost weight|something i ate|after (eating|i ate)|(since|because) i ate|ate (something|bad|off)|suicid\w*|self[- ]harm|overdos\w*|starv(e|ing) myself|purg\w*|bing(e|ed|ing))\b/i;

// Typed on a phone: no accents, and with them.
const flat = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[\u2018\u2019\u02BC\u00B4`]/g, "'");
const HURTS = "(?:hurts?|hurting|aches?|aching|sore|upset|bad|off|funny|killing me|in bits|a mess|not (?:great|good|right|well)|playing up|cramp\\w*|pains?|trouble|problems?|issues?|bug|flu|unsettled|delicate|tender|sensitive|dodgy|acting up|turning|churning)";
const TUMMY = "(?:stomach|stomache|tummy|belly|guts?)";
const GENTLE = new RegExp("\\b(?:" + [
  `${TUMMY}(?:'s| is| are| has been| feels?)?(?: \\w+){0,3} ${HURTS}`, `${HURTS}(?: \\w+){0,2} ${TUMMY}`, `${TUMMY}[- ]?aches?`, `(?:easy|gentle|kind|light|settles?|soothe?s?|calms?) (?:on|for|to)?\\s?(?:my|the) ${TUMMY}`, `upset my ${TUMMY}`, `sick to my ${TUMMY}`,
  "nause\\w*", "queasy", "feel(?:ing)? sick", "indigestion\\w*", "heartburn", "acid reflux", "reflux", "bloated", "diarrh?o?ea", "diarrea", "gastro", "constipat\\w*", "digest\\w* (?:problem|trouble|issue)s?",
  "(?:mal|dolor|male|bruciore|acidita|bug) (?:di|de|allo|a la|alla) (?:stomaco|pancia|estomago|barriga|tripa)", "(?:stomaco|pancia|estomago|barriga|tripa) (?:\\w+ )?(?:sottosopra|gonfi[oa]|male|mal|revuelt[oa]|hinchad[oa])", "(?:fa male|duele) (?:lo|la|el) (?:stomaco|pancia|estomago|barriga|tripa)",
  "tengo acidez", "mi sento gonfi[oa]", "stitic\\w*", "estrenid\\w*",
  // Unwell without saying how: plain food suits either way.
  "(?:i'?m|i am|feel(?:ing)?|been|am) (?:\\w+ )?(?:ill|unwell|poorly)(?! have)", "(?:i'?m|i am|been) (?:\\w+ )?sick(?! (?:of|and tired))", "unwell", "not feeling (?:\\w+ )?(?:well|great|good|right)", "(?:don'?t|dont|do not) feel (?:\\w+ )?(?:well|great|good|right)",
  "feel(?:ing)? (?:rough|awful|terrible)", "under the weather", "sto male", "non (?:mi sento|sto) (?:molto |tanto )?bene", "me (?:siento|encuentro) mal", "no me (?:encuentro|siento) bien", "(?:estoy|sono|sto) (?:enferm[oa]|mal[oa]|malat[oa])",
].join("|") + ")(?!\\w)", "i");
// "My stomach is rumbling", "fill my belly": hungry, not unwell.
const HUNGRY = /\b(rumbl\w*|growl\w*|empty stomach|fill (my|the|our) (stomach|belly|tummy)|hungry|starving|pork belly|belly pork|flat (stomach|belly|tummy))\b/i;
const SOFT = new RegExp("\\b(?:" + [
  "sore (?:throat|mouth|gums?|tooth|teeth|jaw)", "(?:throat|tooth|teeth|jaw|gums?|mouth)(?:'s| is| are| feels?)?(?: \\w+){0,2} (?:hurts?|hurting|sore|killing me|aches?|aching|raw|scratchy|on fire|swollen shut)", "(?:scratchy|raw) throat", "toothache", "tonsil\\w*", "mouth ulcers?", "hurts to (?:swallow|chew)",
  "(?:hard|hurts|painful|difficult) to (?:chew|swallow)", "can'?t chew", "(?:tooth|teeth) (?:out|pulled|removed|taken out)", "wisdom (?:tooth|teeth)", "(?:got|have|new|my|tight\\w*) (?:my |new )?braces", "(?:been to|came (?:back )?from|after|back from|at) the dentist",
  "(?:mal|dolor|male) (?:di|de|ai|a la|alla) (?:gola|garganta|denti|muelas?)", "(?:fa male|fanno male|duelen?) (?:la|il|i|una|el|las) (?:gola|dente|denti|garganta|muelas?|diente)",
].join("|") + ")(?!\\w)", "i");
// A cold, but not cold food: "I have cold pizza", "a cold beer".
const COLD = /\b(?:(?:have|has|got|getting|caught|catching|with|fighting(?: off)?)(?: myself)? (?:a|an?(?: \w+)?|this|the)(?: (?:bad|awful|nasty|horrible|slight|little|bit of a))? cold|a (?:bad|awful|nasty|horrible) cold|head cold|my cold)(?! ?-?(?:[a-z]+ )?(?:day|evening|night|drink|beer|salad|pasta|soup|plate|dish|meal|lunch|dinner|food|cuts?|meat|snack|dessert|breakfast|morning|winter|weather|pizza|chicken|rice|noodles?|potato\w*|one|sandwich\w*|coffee|tea|water|wine|ham|fish|front|room|kitchen|house|flat|fridge))\b/i;
const WARMING = new RegExp("\\b(?:" + [
  "(?:the|have|got|with|getting) (?:the )?flu", "^flu", "raffreddat\\w*", "raffreddore", "(?:l'|ho |con )influenza", "resfriad[oa]", "(?:la|tengo) gripe", "(?:blocked|stuffy|runny|stuffed|streaming)(?: up)? nose", "nose(?:'s| is) (?:\\w+ )?(?:blocked|stuffed|running|stuffy)", "cough(?:ing|s)?", "sniffles", "sinus\\w*",
  "(?:feel(?:ing)?|i'?m|so|bit) (?:\\w+ )?run ?down(?! the)", "coming down with", "(?:period|menstrual) (?:pains?|cramps)", "(?:got|have|bad|my) cramps", "headache", "migraine", "mal di testa", "dolor de cabeza", "chills",
].join("|") + ")(?!\\w)", "i");
const SIMPLE = /\b(hung ?over|hang ?over|post[- ]?sbornia|dopo sbornia|postumi|sbornia|resaca|(?:drank|drunk|had) (?:way |a bit |far )?too (?:much|many)(?: \w+){0,2} last night|too (?:much|many) (?:wine|beers?|drinks?|cocktails?|gin|booze|alcohol)(?: \w+)? last night)\b/i;
// Cooking for it, or a word that only looks like it.
const NOT_ME = /\b(?:(?:hay|cabin) fever|mouth ulcers?)\b/gi;

// true: the fixed doctor message, never ideas.
export function needsCare(said: string): boolean {
  const text = flat(said).replace(NOT_ME, " ");
  return ALONE.test(text) || CARE.test(text) && !HUNGRY.test(text) && (!!style(text) || BODY.test(text));
}
const BODY = /\b(stomach|tummy|belly|guts?|stomaco|pancia|estomago|barriga|tripa|throat|gola|garganta)\b/i;
// Signs that are never about dinner, whatever else is said.
const ALONE = new RegExp("\\b(?:" + [
  "chest (?:pains?|hurts?|is tight)", "pains? in (?:my|the|his|her) chest", "(?:can'?t|cannot|hard to|trouble|struggling to) breathe?(?:ing)?", "blood in", "(?:coughing|vomiting|throwing|spitting)(?: up)? blood", "bleeding", "faint(?:ed|ing)", "svenut\\w*", "food poison\\w*", "intossicazion\\w*", "intoxicaci\\w*", "overdos\\w*", "suicid\\w*", "self[- ]harm\\w*",
  "allergic reaction", "anaphyla\\w*", "vomit\\w*", "(?:throw(?:n|ing)?|threw) up(?! (?:a|some|ideas?)\\b)", "puk(?:e|ed|ing)", "can'?t keep (?:\\w+ )?(?:food|anything|it|water) down", "norovirus", "appendici\\w*", "dehydrat\\w*",
  "(?:have|got|a|high|with|bit of a|running a|slight) (?:\\w+ )?(?:fever|temperature)(?! (?:dream|pitch|drop|oven))", "^(?:high )?fever(?:ish)?", "(?:ho|con|la) (?:la )?febbre", "^febbre", "(?:tengo|con) fiebre", "^fiebre", "covid\\w*", "gastritis", "gastrite", "ulcers?", "crohn'?s?", "colitis", "ibs", "diabet\\w*", "chemo\\w*", "(?:had|after|recovering from|have) (?:\\w+ )?(?:surgery|an operation)", "(?:i'?m|am|is|she'?s|my pregnant|a pregnant) ?(?:pregnant)?(?<=pregnant)", "incinta", "embarazada",
  "worst \\w*\\s?\\w*\\s?pain", "sharp pains?", "stabbing pains?", "severe", "unbearable",
].join("|") + ")(?!\\w)", "i");

// The style, without looking at who or how bad.
function style(text: string): Need | null {
  if (GENTLE.test(text) && !HUNGRY.test(text)) return "gentle";
  if (SOFT.test(text)) return "soft";
  if (COLD.test(text) || WARMING.test(text)) return "warming";
  if (SIMPLE.test(text)) return "simple";
  return null;
}
export function needOf(said: string): Need | null {
  return !said || needsCare(said) ? null : style(flat(said.replace(/^What I want:\s*/, "")));
}

const COMMON = " Never mention their body, how they feel, illness or what food does for health, in any title or reason: describe the food only (\"Plain rice with tender chicken, ready in 20 minutes\").";
export const BRIEF: Record<Need, string> = {
  gentle: "They want very plain, gentle food today. Read it as: small, simple, mild dishes with few ingredients, built on plain rice, potato, toast, plain pasta, oats, banana or clear broth, with a little plain cooked chicken, turkey, white fish or well-cooked egg, and soft, well-cooked veg such as carrot, courgette or pumpkin. Boiled, steamed, poached, baked or simmered. Leave out anything spicy, fried, fatty, creamy, cheesy, smoked or cured, very acidic (tomato sauce, citrus, vinegar), alcohol, raw veg, onion, garlic, cabbage, beans and lentils, even if it needs using up. Plain is right here: don't make it creative." + COMMON,
  soft: "They want soft food that is easy to eat: soup, mash, soft rice, porridge, well-cooked egg, soft fish, yogurt, banana. Cool or warm, never very hot. Nothing crunchy, dry, spicy, sharp (tomato, citrus, vinegar), salty or chewy, and no pieces of meat." + COMMON,
  warming: "They want something warm, simple and comforting with little effort: soups, broths, stews, soft rice or noodles, mild flavours, plenty of veg, few steps. Nothing heavy or fried." + COMMON,
  simple: "They want something simple and filling with almost no effort: eggs (fully cooked), toast, potatoes, rice, soup, banana. Mild, not greasy, no alcohol." + COMMON,
};

const NOT_GENTLE = /\b(smoked|cured|ham|prosciutto|salad|raw|cheese|cheddar|feta|parmesan|butter|pork|beef|lamb|olives|peppers?|nuts?|spic\w*|chill?i\w*|chile|peperoncin\w*|curry|harissa|gochujang|kimchi|jerk|paprika|hot sauce|fried|crispy|crunchy|creamy|cream|cheesy|bacon|pancetta|salami|salame|sausages?|salsiccia|chorizo|speck|mortadella|nduja|burger|gorgonzola|mascarpone|onions?|garlic|cabbage|beans?|lentils?|chickpeas?|tomato\w*|passata|lemon|orange|vinegar|wine|chocolate)\b/i;
const NOT_SOFT = /\b(smoked|ham|crunchy|crispy|crackers?|taralli|nuts?|walnuts?|almonds?|seeds?|spic\w*|chill?i\w*|curry|raw|salad|lemon|orange|kiwi|vinegar|tomato\w*|passata|toast(?:ed)?|crusty|bread|steak|beef|pork|lamb|sausages?|bacon|pancetta|speck|salami|prosciutto|octopus|squid|prawns?|olives|capers|wine)\b/i;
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

// Which cookbook dishes suit each style (Martin, 1 Jan 2027: "genuinely precise"). Strict on purpose: a dish counts only
// when its kind AND every food AND every extra is on the list, so a new dish with anything else stays out by itself.
// From NHS guidance. Gentle: plain, low in fat and fibre, nothing fried, spicy, acidic (tomato, citrus), no onion, garlic, beans
// or cabbage. Soft: cool or soft, nothing crunchy, dry, spicy, sharp or chewy. All read one by one on 1 Jan.
const words = (s: string) => new Set(s.split(" "));
const STYLES: Record<Need, { kinds: Set<string>; foods?: Set<string>; no?: Set<string>; extras: RegExp; text: RegExp }> = {
  gentle: {
    kinds: words("soup rice porridge risotto stew fish_plate meat_plate eggs pasta bowl toast meatballs"),
    foods: words("rice potato carrot courgette pumpkin spinach green_beans chicken_breast turkey white_fish eggs bread sliced_bread dry_pasta couscous oats banana stock parsley"),
    extras: /^(dill|parsley|bay lea(f|ves)|cinnamon)$/i,
    text: /\b(fry|fried|frying|crisp\w*|golden|brown(ed|ing)?|hash|r[oö]sti|salad|spic\w*|chill?i\w*|paprika|garlic|onions?|lemon|vinegar|cream\w*|cheese|butter|(?<!green )beans?|lentils?|chickpeas?|tomato\w*|cabbage|crush(ed)? pepper)\b/i,
  },
  soft: {
    kinds: words("soup porridge risotto eggs omelette"),
    foods: words("rice potato carrot courgette pumpkin spinach peas eggs oats banana stock leek celery onion garlic butter milk yogurt greek_yogurt ricotta parmesan honey tofu lentils parsley basil cauliflower white_fish salmon mushroom soft_cheese cottage_cheese mascarpone cream dry_pasta"),
    extras: /^(dill|parsley|bay lea(f|ves)|cinnamon|thyme|nutmeg|saffron|mint)$/i,
    text: /\b(crisp\w*|crunch\w*|crust\w*|toast\w*|fry|fried|spic\w*|chill?i\w*|salad|raw|nuts?|seeds?|lemon|vinegar|overnight)\b/i,
  },
  warming: {
    kinds: words("soup stew rice risotto porridge noodles"),
    no: words("sausage frankfurter pancetta speck salami mortadella prosciutto pork_ribs lamb liver octopus cuttlefish squid mussels aubergine vinegar cream gorgonzola mascarpone mayonnaise coconut_milk"),
    extras: /^(?!.*(chill?i|coconut|cream|harissa|gochujang|kimchi|curry|mirin))/i,
    text: /\b(fried|crisp\w*|spic\w*|chill?i\w*|salad|gazpacho|chilled|cold|overnight)\b/i,
  },
  simple: {
    kinds: words("eggs omelette toast sandwich soup rice pasta porridge"),
    no: words("sausage frankfurter pancetta speck salami mortadella pork_ribs lamb liver octopus cuttlefish squid mussels clams cream gorgonzola mascarpone mayonnaise coconut_milk white_wine vinegar anchovies kiwi burger brie scamorza hard_cheese aubergine"),
    extras: /^(?!.*(chill?i|coconut|cream|harissa|gochujang|kimchi|curry|mirin))/i,
    text: /\b(deep[- ]fr\w*|crispy|spic\w*|chill?i\w*|salad|gazpacho|wine)\b/i,
  },
};
export const suits = (need: Need, text: string) => !STYLES[need].text.test(text);
// Stand-in foods keep to the list too.
export const standInFits = (need: Need, key: string) => STYLES[need].foods?.has(key) ?? !STYLES[need].no!.has(key);
export function skeletonFits(need: Need, r: { title: string; kind: string; moods: string[]; foods: string[]; extras: string[]; fried?: boolean; rich?: boolean; difficulty?: string; minutes?: number; steps?: string[] }): boolean {
  const s = STYLES[need];
  if (r.fried || r.rich || r.moods.some((m) => m === "spicy" || m === "crunchy") || !s.kinds.has(r.kind)) return false;
  if (need === "warming" && !r.moods.includes("warm")) return false;
  if (need === "simple" && ((r.minutes ?? 0) > 30 || (r.difficulty ?? "easy") !== "easy")) return false;
  return r.foods.every((f) => standInFits(need, f)) && r.extras.every((e) => s.extras.test(e.trim())) && suits(need, [r.title, ...(r.steps ?? [])].join(" ; "));
}
