// A real photo for each dish idea (21 Dec 2026). Every cookbook recipe has its
// own photo in the public "photos" bucket (dishes/<photo_key>/{l,m}.jpg).
// Matched on what each photo really SHOWS (photo-seen.ts: all 759 looked at one by one), not on
// its recipe (Martin, 26 Dec: "it needs to be spot on"). In order:
//  1. the cookbook dish itself, or an idea built on it that still looks like it: its own photo;
//  2. otherwise a photo of the same type of dish, on the same base (pasta, rice, bread), the same
//     pasta shape when the name says one, the same colour of sauce, showing the foods in the name,
//     and never a meat, fish, egg or base that isn't in the dish. One extra vegetable at most;
//  3. otherwise the closest honest dish (near, 28 Dec): the same main food, cooked, with nothing false in it;
//  4. otherwise null, and the app shows a set table. Never a pile of raw ingredients.
// The three ideas are matched together, so the best photos go where they fit best.
// Code only, no model call. Tests: tools/scoring/dish-photo.test.ts.
import { PHOTO_SEEN, type Seen } from "./photo-seen.ts";

export type PhotoRecipe = { id: string; title: string; kind: string; foods: string[]; photo_key: string };
export type PhotoIdea = { title: string; english?: string; kind?: string; base?: string; words: string };

// Foods that don't show in a photo, or hardly change how it looks (cooked
// onion, garlic, herbs, sauces and seasonings).
const HIDDEN = new Set([
  "garlic", "onion", "soy_sauce", "vinegar", "sugar", "honey", "flour", "butter", "lemon", "mustard",
  "mayonnaise", "milk", "white_wine", "tomato_paste", "breadcrumbs", "parsley", "basil", "cream",
]);

