// A real photo for each dish idea (21 Dec 2026). Every cookbook recipe has its
// own photo in the public "photos" bucket (dishes/<photo_key>/{l,m,s}.jpg).
// Matched on what each photo really SHOWS (photo-seen.ts: all 759 looked at one by one), not on
// its recipe (Martin, 26 Dec: "it needs to be spot on"). In order:
//  1. the cookbook dish itself, or an idea built on it that still looks like it: its own photo;
//  2. otherwise a photo of the same type of dish, on the same base (pasta, rice, bread), the same
//     pasta shape when the name says one, the same colour of sauce, showing the foods in the name,
//     and never a meat, fish, egg or base that isn't in the dish. One extra vegetable at most;
//  3. otherwise null, and the app shows a food that is really in the dish (DishPicture.tsx).
// The three ideas are matched together, so the best photos go where they fit best.
// Code only, no model call. Tests: tools/scoring/dish-photo.test.ts.
import { PHOTO_SEEN, type Seen } from "./photo-seen.ts";

export type PhotoRecipe = { id: string; title: string; kind: string; foods: string[]; photo_key: string };
export type PhotoIdea = { title: string; kind?: string; base?: string; words: string };

// Foods that don't show in a photo, or hardly change how it looks (cooked
// onion, garlic, herbs, sauces and seasonings).
const HIDDEN = new Set([
  "garlic", "onion", "soy_sauce", "vinegar", "sugar", "honey", "flour", "butter", "lemon", "mustard",
  "mayonnaise", "milk", "white_wine", "tomato_paste", "breadcrumbs", "parsley", "basil", "cream",
]);

// The words that name a cookbook food in an idea's title or its foods.
const SAY: Record<string, string> = {
  stock: "broth|brodo|soup|stock|stew|ramen|pho",
  eggs: "eggs?\\b|omelet|frittata|tortilla (?:de|esp)|(?:spanish|potato|onion|patata) (?:potato )?tortilla", peas: "peas?\\b", rice: "rice|risotto", potato: "potato|patat",
  chicken_breast: "chicken", chicken_thighs: "chicken", turkey: "turkey", minced_beef: "beef|mince|keema|kofta",
  beef_steak: "beef|steak", pork_loin: "pork", sausage: "sausage|salsiccia", ham: "ham|prosciutto cotto",
  bread: "bread|toast|bruschetta|crouton|ciabatta|baguette", sliced_bread: "bread|toast|sandwich",
  flatbread: "flatbread|piadina|pitta|pita|wrap|tortilla|naan", dry_pasta: "pasta|spaghetti|penne|fusilli|rigatoni|linguine|farfalle|orecchiette|macaroni|noodle|udon",
  fresh_pasta: "pasta|tagliatelle|fettuccine|pappardelle", filled_pasta: "tortellini|ravioli|cappelletti|agnolotti",
  cherry_tomato: "tomato", chopped_tomatoes: "tomato|passata|pelati", passata: "tomato|passata",
  bell_pepper: "peppers|(?:bell|red|green|yellow|sweet|roast|stuffed) pepper|peperoni", courgette: "courgette|zucchin", aubergine: "aubergine|eggplant|melanzan",
  salad_leaves: "salad|lettuce|leaves|rocket|arugula|spinach", rocket: "rocket|arugula|rucola", green_beans: "green bean",
  beans: "(?<!green )bean|borlotti|cannellini|fagioli", chickpeas: "chickpea|ceci|hummus|falafel", lentils: "lentil|dal|dhal",
  white_fish: "fish|cod|hake|sea bass|bream|merluzzo|haddock|pollock|plaice", tuna_tin: "tuna", smoked_salmon: "smoked salmon",
  prawns: "prawn|shrimp|gamber", mushroom: "mushroom|funghi|champignon", yogurt: "yog", greek_yogurt: "yog",
  parmesan: "parmesan|parmigiano|grana|cheese", hard_cheese: "cheese|grana|parmesan|parmigiano|pecorino|cheddar|emmental|gruyere|comte|asiago|provolone|manchego",
  soft_cheese: "cheese|stracchino|philadelphia|crescenza|robiola|squacquerone", pecorino: "pecorino", mozzarella: "mozzarella|burrata|fior di latte",
  ricotta: "ricotta", feta: "feta|goat'?s? cheese|caprino|chevre", gorgonzola: "gorgonzola", mascarpone: "mascarpone", brie: "brie|camembert",
  pastry: "pastry|puff|tart|pie|quiche|sfoglia", pizza_dough: "pizza|focaccia|dough", burger: "burger", gnocchi: "gnocchi",
  couscous: "couscous", oats: "oat|porridge|granola", olives: "olive", pumpkin: "pumpkin|squash|zucca",
  strawberries: "strawberr", kiwi: "kiwi", banana: "banana", apple: "apple", orange: "orange", avocado: "avocado|guacamole",
  pesto: "pesto", jam: "jam|marmalade|confettura", cabbage: "cabbage|cavolo|slaw|kimchi|sauerkraut",
  tofu: "tofu", tempeh: "tempeh", seitan: "seitan", kale: "kale|cavolo nero", chard: "chard|bietol", squid: "squid|calamar", meatballs: "meatball|polpett",
  whole_chicken: "chicken", tuna_steak: "tuna steak|fresh tuna|seared tuna|tonno fresco", pork_ribs: "rib", meat_skewers: "skewer|spiedin", frankfurter: "frankfurt|wurstel|hot dog",
  noodle: "noodle|udon|soba|ramen|vermicelli", artichoke: "artichoke", scamorza: "scamorza|provola", brussels_sprouts: "sprout", sweetcorn: "corn", surimi: "surimi|crab stick", endive: "endive|escarole|chicory",
  cauliflower: "cauliflower|cavolfiore", broccoli: "broccoli", spinach: "spinach|spinaci",
};
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
function words(food: string): RegExp {
  const say = SAY[food] ?? food.replace(/_/g, " ").replace(/(es|s)$/, "");
  return new RegExp(`\\b(${say})`, "i");
}

