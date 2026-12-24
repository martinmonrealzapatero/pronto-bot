// The allergen and diet filter, in code (build brief: never only in the
// prompt). It turns a person's ticked allergens, diet, "Other" list and
// dislikes into words to block, in English and Italian, and checks food
// names against them. It errs on the side of blocking: a food is kept only
// if nothing matches. Claude is never told anyone's allergies.
import { sql } from "./db.ts";
import { decrypt } from "./crypto.ts";
import { exclusionsList } from "./exclusions.ts";
import { blockedByDislike, dislikeWords, likesLittleHeat } from "./dislikes.ts";

// The 14 EU allergens. Filled pasta is listed under gluten, eggs and milk,
// because it usually contains all three.
const ALLERGENS: Record<string, string[]> = {
  gluten: [
    "wheat", "frumento", "grano", "flour", "farina", "pasta", "bread", "pane", "piadina", "couscous", "cous cous",
    "barley", "orzo", "rye", "segale", "spelt", "farro", "semolina", "semola", "ravioli", "tortellini", "margherite",
    "gnocchi", "pizza", "focaccia", "cracker", "biscuit", "biscott", "breadcrumb", "pangrattato", "beer", "birra",
    "cereal", "oat", "avena", "fusilli", "penna", "farfalle", "tortiglioni", "spaghetti", "lasagne", "toast",
    // Usually made with wheat, though the name doesn't say so.
    "soy sauce", "salsa di soia", "teriyaki", "seitan", "bulgur", "malt", "malto", "noodle", "udon", "panko",
    "stock cube", "bouillon", "dado", "gravy", "roux", "surimi", "crab stick", "polpett",
  ],
  eggs: ["egg", "uova", "uovo", "mayonnaise", "maionese", "carbonara", "frittata", "omelette", "ravioli", "tortellini", "margherite", "surimi", "crab stick", "polpett"],
  fish: ["fish", "pesce", "salmon", "salmone", "tuna", "tonno", "cod", "merluzzo", "anchov", "acciug", "sardin", "trout", "trota", "branzino", "orata", "sea bass",
    // 24 Dec 2026: names the list missed (found when squid, swordfish and others joined the cookbook).
    "alici", "bream", "spigola", "sgombro", "mackerel", "nasell", "hake", "sogliol", "platess", "haddock", "halibut", "herring", "aringa",
    "baccal", "stoccafiss", "bottarga", "caviar", "surimi", "crab stick"],
  crustaceans: ["shrimp", "prawn", "gamber", "crab", "granchio", "lobster", "astice", "aragosta", "scampi", "shellfish", "mazzancoll", "langoust", "crayfish", "surimi"],
  // Dishes usually made with peanuts count too (found in testing, 11 November:
  // a satay answer reached a simulated peanut-allergic person).
  peanuts: ["peanut", "arachid", "groundnut", "satay", "gado gado", "kung pao", "pad thai"],
  tree_nuts: [
    "almond", "mandorl", "hazelnut", "nocciol", "walnut", "noci", "cashew", "anacard", "pistachio", "pistacchi",
    "pecan", "macadamia", "brazil nut", "pesto", "nutella", "nut",
  ],
  soy: ["soy", "soia", "tofu", "edamame", "miso", "tempeh"],
  milk: [
    "milk", "latte", "cheese", "formaggio", "butter", "burro", "cream", "panna", "yoghurt", "yogurt", "skyr",
    "mozzarella", "parmigiano", "parmesan", "grana", "ricotta", "mascarpone", "pecorino", "gorgonzola", "stracchino",
    "besciamella", "bechamel", "pesto", "ravioli", "tortellini", "margherite", "biancapra", "goat",
    // 24 Dec 2026: cheeses named without the word cheese.
    "feta", "brie", "camembert", "cheddar", "emment", "gouda", "edam", "fontina", "asiago", "provol", "scamorz", "taleggio", "burrat",
    "stracciatell", "crescenza", "robiola", "philadelphia", "quark", "kefir", "primo sale", "primosale", "fiocchi di latte", "jocca",
    "caciott", "caciocavall", "halloumi", "squacqueron", "tiramis", "gelato", "polpett",
  ],
  sesame: ["sesame", "sesamo", "tahini"],
  celery: ["celery", "sedano", "minestrone", "soffritto", "broth", "brodo", "soup", "zuppa"],
  mustard: ["mustard", "senape"],
  sulphites: ["wine", "vino", "vinegar", "aceto", "sulphite", "solfit", "dried apricot", "albicocche secche"],
  lupin: ["lupin"],
  molluscs: ["mussel", "cozze", "clam", "vongole", "squid", "calamar", "octopus", "polpo", "oyster", "ostric", "scallop", "capesante",
    "cuttlefish", "seppi", "totan", "moscardin", "polipo", "mitili"],
};

// Form option text (lower case) to allergen key.
const ALLERGY_OPTIONS: Record<string, string> = {
  "gluten": "gluten", "eggs": "eggs", "fish": "fish", "crustaceans (shellfish)": "crustaceans", "shellfish": "crustaceans",
  "peanuts": "peanuts", "tree nuts": "tree_nuts", "soy": "soy", "milk or lactose": "milk", "sesame": "sesame",
  "celery": "celery", "mustard": "mustard", "sulphites": "sulphites", "lupin": "lupin", "molluscs": "molluscs",
};