// The words that name a cookbook food in an idea's title or its foods.
// Each pattern starts at the beginning of a word. Food names in the kitchen are English; dish names can be anything.
const SAY: Record<string, string> = {
  stock: "broth|brodo|soup|stock|stew|ramen|pho\\b",
  eggs: "eggs?\\b|uov[ao]\\b|huevos|omelet|frittata|tortilla (?:de|esp)|(?:spanish|potato|onion|patata) (?:potato )?tortilla", peas: "peas?\\b|piselli", rice: "rice\\b|riso\\b|risotto|arroz|arancin", mashed_potato: "mashed potato(?:es)?|mash\\b|pure di patate|colcannon|champ\\b", potato: "potato|patat|fries\\b|mash\\b|hash browns?|rosti\\b",
  chicken_breast: "chicken|pollo\\b|poulet|gai\\b", chicken_thighs: "chicken|pollo\\b", turkey: "turkey|tacchino", minced_beef: "beef|manzo|mince|minced (?:beef|meat)|ground (?:beef|meat)|keema|kofta|bolognese|meat ragu|ragu di carne|meat sauce",
  beef_steak: "beef|manzo|steak|bistecca|tagliata|sirloin|ribeye", pork_loin: "pork|maiale|lonza|schnitzel", sausage: "sausage|salsiccia|bratwurst|merguez|cotechino|luganega", ham: "hams?\\b|prosciutto cotto|jambon",
  bread: "bread\\b|breads\\b|pane\\b|toast\\b|toasts\\b|bruschetta|crouton|ciabatta|baguette|sourdough", sliced_bread: "bread\\b|toast\\b|sandwich",
  flatbread: "flatbread|piadina|pitta|pita\\b|wraps?\\b|tortillas?\\b(?! (?:de|esp))|naan|chapati|roti\\b", dry_pasta: "pasta|spaghetti|penne|fusilli|rigatoni|linguine|bucatini|farfalle|orecchiette|macaroni|paccheri|trofie|ziton[ei]|ziti\\b|maccheroni|conchiglie|caser?ecce|casarecce|tortiglioni|sedani\\b|ditalini|cavatappi|cavatelli|gemelli|strozzapreti|garganelli|lumache|bavette|trenette|tonnarelli|noodle|udon",
  fresh_pasta: "pasta|tagliatelle|fettuccine|pappardelle", filled_pasta: "tortellini|tortelloni|ravioli|cappelletti|agnolotti|mezzelune|filled pasta",
  cherry_tomato: "tomato|pomodor|(?<!torta )caprese", chopped_tomatoes: "tomato|passata|pelati|pomodor|marinara|sugo\\b", passata: "tomato|passata|pomodor",
  bell_pepper: "(?<!chill?i |chile |cayenne |jalapeno |black |white |pink |habanero |serrano |padron |poblano |chipotle |anaheim |green chill?i )peppers|(?:bell|red|green|yellow|orange|sweet|roast(?:ed)?|grilled|stuffed) peppers?\\b|peperon[ia]\\b|peperonata|capsicum|fajita", courgette: "courgette|zucchin", aubergine: "aubergine|eggplant|melanzan|parmigiana di mel",
  salad_leaves: "salad|lettuce|baby leaves|mixed leaves|leaves of salad|insalata|rocket|arugula|watercress|spinach", rocket: "rocket|arugula|rucola", green_beans: "green bean|fagiolini|haricots|mangetout|snow pea|sugar snap",
  beans: "(?<!green )bean(?! ?sprout| sauce| paste)|borlotti|cannellini|fagioli\\b|black[- ]eyed", chickpeas: "chick ?pea|ceci\\b|falafel", lentils: "lentil|lenticchi|dal\\b|dhal|daal",
  white_fish: "fish\\b(?! (?:sauce|stock))|fishcake|cod\\b|hake|sea ?bass|bream|merluzzo|haddock|pollock|plaice|sole\\b|halibut|monkfish|tilapia|branzino|orata\\b|baccala|whitefish", tuna_tin: "tuna|tonno", smoked_salmon: "smoked salmon|salmone affumicato|lox\\b", salmon: "salmon",
  prawns: "prawn|shrimp|gamber|scampi", mushroom: "mushroom|funghi|champignon|porcini|shiitake|chanterelle", yogurt: "yog|skyr|kefir|tzatziki|raita", greek_yogurt: "yog|skyr|tzatziki",
  parmesan: "parmesan|parmigiano|grana\\b|cheese", hard_cheese: "cheese|grana\\b|parmesan|parmigiano|pecorino|cheddar|emmental|gruyere|comte|asiago|provolone|manchego|fontina|taleggio|gouda|edam|caciocavallo|formaggio|swiss\\b",
  soft_cheese: "cheese|stracchino|philadelphia|crescenza|robiola|squacquerone|quark", pecorino: "pecorino", mozzarella: "mozzarella|(?<!torta )caprese|burrata|stracciatella|fior di latte|provola",
  ricotta: "ricotta", feta: "feta|goat'?s? cheese|caprino|chevre", gorgonzola: "gorgonzola|roquefort|stilton|blue cheese|danish blue", mascarpone: "mascarpone", brie: "brie|camembert",
  pastry: "pastry|puff\\b|tarts?\\b|pies?\\b|quiche|sfoglia|filo\\b|phyllo", pizza_dough: "pizza(?!iola)|focaccia|dough", burger: "burger", gnocchi: "gnocchi",
  couscous: "couscous|cous cous", oats: "oats?\\b|oatmeal|porridge|granola|muesli", olives: "olives?\\b(?! oil)|tapenade", pumpkin: "pumpkin|squash|zucca", sweet_potato: "batata",
  strawberries: "strawberr|fragol", kiwi: "kiwi", banana: "banana", apple: "apples?\\b", orange: "oranges?\\b|clementine|mandarin|tangerine|satsuma", avocado: "avocado|guacamole",
  pesto: "pesto", jam: "jams?\\b|marmalade|confettura", cabbage: "cabbage|cavolo cappuccio|verza|slaw|coleslaw|kimchi|sauerkraut",
  tofu: "tofu", tempeh: "tempeh", seitan: "seitan", kale: "kale|cavolo nero|cime di rapa|friarielli|collard|pak choi|bok choy", chard: "chard|bietol", squid: "squid|calamar", meatballs: "meatball|polpett|kofte|kefte",
  whole_chicken: "chicken", tuna_steak: "tuna steak|fresh tuna|seared tuna|tonno fresco|tuna tataki", pork_ribs: "ribs\\b|spare ?rib|costine", meat_skewers: "skewer|spiedin|arrosticini|souvlaki|satay", frankfurter: "frankfurt|wurstel|hot ?dog",
  noodle: "noodle|udon|soba|ramen|vermicelli", artichoke: "artichoke|carciof", scamorza: "scamorza|provola", brussels_sprouts: "brussels? sprout|cavolini", sweetcorn: "sweet ?corn|corn\\b(?! (?:flour|starch|flakes|syrup|chips|tortilla|oil))|corncob|mais\\b", surimi: "surimi|crab stick|crabstick|seafood stick", endive: "endive|escarole|chicory",
  cauliflower: "cauliflower|cavolfiore", broccoli: "broccoli|broccolini", spinach: "spinach|spinaci", carrot: "carrot|carote\\b", pancetta: "pancetta|bacon|guanciale|lardon", speck: "speck|bacon", prosciutto: "prosciutto(?! cotto)|jamon", bresaola: "bresaola", mortadella: "mortadella", cottage_cheese: "cottage cheese", primo_sale: "primo sale",
  salami: "salami|salame\\b|pepperoni|chorizo|nduja|soppressata", lamb: "lamb\\b|agnello|mutton", veal: "veal|vitello|scaloppin|saltimbocca", rabbit: "rabbit|coniglio", anchovies: "anchov|acciugh|alici\\b", mussels: "mussel|cozze", clams: "clams?\\b|vongole", octopus: "octopus|polpo\\b", cuttlefish: "cuttlefish|seppi[ae]", swordfish: "swordfish|pesce spada",
  cucumber: "cucumber|cetriol|tzatziki", beetroot: "beetroot|beets?\\b|barbabietol", fennel: "fennel(?! seed)|finocchi", leek: "leek|porri\\b", radicchio: "radicchio", radish: "radish", asparagus: "asparag", celery: "celery|sedano\\b",
  // Foods without a photo of their own until one is made: known, so they are never ignored.
  duck: "duck|anatra", trout: "trout|trota\\b", mackerel: "mackerel|sgombro", sardines: "sardine|sarde\\b", herring: "herring|kipper", crab: "crabs?\\b(?! ?stick)|granchio", lobster: "lobster|langoustine|crayfish|aragosta", scallops: "scallop|capesante", oysters: "oysters?\\b(?! (?:sauce|mushroom))", game: "venison|wild boar|cinghiale|deer\\b", liver: "liver|fegato|pate\\b|foie",
  halloumi: "halloumi", paneer: "paneer", hummus: "hummus|houmous|humus\\b", taralli: "taralli|tarallucci", popcorn: "pop ?corn", grains: "quinoa|farro|spelt|barley|orzo\\b|bulgur|buckwheat|freekeh|millet", polenta: "polenta",
  persimmon: "persimmon|cachi\\b|kaki\\b", pear: "pears?\\b", peach: "peach|nectarine|apricot", mango: "mango", pineapple: "pineapple", berries: "raspberr|blueberr|blackberr|berries|forest fruit|mirtill|lampon|cherries\\b", grapes: "grapes?\\b", fig: "figs?\\b", melon: "melon", pomegranate: "pomegranate",
  nuts: "walnut|almond|hazelnut|pistachio|pecan|cashew|peanut|pine nut|nuts?\\b|pinoli|chestnut", chocolate: "chocolate|cocoa|nutella",
};
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[\u2018\u2019]/g, "'");
// Words that name a food without the food being on the plate, put right before anything is read
// (found by running 2,175 real ingredient names through the matcher, 27 Dec 2026).
const MEATY = "(?:chicken|beef|pork|turkey|lamb|veal|duck|fish|tuna|salmon|prawns?|shrimps?|ham|bacon|speck|chorizo|salami|pepperoni|prosciutto|sausages?|hot ?dogs?|frankfurters?|wurstel|mince|minced meat|ground meat|meatballs?|meat|steaks?|burgers?|ragu|bolognese|cutlets?|schnitzel|nuggets?|kebabs?)";
const FIX: [RegExp, string][] = [
  // "Mushroom ravioli", "ricotta and spinach tortellini": the filling is inside, no photo can show it.
  [/(^|[;,]\s*|\b(?:with|and|in|of|fried|fresh)\s+)((?:(?!creamy|baked|pesto|tomato|with|in|and|soup)[a-z]+\s+(?:(?:and|&|e)\s+)?){0,2}(?!creamy|baked|pesto|tomato|with|in|and|soup|e\b)[a-z]+\s+)(?=(?:ravioli|raviolini|tortellini|tortelloni|cappelletti|mezzelune|agnolotti)\b)/g, "$1"],
  // A beef patty on a plate is a burger without its bun.
  [/\b(?:minced )?beef (?:burger )?patt(?:y|ies)\b(?= with\b| and\b)/g, "beef burger"],
  [/\ball['’ ]?uovo\b/g, " "],
  [/\b(?:without|no|senza|minus|zero|hold the|free (?:of|from))\s+(?:any\s+)?[a-z]+(?:\s*(?:,|or|and|&|e)\s+(?:no\s+)?[a-z]+)?(?=$|[ ;,.)])/g, " "],
  [/\b[a-z]+-(?:free|less)\b|\b(?:gluten|dairy|lactose|meat|egg|nut|cheese|milk|sugar|fish|alcohol|fat) free\b/g, " "], [/\b(?:egg|cheese|meat)less\b/g, " "],
  // Plant versions: the plant stays, the meat it copies goes.
  [new RegExp(`\\b(?:vegan|vegetarian|veggie|plant[- ]based|meat[- ]free|mock|fake|faux|beyond|impossible|quorn|vegetale)\\s+((?:[a-z]+\\s+)?)${MEATY}\\b`, "g"), " plant $1 "],
  [new RegExp(`\\b(tofu|seitan|tempeh|soya?|jackfruit)\\s+${MEATY}\\b`, "g"), " $1 "],
  [/\b(mushroom|cauliflower|aubergine|eggplant|celeriac|cabbage|courgette|beetroot|halloumi|lentil|chickpea|bean)\s+(?:steaks?|ragu|bolognese|schnitzel|cutlets?|nuggets?|meatballs?|kofta|kebabs?|mince)\b/g, " $1 "],
  [/\bvegan (?:cheese|parmesan|mozzarella|feta|ricotta|cream cheese)\b/g, " cheese "],
  [/\bminced?\s+(chicken|turkey|pork|lamb|veal|fish|prawns?)\b/g, " $1 "], [/\b(chicken|turkey|pork|lamb|veal)\s+mince\b/g, " $1 "], [/\begg plants?\b/g, " eggplant "],
  // Stock, seasoning and sauces named after an animal.
  [/\b(?:chicken|beef|veal|pork|fish|shellfish|seafood|turkey|lamb|prawn|shrimp|bone|vegetable|mushroom)\s+(?:stock|broth|bouillon|fumet|gravy|powder|seasoning|spice|rub|cubes?)(?:\s+(?:cubes?|powder))?\b/g, " stock "],
  [/\b(?:fish|oyster|shrimp|prawn|clam|anchovy|cod|lumpfish)\s+(?:sauce|paste|roe)\b/g, " "], [/\bbottarga\b/g, " "],
  [/\b(?:rice|wine|apple|cider|apple cider|rice wine|malt|balsamic|raspberry|pomegranate)\s+vinegar\b/g, " vinegar "],
  // Rice, eggs, oats, coconut and corn as something else.
  [/\brice\s+(?:noodles?|vermicelli|sticks)\b/g, " noodles "], [/\begg\s+noodles?\b/g, " noodles "], [/\begg\s+(?=(?:pasta|tagliatelle|fettuccine|spaghetti|pappardelle|wash)\b)/g, " "],
  [/\brice\s+(?:paper|flour|wine|crackers?|cakes?|krispies|milk|drink|bran|syrup)\b/g, " "],
  [/\b(?:coconut|oat|almond|soya?|cashew|hazelnut|peanut)\s+(?:milk|drink|cream|butter|oil|flour)\b/g, " "],
  [/\b(?:corn|potato|tapioca|chickpea|almond|lentil)\s*(?:flour|starch)\b/g, " "], [/\bcorn\s*flakes?\b/g, " "], [/\b(?:potato|tortilla|banana|apple|vegetable)\s+(?:crisps?)\b/g, " crisps "], [/\bpotato chips\b/g, " crisps "],
  [/\b(cauliflower|pea|bean|pumpkin|squash|celeriac|carrot|broccoli|swede|sweet potato)s?\s+mash\b/g, " $1 "], [/\bsweet\s+potato(?:es)?\b|\bpatate? (?:dolci|americane?)\b/g, " batata "],
  [/\b(?:coffee|cocoa|cacao|vanilla)\s+beans?\b/g, " "], [/\bbean ?sprouts?\b/g, " sprouts "],
  [/\b(?:olive|sesame|sunflower|walnut|avocado|pumpkin seed|truffle|vegetable|chilli|garlic|peanut)\s+oil(?:\s+spread)?\b/g, " oil "],
  [/\b(?:pumpkin|sunflower|fennel|sesame|poppy|mustard|celery)\s+seeds?\b/g, " seeds "],
  [/\b(?:lamb'?s|lambs)\s+lettuce\b/g, " lettuce "], [/\b(?:bay|mint|basil|sage|curry|vine|banana|lime|thyme|coriander|kaffir lime)\s+lea(?:f|ves)\b/g, " herbs "],
  [/\b(?:ham)?burger\s+buns?\b|\bhot ?dog\s+buns?\b|\bbrioche\s+buns?\b/g, " bread "], [/\bhamburgers?\b/g, " burger "],
  [/\b(?:parma|raw|cured|dry[- ]cured|air[- ]dried|serrano|iberian|iberico|san daniele|bayonne)\s+ham\b/g, " prosciutto "],
  [/\bham hock\b/g, " pork "], [/\bcooked\s+prosciutto\b/g, " ham "],
  [/\b(?:apple|orange|tomato|carrot|beet|pineapple|mango|lemon)\s+juice\b/g, " "],
  [/\btartare?\s+sauce\b|\bcream of tartar\b/g, " "], [/\bpastry[- ]?(?:chef|shop)\b/g, " "], [/\bfrench toast\b/g, " french toast bread eggs "],
];
const tidy = (t: string) => FIX.reduce((x, [re, to]) => x.replace(re, to), norm(t)).replace(/ {2,}/g, " ");
function words(food: string): RegExp {
  const say = SAY[food] ?? food.replace(/_/g, " ").replace(/(es|s)$/, "");
  return new RegExp(`\\b(?:${say})`, "i");
}

// Foods that look the same in a photo count as one.
const FAMILY: Record<string, string> = {
  mashed_potato: "potato", chicken_thighs: "chicken", chicken_breast: "chicken", whole_chicken: "chicken", turkey: "chicken",
  fresh_pasta: "pasta", dry_pasta: "pasta", bread: "bread", sliced_bread: "bread", cherry_tomato: "tomato", chopped_tomatoes: "sauce", passata: "sauce",
  chard: "greens", kale: "greens", spinach: "greens", rocket: "leaves", salad_leaves: "leaves", endive: "endive",
  minced_beef: "mince", meatballs: "balls", ham: "ham", mortadella: "ham", prosciutto: "cured", bresaola: "cured", speck: "bacon", pancetta: "bacon",
  parmesan: "grated", pecorino: "grated", hard_cheese: "cheese", mozzarella: "melted", scamorza: "melted", brie: "melted", soft_cheese: "creamy", mascarpone: "creamy", cream: "creamy",
  feta: "crumbled", primo_sale: "crumbled", ricotta: "crumbled", cottage_cheese: "crumbled", greek_yogurt: "yogurt", yogurt: "yogurt", pork_ribs: "ribs", squid: "squid", cuttlefish: "squid", octopus: "octopus",
};
const fam = (f: string) => FAMILY[f] ?? f;
const ANIMAL = new Set(["eggs", "chicken", "pork_loin", "ribs", "veal", "beef_steak", "mince", "balls", "burger", "lamb", "rabbit", "sausage", "frankfurter", "meat_skewers", "ham", "cured", "bacon", "salami",
  "white_fish", "salmon", "smoked_salmon", "tuna_tin", "tuna_steak", "swordfish", "prawns", "surimi", "squid", "octopus", "mussels", "clams", "anchovies",
  "duck", "trout", "mackerel", "sardines", "herring", "crab", "lobster", "scallops", "oysters", "game", "liver"]);
// Never in a picture unless it is in the dish: a nut, or a cheese or sweet thing you can't miss.
const NEVER = new Set(["nuts", "gorgonzola", "halloumi", "paneer", "chocolate"]);
const BASE = new Set(["pasta", "filled_pasta", "gnocchi", "noodle", "rice", "couscous", "potato", "bread", "flatbread", "pizza_dough", "pastry", "oats", "hummus", "jam", "grains", "polenta"]);
const PULSE = new Set(["beans", "chickpeas", "lentils", "tofu", "tempeh", "seitan", "kiwi", "strawberries", "banana", "apple", "orange", "pear", "peach", "mango", "pineapple", "berries", "grapes", "fig", "melon", "pomegranate", "persimmon"]);
// Barely changes a picture: a few leaves, grated or melted cheese.
const LIGHT = new Set(["leaves", "grated", "cheese", "creamy"]);

// Where mozzarella has melted. Elsewhere it is white balls, which only a dish with mozzarella has.
const HOT = new Set(["pizza", "gratin", "pasta_bake", "toast", "sandwich", "wrap", "quesadilla", "omelette", "frittata", "nachos", "burger", "pie", "tray", "stuffed"]);
// Words of a name that promise something a photo can lack without any one food missing.
const VEG = /\b(?:vegetables?|veggies|veg|verdure)\b(?! (?:broth|stock|oil))/i, LEAF = /\b(?:rocket|rucola|arugula|lettuce|watercress)\b/i, SIDE_SALAD = /\b(?:with|and) (?:an? )?(?:\w+ )?(?:side )?salad\b/i;

// The type of dish an idea is, from its name first (the first rule that fits), then its kind.
const TYPE: [RegExp, string][] = [
  [/nachos/i, "nachos"], [/(?:shepherd|cottage|fish(?:erman)?)'?s? pie/i, "mash_pie"], [/(?:carrot|banana|apple|chocolate|lemon|sponge|coffee|honey|pear|berry|orange|yogurt) cakes?\b(?! porridge)|cheesecake|muffin|brownie|cookies?\b|tiramisu|smoothie|milkshake/i, "cake"],
  [/(?:pasta|spaghetti|penne|fusilli|linguine|tagliatelle)\b.*meatball|meatball.*(?:pasta|spaghetti|penne|fusilli)\b/i, "pasta"], [/(?:soup|broth)\b.*meatball|meatball.*(?:soup|broth)\b/i, "soup"], [/meatball.*(?:sandwich|\bsub\b)/i, "sandwich"],
  [/stuffed (?:\w+ )?(?:pepper|aubergine|eggplant|courgette|zucchini|tomato|cabbage|mushroom|potato|squash)|(?:pepper|aubergine|courgette|tomato|mushroom)e?s stuffed|ripien[ie]/i, "stuffed"], [/(?<!tray[ -])(?:baked|jacket) potato/i, "jacket"], [/(?:apple|pear|peach|plum|berry|fruit|rhubarb).*crumble|crumble.*(?:apple|pear|peach|plum|berries|fruit)/i, "crumble"], [/crumble/i, "none"], [/popcorn mix|crunch mix/i, "none"],
  [/shakshuka|eggs? in (?:tomato|purgatory)|uova in purgatorio|huevos rancheros|eggs? (?:poached|baked|cooked) in (?:the |a )?(?:tomato|passata|sugo)|tomato[- ]baked eggs?/i, "eggs_sauce"],
  [/\b(?:rolled omelette|gyeran|tamagoyaki)/i, "rolled"],
  [/quesadilla/i, "quesadilla"], [/enchilad/i, "enchiladas"], [/lettuce (?:wrap|cup)/i, "lettuce_wrap"], [/\btacos?\b(?! (?:salad|bowl|soup|pasta))/i, "tacos"], [/\bwrap\b|burrito\b(?! bowl)|in piadina|fajitas?\b(?! (?:tray|bowl|salad|rice|pasta|chicken bake))/i, "wrap"], [/^(?!.*(?:toast|soup)).*piadina/i, "wrap"],
  [/(?:omelett?e|frittata) (?:sandwich|panino|roll|bagel)/i, "sandwich"], [/(?:chicken|turkey|veal|pollo|vitello)\b.*\bparm(?:igiana|esan bake)?\b/i, "cutlet"], [/omelett?e|khai jiao|khai jeow/i, "omelette"], [/frittata|tortilla (?:de|esp)|(?:spanish|potato|onion|patata) (?:potato )?tortilla|egg bake/i, "frittata"],
  [/scrambl|bhurji|menemen|egg stir/i, "scramble"], [/\bhash\b/i, "hash"],
  [/burger(?! bowl)/i, "burger"], [/pizza(?!iola)/i, "pizza"], [/sandwich|panino|toastie|\bclub\b/i, "sandwich"], [/toast(?!ed)|bruschett|crostin|tartine/i, "toast"],
  [/meatball|polpett|kefte|kofte|kofta/i, "meatballs"], [/skewer|souvlaki|satay|spiedin/i, "skewers"],
  [/(?:pasta|spaghetti|fusilli|penne|maccheroni) (?:cake|frittata|pie|nest)/i, "pasta_cake"],
  [/(?:\b|fish|crab)cakes?\b|(?<!beef |burger )patt(?:y|ies)|fritters?|croquette|r[oö]sti|latke/i, "patties"],
  [/risotto/i, "risotto"], [/noodle(?!.*soup).*curry|curr(?:y|ied) (?:\w+ )?noodle/i, "noodles"], [/curr(?:y|ied) (?:\w+ )?fried rice|fried rice.*curry/i, "rice"], [/curry|masala|korma|\bdal\b/i, "curry"], [/soup|broth|brodo|minestr|chowder|ramen|vellutata|velout|cream of/i, "soup"],
  [/\bstew|chilli con|chili con|tagine|goulash|casserole/i, "stew"], [/fried rice|pilaf|pulao|paella/i, "rice"],
  [/porridge|overnight oats/i, "porridge"], [/pancake|cr[eê]pe/i, "pancakes"], [/lasagn|mac and cheese|pasta (?:bake|al forno)|baked (?:pasta|penne|ziti)/i, "pasta_bake"], [/gratin/i, "gratin"],
  [/quiche|\btart\b|\bpie\b/i, "pie"], [/onigir/i, "rice"],
];
const KIND: Record<string, string> = { filled_pasta: "filled", meat_plate: "plate", fish_plate: "plate", roast: "plate", grill: "plate", tray_bake: "tray", fritters: "patties", tart: "pie", eggs: "fried_egg" };
const PASTA = /pasta|spaghetti|penne|fusilli|rigatoni|linguine|tagliatelle|fettuccine|farfalle|orecchiette|maccheroni|macaroni|paccheri|zitone|cacio e pepe|carbonara|aglio e olio|amatriciana|bucatini|pappardelle|vermicelli|capellini|bavette|trenette|tonnarelli|conchiglie|casarecce|caserecce|trofie|tortiglioni|ditalini|cavatappi|cavatelli|gemelli|strozzapreti|garganelli|lumache/i;
const LONG = /spaghetti|linguine|tagliatelle|fettuccine|bucatini|pappardelle|vermicelli|capellini|angel hair|bavette|trenette|tonnarelli|chitarra/i, SHORT = /penne|fusilli|rigatoni|farfalle|orecchiette|maccheroni|macaroni|paccheri|ziton|conchiglie|small pasta|mezze|casarecce|caserecce|trofie|tortiglioni|sedani|ditalini|cavatappi|cavatelli|gemelli|strozzapreti|garganelli|lumache|pasta (?:shells|bows)/i;
function typeOf(i: PhotoIdea): string {
  const plate = KIND[i.kind ?? ""] === "plate" || i.kind === "salad";
  if (/burger/i.test(i.title) && plate && !/bun|bread|panin|brioche/i.test(i.words)) return i.kind === "salad" ? "salad" : "plate";
  if (/pasta (?:e|and) (?:fagioli|beans|ceci|chickpeas|lenticchie|lentils|patate|potatoes|piselli|peas)\b/i.test(i.title) && i.kind !== "pasta" || i.kind === "soup" && !/salad|sandwich|toast$/i.test(i.title)) return "soup";
  if (/filled pasta/i.test(i.title) || i.kind === "filled_pasta" && !/bak(?:e|ed)|al forno|soup|broth|brodo/i.test(i.title)) return "filled";
  for (const [re, t] of TYPE) if (re.test(i.title)) return t;
  // "Larb gai": the plain English name says what it is.
  if (i.english && !PASTA.test(i.title)) return typeOf({ ...i, title: i.english, english: undefined });
  if (/tortellini|tortelloni|ravioli|cappelletti|agnolotti|mezzelune/i.test(i.title)) return "filled";
  if (/gnocchi/i.test(i.title)) return "gnocchi";
  if (/noodle|udon|soba/i.test(i.title)) return "noodles";
  if (PASTA.test(i.title)) return "pasta";
  // "Pork chops with salad" is a plate of pork, not a salad.
  if (/salad/i.test(i.title) && !(i.kind && i.kind !== "salad" && i.kind !== "bowl" && /\b(?:with|and)\b.*\bsalad\b/i.test(i.title))) return "salad";
  if (/bowl/i.test(i.title)) return "bowl";
  // "Pan-fried potatoes with fried egg", kind "other": still a known kind of plate.
  if ((i.kind ?? "other") === "other") {
    if (/potato|patat/i.test(i.title) && /fried|crispy|skillet|roast|pan/i.test(i.title)) return "hash";
    if (/fried eggs?/i.test(i.title)) return "fried_egg";
  }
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
  pasta_cake: { pasta_cake: 1 }, nachos: { nachos: 1 }, mash_pie: { mash_pie: 1 }, cake: { cake: 1 }, stuffed: { stuffed: 1 }, enchiladas: { enchiladas: 1 }, lettuce_wrap: { lettuce_wrap: 1 }, jacket: { jacket: 1 }, crumble: { crumble: 1 },
};
// Here the base is most of the picture: a dish that names nothing else ("Pasta with butter") can have a plain one.
const BASE_LED = new Set(["pasta", "filled", "gnocchi", "risotto", "omelette", "frittata", "rolled", "pancakes", "porridge", "eggs_sauce"]);
// The base a type of dish always has, so the name can leave it out. Any other base in the name must be in the picture.
const OWN_BASE: Record<string, string[]> = { pasta: ["pasta"], filled: ["filled_pasta", "pasta"], gnocchi: ["gnocchi"], risotto: ["rice"], porridge: ["oats"], noodles: ["noodle", "pasta"], pizza: ["pizza_dough", "bread"], toast: ["bread"], sandwich: ["bread"], burger: ["bread"], pasta_bake: ["pasta"], pie: ["pastry"], wrap: ["flatbread", "bread"], quesadilla: ["flatbread", "bread"], tacos: ["flatbread"], fried_rice: ["rice"] };
const PASTAS = new Set(["pasta", "filled", "gnocchi", "risotto"]);

const ANY = new RegExp(`\\b(?:${[...new Set(Object.values(SAY))].join("|")}|garlic|onion|soy|vinegar|sugar|honey|flour|butter|lemon|lime|mustard|mayo|milk|wine|crumb|parsley|basil|cream|chilli|ginger|sage|herbs?|sauce|peppers?|toast)\\w*`, "g");
const stem = (w: string) => w.replace(/(?:es|s)$/, "");
// Words of a name that say how, not what.
const PLAIN = /^(?:with|nachos?|style|free|range|drop|teriyaki|cacciator[ae]|cutlets?|breaded|mashed|chips|crumbs?|rolls?|sesame|gratin|stew|paste|fresh|frozen|cooked|steam\w*|grilled|roast\w*|baked|fried|crispy|mixed|dried|smoked|spic\w+|sweet|baby|small|large|organic|plain|whole\w*|light|natural|water|grated|sliced|slices|pieces|cubes|strips|fillets?|tails|pack|ready|green|white|black|yellow|brown|golden|italian|tuscan|english|vegetables?|meat|steak|plant|cheese|breakfast|dinner|lunch|salad|bowl|soup|curry|protein|wings|legs|thighs|breasts?)$/;

type Read = { type: string; all: Set<string>; star: string[]; red: boolean; white: boolean; green: boolean; mustRed: boolean; shape: string; bianco: boolean; anyBeef: boolean; odd: number; title: Set<string> };
const FOODS = [...new Set([...Object.keys(SAY), ...Object.values(PHOTO_SEEN).flatMap((p) => p.see)])];
export function read(i: PhotoIdea): Read {
  const title = tidy(i.english ? `${i.title} ; ${i.english}` : i.title), text = `${title} ; ${tidy(i.words)}`;
  const keys = (t: string) => FOODS.filter((f) => !HIDDEN.has(f) && words(f).test(t));
  const clean = (l: string[]) => /minc|kofta|kefte|keema/.test(text) ? l.filter((f) => f !== "beef_steak") : /steak|strips|stew|roast beef/.test(text) ? l.filter((f) => f !== "minced_beef") : l;
  // "Salmon steak", "tuna steak": no beef in it, and not tuna from a tin.
  const notBeef = /\b(?:salmon|tuna|swordfish|cod|pork|ham|turkey|cauliflower|cabbage|celeriac) steaks?\b/.test(text) && !/beef|sirloin|ribeye|fillet steak|manzo/.test(text);
  const freshTuna = words("tuna_steak").test(text) && !/\btin|canned|scatola/.test(text);
  const at = (f: string) => title.search(words(f));
  const real = (l: string[]) => clean(l).filter((f) => !(notBeef && (f === "beef_steak" || f === "minced_beef")) && !(freshTuna && f === "tuna_tin"));
  const star = [...new Set(real(keys(title)).sort((a, b) => at(a) - at(b)).map(fam))];
  const all = new Set(real(keys(text)).map(fam));
  // "Spaghetti-style egg pasta" with eggs among its foods: cooked with egg, not just pasta made with it.
  if (!star.includes("eggs") && /\beggs?\b/i.test(i.title) && /(?:^|;)[^;]*\beggs?\b(?! (?:pasta|noodle|tagliatelle|fettuccine))/i.test(i.words)) { star.push("eggs"); all.add("eggs"); }
  if (all.has("bell_pepper") && !star.includes("bell_pepper") && /(?<!black |cracked |lemon |pink |white |cayenne |salt and |& )\bpepper\b/.test(title)) star.push("bell_pepper");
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
  // A Spanish tortilla is eggs, not a wrap.
  if (type === "omelette" || type === "frittata") { const l = /tortilla/.test(title) && !/piadina|wraps?\b|flatbread|in (?:a )?tortilla/.test(title) ? star.indexOf("flatbread") : -1; if (l >= 0) { star.splice(l, 1); all.delete("flatbread"); } }
  if (type === "meatballs" && [...all].some((f) => PULSE.has(f) || ["aubergine", "mushroom", "greens", "courgette", "crumbled"].includes(f) && star.includes(f)) && ![...all].some((f) => ["mince", "beef_steak", "chicken", "pork_loin", "sausage", "veal", "lamb"].includes(f)) && !/\bwith\b|\bin\b|\band\b/.test(title.split(/(?:meat)?balls?|polpette/)[1] ?? "")) {
    star.splice(0, star.length, ...star.filter((f) => f !== "balls")); all.delete("balls"); // lentil or aubergine balls: no meat in the picture
  } else if (type === "meatballs") { all.add("balls"); star.splice(0, star.length, ...star.filter((f) => !["mince", "beef_steak"].includes(f))); }
  if (all.has("smoked_salmon")) { all.delete("salmon"); if (star.includes("salmon")) star.splice(star.indexOf("salmon"), 1); }
  // The name says no meat ("Chilli con carne")? Then the meat or fish in its foods counts as named.
  if (!star.some((f) => ANIMAL.has(f))) for (const f of all) if (ANIMAL.has(f) && f !== "eggs" && !star.length) star.push(f);
  const names = `${i.title} ; ${i.english ?? ""} ; ${i.words}`;
  // A word of the name that is one of its foods, and that food is none this file knows: never ignored.
  const known = title.replace(ANY, (m) => "#".repeat(m.length)), inFoods = new Set(tidy(i.words).split(";").filter((w) => w.search(ANY) < 0).join(" ").split(/[^a-z]+/).map(stem));
  const odd = [...known.matchAll(/[a-z]{4,}/g)].filter((m) => inFoods.has(stem(m[0])) && !PLAIN.test(m[0])).map((m) => m.index);
  if (title.includes(" plant ")) odd.push(title.indexOf(" plant ")); // "Vegan sausages": nothing here shows them for sure
  // "Beef burger in piadina", or on a plate: the patty is the beef, not a second meat.
  if (type !== "burger" && star.includes("burger")) for (const f of ["beef_steak", "mince"]) if (star.includes(f)) star.splice(star.indexOf(f), 1);
  // Cherry tomatoes can cook down to a sauce or stay whole; passata is always a sauce.
  const whole = /cherry|datterin|ciliegin|pachino|fresh tomato/.test(text) && !/passata|pomodoro|ragu|sugo|arrabbiata|marinara|amatriciana|tomato sauce|chopped tomato/.test(text);
  return { type, odd: odd.length, mustRed: !whole && /tomato|passata|pomodoro|ragu|arrabbiata|amatriciana|sugo|marinara/.test(text), all, star, anyBeef, red: /tomato|passata|pomodoro|ragu|arrabbiata|amatriciana|sugo|marinara/.test(text), white: /cream|panna|mascarpone|ricotta|gorgonzola|philadelphia|stracchino|bechamel|alfredo|cheese sauce/.test(text),
    green: /pesto|spinach|basil|kale|chard|broccoli|\bpeas?\b|courgette/.test(text), bianco: /\bbianco\b|aglio|\bplain\b/.test(title),
    shape: all.has("filled_pasta") ? (/raviol|mezzelune|agnolott/.test(text) ? "ravioli" : /tortell|cappellett/.test(text) ? "tortellini" : "") : LONG.test(title) && SHORT.test(title) ? (SHORT.test(i.words) ? "short" : "long") : LONG.test(title) ? "long" : SHORT.test(title) ? "short" : LONG.test(names) ? "long" : SHORT.test(names) ? "short" : "", title: new Set(title.split(/\W+/).filter((w) => w.length > 3)) };
}

// The colour of the sauce, where the name says it.
const IN_RED = /tomato sauce|in tomato|passata|cacciator|pizzaiola|puttanesca|arrabbiata|livornese|marinara/i, IN_WHITE = /cream|white sauce|alfredo|stroganoff/i;
const MASH = /\bmash(?:ed potato(?:es)?)?\b|pure di patate|colcannon|\bchamp\b/i;
// Short pasta, looked at one by one (28 Dec): twists (fusilli) or tubes (penne, rigatoni). A dish that names its
// shape goes to a photo of that shape first; the others stay possible, as before.
const TWISTS = new Set("need_pasta_short_egg_eggs_pasta need_pasta_short_green_chicken_pasta_pesto need_pasta_short_plain_artichoke_bacon_pasta need_pasta_short_plain_artichoke_eggs_pasta need_pasta_short_plain_artichoke_mince_pasta need_pasta_short_plain_artichoke_pasta_prawns need_pasta_short_plain_bacon_broccoli_pasta need_pasta_short_plain_beef_steak_pasta_tomato need_pasta_short_plain_bell_pepper_pasta need_pasta_short_plain_broccoli_chicken_pasta need_pasta_short_plain_broccoli_pasta need_pasta_short_plain_broccoli_pasta_sausage need_pasta_short_plain_courgette_pasta need_pasta_short_plain_greens_mince_pasta need_pasta_short_plain_leek_pasta need_pasta_short_plain_lentils_pasta need_pasta_short_plain_melted_pasta_tomato need_pasta_short_plain_mushroom_pasta need_pasta_short_plain_pasta need_pasta_short_plain_salad_chicken_leaves_pasta_tomato need_pasta_short_plain_salad_chickpeas_crumbled_leaves_pasta need_pasta_short_plain_salad_leaves_melted_pasta_tomato need_pasta_short_plain_salad_leaves_pasta_tomato_tuna_tin need_pasta_short_plain_salad_leaves_pasta_tuna_tin need_pasta_short_red_chicken_pasta_prawns need_pasta_short_red_lentils_pasta need_pasta_short_red_pasta_tuna_tin need_pasta_short_white_chicken_mushroom_pasta need_pasta_short_plain_pasta_potato_tuna_tin need_pasta_short_red_leaves_mince_pasta need_dish_cold_tuna_pasta_salad need_pasta_short_plain_pasta_tuna_tin_fusilli need_pasta_short_green_pasta_pesto_prawns_trofie need_pasta_short_plain_pasta_prawns_tomato_fusilli need_pasta_short_plain_bacon_pasta_fusilli need_pasta_short_red_mince_pasta_fusilli need_pasta_short_white_chickpeas_greens_pasta need_dish_chickpea_spinach_lemon_pasta need_dish_cabbage_tuna_pasta need_pasta_short_white_gorgonzola_nuts_pasta".split(" "));
const TUBES = new Set("anchovies_pasta_courgette hummus_spinach_pasta pasta_alla_norma pasta_aubergine_lentil_ragu pasta_ceci_rosmarino_spinaci pasta_fredda_green_beans_mozzarella pasta_gorgonzola_walnuts pasta_lentils_tomato pasta_mortadella_pistachio pasta_peppers_tuna_olives pasta_turkey_ragu_carrot pesce_spada_style_tuna_pasta plain_pasta_fish_courgette plain_pasta_pumpkin_turkey radicchio_scamorza_pasta surimi_pasta_courgette_lemon swordfish_aubergine_pasta tofu_tomato_basil_pasta turkey_courgette_pasta_plain need_pasta_short_green_pasta_pesto need_pasta_short_green_pasta_pesto_prawns need_pasta_short_green_salad_leaves_pasta_pesto need_pasta_short_plain_artichoke_pasta need_pasta_short_plain_bacon_eggs_pasta need_pasta_short_plain_bacon_pasta need_pasta_short_plain_cheese_pasta need_pasta_short_plain_chickpeas_pasta need_pasta_short_plain_courgette_pasta_prawns need_pasta_short_plain_mushroom_pasta_sausage need_pasta_short_plain_pasta_peas need_pasta_short_plain_pasta_prawns_tomato need_pasta_short_plain_pasta_pumpkin need_pasta_short_plain_pasta_radicchio need_pasta_short_plain_pasta_salmon need_pasta_short_plain_pasta_tuna_tin need_pasta_short_plain_salad_courgette_leaves_pasta_prawns need_pasta_short_red_beans_pasta need_pasta_short_red_chicken_pasta need_pasta_short_red_pasta_sausage need_pasta_short_white_ham_pasta_peas need_pasta_short_white_mushroom_pasta need_pasta_short_white_pasta_smoked_salmon need_pasta_short_egg_eggs_pasta_penne need_pasta_short_plain_bacon_broccoli_pasta_penne need_pasta_short_plain_salad_leaves_pasta_tuna_tin_penne need_dish_tuna_tomato_spinach_pasta need_dish_courgette_tuna_lemon_pasta need_dish_pepper_bean_tomato_pasta need_dish_pasta_lentil_ragu need_dish_pasta_peas_golden_onion need_dish_prawn_asparagus_pasta need_dish_sausage_fennel_short_pasta need_dish_sausage_radicchio_chestnut_pasta".split(" "));
const shapeOf = (key: string) => TWISTS.has(key) ? "twist" : TUBES.has(key) ? "tube" : "";
const named = (say: string) => /fusilli|casarecc|trofie|gemelli|strozzapreti|cavatappi/i.test(say) ? "twist" : /penne|rigaton|zit[oi]|mezze man|tortiglion|maccheron|macaroni|paccheri|sedani/i.test(say) ? "tube" : "";
const shapeScore = (say: string, key: string) => { const n = named(say), k = shapeOf(key); return !n || !k ? 0 : n === k ? 12 : -12; };
// How well a photo fits an idea. null: it would show something that isn't so.
export function fit(i: PhotoIdea, x: Read, r: PhotoRecipe, p: Seen): number | null {
  if (norm(i.title) === norm(r.title)) return 1000;
  const say = `${i.title} ; ${i.english ?? ""}`;
  const see = [...new Set(p.see.map(fam))].filter((f) => f !== "sauce").map((f) => f === "mince" && x.anyBeef ? "beef_steak" : f);
  const extra = see.filter((f) => !x.all.has(f));
  if (extra.some((f) => ANIMAL.has(f) || BASE.has(f) || PULSE.has(f) || NEVER.has(f)) || extra.includes("yogurt") && p.form === "yogurt") return null;
  // Tomato belongs on a pizza unless it's a white one; melted cheese in a dish with cheese.
  const heavy = extra.filter((f) => !LIGHT.has(f) && !(f === "tomato" && p.form === "pizza" && !x.bianco && !/bianca|white/i.test(say)) && !(f === "melted" && HOT.has(p.form) && (x.all.has("cheese") || x.all.has("grated"))));
  if (p.sauce === "red" && !x.red) return null;
  const shared = norm(r.title).split(/\W+/).filter((w) => w.length > 3 && x.title.has(w)).length;
  const fits = FITS[x.type]?.[p.form];
  // Built on this recipe or carrying its name ("Fusilli cacio e pepe with tuna"), and still that type of dish.
  const name = norm(r.title).split(/[,(]/)[0].trim();
  const carries = name.split(" ").length >= 3 && norm(i.title).includes(name) || /aglio e olio/.test(norm(i.title)) && /aglio.*olio/.test(norm(r.title));
  const own = (r.id === i.base || carries) && !!fits;
  const called = !!p.only && new RegExp(p.only, "i").test(say); // a dish with a look and a name of its own
  if (p.only && !own && !called || !fits) return null;
  // The foods the name promises, without the base, a garnish or a sauce. Ricotta in a creamy pasta is the sauce.
  const inSauce = (f: string) => f === "tomato" && p.sauce === "red" || f === "crumbled" && p.sauce === "white";
  const top = x.star.filter((f) => !LIGHT.has(f) && f !== "sauce" && f !== "stock" && !inSauce(f) && !(OWN_BASE[x.type] ?? []).includes(f));
  const shown = top.filter((f) => see.includes(f)), missing = top.filter((f) => !see.includes(f));
  // Rule 1: every food in the name is in the picture (Martin, 27 Dec: "we absolutely need to get this right").
  // Only in a name with four foods or more may one be missing: never the first, never a meat, fish, egg or base.
  if (missing.some((f) => ANIMAL.has(f) || MAIN.has(f) || BASE.has(f) || f === top[0]) || missing.length + x.odd > (top.length >= 4 ? 1 : 0)) return null;
  // Rule 2: and nothing else is, except a few leaves or some grated cheese.
  if (heavy.length || extra.length > 2) return null;
  // "Beef and vegetable soup" with only beef in it, "chicken with salad" without a leaf, falafel as loose chickpeas.
  if (VEG.test(say) && !see.some((f) => !ANIMAL.has(f) && !BASE.has(f) && !PULSE.has(f) && !NEVER.has(f) && !LIGHT.has(f) && !["melted", "crumbled", "yogurt", "pesto"].includes(f))) return null;
  if (SIDE_SALAD.test(say) && x.type !== "salad" && !see.some((f) => ["leaves", "greens", "cucumber", "tomato"].includes(f))) return null;
  if (/falafel/i.test(say) && see.includes("chickpeas") && !["patties", "meatballs"].includes(p.form) && !/falafel/i.test(`${r.title} ${r.photo_key}`)) return null;
  // Lettuce or rocket in the name shows too ("Chicken and lettuce sandwich"), unless it is in a pesto.
  if (LEAF.test(say) && !/pesto/i.test(say) && x.type !== "salad" && !see.some((f) => f === "leaves" || f === "greens")) return null;
  // Eggs: a boiled, poached or baked one isn't a fried one, and "fried egg" isn't a boiled one.
  if (p.form === "fried_egg" && /boil|poach|bak(?:ed|ing)|shakshuka|purgator/i.test(say)) return null;
  if (r.photo_key === "need_plate_burger_eggs_leaves" && /fried egg/i.test(say)) return null;
  if (/fish ?(?:finger|stick)/i.test(say) && !["cutlet", "breaded"].includes(p.form)) return null;
  // Lasagne is made of sheets: another pasta bake doesn't look like it.
  if (/lasagn/i.test(say) && p.form === "pasta_bake" && !/lasagn/i.test(`${r.title} ${r.photo_key}`)) return null;
  // "Chicken and pepper stir-fry" is the vegetable, "eggs with pepper" the spice.
  if (["stir_fry", "curry", "skewers", "tray"].includes(x.type) && /(?<!black |salt )\b(?:and|with) peppers?\b/i.test(say) && !see.includes("bell_pepper")) return null;
  // Mash looks nothing like potatoes in pieces, nor the other way round.
  if (p.see.includes("mashed_potato") && x.star.includes("potato") && !MASH.test(say)) return null;
  if (see.includes("potato") && !p.see.includes("mashed_potato") && MASH.test(say)) return null;
  if (x.shape && p.shape && x.shape !== p.shape) return null;
  // Pasta: the shape and the colour of the sauce are what the eye sees first, so they hold for every photo.
  if (x.type === "pasta" || x.type === "gnocchi" || x.type === "filled") {
    if (x.mustRed && p.sauce !== "red" && (!see.includes("tomato") || /passata|tomato sauce|pomodoro|sugo|ragu/i.test(say) && !/cherry|datterin|ciliegin/i.test(say))) return null;
    if (p.sauce === "white" && !x.white || p.sauce === "green" && !x.green || p.sauce === "egg" && !x.all.has("eggs")) return null;
    if (/pesto/i.test(say) !== see.includes("pesto") && (p.sauce === "red" || see.includes("pesto"))) return null;
    if (/pesto/i.test(say) && p.sauce !== "green") return null;
    if (x.bianco && (p.sauce !== "plain" || see.includes("tomato"))) return null;
    if (/salad|insalata|\bcold\b/i.test(say) !== !!p.cold) return null;
  }
  if (/carbonara/i.test(say) && p.sauce !== "egg") return null;
  if (own) return 300 + shown.length * 10 - missing.length * 5;
  const common = [...see.filter((f) => x.all.has(f)), ...(p.sauce === "red" && x.red ? ["sauce"] : [])];
  if (!common.length) return null;
  // Rule 3: a name that promises nothing ("Fattoush", "Quiche lorraine") needs most of its foods in the picture.
  if (!top.length && !called) {
    const own = [...x.all].filter((f) => !LIGHT.has(f) && !BASE.has(f) && !["sauce", "stock", "noodle"].includes(f) && !(f === "tomato" && p.sauce === "red"));
    const there = own.filter((f) => see.includes(f)).length;
    if (BASE_LED.has(x.type) ? there < see.filter((f) => !LIGHT.has(f) && !BASE.has(f)).length : there * 2 < own.length || own.length && common.length < 2 && !common.includes("sauce")) return null;
  }
  if (x.type === "meatballs" && x.mustRed && p.sauce !== "red" && (!see.includes("tomato") || IN_RED.test(say))) return null;
  // The colour of the sauce, where the name says it.
  if (["stew", "plate", "curry", "legumes", "soup"].includes(p.form)) {
    if (p.sauce === "white" && !x.white) return null;
    if (IN_WHITE.test(say) && p.sauce !== "white" && p.form !== "curry" && p.form !== "soup") return null;
    if (IN_RED.test(say) && p.sauce !== "red" && !(p.form === "stew" && see.includes("tomato"))) return null;
  }
  if (x.type === "soup" && p.smooth !== undefined && !(top.length === 1 && /(?:^|; )(?:tomato|pumpkin|carrot|pea|leek|broccoli) soup/i.test(say)) && !/cream|vellut|velout|smooth|blend|puree/i.test(say)) return null;
  if (x.type === "soup" && /cream|vellut|velout|smooth|blend|puree/i.test(say) && !p.smooth) return null;
  return shapeScore(say, r.photo_key) + Math.round(100 * fits) + shown.length * 14 + common.length * 4 - missing.length * 9 - x.odd * 5 - extra.length * 3 + shared * 3 - (PASTAS.has(x.type) && IN_WHITE.test(say) && p.sauce !== "white" ? 12 : 0);
}

const MAIN = new Set(["tofu", "seitan", "tempeh", "halloumi", "paneer"]); // the meat of a meatless dish
// Is everything the name promises really in the picture? If not, the photo is honest but a better one is wanted.
export function exact(i: PhotoIdea, key: string): boolean {
  const x = read(i), p = PHOTO_SEEN[key];
  if (!p || x.odd || p.see.map(fam).some((f) => !x.all.has(f) && !LIGHT.has(f) && f !== "sauce" && f !== "melted")) return false;
  const see = new Set(p.see.map(fam));
  return x.star.every((f) => see.has(f) || LIGHT.has(f) || (OWN_BASE[x.type] ?? []).includes(f) || f === "sauce" || f === "stock" || f === "tomato" && p.sauce === "red" || f === "crumbled" && p.sauce === "white");
}

// ---- The closest honest dish (Martin, 28 Dec: raw peppers and courgettes as dish photos "look really crap") ----
// When no photo passes every rule above, a cooked dish that is the same idea, with the same main food, is shown
// instead of a raw ingredient. It may leave out a side or a vegetable, and as a last step show one ordinary vegetable more; it may never show a meat, fish, egg, pulse,
// base or nut that isn't in the dish, a sauce of another colour, or another shape of pasta.
// Always ranked below an exact photo, and the exact one is still asked for (photo-gaps.ts).
const NEAR: Record<string, Record<string, number>> = {
  plate: { plate: 1, tray: 0.9, stir_fry: 0.85 }, tray: { tray: 1, plate: 0.85, stir_fry: 0.7 }, stir_fry: { stir_fry: 1, plate: 0.75, tray: 0.7 }, skewers: { skewers: 1, plate: 0.6, tray: 0.55 }, cutlet: { cutlet: 1, plate: 0.6 },
  bowl: { bowl: 1, salad: 0.85, plate: 0.8, rice: 0.7, stir_fry: 0.7 }, salad: { salad: 1, bowl: 0.75, plate: 0.5 }, rice: { rice: 1, bowl: 0.6, stir_fry: 0.6 }, hash: { hash: 1, tray: 0.7, plate: 0.6, fried_egg: 0.5 },
  curry: { curry: 1, legumes: 0.7 }, stew: { stew: 1, legumes: 0.9, eggs_sauce: 0.7 }, legumes: { legumes: 1, stew: 0.9 }, soup: { soup: 1, stew: 0.5 },
  omelette: { omelette: 1, frittata: 0.9 }, frittata: { frittata: 1, omelette: 0.9 }, rolled: { omelette: 1 }, scramble: { scramble: 1, omelette: 0.5 }, fried_egg: { fried_egg: 1 }, eggs_sauce: { eggs_sauce: 1 },
  pasta: { pasta: 1 }, filled: { filled: 1 }, gnocchi: { gnocchi: 1 }, noodles: { noodles: 1 }, pasta_bake: { pasta_bake: 1 }, risotto: { risotto: 1 }, pasta_cake: { pasta_cake: 1 },
  patties: { patties: 1 }, meatballs: { meatballs: 1, patties: 0.5 }, burger: { burger: 1 }, pizza: { pizza: 1 }, flatbread: { flatbread: 1, wrap: 0.8 }, wrap: { wrap: 1, flatbread: 0.8, tacos: 0.7 }, tacos: { tacos: 1, wrap: 0.7 }, quesadilla: { quesadilla: 1 },
  sandwich: { sandwich: 1, toast: 0.5 }, toast: { toast: 1, sandwich: 0.4 }, pancakes: { pancakes: 1 }, porridge: { porridge: 1 }, gratin: { gratin: 1, tray: 0.6 }, pie: { pie: 1 }, stuffed: { stuffed: 1 }, enchiladas: { enchiladas: 1 }, lettuce_wrap: { lettuce_wrap: 1, salad: 0.5 },
};
const SHOWS = new Set(["pasta", "filled_pasta", "gnocchi", "noodle", "pizza_dough", "flatbread", "couscous"]);
const COMMON_VEG = new Set(["bell_pepper", "courgette", "tomato", "carrot", "peas", "broccoli", "greens", "mushroom", "green_beans", "celery", "cucumber"]);
export function near(i: PhotoIdea, x: Read, p: Seen): number | null {
  const say = `${i.title} ; ${i.english ?? ""}`;
  // "Chicken and cherry tomato skillet" is no type of its own: food from a pan, on a plate.
  const fits = NEAR[["none", "other"].includes(x.type) && !/crumble|\bmix\b|\bbites?\b/i.test(say) ? "plate" : x.type]?.[p.form];
  if (!fits || p.only && !new RegExp(p.only, "i").test(say)) return null;
  const see = [...new Set(p.see.map(fam))].filter((f) => f !== "sauce").map((f) => f === "mince" && x.anyBeef ? "beef_steak" : f);
  const extra = see.filter((f) => !x.all.has(f));
  if (extra.some((f) => ANIMAL.has(f) || MAIN.has(f) || BASE.has(f) || PULSE.has(f) || NEVER.has(f) || f === "pesto")) return null;
  const heavy = extra.filter((f) => !LIGHT.has(f) && !(f === "melted" && HOT.has(p.form) && (x.all.has("cheese") || x.all.has("grated"))));
  // One ordinary vegetable too many ("fried rice with eggs" with some peas in it): only when nothing cleaner exists.
  if (heavy.length > 1 || heavy.length && !COMMON_VEG.has(heavy[0]) || extra.length > 2) return null;
  // What the eye sees first: the colour of the sauce, the shape of the pasta, mash or pieces, hot or cold.
  if (p.sauce === "red" && !x.red || p.sauce === "white" && !x.white || p.sauce === "green" && !x.green || p.sauce === "egg" && !x.all.has("eggs")) return null;
  if (IN_RED.test(say) && p.sauce !== "red" && !p.see.some((f) => fam(f) === "sauce") && !(["stew", "stir_fry"].includes(p.form) && see.includes("tomato")) || /carbonara/i.test(say) && p.sauce !== "egg" || /pesto/i.test(say) !== see.includes("pesto")) return null;
  if (x.shape && p.shape && x.shape !== p.shape) return null;
  if (x.type === "pasta" && /salad|insalata|\bcold\b/i.test(say) !== !!p.cold) return null;
  if (p.see.includes("mashed_potato") !== (MASH.test(say) && see.includes("potato"))) return null;
  if (p.form === "fried_egg" && /boil|poach|bak(?:ed|ing)/i.test(say) || /lasagn/i.test(say) || /fish ?(?:finger|stick)/i.test(say)) return null;
  if (x.type === "soup" && !!p.smooth !== /cream|vellut|velout|smooth|blend|puree/i.test(say)) return null;
  // The base in the name is most of the picture: no pasta dish without pasta, no salmon parcels as plain broccoli.
  if ([...x.star].some((f) => SHOWS.has(f) && !see.includes(f)) && !(OWN_BASE[x.type] ?? []).some((f) => see.includes(f))) return null;
  // The main food is always there: the meat, fish, egg or tofu of the name; without one, at least half the foods it names.
  const top = x.star.filter((f) => !LIGHT.has(f) && f !== "sauce" && f !== "stock" && !(f === "tomato" && p.sauce === "red") && !(OWN_BASE[x.type] ?? []).includes(f));
  const strong = top.filter((f) => ANIMAL.has(f) || MAIN.has(f)), missing = top.filter((f) => !see.includes(f));
  if (x.odd || (strong.length ? !see.includes(strong[0]) : top.length ? missing.length * 2 > top.length : !see.some((f) => x.all.has(f) && !LIGHT.has(f)))) return null;
  const score = 50 * fits + 10 * (top.length - missing.length) + 2 * see.filter((f) => x.all.has(f)).length - 6 * missing.length - 12 * missing.filter((f) => ANIMAL.has(f) || PULSE.has(f) || BASE.has(f) || f === top[0]).length - 3 * extra.length;
  return heavy.length ? Math.max(0.1, Math.min(1, score / 100)) : Math.max(2, Math.min(60, score / 2));
}

// A photo for each idea shown together, no photo twice, the best total of the set.
// Photos without a recipe (seen-notes.txt) count too, when they show nothing that isn't in the dish.
const EXTRA: PhotoRecipe[] = Object.entries(PHOTO_SEEN).filter(([, p]) => p.extra).map(([k, p]) => ({ id: `photo:${k}`, title: "", kind: p.form, foods: p.see, photo_key: k }));
// avoid: does this person avoid that food? Then a photo showing it is out, even as a sprinkle on top
// (parmesan on a dish made without it). A food that is itself in the dish was already checked by the meal rules.
// strict: only photos that show everything the name promises (used to choose dishes and to note missing photos).
export function dishPhotos(ideas: PhotoIdea[], book: PhotoRecipe[], avoid?: (food: string) => boolean, strict = false): (string | null)[] {
  const all = [...book, ...EXTRA], no = new Set(avoid ? [...new Set(all.flatMap((r) => PHOTO_SEEN[r.photo_key]?.see ?? []))].filter((f) => avoid(f.replace(/_/g, " "))) : []);
  const best = ideas.map((i) => {
    const x = read(i), seen = new Map<string, number>(), close = new Map<string, number>();
    for (const r of all) {
      const p = PHOTO_SEEN[r.photo_key];
      if (p?.see.some((f) => no.has(f) && (ANIMAL.has(fam(f)) || !x.all.has(fam(f))))) continue;
      const s = p ? fit(i, x, r, p) : null;
      if (s !== null && s > (seen.get(r.photo_key) ?? 0)) seen.set(r.photo_key, s);
      const n = p && s === null && !strict ? near(i, x, p) : null;
      if (n !== null) close.set(r.photo_key, n);
    }
    const first = [...seen].sort((a, b) => b[1] - a[1]).slice(0, 5);
    return [...first, ...[...close].filter(([k]) => !seen.has(k)).sort((a, b) => b[1] - a[1]).slice(0, 6 - first.length)];
  });
  let top = -1, pick: (string | null)[] = ideas.map(() => null);
  const go = (n: number, used: string[], sum: number, now: (string | null)[]) => {
    if (n === best.length) { if (sum > top) { top = sum; pick = now; } return; }
    for (const [k, s] of best[n]) if (!used.includes(k)) go(n + 1, [...used, k], sum + s, [...now, k]);
    go(n + 1, used, sum, [...now, null]);
  };
  if (ideas.length <= 6) go(0, [], 0, []);
  else best.forEach((b, i) => pick[i] = b.find(([k]) => !pick.includes(k))?.[0] ?? null); // a long list: one after the other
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
  const say = norm(`${i.title} ; ${i.english ?? ""}`), names = `${say} ; ${norm(i.words)}`, cherry = /cherry|datterin|ciliegin|pachino|fresh tomato/.test(names);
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
  // Grated cheese hardly shows: the same photo serves the dish with and without it.
  if (see.some((f) => !BASE.has(f) && !LIGHT.has(f) && f !== "eggs")) see = see.filter((f) => f !== "cheese" && f !== "grated");
  see = see.slice(0, 4);
  if (form === "pasta" || form === "pasta_cake" && !see.includes("pasta")) see.unshift("pasta");
  if (["omelette", "frittata", "scramble", "fried_egg", "eggs_sauce"].includes(form) && !see.includes("eggs")) see.unshift("eggs");
  if (!see.length) return null;
  const look = [...see].sort();
  // The food itself ("ricotta") rather than its family's stand-in, when the dish names it.
  see = see.map((f) => FOODS.find((k) => fam(k) === f && words(k).test(say)) ?? FOODS.find((k) => fam(k) === f && words(k).test(names)) ?? SHOW_AS[f] ?? f);
  const pasta = form === "pasta" || form === "pasta_cake";
  const sauce = !SAUCED.has(form) ? ["stew", "plate"].includes(form) && IN_RED.test(say) ? "red" : ["stew", "plate"].includes(form) && IN_WHITE.test(say) ? "white" : null : /pesto/.test(names) ? "green" : red ? "red" : x.bianco ? "plain" : x.white ? "white" : x.all.has("eggs") && /carbonara/.test(say) ? "egg" : "plain";
  const smooth = form === "soup" ? (/cream|vellut|velout|smooth|blend|puree/i.test(say) ? "smooth" : null) : null;
  const cold = (form === "pasta" || form === "filled") && /salad|insalata|\bcold\b/i.test(say) ? "salad" : null;
  const shape = pasta ? (x.shape || "short") : see.includes("filled_pasta") ? (x.shape || "tortellini") : null;
  const key = ["need", form, shape, sauce, smooth, cold, see.includes("mashed_potato") && "mashed", ...look].filter(Boolean).join("_").slice(0, 120);
  const need: PhotoNeed = { key, form, shape: cold ? `${shape ?? ""} salad`.trim() : shape, sauce: sauce ?? smooth ?? null, see };
  // A photo like this must really be one the dish would get; if not, don't ask for it.
  return fit(i, x, { id: "need", title: "", kind: form, foods: see, photo_key: key }, needSeen(need)) === null ? null : need;
}
// The description the finished photo will have (a line in tools/photos/seen-notes.txt).
export function needSeen(n: PhotoNeed): Seen {
  return {
    form: n.form, see: n.see, extra: true, ...(n.shape && n.shape !== "salad" ? { shape: n.shape.split(" ")[0] } : {}), ...(n.shape?.endsWith("salad") ? { cold: true } : {}),
    ...(n.sauce === "smooth" ? { smooth: true } : n.sauce ? { sauce: n.sauce } : {}),
  };
}
// A photo that is right except for the pasta: penne where the name says fusilli. Used to list what is still worth making.
export const otherShape = (i: PhotoIdea, key: string): boolean => shapeScore(`${i.title} ; ${i.english ?? ""}`, key) < 0;