// Foods that look the same in a photo count as one.
const FAMILY: Record<string, string> = {
  chicken_thighs: "chicken", chicken_breast: "chicken", whole_chicken: "chicken", turkey: "chicken",
  fresh_pasta: "pasta", dry_pasta: "pasta", bread: "bread", sliced_bread: "bread", cherry_tomato: "tomato", chopped_tomatoes: "sauce", passata: "sauce",
  chard: "greens", kale: "greens", spinach: "greens", rocket: "leaves", salad_leaves: "leaves", endive: "leaves",
  minced_beef: "mince", meatballs: "balls", ham: "ham", mortadella: "ham", prosciutto: "cured", bresaola: "cured", speck: "bacon", pancetta: "bacon",
  parmesan: "grated", pecorino: "grated", hard_cheese: "cheese", mozzarella: "melted", scamorza: "melted", brie: "melted", soft_cheese: "creamy", mascarpone: "creamy", cream: "creamy",
  feta: "crumbled", primo_sale: "crumbled", ricotta: "crumbled", cottage_cheese: "crumbled", greek_yogurt: "yogurt", yogurt: "yogurt", pork_ribs: "ribs", squid: "squid", cuttlefish: "squid", octopus: "octopus",
};
const fam = (f: string) => FAMILY[f] ?? f;
const ANIMAL = new Set(["eggs", "chicken", "pork_loin", "ribs", "veal", "beef_steak", "mince", "balls", "burger", "lamb", "rabbit", "sausage", "frankfurter", "meat_skewers", "ham", "cured", "bacon", "salami",
  "white_fish", "salmon", "smoked_salmon", "tuna_tin", "tuna_steak", "swordfish", "prawns", "surimi", "squid", "octopus", "mussels", "clams", "anchovies"]);