const MEAT = [
  "chicken", "pollo", "beef", "manzo", "scottona", "pork", "maiale", "ham", "prosciutto", "salami", "bacon", "pancetta",
  "guanciale", "sausage", "salsiccia", "mince", "trita", "macinat", "tartare", "veal", "vitello", "lamb", "agnello",
  "turkey", "tacchino", "meat", "carne", "bolognese", "ragù", "ragu", "wings", "speck", "mortadella", "bresaola", "lard", "strutto",
  "rabbit", "coniglio", "pork rib", "spare rib", "costine", "puntine", "spuntatur", "frankfurt", "wurstel", "würstel", "hot dog", "bratwurst", "chorizo", "nduja", "coppa", "duck", "anatra", "meatball", "polpett", "arrosticin", "bistecc", "hamburger", "galletto", "abbacchio",
];
const PORK = ["pork", "maiale", "ham", "prosciutto", "salami", "bacon", "pancetta", "guanciale", "speck", "mortadella", "coppa", "lard", "strutto", "wurstel", "würstel", "frankfurt", "hot dog", "bratwurst", "pork rib", "spare rib", "costine", "puntine", "spuntatur", "sausage", "salsicc", "chorizo", "nduja", "porchetta", "lonza"];
const ALCOHOL = ["wine", "vino", "beer", "birra", "rum", "liqueur", "liquore"];

// Diet options: kosher is simplified to pork and shellfish (a pilot limit).
const DIETS: Record<string, string[]> = {
  vegetarian: [...MEAT, ...ALLERGENS.fish, ...ALLERGENS.crustaceans, ...ALLERGENS.molluscs],
  vegan: [...MEAT, ...ALLERGENS.fish, ...ALLERGENS.crustaceans, ...ALLERGENS.molluscs, ...ALLERGENS.milk, ...ALLERGENS.eggs, "honey", "miele"],
  pescatarian: MEAT,
  halal: [...PORK, ...ALCOHOL],
  kosher: [...PORK, ...ALLERGENS.crustaceans, ...ALLERGENS.molluscs],
};

export type Blocklist = string[];

// The groups the person can add or remove in chat, by key.
export const ALLERGEN_KEYS = Object.keys(ALLERGENS);
export const DIET_KEYS = Object.keys(DIETS);
export const ALLERGEN_LABEL: Record<string, string> = {
  gluten: "gluten", eggs: "eggs", fish: "fish", crustaceans: "crustaceans (shellfish)", peanuts: "peanuts",
  tree_nuts: "tree nuts", soy: "soy", milk: "milk or lactose", sesame: "sesame", celery: "celery", mustard: "mustard",
  sulphites: "sulphites", lupin: "lupin", molluscs: "molluscs",
};

// A ticked form option ("Milk or lactose") or a key added in chat ("milk").
export function allergenKey(ticked: string): string | null {
  const t = ticked.toLowerCase().trim();
  return ALLERGY_OPTIONS[t] ?? (ALLERGENS[t] ? t : null);
}

export const allergenWords = (key: string): string[] => ALLERGENS[key] ?? [];

// Everything this person must not be offered, as lower-case words.
export async function blocklist(participantId: string): Promise<Blocklist> {
  const [s] = await sql`
    select consent_allergy, allergies, consent_diet, diet_pattern, dislikes
    from signups where participant_id = ${participantId}`;
  if (!s) return [];
  const words: string[] = [];

  if (s.consent_allergy) {
    const ticked: string[] = JSON.parse((await decrypt(s.allergies)) ?? "[]");
    for (const t of ticked) words.push(...(ALLERGENS[allergenKey(t) ?? ""] ?? []));
  }
  if (s.consent_diet) {
    const ticked: string[] = JSON.parse((await decrypt(s.diet_pattern)) ?? "[]");
    for (const t of ticked) words.push(...(DIETS[t.toLowerCase()] ?? []));
  }
  // "Other" answers, already turned into ingredients at sign-up.
  words.push(...(await exclusionsList(participantId)));
  // Dislikes stay in code too: split into phrases, never sent to the AI.
  const dislikes = (await decrypt(s.dislikes)) ?? "";
  // Types of food (type:fish) and typed foods with their other names (dislikes.ts, 24 Dec).
  words.push(...dislikeWords(dislikes));

  return [...new Set(words.map((w) => w.toLowerCase().trim()).filter(Boolean))];
}

// "A little spice is fine": spicy dishes stay possible but come up less (dislikes.ts).
export async function littleHeat(participantId: string): Promise<boolean> {
  const [s] = await sql`select dislikes from signups where participant_id = ${participantId}`;
  return likesLittleHeat((await decrypt(s?.dislikes)) ?? "");
}

// True if the text names something on the blocklist. Words marked "~" are dislikes, matched
// by dislikes.ts (olives, not olive oil).  Short words (4
// letters or fewer) must match as whole words, so "ham" blocks "ham" and
// "hams" but not "champagne"; longer words match anywhere.
export function isBlocked(text: string, words: Blocklist): boolean {
  const t = ` ${text.toLowerCase()} `;
  return words.some((w) => {
    if (w.startsWith("~")) return blockedByDislike(t, w);
    if (w.length <= 4) return new RegExp(`[^a-zà-ù]${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}s?[^a-zà-ù]`).test(t);
    return t.includes(w);
  });
}
