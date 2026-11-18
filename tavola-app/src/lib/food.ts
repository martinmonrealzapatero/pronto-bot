// How a food looks in the Fridge screen: an emoji, and where it sits.
// Worked out on the phone from the name and food group Pronto already sends;
// nothing new is stored. Names are often Italian (Esselunga receipts), so
// both languages are matched.
import type { Item } from "./api";

// Most specific first. A fruit yogurt is a yogurt (the fruit is its flavour,
// shown by flavour() below); a vegetable soup is a soup.
const BY_NAME: [RegExp, string][] = [
  [/yogurt|yoghurt|skyr|kefir/i, "🥣"],
  [/succo|juice|spremut|smoothie/i, "🧃"],
  [/marmellat|confettur|\bjam\b/i, "🍯"],
  [/zupp|minestr|vellutat|\bsoup|broth|brodo/i, "🍲"],
  [/pizza/i, "🍕"],
  [/hummus/i, "🥙"],
  [/piadin|tortilla|\bwraps?\b|flatbread|pita/i, "🫓"],
  [/croissant|cornett|brioche/i, "🥐"],
  [/biscott|cookie|biscuit|frollin/i, "🍪"],
  [/cioccolat|chocolate|nutella/i, "🍫"],
  [/gelato|ice ?cream/i, "🍨"],
  [/\btorta\b|\bcake\b|crostat/i, "🍰"],
  [/pesto|basilic|\bbasil\b|prezzemol|parsley|rosmarin|rosemary|salvia|\bsage\b|\bmint|menta|herbs?\b|erbe/i, "🌿"],
  [/sugo|passata|salsa|sauce|ragù|ragu|pelati|polpa/i, "🥫"],
  [/veggie|vegan|vegetarian|tofu|tempeh|seitan/i, "🌱"],
  [/latte|milk/i, "🥛"],
  [/uov|\beggs?\b/i, "🥚"],
  [/burro|butter/i, "🧈"],
  [/mozzarell|burrata|stracciatella|ricotta|parmigian|\bgrana\b|pecorino|formagg|cheese|gorgonzola|stracchino|feta|brie|scamorz|provola|asiago|fontina|taleggio|emmental|cheddar|philadelphia/i, "🧀"],
  [/fungh|mushroom|champignon|porcin/i, "🍄"],
  [/prosciutto|\bham\b|speck|salame|salami|mortadella|bresaola|coppa|pancetta|bacon|wurstel|würstel|hot ?dog/i, "🥓"],
  [/pollo|chicken|tacchino|turkey/i, "🍗"],
  [/macinat|mince|manzo|beef|vitell|veal|maiale|pork|bistecc|steak|salsicc|sausage|hamburger|burger|agnello|lamb|tartare/i, "🥩"],
  [/gamber|prawn|shrimp|scamp/i, "🦐"],
  [/cozz|mussel|vongol|clam/i, "🦪"],
  [/calamar|squid|polpo|octopus|seppi/i, "🦑"],
  [/salmon|tonno|tuna|merluzz|\bcod\b|pesce|fish|orata|branzino|sgombr|mackerel|alici|acciugh|anchov|sardin|spigola/i, "🐟"],
  [/pasta|tortellin|ravioli|gnocchi|lasagn|tagliatell|spaghett|penne|fusilli|trofie|rigaton|farfalle|orecchiett|linguin|paccheri|noodle/i, "🍝"],
  [/\briso\b|\brice\b|risott|basmati|arborio|carnaroli/i, "🍚"],
  [/\bpane\b|bread|focaccia|baguette|panin|pancarr|toast|crackers?|grissin|fette biscottate/i, "🍞"],
  [/lenticch|lentil|ceci|chickpea|fagiol(?!in)|\bbeans?\b|borlott|cannellin|edamame|legum/i, "🫘"],
  [/quinoa|farro|orzo|couscous|bulgur|avena|\boats?\b|cereal|muesli|granola/i, "🌾"],
  [/pisell|\bpeas?\b|fagiolin|green bean/i, "🫛"],
  [/zucca|pumpkin|squash|butternut/i, "🎃"],
  [/insalat|lettuce|salad|rucola|rocket|spinac|spinach|lattug|valerian|songino|radicchi|iceberg|kale/i, "🥬"],
  [/pomodor|tomato/i, "🍅"],
  [/carot|carrot/i, "🥕"],
  [/zucchin|courgette|cetriol|cucumber/i, "🥒"],
  [/peperoncin|chil+i/i, "🌶️"],
  [/peperon|bell pepper|\bpeppers?\b/i, "🫑"],
  [/broccol|cavol|cabbage|cauliflower|verza/i, "🥦"],
  [/patat|potato/i, "🥔"],
  [/cipoll|onion|scalogn|shallot|porr|leek/i, "🧅"],
  [/aglio|garlic/i, "🧄"],
  [/melanzan|aubergine|eggplant/i, "🍆"],
  [/mais|\bcorn\b|sweetcorn/i, "🌽"],
  [/carciof|artichoke|asparag|sedano|celery|finocch|fennel|bietol|chard|cime di rapa/i, "🥬"],
  [/olive/i, "🫒"],
  [/avocado/i, "🥑"],
  [/mango/i, "🥭"],
  [/kiwi/i, "🥝"],
  [/\bananas|pineapple/i, "🍍"],
  [/cocco|coconut/i, "🥥"],
  [/anguri|watermelon/i, "🍉"],
  [/melone|\bmelon/i, "🍈"],
  [/cilieg|cherr(y|ies)(?! tomato)/i, "🍒"],
  [/pesc[ah]e?\b|peach|nettarin|nectarine|albicocc|apricot|susin|prugn|plum/i, "🍑"],
  [/\bmel[ae]\b|apples?\b|red delicious|golden delicious|granny smith|fuji|gala|pink lady/i, "🍎"],
  [/banan/i, "🍌"],
  [/aranc|orange|mandarin|clementin|tangerin|pompelm|grapefruit/i, "🍊"],
  [/limon|lemon|lime\b/i, "🍋"],
  [/mirtill|blueberr/i, "🫐"],
  [/fragol|strawberr|frutti di bosco|forest fruit|berr|lampon|raspberr|more\b/i, "🍓"],
  [/\buva\b|grape/i, "🍇"],
  [/\bper[ae]\b|\bpears?\b/i, "🍐"],
  [/vino|wine|prosecco/i, "🍷"],
  [/birra|beer/i, "🍺"],
  [/acqua|water/i, "💧"],
  [/caff|coffee|espresso/i, "☕"],
  [/\btè\b|\btea\b|tisana/i, "🍵"],
  [/miele|honey/i, "🍯"],
  [/\bolio\b|\boil\b/i, "🫒"],
  [/\bsale\b|\bsalt\b/i, "🧂"],
  [/frutta secca|noci|\bnuts?\b|mandorl|almond|nocciol|hazelnut|arachid|peanut|pistacch|anacard|cashew/i, "🥜"],
  // Snacks each get their own picture (Martin, 17 November).
  [/taralli|tarallin|cracker|grissin|breadstick|pretzel|salatin|friselle/i, "🥨"],
  [/patatin|chips|crisps|\bsnacks?\b|popcorn|pop corn|nachos|tortilla chips|fonzies|pringles/i, "🍿"],
  [/gallett|rice cake|corn cake/i, "🍘"],
];