const BASE = new Set(["pasta", "filled_pasta", "gnocchi", "noodle", "rice", "couscous", "potato", "bread", "flatbread", "pizza_dough", "pastry", "oats", "hummus", "jam"]);
const PULSE = new Set(["beans", "chickpeas", "lentils", "tofu", "tempeh", "seitan", "kiwi", "strawberries", "banana", "apple", "orange"]);
// Barely changes a picture: a few leaves, olives, grated or melted cheese.
const LIGHT = new Set(["leaves", "olives", "grated", "cheese", "creamy"]);

// The type of dish an idea is, from its name first (the first rule that fits), then its kind.
const TYPE: [RegExp, string][] = [
  [/nachos/i, "nachos"], [/(?:apple|pear|peach|plum|berry|fruit|rhubarb).*crumble|crumble.*(?:apple|pear|peach|plum|berries|fruit)/i, "crumble"], [/crumble/i, "none"], [/popcorn mix|crunch mix/i, "none"],
  [/shakshuka|eggs? in (?:tomato|purgatory)|uova in purgatorio|huevos rancheros/i, "eggs_sauce"],
  [/\b(?:rolled omelette|gyeran|tamagoyaki)/i, "rolled"],
  [/quesadilla/i, "quesadilla"], [/\btacos?\b/i, "tacos"], [/\bwrap\b|burrito\b(?! bowl)|in piadina|fajita/i, "wrap"], [/^(?!.*(?:toast|soup)).*piadina/i, "wrap"],
  [/omelett?e|khai jiao|khai jeow/i, "omelette"], [/frittata|tortilla (?:de|esp)|(?:spanish|potato|onion|patata) (?:potato )?tortilla|egg bake/i, "frittata"],
  [/scrambl|bhurji|menemen|egg stir/i, "scramble"], [/\bhash\b/i, "hash"],
  [/burger(?! bowl)/i, "burger"], [/pizza/i, "pizza"], [/sandwich|panino|toastie|\bclub\b/i, "sandwich"], [/toast(?!ed)|bruschett|crostin|tartine/i, "toast"],
  [/meatball|polpett|kefte|kofte|kofta/i, "meatballs"], [/skewer|souvlaki|satay|spiedin/i, "skewers"],
  [/(?:pasta|spaghetti|fusilli|penne|maccheroni) (?:cake|frittata|pie|nest)/i, "pasta_cake"],
  [/\bcakes?\b|patt(?:y|ies)|fritters?|croquette|r[oö]sti|latke/i, "patties"],
  [/risotto/i, "risotto"], [/curry|masala|korma|\bdal\b/i, "curry"], [/soup|broth|brodo|minestr|chowder|ramen|vellutata|velout|cream of/i, "soup"],
  [/\bstew|chilli con|chili con|tagine|goulash|casserole/i, "stew"], [/fried rice|pilaf|pulao|paella/i, "rice"],
  [/porridge|overnight oats/i, "porridge"], [/pancake|cr[eê]pe/i, "pancakes"], [/lasagn|mac and cheese|pasta (?:bake|al forno)|baked (?:pasta|penne|ziti)/i, "pasta_bake"], [/gratin/i, "gratin"],
  [/quiche|\btart\b|\bpie\b/i, "pie"], [/onigir/i, "rice"],
];
const KIND: Record<string, string> = { filled_pasta: "filled", meat_plate: "plate", fish_plate: "plate", roast: "plate", grill: "plate", tray_bake: "tray", fritters: "patties", tart: "pie", eggs: "fried_egg" };
const PASTA = /pasta|spaghetti|penne|fusilli|rigatoni|linguine|tagliatelle|fettuccine|farfalle|orecchiette|maccheroni|macaroni|paccheri|zitone|cacio e pepe|carbonara|aglio e olio|amatriciana/i;
const LONG = /spaghetti|linguine|tagliatelle|fettuccine|bucatini|pappardelle|vermicelli/i, SHORT = /penne|fusilli|rigatoni|farfalle|orecchiette|maccheroni|macaroni|paccheri|ziton|conchiglie|small pasta|mezze/i;
function typeOf(i: PhotoIdea): string {
  for (const [re, t] of TYPE) if (re.test(i.title)) return t;
  if (/tortellini|ravioli|cappelletti|agnolotti/i.test(i.title)) return "filled";
  if (/gnocchi/i.test(i.title)) return "gnocchi";
  if (/noodle|udon|soba/i.test(i.title)) return "noodles";
  if (PASTA.test(i.title)) return "pasta";
  // "Pork chops with salad" is a plate of pork, not a salad.
  if (/salad/i.test(i.title) && !(KIND[i.kind ?? ""] === "plate" && /\b(?:with|and)\b.*\bsalad\b/i.test(i.title))) return "salad";
  if (/bowl/i.test(i.title)) return "bowl";
  return KIND[i.kind ?? ""] ?? i.kind ?? "none";
}
// Which types of picture can stand for a type of dish, and how well.
const FITS: Record<string, Record<string, number>> = {
  pasta: { pasta: 1 }, filled: { filled: 1 }, gnocchi: { gnocchi: 1 }, noodles: { noodles: 1 }, pasta_bake: { pasta_bake: 1 }, risotto: { risotto: 1 }, rice: { rice: 1 },
  soup: { soup: 1 }, stew: { stew: 1, legumes: 0.9 }, legumes: { legumes: 1, stew: 0.9 }, curry: { curry: 1, legumes: 0.8 },
  omelette: { omelette: 1, frittata: 0.9 }, frittata: { frittata: 1 }, rolled: { omelette: 1 }, scramble: { scramble: 1 }, fried_egg: { fried_egg: 1 }, eggs_sauce: { eggs_sauce: 1 },
  salad: { salad: 1 }, bowl: { bowl: 1, salad: 0.85 }, stir_fry: { stir_fry: 1 }, hash: { hash: 1 }, plate: { plate: 1, tray: 0.9, stir_fry: 0.6 }, tray: { tray: 1, plate: 0.8 }, cutlet: { cutlet: 1 },
  patties: { patties: 1 }, meatballs: { meatballs: 1 }, skewers: { skewers: 1 }, burger: { burger: 1 }, pizza: { pizza: 1 }, flatbread: { flatbread: 1, wrap: 0.8 }, wrap: { wrap: 1 }, tacos: { tacos: 1 }, quesadilla: { quesadilla: 1 },
  sandwich: { sandwich: 1 }, toast: { toast: 1 }, pancakes: { pancakes: 1 }, porridge: { porridge: 1 }, gratin: { gratin: 1 }, pie: { pie: 1 }, dessert: { dessert: 1, yogurt: 0.8 }, dip: { dip: 1 }, dumplings: { dumplings: 1 },
  pasta_cake: { pasta_cake: 1 }, nachos: { nachos: 1 }, crumble: { crumble: 1 },
};
// Here the base is the picture: a plain one stands for the dish even when a food doesn't show.
const BASE_LED = new Set(["pasta", "filled", "gnocchi", "risotto", "omelette", "frittata", "rolled", "pancakes", "porridge", "eggs_sauce", "meatballs"]);

