// Kitchen section photos (Martin, 26 Dec): each section shows a food the person really has in it,
// a different one each day, so the screen isn't the same four pictures forever. Precision first:
//  - only photos checked by eye at this wide shape are in the list below;
//  - food expiring today or tomorrow comes first, so the photo matches "Next expiry" under it;
//  - it stays the same all day, and a finished food's photo goes with it;
//  - no fitting photo: the section keeps its general picture.
import type { Item } from "./api";
import { preciseFor } from "./kitchen";

// Folder in the public "photos" bucket, then the photo. "*" marks a white background: it gets the
// section's soft colour behind it, so the picture doesn't melt into the white card.
const ing = (names: string) => names.split(" ").map((k) => ["ingredients/" + k.replace("*", ""), k] as const);
const com = (names: string) => names.split(" ").map((k) => ["foods/" + k.replace("*", ""), k] as const);
// Ready dishes and products, matched by their own name (type-photo.ts).
const DISHES = "vegetable_soup cream_soup curry stew risotto pizza lasagne noodles dumplings sushi onigiri* pasta_salad grain_salad grilled_vegetables fruit_salad meat_ragu quiche frittata arancini falafel fish_fingers sandwich wrap mixed_vegetables blueberry_yogurt raspberry_yogurt mango_yogurt strawberry_yogurt popcorn crisps chocolates muesli bread_rolls plant_milk tea";
const GOOD = new Map<string, { path: string; soft: boolean }>([
  ...ing("onions garlic carrots tomatoes cherry_tomatoes courgettes aubergines mushrooms spinach broccoli cauliflower cucumber* celery leeks green_beans peas fennel pumpkin white_cabbage lemons apples oranges strawberries kiwi basil parsley asparagus artichokes radicchio swiss_chard brussels_sprouts* beetroot sweetcorn belgian_endive kale* radishes eggs milk pecorino cream_cheese beef_steak prawns mussels clams squid tuna_steak veal_cutlets lamb_chops cooked_ham prosciutto_crudo speck_alto_adige green_olives smoked_salmon tofu bread flour_tortillas rice chickpeas brown_lentils couscous wheat_flour white_sugar honey white_wine oats mandarins pears* peaches nectarines plums apricots watermelon iceberg_lettuce lettuce* spring_onions ginger sweet_potatoes raspberries blueberries blackberries cherries figs rosemary persimmon mango pineapple cooked_chicken fontina sea_bream almonds panettone taralli breadsticks peanut_butter gala_apples fusilli penne coffee olive_oil spaghetti baguette croissants frozen_peas emmental gouda macaroni rigatoni farfalle turkey_breast natural_yogurt orange_juice apple_juice* wholemeal_bread sourdough_bread rye_bread sliced_white_bread walnuts dark_chocolate hazelnuts hass_avocados loose_black_tea wheat_beer ripe_green_table_grapes carrot_juice almond_milk soy_milk pita_bread focaccia_bread romaine_lettuce lamb_s_lettuce peanuts yellow_bell_pepper tomato_juice*"),
  ...com("rocket parmesan ricotta gorgonzola feta brie scamorza cottage_cheese primo_sale chicken_breast octopus surimi whole_chicken meat_skewers bresaola hummus frankfurter tempeh gnocchi pizza_dough passata pesto soy_sauce mayonnaise mustard stock tomato_paste breadcrumbs beef_steak* hard_cheese salad_leaves* cream sliced_bread mozzarella banana* potato* minced_beef* pork_loin salami* butter* salmon* swordfish rabbit seitan yellow_kiwi"), ...com(DISHES),
].map(([path, k]) => [path, { path, soft: k.endsWith("*") }]));
// A better photo at this shape than the one used for the small pictures.
const INSTEAD: Record<string, string> = {
  "ingredients/avocado": "ingredients/hass_avocados", "ingredients/bell_peppers": "ingredients/yellow_bell_pepper",
  "ingredients/bananas": "foods/banana", "ingredients/potatoes": "foods/potato", "ingredients/mozzarella": "foods/mozzarella",
  "ingredients/whole_salami": "foods/salami", "ingredients/ground_beef": "foods/minced_beef", "ingredients/pork_loin_roast": "foods/pork_loin", "ingredients/salmon_fillet": "foods/salmon",
};
// Names whose small picture is a bundled one.
const BUNDLED: [RegExp, string][] = [
  [/macinat|\bminced?\b/i, "foods/minced_beef"], [/\bburro\b|\bbutter\b/i, "foods/butter"], [/yogh?urt|skyr/i, "ingredients/natural_yogurt"],
  [/salmon/i, "foods/salmon"], [/emmental|gruy/i, "ingredients/emmental"], [/\bmilk\b|\blatte\b/i, "ingredients/milk"],
  [/\beggs?\b|\buov[ao]\b/i, "ingredients/eggs"], [/cherry tomato|pomodorin|datterin|ciliegin/i, "ingredients/cherry_tomatoes"],
  [/spinac/i, "ingredients/spinach"], [/carrot|carot/i, "ingredients/carrots"], [/avocado/i, "ingredients/hass_avocados"],
  [/pepper|peperon/i, "ingredients/yellow_bell_pepper"], [/potato|patat/i, "foods/potato"], [/apple|\bmel[ae]\b/i, "ingredients/apples"],
  [/banan/i, "foods/banana"], [/\bpeas\b|pisell/i, "ingredients/peas"], [/spaghett/i, "ingredients/spaghetti"], [/\brice\b|\briso\b/i, "ingredients/rice"],
  [/chickpea|\bceci\b/i, "ingredients/chickpeas"],
];
// The photo shows one colour or kind; a name that says another must not get it ("green apples",
// "yellow kiwi", "red onions").
const COLOUR = /\b(white|green|yellow|golden|gold|black|red|purple|pink|blue|blood|granny|bianc[aohe]+|verd[ei]|giall[aoie]+|ross[aoie]+|ner[aoie])\b/i;
const FITS: Record<string, RegExp> = {
  "ingredients/green_beans": /green/i, "ingredients/green_olives": /green|verd/i, "ingredients/white_wine": /white|bianc/i, "ingredients/white_cabbage": /white/i,
  "ingredients/ripe_green_table_grapes": /white|green|bianc/i, "ingredients/apples": /red|ross/i, "ingredients/sliced_white_bread": /white/i,
  "ingredients/white_sugar": /white/i, "ingredients/loose_black_tea": /black|breakfast/i, "ingredients/yellow_bell_pepper": /yellow|mixed/i,
  "foods/yellow_kiwi": /yellow|gold|giall/i, "ingredients/rice": /white|black (box|label)/i,
};