// Words that mean a fruit, for the fallback below: an unknown fruit must
// never show a vegetable.
const FRUIT = /frutt|fruit|bacche|berr|papaya|passion|maracuj|lychee|litchi|fichi|\bfigs?\b|cachi|kaki|persimmon|melagran|pomegranate|datter|\bdates?\b|guava|uvetta|raisin/i;

// The flavour of a fruit yogurt, shown as a small badge on its picture.
export function flavour(i: Item): string | null {
  if (!/yogurt|yoghurt|skyr|kefir/i.test(i.name)) return null;
  const rest = i.name.replace(/yogurt|yoghurt|skyr|kefir/ig, " ");
  for (const [re, e] of BY_NAME) if (re.test(rest) && "🥭🥝🍍🥥🍒🍑🍎🍌🍊🍋🫐🍓🍇🍐🍫🍯🌾🥜".includes(e)) return e;
  return null;
}

const BY_GROUP: Record<string, string> = {
  raw_meat: "🥩", cured_meat: "🥓", fresh_pasta: "🍝", chilled_ready: "🍽️", steam_veg: "🥦", leafy: "🥬",
  fruit_veg_hardy: "🧺", dairy: "🧀", eggs: "🥚", bread: "🍞", pantry: "🥫", drink: "🧃",
};

// The picture chosen while reading the receipt comes first; then the name;
// when nothing fits, a neutral shopping bag, never a specific wrong picture
// (Martin, 17 November: taralli showed a tomato tin).
export function emoji(i: Item): string {
  if (i.icon) return i.icon;
  for (const [re, e] of BY_NAME) if (re.test(i.name)) return e;
  if (FRUIT.test(i.name)) return "🧺";
  if (i.group === "pantry") return "🛍️";
  return BY_GROUP[i.group] ?? "🛍️";
}

// Where a food sits, like in a real kitchen: the freezer on top, fridge
// shelves, the drawer for fruit and vegetables, the door for drinks, then the
// counter and the cupboard.
export type Spot = "freezer" | "top" | "middle" | "bottom" | "drawer" | "door" | "counter" | "pantry";

export function spot(i: Item): Spot {
  if (i.storage === "freezer") return "freezer";
  if (i.storage === "counter") return "counter";
  if (i.storage === "pantry") return "pantry";
  if (i.group === "drink") return "door";
  if (["leafy", "fruit_veg_hardy", "steam_veg"].includes(i.group)) return "drawer";
  if (i.group === "raw_meat") return "bottom"; // raw meat lowest, so nothing drips onto ready food
  if (["dairy", "eggs"].includes(i.group)) return "top";
  return "middle";
}

// Signposts: each section says what's in it first, where it is second, so
// people know where to look (Martin, 17 November: a design ideal for the app).
export const SPOTS: { key: Spot; label: string; where: string }[] = [
  { key: "top", label: "Dairy and eggs", where: "top shelf" },
  { key: "middle", label: "Ready food, cheese, ham and sauces", where: "middle shelf" },
  { key: "bottom", label: "Meat and fish", where: "bottom shelf" },
  { key: "drawer", label: "Fruit and veg", where: "drawer" },
  { key: "door", label: "Drinks", where: "door" },
];

// How much is left, in plain words.
export function amount(i: Item): string {
  const word = i.group === "eggs" ? (i.units === 1 ? "egg" : "eggs") : (i.units === 1 ? "piece" : "pieces");
  const packs = i.units != null ? `${i.units} ${word}` : i.packs > 1 ? `${i.packs} packs` : "1 pack";
  const state: Record<string, string> = { full: "unopened", partly: "opened", low: "running low", may_have: "you may have some" };
  return state[i.status] ? `${packs}, ${state[i.status]}` : packs;
}