type Read = { type: string; all: Set<string>; star: string[]; red: boolean; white: boolean; green: boolean; shape: string; bianco: boolean; anyBeef: boolean; title: Set<string> };
const FOODS = [...new Set([...Object.keys(SAY), ...Object.values(PHOTO_SEEN).flatMap((p) => p.see)])];
export function read(i: PhotoIdea): Read {
  const title = norm(i.title), text = `${title} ; ${norm(i.words)}`;
  const keys = (t: string) => FOODS.filter((f) => !HIDDEN.has(f) && words(f).test(t));
  const clean = (l: string[]) => /minc|kofta|kefte|keema/.test(text) ? l.filter((f) => f !== "beef_steak") : /steak|strips|stew|roast beef/.test(text) ? l.filter((f) => f !== "minced_beef") : l;
  // "Salmon steak", "tuna steak": no beef in it, and not tuna from a tin.
  const notBeef = /\b(?:salmon|tuna|swordfish|cod|pork|ham|turkey|cauliflower|cabbage|celeriac) steaks?\b/.test(text) && !/beef|sirloin|ribeye|fillet steak|manzo/.test(text);
  const freshTuna = words("tuna_steak").test(text) && !/\btin|canned|scatola/.test(text);
  const at = (f: string) => title.search(words(f));
  const real = (l: string[]) => clean(l).filter((f) => !(notBeef && (f === "beef_steak" || f === "minced_beef")) && !(freshTuna && f === "tuna_tin"));
  const star = [...new Set(real(keys(title)).sort((a, b) => at(a) - at(b)).map(fam))];
  const all = new Set(real(keys(text)).map(fam));
  // Plain "beef" can be mince or slices: either in the photo will do.
  const anyBeef = star.includes("beef_steak") && star.includes("mince");
  if (anyBeef) star.splice(star.indexOf("mince"), 1);
  const type = typeOf(i);
  if (type === "omelette" || type === "frittata" || type === "rolled") all.add("eggs");
  if (type === "eggs_sauce" || type === "scramble" || type === "fried_egg") all.add("eggs");
  if (type === "pasta") all.add("pasta");
  if (type === "noodles" && star.includes("noodle") && star.includes("pasta")) star.splice(star.indexOf("pasta"), 1);
  // "Vegetable skewers": the skewer isn't meat.
  if (type === "skewers" && star.length > 1 && star.includes("meat_skewers")) { star.splice(star.indexOf("meat_skewers"), 1); if (!star.some((f) => ANIMAL.has(f))) all.delete("meat_skewers"); }
  if (type === "burger") { // the patty: beef unless the name says otherwise, and then never a beef one
    const other = star.some((f) => !["burger", "mince", "beef_steak", "bread"].includes(f) && (ANIMAL.has(f) && !["eggs", "bacon"].includes(f) || PULSE.has(f) || ["mushroom", "aubergine"].includes(f)));
    const gone = other ? ["burger"] : ["mince", "beef_steak"];
    star.splice(0, star.length, ...star.filter((f) => !gone.includes(f)));
    if (other) all.delete("burger");
  }
  if (type === "pancakes") all.add("flour");
  if (type === "meatballs" && [...all].some((f) => PULSE.has(f) || ["aubergine", "mushroom", "greens", "courgette", "crumbled"].includes(f) && star.includes(f)) && ![...all].some((f) => ["mince", "beef_steak", "chicken", "pork_loin", "sausage", "veal", "lamb"].includes(f)) && !/\bwith\b|\bin\b|\band\b/.test(title.split(/(?:meat)?balls?|polpette/)[1] ?? "")) {
    star.splice(0, star.length, ...star.filter((f) => f !== "balls")); all.delete("balls"); // lentil or aubergine balls: no meat in the picture
  } else if (type === "meatballs") { all.add("balls"); star.splice(0, star.length, ...star.filter((f) => !["mince", "beef_steak"].includes(f))); }
  if (all.has("smoked_salmon")) { all.delete("salmon"); if (star.includes("salmon")) star.splice(star.indexOf("salmon"), 1); }
  // The name says no meat ("Chilli con carne")? Then the meat or fish in its foods counts as named.
  if (!star.some((f) => ANIMAL.has(f))) for (const f of all) if (ANIMAL.has(f) && f !== "eggs" && !star.length) star.push(f);
  const names = `${i.title} ; ${i.words}`;
  return { type, all, star, anyBeef, red: /tomato|passata|pomodoro|ragu|arrabbiata|amatriciana|sugo|marinara/.test(text), white: /cream|panna|mascarpone|ricotta|gorgonzola|philadelphia|stracchino|bechamel|alfredo|cheese sauce/.test(text),
    green: /pesto|spinach|basil|kale|chard|broccoli|\bpeas?\b|courgette/.test(text), bianco: /\bbianco\b|aglio|\bplain\b/.test(title),
    shape: LONG.test(i.title) ? "long" : SHORT.test(i.title) ? "short" : LONG.test(names) ? "long" : SHORT.test(names) ? "short" : "", title: new Set(title.split(/\W+/).filter((w) => w.length > 3)) };
}