// Names that say two foods, or something made from the food: its photo would only be half right.
const HALF_RIGHT = /\b(and|with|con|e)\b|chocolate milk|\bcups?\b|minced? (pork|turkey|chicken|lamb|veal)|(pork|turkey|chicken|lamb|veal) mince/i;

export type TilePhoto = { uri: string; soft: boolean };
// Ready meals and fresh pasta: only what is really sold like that. A parmigiana is not a raw
// aubergine, and ricotta ravioli are not ricotta; those get the section's general photo.
const PREPARED = new Set(["foods/pesto", "foods/hummus", "foods/gnocchi", "foods/passata", "foods/pizza_dough", "foods/mayonnaise", "foods/mustard",
  "foods/stock", "foods/surimi", "foods/tempeh", "foods/seitan", "ingredients/tofu", "ingredients/cooked_chicken"]);

const DISH = new Set(com(DISHES).map(([path]) => path));
const MADE_WITH = /\b(pasta|trofie|gnocch\w* al\w*|lasagn\w*|sandwich\w*|wraps?|salads?|insalat\w*|risott\w*|soups?|zupp\w*)\b/i;

export function tilePhoto(i: Item): TilePhoto | null {
  if (HALF_RIGHT.test(i.name)) return null;
  const p = preciseFor(i, "m") as any;
  if (!p) return null;
  let key: string | undefined, base = "";
  if (p.uri) { const m = /^(.*\/photos)\/((?:ingredients|foods)\/[^/]+)\//.exec(p.uri); if (m) { base = m[1]; key = m[2]; } }
  else { base = `${process.env.EXPO_PUBLIC_SUPABASE_URL ?? ""}/storage/v1/object/public/photos`; key = BUNDLED.find(([re]) => re.test(i.name))?.[1]; }
  if (/\b(white|green)( seedless)? grapes|uva bianca/i.test(i.name)) key = "ingredients/ripe_green_table_grapes";
  key = key && (INSTEAD[key] ?? key);
  if ((i.group === "chilled_ready" || i.group === "fresh_pasta") && (!key || (!DISH.has(key) && (!PREPARED.has(key) || MADE_WITH.test(i.name))))) return null;
  const good = key ? GOOD.get(key) : undefined;
  if (!key || !good || !base.startsWith("http")) return null;
  if (COLOUR.test(i.name) && !FITS[key]?.test(i.name)) return null;
  return { uri: `${base}/${good.path}/m.jpg`, soft: good.soft };
}

// Whole days since 1970 where the person is: the photo changes at their midnight.
export const dayNumber = (d = new Date()) => Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000);

export function sectionPhoto(items: Item[], day = dayNumber()): TilePhoto | null {
  // Food past its date is in "Check these", not the face of a section (frozen food has no date).
  const fresh = items.filter((i) => i.storage === "freezer" || i.days_left === null || i.days_left >= 0);
  const dated = fresh.filter((i) => i.storage !== "freezer" && i.days_left !== null).map((i) => i.days_left as number);
  const next = dated.length ? Math.min(...dated) : 99;
  const of = (xs: Item[]) => {
    const seen = new Map<string, TilePhoto>();
    for (const i of xs.slice().sort((a, b) => a.name.localeCompare(b.name))) { const p = tilePhoto(i); if (p && !seen.has(p.uri)) seen.set(p.uri, p); }
    return [...seen.values()];
  };
  const urgent = next <= 1 ? of(fresh.filter((i) => i.storage !== "freezer" && i.days_left === next)) : [];
  const pool = urgent.length ? urgent : of(fresh);
  return pool.length ? pool[day % pool.length] : null;
}
