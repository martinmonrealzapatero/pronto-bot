// How a food looks in the Fridge screen: an emoji, and where it sits.
// Worked out on the phone from the name and food group Pronto already sends;
// nothing new is stored. Names are often Italian (Esselunga receipts), so
// both languages are matched.
import { Item } from "./api";

const BY_NAME: [RegExp, string][] = [
  [/veggie|vegan|vegetarian|vegetal|tofu|tempeh|seitan|soia|soy/i, "🌱"],
  [/latte|milk/i, "🥛"],
  [/uov|\begg/i, "🥚"],
  [/yogurt|yoghurt|skyr|kefir/i, "🥣"],
  [/burro|butter/i, "🧈"],
  [/mozzarell|burrata|stracciatella|ricotta|parmigian|grana|pecorino|formagg|cheese|gorgonzola|stracchino|feta|brie/i, "🧀"],
  [/fungh|mushroom|champignon/i, "🍄"],
  [/prosciutto|\bham\b|speck|salame|salami|mortadella|bresaola|coppa|pancetta|bacon/i, "🥓"],
  [/pollo|chicken|tacchino|turkey/i, "🍗"],
  [/macinat|mince|manzo|beef|vitell|veal|maiale|pork|bistecc|steak|salsicc|sausage|hamburger|burger/i, "🥩"],
  [/salmon|tonno|tuna|merluzz|\bcod\b|pesce|fish|gamber|prawn|shrimp|orata|branzino/i, "🐟"],
  [/pasta|tortellin|ravioli|gnocchi|lasagn|tagliatell|spaghett|penne|fusilli/i, "🍝"],
  [/\briso\b|\brice\b/i, "🍚"],
  [/\bpane\b|bread|piadin|focaccia|wrap|baguette|panin/i, "🍞"],
  [/insalat|lettuce|salad|rucola|rocket|spinac|spinach|lattug/i, "🥬"],
  [/pomodor|tomato/i, "🍅"],
  [/pisell|\bpeas?\b|fagiolin|green bean/i, "🫛"],
  [/zucca|pumpkin|squash|butternut/i, "🎃"],
  [/hummus/i, "🥙"],
  [/lenticch|lentil|ceci|chickpea|fagiol|\bbeans?\b|borlott|cannellin/i, "🫘"],
  [/quinoa|farro|orzo|couscous|bulgur|avena|\boats?\b|cereal/i, "🌾"],
  [/carot|carrot/i, "🥕"],
  [/zucchin|courgette|cetriol|cucumber/i, "🥒"],
  [/peperon|pepper/i, "🫑"],
  [/broccol|cavol|cabbage|cauliflower/i, "🥦"],
  [/patat|potato/i, "🥔"],
  [/cipoll|onion/i, "🧅"],
  [/aglio|garlic/i, "🧄"],
  [/melanzan|aubergine|eggplant/i, "🍆"],
  [/\bmel[ae]\b|apple/i, "🍎"],
  [/banan/i, "🍌"],
  [/aranc|orange|mandarin|clementin/i, "🍊"],
  [/limon|lemon/i, "🍋"],
  [/fragol|strawberr|frutti di bosco|berr|mirtill|lampon/i, "🍓"],
  [/\buva\b|grape/i, "🍇"],
  [/\bper[ae]\b|\bpears?\b/i, "🍐"],
  [/avocado/i, "🥑"],
  [/vino|wine/i, "🍷"],
  [/birra|beer/i, "🍺"],
  [/succo|juice/i, "🧃"],
  [/acqua|water/i, "💧"],
  [/caff|coffee/i, "☕"],
  [/biscott|cookie|biscuit/i, "🍪"],
  [/cioccolat|chocolate/i, "🍫"],
  [/pizza/i, "🍕"],
  [/\bolio\b|\boil\b/i, "🫒"],
  [/sugo|passata|salsa|sauce|pesto/i, "🥫"],
];

const BY_GROUP: Record<string, string> = {
  raw_meat: "🥩", cured_meat: "🥓", fresh_pasta: "🍝", chilled_ready: "🍱", steam_veg: "🥦", leafy: "🥬",
  fruit_veg_hardy: "🥕", dairy: "🧀", eggs: "🥚", bread: "🍞", pantry: "🥫", drink: "🧃",
};

export function emoji(i: Item): string {
  for (const [re, e] of BY_NAME) if (re.test(i.name)) return e;
  return BY_GROUP[i.group] ?? "🍽️";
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

export const SPOTS: { key: Spot; label: string }[] = [
  { key: "top", label: "Top shelf" },
  { key: "middle", label: "Middle shelf" },
  { key: "bottom", label: "Bottom shelf" },
  { key: "drawer", label: "Fruit and veg drawer" },
  { key: "door", label: "Door" },
];

// How much is left, in plain words.
export function amount(i: Item): string {
  const packs = i.packs > 1 ? `${i.packs} packs` : "1 pack";
  const state: Record<string, string> = { full: "unopened", partly: "opened", low: "running low", may_have: "you may have some" };
  return state[i.status] ? `${packs}, ${state[i.status]}` : packs;
}