// How well a photo fits an idea. null: it would show something that isn't so.
export function fit(i: PhotoIdea, x: Read, r: PhotoRecipe, p: Seen): number | null {
  if (norm(i.title) === norm(r.title)) return 1000;
  const see = [...new Set(p.see.map(fam))].filter((f) => f !== "sauce").map((f) => f === "mince" && x.anyBeef ? "beef_steak" : f);
  const extra = see.filter((f) => !x.all.has(f));
  if (extra.some((f) => ANIMAL.has(f) || BASE.has(f) || PULSE.has(f)) || extra.includes("gorgonzola") || extra.includes("yogurt") && p.form === "yogurt") return null;
  const heavy = extra.filter((f) => !LIGHT.has(f));
  if (p.sauce === "red" && !x.red) return null;
  const shared = norm(r.title).split(/\W+/).filter((w) => w.length > 3 && x.title.has(w)).length;
  const fits = FITS[x.type]?.[p.form];
  // Built on this recipe or carrying its name ("Fusilli cacio e pepe with tuna"), and still that type of dish.
  const name = norm(r.title).split(/[,(]/)[0].trim();
  const carries = name.split(" ").length >= 3 && norm(i.title).includes(name) || /aglio e olio/.test(norm(i.title)) && /aglio.*olio/.test(norm(r.title));
  const own = (r.id === i.base || carries) && !!fits;
  const called = !!p.only && new RegExp(p.only, "i").test(i.title); // a dish with a look and a name of its own
  if (p.only && !own && !called) return null;
  if (!fits) return null;
  const main = x.star.filter((f) => !LIGHT.has(f) && f !== "sauce" && f !== "stock" && !(f === "tomato" && p.sauce === "red"));
  const shown = main.filter((f) => see.includes(f)), missing = main.filter((f) => !see.includes(f) && !(p.sauce === "red" && f === "tomato"));
  if (own && missing.some((f) => ANIMAL.has(f)) && !BASE_LED.has(x.type)) return null;
  if (own && heavy.length <= 1) return 300 + shown.length * 10 - heavy.length * 20 - missing.length * 5;
  if (x.type === "toast" && heavy.length) return null; // on toast, the one thing on top is the picture
  const common = [...see.filter((f) => x.all.has(f)), ...(p.sauce === "red" && x.red ? ["sauce"] : [])];
  if (!common.length || heavy.length > (common.length >= 2 ? 1 : 0)) return null;
  if (extra.length > 2) return null;
  if (x.type === "pasta" || x.type === "gnocchi" || x.type === "filled") {
    if (x.shape && p.shape && x.shape !== p.shape) return null;
    if (x.red !== (p.sauce === "red") && !(x.red && see.includes("tomato"))) return null;
    if (p.sauce === "white" && !x.white || p.sauce === "green" && !x.green || p.sauce === "egg" && !x.all.has("eggs")) return null;
    if (/pesto/i.test(i.title) !== see.includes("pesto") && (p.sauce === "red" || see.includes("pesto"))) return null;
    if (/pesto/i.test(i.title) && p.sauce !== "green") return null;
    if (x.bianco && (p.sauce !== "plain" || heavy.length || see.includes("tomato"))) return null;
    if (/salad/i.test(i.title) !== !!p.cold) return null;
  }
  if (x.type === "meatballs" && x.red !== (p.sauce === "red")) return null;
  if (x.type === "soup" && p.smooth !== undefined && !(main.length === 1 && /^(?:tomato|pumpkin|carrot|pea|leek|broccoli) soup/i.test(i.title)) && !/cream|vellut|velout|smooth|blend|puree/i.test(i.title)) return null;
  if (x.type === "soup" && /cream|vellut|velout|smooth|blend|puree/i.test(i.title) && !p.smooth) return null;
  // The foods in the name have to be there: the meat or fish always, and at least half of them.
  if (!BASE_LED.has(x.type) && !(x.type === "patties" && x.star.includes("potato") && see.includes("potato"))) {
    if ((!main.length ? common.length < 2 && !common.includes("sauce") : missing.some((f) => ANIMAL.has(f)) || !see.includes(main[0]) && shown.length < 2 || missing.length > Math.floor(main.length / 3)) && !called) return null;
    if (missing.some((f) => BASE.has(f)) && !called) return null;
  } else if (missing.filter((f) => !BASE.has(f)).length > (heavy.length ? 0 : 2)) return null;
  return Math.round(100 * fits) + shown.length * 14 + common.length * 4 - missing.reduce((n, f) => n + (ANIMAL.has(f) ? 16 : 9), 0) - heavy.length * 18 - (extra.length - heavy.length) * 3 + shared * 3;
}

// A photo for each idea shown together, no photo twice, the best total of the set.
// Photos without a recipe (seen-notes.txt) count too, when they show nothing that isn't in the dish.
const EXTRA: PhotoRecipe[] = Object.entries(PHOTO_SEEN).filter(([, p]) => p.extra).map(([k, p]) => ({ id: `photo:${k}`, title: "", kind: p.form, foods: p.see, photo_key: k }));
export function dishPhotos(ideas: PhotoIdea[], book: PhotoRecipe[]): (string | null)[] {
  const best = ideas.map((i) => {
    const x = read(i), seen = new Map<string, number>();
    for (const r of [...book, ...EXTRA]) {
      const p = PHOTO_SEEN[r.photo_key];
      const s = p ? fit(i, x, r, p) : null;
      if (s !== null && s > (seen.get(r.photo_key) ?? 0)) seen.set(r.photo_key, s);
    }
    return [...seen].sort((a, b) => b[1] - a[1]).slice(0, 5);
  });
  let top = -1, pick: (string | null)[] = ideas.map(() => null);
  const go = (n: number, used: string[], sum: number, now: (string | null)[]) => {
    if (n === best.length) { if (sum > top) { top = sum; pick = now; } return; }
    for (const [k, s] of best[n]) if (!used.includes(k)) go(n + 1, [...used, k], sum + s, [...now, k]);
    go(n + 1, used, sum, [...now, null]);
  };
  if (ideas.length <= 6) go(0, [], 0, []);
  return pick;
}

// What a photo would have to show for a dish that has none (Martin, 26 Dec: record every gap).
// Only words from the lists above ever leave here: never the dish's name, a brand or anything a
// person typed. Dishes that need the same picture give the same key, so one photo covers them all.
export type PhotoNeed = { key: string; form: string; shape: string | null; sauce: string | null; see: string[] };
const SHOW_AS: Record<string, string> = {
  chicken: "chicken_breast", pasta: "dry_pasta", tomato: "cherry_tomato", greens: "spinach", leaves: "salad_leaves", mince: "minced_beef", balls: "meatballs",
  cured: "prosciutto", bacon: "pancetta", grated: "parmesan", cheese: "hard_cheese", melted: "mozzarella", creamy: "soft_cheese", crumbled: "feta", yogurt: "greek_yogurt", ribs: "pork_ribs",
};
const SAUCED = new Set(["pasta", "gnocchi", "filled", "meatballs", "pasta_bake"]);
const MINCED = new Set(["bowl", "tacos", "wrap", "pizza", "patties", "nachos", "pasta", "quesadilla", "hash", "pasta_bake", "gnocchi", "filled"]);
export function photoNeed(i: PhotoIdea): PhotoNeed | null {
  const x = read(i);
  const form = x.type === "rolled" ? "omelette" : x.type;
  if (!FITS[form]) return null;
  const names = norm(`${i.title} ; ${i.words}`), cherry = /cherry|datterin|ciliegin|pachino|fresh tomato/.test(names);
  const red = SAUCED.has(form) && x.red && !(cherry && !/passata|pomodoro|ragu|sugo|arrabbiata|marinara|amatriciana|tomato sauce|chopped tomato/.test(names));
  const skip = (f: string) => f === "sauce" || f === "stock" || f === "tomato" && red || f === "pasta" && (form === "pasta" || form === "noodles")
    || f === "chickpeas" && x.all.has("hummus") || f === "leaves" && x.all.has("greens") && !/salad|lettuce|rocket|rucola/.test(names)
    || f === "beef_steak" && x.all.has("mince") && MINCED.has(form) || f === "mince" && x.all.has("beef_steak") && !MINCED.has(form);
  let see = x.star.filter((f) => !skip(f));
  if (!see.some((f) => !BASE.has(f))) see = [...new Set([...see, ...[...x.all].filter((f) => !skip(f) && !LIGHT.has(f)).slice(0, 2)])];
  // Just "cheese" in the name: one kind of cheese in the picture, not every kind that word can mean.
  const cheeses = see.filter((f) => ["cheese", "grated", "creamy", "crumbled", "melted"].includes(f));
  if (cheeses.length > 1) {
    const keep = /cream cheese|cheese cream|philadelphia|stracchino/.test(names) ? "creamy" : cheeses.includes("cheese") ? "cheese" : cheeses[0];
    see = see.filter((f) => f === keep || !cheeses.includes(f));
  }
  see = see.slice(0, 4);
  if (form === "pasta" || form === "pasta_cake" && !see.includes("pasta")) see.unshift("pasta");
  if (["omelette", "frittata", "scramble", "fried_egg", "eggs_sauce"].includes(form) && !see.includes("eggs")) see.unshift("eggs");
  if (!see.length) return null;
  const look = [...see].sort();
  // The food itself ("ricotta") rather than its family's stand-in, when the dish names it.
  const inTitle = norm(i.title);
  see = see.map((f) => FOODS.find((k) => fam(k) === f && words(k).test(inTitle)) ?? FOODS.find((k) => fam(k) === f && words(k).test(names)) ?? SHOW_AS[f] ?? f);
  const pasta = form === "pasta" || form === "pasta_cake";
  const sauce = !SAUCED.has(form) ? null : /pesto/.test(names) ? "green" : red ? "red" : x.bianco ? "plain" : x.white ? "white" : x.all.has("eggs") && /carbonara/.test(norm(i.title)) ? "egg" : "plain";
  const smooth = form === "soup" ? (/cream|vellut|velout|smooth|blend|puree/i.test(i.title) ? "smooth" : null) : null;
  const cold = form === "pasta" && /salad/i.test(i.title) ? "salad" : null;
  const shape = pasta ? (x.shape || "short") : null;
  const key = ["need", form, shape, sauce, smooth, cold, ...look].filter(Boolean).join("_").slice(0, 120);
  const need: PhotoNeed = { key, form, shape: cold ? `${shape} salad` : shape, sauce: sauce ?? smooth ?? null, see };
  // A photo like this must really be one the dish would get; if not, don't ask for it.
  return fit(i, x, { id: "need", title: "", kind: form, foods: see, photo_key: key }, needSeen(need)) === null ? null : need;
}
// The description the finished photo will have (a line in tools/photos/seen-notes.txt).
export function needSeen(n: PhotoNeed): Seen {
  return {
    form: n.form, see: n.see, extra: true, ...(n.shape ? { shape: n.shape.split(" ")[0] } : {}), ...(n.shape?.endsWith("salad") ? { cold: true } : {}),
    ...(n.sauce === "smooth" ? { smooth: true } : n.sauce ? { sauce: n.sauce } : {}),
  };
}
