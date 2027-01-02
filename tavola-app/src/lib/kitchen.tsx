// The Kitchen redesign Martin chose (canvas "Tavola app redesign", 30 Nov –
// 1 Dec; notes in pronto/kitchen-decisions-30nov.md):
//  - Sections: 2 photo boxes per row; a tapped box opens as a card on top.
//  - Use soon: a timeline (Today, Tomorrow, In 2 days, In 3 days), every food
//    on the same day in the same colour (urgency first, not section).
//  - All: each section's foods as photos, 3 at a time, swiped or paged with
//    arrows; the last page always shows the last 3 (no empty spaces).
// Labels: no shelf names; "Next expiry: Tomorrow", never a bare "next".
import { track } from "./track";
import { useEffect, useRef, useState } from "react";
import { Image, ImageSourcePropType, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { Item } from "./api";
import { INGREDIENT_PHOTOS } from "./ingredient-photos";
import { flavour, Spot, spot } from "./food";
import { Gone, SwipeRow } from "./SwipeRow";
import { sectionPhoto } from "./tile-photos";
import { madeKey, typeKey } from "./type-photo";
import { ring, ringRound } from "./ui";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useProntoRoom } from "./ProntoBubble";
import { color, font, radius, size, space, web } from "./theme";

// ---------- photos ----------
// Real photos for common foods, each checked by eye (Photos Used, CREDITS in
// assets/kitchen/SOURCE.md). Only clear matches get a photo; anything else
// keeps its icon, so a food never shows a wrong picture.
// Dishes made with the food (ricotta spinach pasta) are not the food itself.
const NOT_FRESH = /pasta|tortell|ravioli|mezzelun|cappellett|agnolott|gnocchi|lasagn|pizza|panin|sandwich|toast|piadin|wrap|quiche|frittat|burger|polpett|crocchett|insalata di|salad|bowl|risott|torta|succo|juice|chips|crisps|cake|torta|biscott|gelato|ice ?cream|sauce|sugo|pesto|crema|cream|soup|zupp|vellutat|hummus|purè|puree|snack|barrett|passata|pelati|polpa|concentrat|condit|aceto|vinegar|aroma|flavou?r|gusto|curry|onigiri|noodle|\bstew\b|marmalade|starch|iced tea|(lemon|mint|peach) tea|(banana|garlic) bread|milk chocolate|al latte|butter (bean|biscuit)|(corn|rice|cream) ?(cracker|cake)|corn ?flour|sugar snap|\bsalsa\b|\bpaste\b|(chopped|tinned|canned|peeled|diced|stewed) tomato|\b(oat|rice|coconut|hazelnut|condensed)\s+(milk|drink)|latte (di |d')(avena|riso|cocco|nocciol)/i;
const PHOTOS: [RegExp, ImageSourcePropType][] = [
  [/avocado/i, require("../../assets/kitchen/t-avocado.jpg")],
  [/spinac|spinach/i, require("../../assets/kitchen/t-spinach.jpg")],
  [/pomodorin|ciliegin|datterin|cherry tomato(es)?/i, require("../../assets/kitchen/t-cherry-tomatoes.jpg")],
  [/carot|carrot/i, require("../../assets/kitchen/t-carrots.jpg")],
  [/peperon(?!cin)|bell pepper|\bpeppers?\b/i, require("../../assets/kitchen/t-peppers.jpg")],
  [/patat(?!in)|potato(?!.*chip)/i, require("../../assets/kitchen/t-potatoes.jpg")],
  [/\bmel[ae]\b|\bapples?\b/i, require("../../assets/kitchen/t-apples.jpg")],
  [/banan/i, require("../../assets/kitchen/t-bananas.jpg")],
  [/emmental|emmenthal|gruy[eè]re|asiago|fontina|cheddar|\bedam\b|gouda|maasdam|leerdammer/i, require("../../assets/kitchen/t-cheese.jpg")],
  [/^\s*(plain |natural |greek |bianco |0% |low[- ]fat |whole )*(yogh?urt|skyr)( greco| bianco| naturale| plain| natural)?\s*$/i, require("../../assets/kitchen/t-greek-yogurt.jpg")],
  [/\buov[ao]\b|\buova\b|\beggs?\b/i, require("../../assets/kitchen/t-eggs.jpg")],
  [/\bburro\b|\bbutter\b/i, require("../../assets/kitchen/t-butter.jpg")],
  [/\blatte\b(?! di cocco| condensat)|\bmilk\b(?!.*chocolate)/i, require("../../assets/kitchen/t-milk.jpg")],
  [/macinat|\bmince/i, require("../../assets/kitchen/t-minced-beef.jpg")],
  [/pancetta|\bbacon\b|guanciale|lardons/i, require("../../assets/kitchen/t-pancetta.jpg")],
  [/salmon(?!.*(affumicat|smoked))/i, require("../../assets/kitchen/t-salmon.jpg")],
  [/pisell|\bpeas\b/i, require("../../assets/kitchen/t-peas.jpg")],
  [/spaghett/i, require("../../assets/kitchen/t-spaghetti.jpg")],
  [/\briso\b(?! soffiat)|\brice\b(?! cake)|arborio|carnaroli/i, require("../../assets/kitchen/t-rice.jpg")],
  [/\bceci\b|chickpea/i, require("../../assets/kitchen/t-chickpeas.jpg")],
];
// Then the ingredient photo set (998 foods, 18 Dec), stored online in the
// "photos" bucket: "t" is a square crop for the small pictures, "m" a 600 px
// wide photo, "l" the food page's photo at full iPhone sharpness (1 Jan 2027: cut around the
// food, up to 1422 px tall). The longest name found in the food's name wins
// ("cherry tomatoes" over "tomatoes").
const PHOTO_BASE = `${process.env.EXPO_PUBLIC_SUPABASE_URL ?? ""}/storage/v1/object/public/photos/ingredients`;
// The 100 common foods have a checked photo of their own (folder "foods", 4 and 18 Dec).
// Used when nothing above matched, so no everyday food is left with an icon (Martin, 18 Dec).
const COMMON_BASE = PHOTO_BASE.replace(/ingredients$/, "foods");
const COMMON: [RegExp, string][] = [
  // 24 Dec: foods that joined the cookbook and had no photo (Pixabay).
  [/tempeh/i, "tempeh"], [/scamorza|provola\b/i, "scamorza"], [/cottage cheese|fiocchi di latte|\bjocca\b/i, "cottage_cheese"],
  [/primo ?sale/i, "primo_sale"], [/cuttlefish|\bseppi[ae]\b|seppiolin/i, "cuttlefish"], [/octopus|\bpolpo\b|\bpolipo\b/i, "octopus"],
  [/surimi|crab ?sticks?/i, "surimi"], [/whole (raw )?chicken|pollo intero|galletto/i, "whole_chicken"], [/skewer|spiedin|arrosticin/i, "meat_skewers"],
  [/frankfurter|wurstel|würstel|hot ?dog/i, "frankfurter"],
  [/(pasta|impasto|base) (per )?pizza|pasta sfoglia|pasta bris/i, "pizza_dough"],
  [/stock( cube)?s?$|broth|brodo|bouillon|\bdado\b/i, "stock"],
  [/tortell|raviol|cappellett|mezzelun|agnolott|margherite|girasol|fagottin|panzerott/i, "filled_pasta"],
  [/fresh (egg )?pasta|pasta fresca|tagliatell|pappardell|lasagn[ae] sheets|fresh lasagne/i, "fresh_pasta"],
  [/\bpasta\b|trofie|\bziti|zitone|orecchiette|linguine|bucatini|mezze maniche|tortiglioni/i, "dry_pasta"],
  [/rocket|arugula|rucol/i, "rocket"], [/salad (leaves|mix|bag)|mixed (salad|leaves)|insalat(a|ina)( mista)?\s*$|^insalata/i, "salad_leaves"],
  [/parm(esan|igian)|grana/i, "parmesan"], [/ricotta/i, "ricotta"], [/gorgonzola|blue cheese/i, "gorgonzola"], [/\bfeta\b/i, "feta"],
  [/\bbrie\b|camembert|taleggio/i, "brie"], [/provolone|asiago|sliced cheese|cheese slices|fette di formaggio|caciotta/i, "hard_cheese"],
  [/hamburger|burger|svizzere/i, "burger"], [/sausage|salsicc|wurstel|würstel|hot ?dog|frankfurter/i, "sausage"],
  [/mortadella/i, "mortadella"], [/bresaola/i, "bresaola"], [/hummus/i, "hummus"], [/gnocchi/i, "gnocchi"],
  [/turkey|tacchino/i, "turkey"], [/pork (chop|steak|loin|fillet)|braciol|lonza|maiale|\bpork\b/i, "pork_loin"],
  [/chicken|pollo/i, "chicken_breast"], [/sea ?bass|branzino|spigola|mackerel|sgombro|trout|trota|whole fish|pesce intero/i, "white_fish"],
  [/\bbeef\b|\bmanzo\b|\bsteak|bistecc|\bveal\b|vitell/i, "beef_steak"],
  [/tuna|tonno/i, "tuna_tin"], [/pesto/i, "pesto"], [/passata|tomato sauce|sugo|salsa di pomodoro/i, "passata"],
  [/tomato (paste|puree|concentrate)|concentrato/i, "tomato_paste"], [/soy sauce|salsa di soia|tamari/i, "soy_sauce"],
  [/mayo|maionese/i, "mayonnaise"], [/mustard|senape/i, "mustard"], [/vinegar|aceto|balsamic/i, "vinegar"],
  [/bread ?crumbs|pangrattato|pan grattato|panko/i, "breadcrumbs"], [/pizza (dough|base)|(pasta|impasto|base) (per )?pizza/i, "pizza_dough"],
  [/puff pastry|short ?crust|pasta sfoglia|pasta bris|pastry/i, "pizza_dough"],
  [/^((fresh|whipping|whipped|cooking|single|double|sour|pouring|long[- ]life) )*cream( \(.*)?$|\bpanna\b/i, "cream"],
  [/(toast|sandwich|sliced) bread|bread slices|pan ?carr/i, "sliced_bread"],
];
// A few everyday names whose best photo is in the ingredient set.
const COMMON_SET: [RegExp, string][] = [
  [/\bchard\b/i, "swiss_chard"], [/^(?!.*curly).*\bendives?\b/i, "belgian_endive"], [/\blamb\b|agnello/i, "lamb_chops"], [/\bveal\b|vitello/i, "veal_cutlets"],
  [/piadin|\bwraps?\b|tortilla|flatbread/i, "flour_tortillas"], [/\bcod\b|merluzz|white fish|haddock|plaice|platessa|fish fillet|filett[oi] di pesce/i, "frozen_fish_fillets"],
  [/(chopped|tinned|canned|peeled|diced) tomato|pelati|polpa|pomodori a pezzi/i, "stewed_tomatoes"], [/\bjam\b|marmellat|confettur/i, "strawberry_jam"],
  [/cream cheese|stracchin|crescenza|mascarpone|soft cheese|philadelphia|formaggio (fresco|spalmabile)/i, "cream_cheese"],
];
// Ready dishes and products that only mention a food: the icon is the honest picture.
const A_DISH = /\b(?:soap|shower|sun|hand|face) ?cream\b|curry|onigiri|soup|zupp|vellutat|minestr|\bsalad\b(?! (leaves|mix|bag))|insalata di|sandwich|panino|tramezz|lasagn[ae]\b(?! sheets)|quiche|frittat|risott|\bbowl\b|\bstew\b|casserole|nugget|cordon|breaded|impanat|crocchett|polpett|meatball|meal|\bkit\b|crisp|chips|cracker|biscuit|biscott|cake|torta|ice ?cream|gelato|yogh?urt|skyr|flavou?r|gusto|aroma|marmalade|\brolls?\b|drink|juice|\bpizza\b(?! (dough|base))/i;
function commonPhoto(name: string, group: string): string | null {
  if (/cream cheese/i.test(name)) return `${PHOTO_BASE}/cream_cheese/t.jpg`;
  if (A_DISH.test(name)) return null;
  for (const [re, k] of COMMON_SET) if (re.test(name)) return `${PHOTO_BASE}/${k}/t.jpg`;
  for (const [re, k] of COMMON) if (re.test(name)) {
    // "Ricotta spinach pasta" from the fresh counter is filled pasta.
    const filled = k === "dry_pasta" && group === "fresh_pasta" && /ricotta|spinac|speck|meat|carne|ham|prosciutt|cheese|formagg|pumpkin|zucca|mushroom|fungh|artichoke|carciof|prawn|salmon/i.test(name);
    return `${COMMON_BASE}/${filled ? "filled_pasta" : k}/m.jpg`;
  }
  return null;
}
const KEY_CACHE = new Map<string, string | null>();
const KEY_LEN = new Map<string, number>(); // how much of the name the photo's food covers
export function ingredientKey(name: string): string | null {
  if (KEY_CACHE.has(name)) return KEY_CACHE.get(name)!;
  let best: string | null = null, len = 0;
  for (const [re, key] of INGREDIENT_PHOTOS) {
    const m = re.exec(name);
    if (m && m[0].length > len) { best = key; len = m[0].length; }
  }
  KEY_CACHE.set(name, best);
  KEY_LEN.set(name, len);
  return best;
}
type Size = "t" | "m" | "l";
// The large photo of a food whose small picture is a bundled one (those are only about 200 px).
const LARGE: [RegExp, string][] = [
  [/avocado/i, "ingredients/avocado"], [/spinac/i, "ingredients/spinach"], [/pomodorin|ciliegin|datterin|cherry tomato/i, "ingredients/cherry_tomatoes"],
  [/carot|carrot/i, "ingredients/carrots"], [/\bred\b.*pepper|pepper.*\bred\b|peperon\w* ross[io]/i, "ingredients/red_bell_pepper"],
  [/yellow.*pepper|peperon\w* giall[io]/i, "ingredients/yellow_bell_pepper"], [/peperon|pepper/i, "ingredients/bell_peppers"],
  [/patat|potato/i, "ingredients/potatoes"], [/\bmel[ae]\b|apple/i, "ingredients/apples"], [/banan/i, "ingredients/bananas"],
  [/emmental|emmenthal|gruy|asiago|fontina|cheddar|\bedam\b|gouda|maasdam|leerdammer/i, "ingredients/own_cheese"],
  [/yogh?urt|skyr/i, "ingredients/natural_yogurt"], [/\buov[ao]\b|\beggs?\b/i, "ingredients/eggs"], [/\bburro\b|\bbutter\b/i, "foods/butter"],
  [/\blatte\b|\bmilk\b/i, "ingredients/milk"], [/macinat|\bmince/i, "foods/minced_beef"], [/pancetta|\bbacon\b|guanciale|lardons/i, "ingredients/own_pancetta"],
  [/salmon/i, "foods/salmon"], [/pisell|\bpeas\b/i, "ingredients/peas"], [/spaghett/i, "ingredients/spaghetti"],
  [/\briso\b|\brice\b|arborio|carnaroli/i, "ingredients/rice"], [/\bceci\b|chickpea/i, "ingredients/chickpeas"],
];
// The food's photo: a dish or product by its own name, then the exact food, then its type
// (type-photo.ts), so there is always one (Martin, 26 Dec: photos, no icons).
export function photoFor(i: Item, size: Size = "t"): ImageSourcePropType | null {
  return preciseFor(i, size) ?? (PHOTO_BASE.startsWith("http") ? online(typeKey(i), size) : null);
}
const online = (key: string, size: Size) => ({ uri: `${COMMON_BASE.replace(/foods$/, "")}${key}/${key.startsWith("foods/") && size === "t" ? "m" : size}.jpg` });
// Without the type photos: the wide section pictures only show a food when the photo is really it.
export function preciseFor(i: Item, size: Size = "t"): ImageSourcePropType | null {
  const made = PHOTO_BASE.startsWith("http") ? madeKey(i.name) : null;
  return made ? online(made, size) : exactPhoto(i, size);
}
function exactPhoto(i: Item, size: Size): ImageSourcePropType | null {
  const stored = PHOTO_BASE.startsWith("http");
  const common = () => {
    const u = stored ? commonPhoto(i.name, i.group) : null;
    return u ? { uri: size === "t" ? u : u.replace(/\/[tm]\.jpg$/, `/${size}.jpg`) } : null;
  };
  if (NOT_FRESH.test(i.name)) return common();
  // The closest name wins: "smoked salmon" and "sweet potatoes" have their own
  // photo, so they must not get the plain salmon or potato one. A plural or
  // an ending (a few letters) isn't a closer name: the hand-picked photo stays.
  let own: ImageSourcePropType | null = null, len = 0;
  for (const [re, src] of PHOTOS) { const m = re.exec(i.name); if (m) { own = src; len = m[0].length; break; } }
  const key = stored ? ingredientKey(i.name) : null;
  // Big pictures (food sheet, waiting screen): the 600 px photo from the
  // ingredient set when it names the food at least as closely, since the
  // bundled hand-picked ones are small and look pixelated (Martin, 24 Dec).
  if (size !== "t" && key && KEY_LEN.get(i.name)! >= len) return { uri: `${PHOTO_BASE}/${key}/${size}.jpg` };
  if (own && size === "l" && stored) { const k = LARGE.find(([re]) => re.test(i.name))?.[1]; if (k) return online(k, "l"); }
  if (own && (!key || KEY_LEN.get(i.name)! <= len + 3)) return own;
  return key ? { uri: `${PHOTO_BASE}/${key}/${size}.jpg` } : common();
}

// The food page: the large photo, and the small version of that same photo to show until it is there.
// Foods with a photo that fills the page better than the one in the ingredient set (Martin, 2 Jan).
const FULLER: Record<string, string> = { "ingredients/bell_peppers": "foods/bell_pepper", "ingredients/avocado": "foods/avocado", "ingredients/aubergines": "foods/aubergine" };
export function largePhoto(i: Item): { small: ImageSourcePropType | null; large: string | null } {
  const large = (photoFor(i, "l") as { uri?: string } | null)?.uri?.replace(/ingredients\/[a-z_]+(?=\/l\.jpg$)/, (k) => FULLER[k] ?? k) ?? null;
  if (!large?.endsWith("/l.jpg") || large.includes("/own_")) return { small: photoFor(i), large };
  return { small: { uri: large.replace("/l.jpg", large.includes("/foods/") ? "/m.jpg" : "/t.jpg") }, large };
}

// A food's photo in a rounded square. If it doesn't load (no connection), the general photo of
// its section, which is inside the app. Big pictures ask for size "m".
export function FoodPic({ item, px, r = 13, size = "t" }: { item: Item; px: number; r?: number; size?: "t" | "m" }) {
  const p = photoFor(item, size);
  const [failed, setFailed] = useState("");
  const id = `${item.name}|${item.group}`;
  const sec = SECTION[spot(item)];
  return <Image source={p && failed !== id ? p : general(sec, [item])} onError={() => { if (failed !== id) setFailed(id); }} resizeMode="cover" accessibilityIgnoresInvertColors
    style={{ width: px, height: px, borderRadius: r, backgroundColor: sec.tint }} />;
}

// A section's picture: a food they have (tile-photos.ts), else the section's general photo. Never icons (Martin, 26 Dec).
function SectionPic({ sec, items }: { sec: Section; items: Item[] }) {
  const p = sectionPhoto(items);
  const [failed, setFailed] = useState("");
  const own = p && failed !== p.uri ? p : null;
  if (own) return (
    <View style={[s.fill, { backgroundColor: sec.tint }]}>
      <Image key={own.uri} source={{ uri: own.uri }} onError={() => setFailed(own.uri)} resizeMode="cover" accessibilityIgnoresInvertColors
        style={[s.fill, own.soft && (web({ mixBlendMode: "multiply" }) as any)]} />
    </View>
  );
  return <Image source={general(sec, items)} style={s.fill} resizeMode="cover" />;
}

// The general photo. Ready meals also holds fresh pasta: with only pasta in it, a lasagne would be wrong.
const RAVIOLI = require("../../assets/kitchen/h-ravioli.jpg");
const FRESH_PASTA = require("../../assets/kitchen/h-fresh-pasta.jpg");
function general(sec: Section, items: Item[]): ImageSourcePropType {
  if (sec.key !== "middle" || !items.length || !items.every((i) => i.group === "fresh_pasta")) return sec.hero;
  return items.some((i) => /ravioli|raviolo/i.test(i.name)) ? RAVIOLI : FRESH_PASTA;
}

export const HEADER = require("../../assets/kitchen/header.jpg");

// ---------- sections ----------
export type Section = { key: Spot; name: string; short: string; tint: string; strong: string; hero: ImageSourcePropType };
export const SECTION: Record<Spot, Section> = {
  top: { key: "top", name: "Dairy, cheese and eggs", short: "Dairy", tint: "#FFF4D6", strong: "#E9B949", hero: require("../../assets/kitchen/h-dairy.jpg") },
  bottom: { key: "bottom", name: "Meat and fish", short: "Meat and fish", tint: "#FCE6E2", strong: "#E07A64", hero: require("../../assets/kitchen/h-meat.jpg") },
  drawer: { key: "drawer", name: "Fruit and veg", short: "Fruit and veg", tint: "#E3F4E8", strong: "#4FA36E", hero: require("../../assets/kitchen/h-veg.jpg") },
  middle: { key: "middle", name: "Ready meals, fresh pasta and sauces", short: "Ready meals", tint: "#F1EAFA", strong: "#9C7FD0", hero: require("../../assets/kitchen/h-ready.jpg") },
  bread: { key: "bread", name: "Bread and wraps", short: "Bread", tint: "#F7EFE3", strong: "#C9A26B", hero: require("../../assets/kitchen/h-bread.jpg") },
  door: { key: "door", name: "Drinks", short: "Drinks", tint: "#E3EEFA", strong: "#5F95D3", hero: require("../../assets/kitchen/h-drinks.jpg") },
  counter: { key: "counter", name: "Counter", short: "Counter", tint: "#FFEEDB", strong: "#EB9A50", hero: require("../../assets/kitchen/h-counter.jpg") },
  freezer: { key: "freezer", name: "Freezer", short: "Freezer", tint: "#E1F2FA", strong: "#4DACCB", hero: require("../../assets/kitchen/h-freezer.jpg") },
  pantry: { key: "pantry", name: "Cupboard", short: "Cupboard", tint: "#F2ECE3", strong: "#B39672", hero: require("../../assets/kitchen/h-cupboard.jpg") },
};
export const ORDER: Spot[] = ["top", "bottom", "drawer", "middle", "bread", "door", "counter", "freezer", "pantry"];

// ---------- dates ----------
export function due(i: Item, _dateOnly = false): { text: string; tone: string } {
  if (i.storage === "freezer") return { text: "Frozen", tone: color.frozen };
  if (i.days_left !== null && i.days_left < 0) return { text: i.days_left === -1 ? "1 day past" : `${-i.days_left} days past`, tone: color.today };
  const d = i.days_left;
  if (d === null) return { text: "Keeps", tone: color.muted };
  if (d === 0) return { text: "Today", tone: color.today };
  if (d === 1) return { text: "Tomorrow", tone: color.today };
  if (d < 14) return { text: `${d} days`, tone: d <= 3 ? color.soon : color.muted };
  if (d < 60) return { text: `${Math.round(d / 7)} weeks`, tone: color.muted };
  return { text: "Months", tone: color.muted };
}
const soonest = (xs: Item[]) => xs.slice().sort((a, b) => (a.days_left ?? 999) - (b.days_left ?? 999));
// "Next expiry: Tomorrow" for a section, or null when nothing has a date.
export function nextExpiry(xs: Item[]): { text: string; tone: string } | null {
  // Past its date is shown in "Check these" (Use soon), not as an expiry.
  const dated = soonest(xs.filter((i) => i.storage !== "freezer" && i.days_left !== null && i.days_left >= 0));
  return dated.length ? due(dated[0], true) : null;
}
export const qty = (i: Item) => String(i.units ?? Math.max(1, i.packs ?? 1));
export const tagOf = (i: Item) => (i.near_date && (i.days_left ?? 0) >= 0 ? "Near date" : i.status === "partly" ? "Opened" : i.status === "low" ? "Running low" : "");
export const foods = (n: number) => `${n} ${n === 1 ? "food" : "foods"}`;

// ---------- shared row ----------
function Tag({ text }: { text: string }) {
  return text ? <Text style={s.tag}>{text}</Text> : null;
}
export function FoodRow({ item, onOpen, sub, line = "rgba(18,32,26,0.08)" }: { item: Item; onOpen: () => void; sub?: string; line?: string }) {
  const d = due(item);
  const t = tagOf(item);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${item.name}${t ? `, ${t.toLowerCase()}` : ""}, ${d.text}, ${qty(item)} left`} onPress={onOpen}
      style={({ pressed, focused }: any) => [s.row, { borderBottomColor: line }, pressed && { opacity: 0.7 }, ring(focused)]}>
      <FoodPic item={item} px={46} />
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <View style={s.nameLine}><Text style={s.rowName} numberOfLines={1}>{item.name}</Text><Tag text={t} /></View>
        {!!sub && <Text style={s.rowSub} numberOfLines={1}>{sub}</Text>}
      </View>
      <Text style={[s.rowDue, { color: d.tone }]}>{d.text}</Text>
      <View style={s.qty}><Text style={s.qtyText}>{qty(item)}</Text></View>
    </Pressable>
  );
}

// ---------- header ----------
export function Header({ title = "My kitchen", total, soonN, onReceipt, children }: { title?: string; total: number; soonN: number; onReceipt: () => void; children: React.ReactNode }) {
  const insets = useSafeAreaInsets(), prontoRoom = useProntoRoom(space(5), true);
  return (
    <View style={s.header}>
      <Image source={HEADER} style={s.fill} resizeMode="cover" accessibilityIgnoresInvertColors />
      <View style={[StyleSheet.absoluteFill, s.headerShade, web({ backgroundImage: "linear-gradient(180deg, rgba(0,0,0,0.48) 0%, rgba(0,0,0,0.22) 50%, rgba(0,0,0,0.45) 100%)" })]} />
      <View style={[s.headerInner, { paddingTop: insets.top + space(4) }]}>
        <View style={[s.headerTop, { paddingRight: prontoRoom }]}>
          <View style={{ flex: 1 }}>
            <Text style={s.title} accessibilityRole="header">{title}</Text>
            <Text style={s.titleSub}>{total ? `${foods(total)}${soonN ? ` · ${soonN} to use soon` : ""}` : "Nothing yet"}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Add a receipt" onPress={onReceipt}
            style={({ pressed, focused }: any) => [s.receipt, pressed && { opacity: 0.85 }, ringRound(focused)]}>
            <Text style={s.receiptPlus}>+</Text><Text style={s.receiptText}>Receipt</Text>
          </Pressable>
        </View>
        {children}
      </View>
    </View>
  );
}

// ---------- quick check card (overlaps the header) ----------
export function CheckCard({ item, left, total, onAnswer, onLater, was, canBack, canFwd, onBack, onFwd }: {
  item: Item; left: number; total: number; onAnswer: (have: boolean) => void; onLater: () => void;
  // Going back (Martin, 15 Dec): the answer already given to this food, and the arrows.
  was?: boolean | null; canBack?: boolean; canFwd?: boolean; onBack?: () => void; onFwd?: () => void;
}) {
  // Pilot measurement: this question was seen (the answer is recorded by the server).
  useEffect(() => { track("kitchen_prompt_viewed", { channel: "quick_check", topic: "stock", item: item.id }); }, [item.id]);
  const done = total - left;
  // Swipe right = back, left = forward (a short drag is still a tap).
  const x0 = useRef<number | null>(null);
  const swipe = {
    onStartShouldSetResponder: () => false,
    onMoveShouldSetResponder: (e: any) => x0.current !== null && Math.abs(e.nativeEvent.pageX - x0.current) > 12,
    onTouchStart: (e: any) => { x0.current = e.nativeEvent.pageX; },
    onResponderRelease: (e: any) => {
      const dx = e.nativeEvent.pageX - (x0.current ?? e.nativeEvent.pageX); x0.current = null;
      if (dx > 50 && canBack) onBack?.(); else if (dx < -50 && canFwd) onFwd?.();
    },
  };
  const arrow = (on: boolean) => ({ color: on ? color.text : "#C9D3CD" });
  return (
    <View style={[s.check, web({ boxShadow: "0 10px 28px rgba(11,74,48,0.16)", touchAction: "pan-y" } as any)]} accessibilityLabel="Quick check" {...swipe}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space(3) }}>
        <FoodPic item={item} px={52} r={14} />
        <View style={{ flex: 1 }}>
          <Text style={s.checkQ}>Still have the {item.name.toLowerCase()}?</Text>
          <Text style={s.checkWhy}>{item.days_left !== null && item.days_left < 0 ? "Its date has passed" : "I'm not sure it's still there"} · {done + 1} of {total}</Text>
        </View>
        <Pressable accessibilityRole="button" onPress={onLater} hitSlop={6} style={({ focused }: any) => [{ minHeight: 44, justifyContent: "center", paddingHorizontal: 4 }, ring(focused)]}>
          <Text style={s.later}>Later</Text>
        </Pressable>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", marginHorizontal: -space(3), marginVertical: -space(2) }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Previous food" accessibilityState={{ disabled: !canBack }} disabled={!canBack} onPress={onBack}
          style={({ focused }: any) => [s.arrowBtn, ringRound(focused)]}>
          <Text style={[s.qArrowText, arrow(!!canBack)]}>‹</Text>
        </Pressable>
        <View style={[s.segs, { flex: 1 }]} importantForAccessibility="no">
          {Array.from({ length: total }).map((_, n) => <View key={n} style={[s.seg, { backgroundColor: n < done ? "#2E9E5B" : n === done ? "#9FD3B2" : "#E6ECE8" }]} />)}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Next food" accessibilityState={{ disabled: !canFwd }} disabled={!canFwd} onPress={onFwd}
          style={({ focused }: any) => [s.arrowBtn, ringRound(focused)]}>
          <Text style={[s.qArrowText, arrow(!!canFwd)]}>›</Text>
        </Pressable>
      </View>
      <View style={{ flexDirection: "row", gap: space(2.5) }}>
        <Pressable accessibilityRole="button" accessibilityState={{ selected: was === false }} onPress={() => onAnswer(false)}
          style={({ pressed, focused }: any) => [s.ans, s.ansGone, was === false && s.ansWas, pressed && { opacity: 0.8 }, ringRound(focused)]}>
          <Text style={s.ansGoneText}>{was === false ? "✓ It's gone" : "It's gone"}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityState={{ selected: was === true }} onPress={() => onAnswer(true)}
          style={({ pressed, focused }: any) => [s.ans, s.ansHave, was === true && s.ansHaveWas, pressed && { opacity: 0.85 }, ringRound(focused)]}>
          <Text style={s.ansHaveText}>{was === true ? "✓ Still have it" : "Still have it"}</Text>
        </Pressable>
      </View>
    </View>
  );
}

// After the last answer (Martin, 15 Dec): one slim line with ‹ to go back and ×.
// It hides itself after 10 seconds, but not while a finger or the mouse is on it.
export function CheckDoneBar({ summary, onBack, onClose }: { summary: string; onBack: () => void; onClose: () => void }) {
  const held = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const start = () => { if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => { if (!held.current) onClose(); }, 10_000); };
  useEffect(() => { start(); return () => { if (timer.current) clearTimeout(timer.current); }; }, []);
  const hold = (on: boolean) => { held.current = on; if (!on) start(); };
  return (
    <View style={s.doneBar} accessibilityLiveRegion="polite"
      onTouchStart={() => hold(true)} onTouchEnd={() => hold(false)}
      {...({ onMouseEnter: () => hold(true), onMouseLeave: () => hold(false) } as any)}>
      <Pressable accessibilityRole="button" accessibilityLabel="Go back to the last food" onPress={onBack} style={({ focused }: any) => [s.arrowBtn, ringRound(focused)]}>
        <Text style={[s.qArrowText, { color: "#0B4A30" }]}>‹</Text>
      </Pressable>
      <Text style={s.doneBarText} numberOfLines={1}><Text style={{ fontFamily: font.bodyBold }}>Kitchen checked</Text>{` · ${summary}`}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={({ focused }: any) => [s.arrowBtn, ringRound(focused)]}>
        <Text style={[s.doneBarText, { fontFamily: font.bodyBold, fontSize: 16 }]}>✕</Text>
      </Pressable>
    </View>
  );
}

// "Probably gone" (Martin, 26 Dec): food well past its date, folded away by itself. One tap on
// "Still have it" brings a food back; "All gone" clears the rest (they stay a day in Recently gone).
export function ProbablyGone({ foods, busy, onHave, onAll }: { foods: Item[]; busy: boolean; onHave: (i: Item) => void; onAll: () => void }) {
  const [open, setOpen] = useState(false);
  if (!foods.length) return null;
  const ago = (i: Item) => { const n = -(i.days_left ?? 0); return `Its date passed ${n} days ago`; };
  return (
    <View style={s.goneWrap}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)}
        style={({ focused }: any) => [s.goneHead, ring(focused)]}>
        <Text style={s.goneTitle}>{`Probably gone · ${foods.length}`}</Text>
        <Text style={[s.goneChev, open && { transform: [{ rotate: "90deg" }] }]} importantForAccessibility="no">›</Text>
      </Pressable>
      {open && soonest(foods).map((i) => (
        <View key={i.id} style={s.goneRow}>
          <View style={{ opacity: 0.75 }}><FoodPic item={i} px={36} r={10} /></View>
          <View style={{ flex: 1 }}>
            <Text style={s.goneName} numberOfLines={1}>{i.name}</Text>
            <Text style={s.goneWhen}>{ago(i)}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={`Still have the ${i.name.toLowerCase()}`} disabled={busy} onPress={() => onHave(i)}
            style={({ focused }: any) => [{ minHeight: 44, justifyContent: "center", paddingLeft: space(2) }, ring(focused)]}>
            <Text style={s.goneBack}>Still have it</Text>
          </Pressable>
        </View>
      ))}
      {open && (
        <Pressable accessibilityRole="button" accessibilityLabel={foods.length === 1 ? "It's gone" : `All ${foods.length} are gone`} disabled={busy} onPress={onAll}
          style={({ pressed, focused }: any) => [s.allGone, pressed && { opacity: 0.8 }, ring(focused)]}>
          <Text style={s.allGoneText}>{foods.length === 1 ? "It's gone" : `All ${foods.length} are gone`}</Text>
        </Pressable>
      )}
    </View>
  );
}

// "Recently gone" (Martin, 15 Dec): one folded line at the very bottom of Kitchen.
export type GoneFood = { id: string; name: string; group: string; icon: string | null; gone_at: string };
// The end of the Kitchen (Martin, 1 Jan): add a food by typing it, and the foods that left in the last day.
export function KitchenEnd({ foods, onBack, onAdd }: { foods: GoneFood[]; onBack: (f: GoneFood) => void; onAdd?: () => void }) {
  const [open, setOpen] = useState(false);
  if (!foods.length && !onAdd) return null;
  const when = (iso: string) => {
    const d = new Date(iso), now = new Date();
    const t = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" }).format(d);
    return d.toDateString() === now.toDateString() ? `Gone today, ${t}` : `Gone yesterday, ${t}`;
  };
  return (
    <View style={s.goneWrap}>
      <View style={{ flexDirection: "row", gap: space(2.5), paddingTop: space(4) }}>
        {onAdd && (
          <Pressable accessibilityRole="button" accessibilityLabel="Add food" onPress={onAdd} style={({ pressed, focused }: any) => [s.endBtn, pressed && { opacity: 0.8 }, ring(focused)]}>
            <Text style={s.endPlus} importantForAccessibility="no">+</Text><Text style={s.endText}>Add food</Text>
          </Pressable>
        )}
        {foods.length > 0 && (
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={({ pressed, focused }: any) => [s.endBtn, pressed && { opacity: 0.8 }, ring(focused)]}>
            <Text style={s.endText}>Recently gone</Text>
            <Text style={[s.goneChev, open && { transform: [{ rotate: "90deg" }] }]} importantForAccessibility="no">›</Text>
          </Pressable>
        )}
      </View>
      {open && foods.map((f) => (
        <View key={f.id} style={s.goneRow}>
          <View style={{ opacity: 0.75 }}><FoodPic item={{ ...(f as any), storage: "fridge", status: "gone" } as Item} px={36} r={10} /></View>
          <View style={{ flex: 1 }}>
            <Text style={s.goneName} numberOfLines={1}>{f.name}</Text>
            <Text style={s.goneWhen}>{when(f.gone_at)}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={`Bring back the ${f.name.toLowerCase()}`} onPress={() => onBack(f)}
            style={({ focused }: any) => [{ minHeight: 44, justifyContent: "center", paddingLeft: space(2) }, ring(focused)]}>
            <Text style={s.goneBack}>Bring back</Text>
          </Pressable>
        </View>
      ))}
    </View>
  );
}

// ---------- the three views ----------
export type View3 = "sections" | "soon" | "all";
export function Switch({ view, soonN, onPick }: { view: View3; soonN: number; onPick: (v: View3) => void }) {
  const opts: [View3, string][] = [["sections", "Sections"], ["soon", soonN ? `Use soon · ${soonN}` : "Use soon"], ["all", "All"]];
  return (
    <View style={s.switch} accessibilityRole="tablist">
      {opts.map(([k, label]) => (
        <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: view === k }} onPress={() => onPick(k)}
          style={({ focused }: any) => [s.switchBtn, view === k && [s.switchOn, web({ boxShadow: "0 1px 4px rgba(0,0,0,0.08)" })], ringRound(focused)]}>
          <Text style={[s.switchText, view === k && { color: "#0B4A30" }]}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

// Sections: photo boxes, 2 per row; the open one as a card on top.
export function Sections({ groups, open, onToggle, onFood, onGone }: { onGone: (i: Item, what: Gone) => void; groups: { sec: Section; items: Item[] }[]; open: Spot | null; onToggle: (k: Spot | null) => void; onFood: (i: Item) => void }) {
  const cur = groups.find((g) => g.sec.key === open) ?? null;
  const rest = groups.filter((g) => g !== cur);
  return (
    <View style={{ gap: space(3) }}>
      {cur && (
        <View style={[s.card, { backgroundColor: cur.sec.tint }]}>
          <View style={s.cardHero}>
            <SectionPic sec={cur.sec} items={cur.items} />
            <View style={[StyleSheet.absoluteFill, s.heroShade, web({ backgroundImage: "linear-gradient(rgba(0,0,0,0) 10%, rgba(0,0,0,0.5) 60%, rgba(0,0,0,0.68))" })]} />
            <View style={s.cardHeroText}>
              <Text style={[s.cardTitle, web({ textShadow: "0 1px 6px rgba(0,0,0,0.45)" }) as any]}>{cur.sec.name}</Text>
              <Text style={s.cardSub}>{secLine(cur.items)}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={`Close ${cur.sec.name}`} onPress={() => onToggle(null)}
              style={({ focused }: any) => [s.close, ringRound(focused)]}>
              <Text style={s.closeX}>✕</Text>
            </Pressable>
          </View>
          <View style={{ paddingTop: space(1), paddingBottom: space(1.5) }}>
            {soonest(cur.items).map((i, n) => (
              <SwipeRow key={i.id} item={i} tint={cur.sec.tint} hint={n === 0} onGone={(what) => onGone(i, what)}>
                <View style={{ paddingHorizontal: space(4) }}>
                  <FoodRow item={i} sub={i.packs > 1 && i.units == null ? `${i.packs} packs` : undefined} onOpen={() => onFood(i)} />
                </View>
              </SwipeRow>
            ))}
          </View>
        </View>
      )}
      {cur && rest.length > 0 && <Text style={s.smallHead}>Other sections</Text>}
      <View style={s.tiles}>
        {rest.map(({ sec, items }) => {
          const nx = nextExpiry(items);
          return (
            <Pressable key={sec.key} accessibilityRole="button" accessibilityLabel={`${sec.name}, ${foods(items.length)}${nx ? `, next expiry ${nx.text}` : ""}`}
              onPress={() => onToggle(sec.key)} style={({ pressed, focused }: any) => [s.tile, pressed && { opacity: 0.85 }, ringRound(focused)]}>
              <View style={s.tileTop}>
                <SectionPic sec={sec} items={items} />
                <View style={[s.count, web({ boxShadow: "0 1px 4px rgba(18,32,26,0.22)" })]}><Text style={s.countText}>{items.length}</Text></View>
              </View>
              <View style={{ paddingHorizontal: space(3), paddingTop: space(2), paddingBottom: space(2.5), gap: 1 }}>
                <Text style={s.tileName} numberOfLines={1}>{sec.short}</Text>
                <Text style={s.tileSub} numberOfLines={1}>{nx ? <>Next expiry: <Text style={{ fontFamily: font.bodyBold, color: nx.tone }}>{nx.text}</Text></> : foods(items.length)}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
const secLine = (xs: Item[]) => { const nx = nextExpiry(xs); return `${foods(xs.length)}${nx ? ` · Next expiry: ${nx.text}` : ""}`; };

// Sections without a photo (ready meals, bread): their foods' pictures on the section's tint.

// Use soon: a timeline, each day one urgency colour (Martin, 1 Dec: option 2, a card per food, no alert bubble).
const DAYS: { d: number; label: string; node: string; tint: string; text: string }[] = [
  { d: 0, label: "Today", node: "#D9480F", tint: "#FFDCCD", text: "#B42F12" },
  { d: 1, label: "Tomorrow", node: "#E8590C", tint: "#FFE8DC", text: "#B42F12" },
  { d: 2, label: "In 2 days", node: "#E8A33D", tint: "#FFF0D2", text: "#8A5300" },
  { d: 3, label: "In 3 days", node: "#D4A13A", tint: "#FFF7E4", text: "#8A5300" },
];
export function Timeline({ soon, past, onFood, onGone, empty }: { onGone: (i: Item, what: Gone) => void; soon: Item[]; past: Item[]; onFood: (i: Item) => void; empty: React.ReactNode }) {
  const stops = [
    ...(past.length ? [{ d: -1, label: "Check these", node: "#9B2C14", tint: "#FBD5C9", text: "#9B2C14", items: soonest(past) }] : []),
    ...DAYS.map((x) => ({ ...x, items: soonest(soon.filter((i) => i.days_left === x.d)) })),
  ].filter((x) => x.items.length > 0);
  if (!stops.length) return <>{empty}</>;
  return (
    <View style={{ paddingLeft: 26 }}>
      <View style={[s.line, web({ backgroundImage: "linear-gradient(#D9480F, #E8A33D)" })]} importantForAccessibility="no" />
      {stops.map((x) => (
        <View key={x.d} style={{ paddingBottom: space(3.5) }}>
          <View style={[s.node, { backgroundColor: x.node }]} importantForAccessibility="no" />
          <Text style={[s.dayHead, { color: x.text }]} accessibilityRole="header">{x.label} <Text style={s.dayCount}>· {foods(x.items.length)}</Text></Text>
          <View style={{ gap: space(2) }}>
            {x.items.map((i) => {
              const t = tagOf(i);
              const sec = SECTION[spot(i)];
              return (
                <SwipeRow key={i.id} item={i} tint={x.tint} corner={18} gap={space(2)} onGone={(what) => onGone(i, what)}>
                <Pressable accessibilityRole="button" accessibilityLabel={`${i.name}, ${sec.short}, ${qty(i)} left`} onPress={() => onFood(i)}
                  style={({ pressed, focused }: any) => [s.dayCard, { backgroundColor: x.tint }, pressed && { opacity: 0.8 }, ring(focused)]}>
                  <FoodPic item={i} px={54} r={15} />
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <View style={s.nameLine}><Text style={s.rowName} numberOfLines={1}>{i.name}</Text><Tag text={t} /></View>
                    <Text style={s.rowSub} numberOfLines={1}>{sec.short}{i.packs > 1 && i.units == null ? ` · ${i.packs} packs` : ""}</Text>
                  </View>
                  <View style={s.qty}><Text style={s.qtyText}>{qty(i)}</Text></View>
                </Pressable>
                </SwipeRow>
              );
            })}
          </View>
        </View>
      ))}
    </View>
  );
}

// All: each section with its foods as photos, 3 at a time.
export function AllGrid({ groups, onFood }: { groups: { sec: Section; items: Item[] }[]; onFood: (i: Item) => void }) {
  return <View style={{ gap: space(5) }}>{groups.map((g) => <Carousel key={g.sec.key} sec={g.sec} items={soonest(g.items)} onFood={onFood} />)}</View>;
}
function Carousel({ sec, items, onFood }: { sec: Section; items: Item[]; onFood: (i: Item) => void }) {
  const [p, setP] = useState(0);
  const [w, setW] = useState(0);
  const pages = Math.max(1, Math.ceil(items.length / 3));
  const page = Math.min(p, pages - 1);
  const go = (n: number) => setP(Math.max(0, Math.min(pages - 1, n)));
  // The last page slides to the last 3 foods, so it is never half empty.
  const first = Math.max(0, Math.min(page * 3, items.length - 3));
  const gap = 10, cell = w ? (w - 2 * gap) / 3 : 0;
  const x0 = useRef<number | null>(null);
  const nx = nextExpiry(items);
  const arrow = (on: boolean) => [s.arrow, on ? s.arrowOn : s.arrowOff];
  return (
    <View style={{ gap: space(2.5) }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space(2.5) }}>
        <View style={[s.accent, { backgroundColor: sec.strong }]} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.allTitle} numberOfLines={1} accessibilityRole="header">{sec.name}</Text>
          <Text style={s.allSub} numberOfLines={1}>{foods(items.length)}{nx ? <> · Next expiry: <Text style={{ fontFamily: font.bodyBold, color: nx.tone }}>{nx.text}</Text></> : null}</Text>
        </View>
        {pages > 1 && (
          <View style={{ flexDirection: "row", gap: 6 }}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Previous foods in ${sec.short}`} disabled={page === 0} onPress={() => go(page - 1)} style={({ focused }: any) => [arrow(page > 0), ringRound(focused)]}>
              <Text style={[s.arrowText, { color: page > 0 ? "#FFFFFF" : "#B7C2BC" }]}>‹</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={`More foods in ${sec.short}`} disabled={page === pages - 1} onPress={() => go(page + 1)} style={({ focused }: any) => [arrow(page < pages - 1), ringRound(focused)]}>
              <Text style={[s.arrowText, { color: page < pages - 1 ? "#FFFFFF" : "#B7C2BC" }]}>›</Text>
            </Pressable>
          </View>
        )}
      </View>
      <View style={{ overflow: "hidden" }} onLayout={(e) => setW(e.nativeEvent.layout.width)}
        // Swipe sideways to move a page.
        {...(Platform.OS === "web"
          ? { onPointerDown: (e: any) => { x0.current = e.clientX; }, onPointerUp: (e: any) => { if (x0.current == null) return; const dx = e.clientX - x0.current; x0.current = null; if (dx < -40) go(page + 1); else if (dx > 40) go(page - 1); } }
          : { onTouchStart: (e: any) => { x0.current = e.nativeEvent.pageX; }, onTouchEnd: (e: any) => { if (x0.current == null) return; const dx = e.nativeEvent.pageX - x0.current; x0.current = null; if (dx < -40) go(page + 1); else if (dx > 40) go(page - 1); } }) as any}>
        <View style={[{ flexDirection: "row", gap }, web({ transition: "transform 320ms cubic-bezier(.2,.8,.2,1)", touchAction: "pan-y" } as any), { transform: [{ translateX: -first * (cell + gap) }] }]}>
          {items.map((i) => {
            const d = due(i);
            return (
              <Pressable key={i.id} accessibilityRole="button" accessibilityLabel={`${i.name}, ${d.text}, ${qty(i)} left`} onPress={() => onFood(i)}
                style={({ pressed, focused }: any) => [{ width: cell || undefined, flexBasis: cell || "31%", flexShrink: 0, gap: 5 }, pressed && { opacity: 0.8 }, ring(focused)]}>
                <View>
                  <FoodPic item={i} px={cell || 96} r={18} />
                  <View style={s.gridQty}><Text style={s.gridQtyText}>{qty(i)}</Text></View>
                </View>
                <Text style={s.gridName} numberOfLines={1}>{i.name}</Text>
                <Text style={[s.gridDue, { color: d.tone }]}>{d.text}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
      {pages > 1 && (
        <View style={s.dots} importantForAccessibility="no-hide-descendants">
          {Array.from({ length: pages }).map((_, n) => <View key={n} style={[s.dot, n === page && s.dotOn]} />)}
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  fill: { position: "absolute", top: 0, left: 0, width: "100%", height: "100%" },
  header: { overflow: "hidden", borderBottomLeftRadius: 30, borderBottomRightRadius: 30, backgroundColor: "#12201A" },
  headerShade: { backgroundColor: Platform.OS === "web" ? "transparent" : "rgba(0,0,0,0.35)" },
  headerInner: { width: "100%", maxWidth: 620, alignSelf: "center", paddingHorizontal: space(5), gap: space(4) },
  headerTop: { flexDirection: "row", alignItems: "flex-start", gap: space(3) },
  title: { fontFamily: font.display, fontSize: 30, lineHeight: 34, color: "#FFFFFF", letterSpacing: -0.4, ...web({ textShadow: "0 1px 8px rgba(0,0,0,0.35)" } as any) },
  titleSub: { fontFamily: font.body, fontSize: 14, color: "#FFFFFF", marginTop: 4 },
  receipt: { height: 44, borderRadius: radius.btn, backgroundColor: "#FFFFFF", flexDirection: "row", alignItems: "center", gap: 6, paddingLeft: 12, paddingRight: 16 },
  receiptPlus: { fontFamily: font.bodyBold, fontSize: 22, lineHeight: 24, color: "#12201A", marginTop: -2 },
  receiptText: { fontFamily: font.bodyBold, fontSize: 14, color: "#12201A" },
  check: { backgroundColor: "#FFFFFF", borderRadius: 22, padding: space(4), gap: space(3) },
  checkQ: { fontFamily: font.bodyBold, fontSize: 16, color: color.text },
  checkWhy: { fontFamily: font.body, fontSize: 12, color: "#56645C", marginTop: 2 },
  later: { fontFamily: font.bodyBold, fontSize: 13, color: "#3E4B44" },
  arrowBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: radius.btn},
  qArrowText: { fontFamily: font.bodyBold, fontSize: 26, lineHeight: 28, marginTop: -3 },
  ansWas: { borderWidth: 2.5, borderColor: color.text },
  ansHaveWas: { borderWidth: 2.5, borderColor: "#0B4A30" },
  doneBar: { flexDirection: "row", alignItems: "center", height: 48, borderRadius: 22, backgroundColor: "#E4F4EA", paddingHorizontal: 2 },
  doneBarText: { flex: 1, fontFamily: font.body, fontSize: 14, color: "#0B4A30" },
  allGone: { minHeight: 48, borderRadius: 14, marginTop: space(2), marginBottom: space(3), backgroundColor: "#DCEFE3", alignItems: "center", justifyContent: "center" },
  allGoneText: { fontFamily: font.bodyBold, fontSize: 15, color: "#0B4A30" },
  goneWrap: { marginTop: space(6), borderTopWidth: 1, borderTopColor: color.edge },
  goneHead: { minHeight: 52, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: space(1) },
  goneTitle: { fontFamily: font.bodyBold, fontSize: 14, color: "#3E4B44" },
  endBtn: { flex: 1, minHeight: 50, borderRadius: radius.btn, borderWidth: 1.5, borderColor: "#DCE6E0", backgroundColor: "#FFFFFF", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  endPlus: { fontFamily: font.bodyBold, fontSize: 20, lineHeight: 24, color: color.mint },
  endText: { fontFamily: font.bodyBold, fontSize: 15, color: color.text },
  goneChev: { fontFamily: font.bodyBold, fontSize: 20, color: "#3E4B44" },
  goneRow: { flexDirection: "row", alignItems: "center", gap: space(3), minHeight: 56, borderTopWidth: 1, borderTopColor: "#F1F4F2", paddingHorizontal: space(1) },
  goneName: { fontFamily: font.bodyBold, fontSize: 14, color: "#3E4B44" },
  goneWhen: { fontFamily: font.body, fontSize: 12, color: "#6B7871" },
  goneBack: { fontFamily: font.bodyBold, fontSize: 13, color: color.mint },
  segs: { flexDirection: "row", gap: 4 },
  seg: { flex: 1, height: 4, borderRadius: 2 },
  ans: { flex: 1, height: 46, borderRadius: radius.btn, alignItems: "center", justifyContent: "center" },
  ansGone: { borderWidth: 1.5, borderColor: "#C9D3CD", backgroundColor: "#FFFFFF" },
  ansGoneText: { fontFamily: font.bodyBold, fontSize: 15, color: color.text },
  ansHave: { backgroundColor: color.mint },
  ansHaveText: { fontFamily: font.bodyBold, fontSize: 15, color: "#FFFFFF" },
  switch: { flexDirection: "row", backgroundColor: "#F1F6F3", borderRadius: 22, padding: 4, gap: 4 },
  switchBtn: { flex: 1, height: 40, borderRadius: radius.btn, alignItems: "center", justifyContent: "center" },
  switchOn: { backgroundColor: "#FFFFFF" },
  switchText: { fontFamily: font.bodyBold, fontSize: 14, color: "#3E4B44" },
  card: { borderRadius: 26, overflow: "hidden" },
  cardHero: { height: 130, backgroundColor: "#12201A", overflow: "hidden" },
  heroShade: { backgroundColor: Platform.OS === "web" ? "transparent" : "rgba(0,0,0,0.3)" },
  cardHeroText: { position: "absolute", left: space(4), right: 64, bottom: space(3) },
  cardTitle: { fontFamily: font.display, fontSize: 22, lineHeight: 27, color: "#FFFFFF" },
  cardSub: { fontFamily: font.body, fontSize: 13, color: "#FFFFFF", marginTop: 2 },
  close: { position: "absolute", top: 10, right: 10, width: 44, height: 44, borderRadius: radius.btn, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  closeX: { fontFamily: font.bodyBold, fontSize: 16, color: color.text },
  smallHead: { fontFamily: font.bodyBold, fontSize: 12, letterSpacing: 0.6, textTransform: "uppercase", color: "#56645C", marginTop: space(1) },
  tiles: { flexDirection: "row", flexWrap: "wrap", gap: space(3) },
  tile: { width: "47%", flexGrow: 1, borderWidth: 1, borderColor: "#E6ECE8", backgroundColor: "#FFFFFF", borderRadius: 22, overflow: "hidden" },
  tileTop: { height: 96, backgroundColor: "#12201A", overflow: "hidden", position: "relative" },
  tileName: { fontFamily: font.bodyBold, fontSize: 15, color: color.text },
  tileSub: { fontFamily: font.body, fontSize: 12, color: "#56645C" },
  count: { position: "absolute", top: 8, right: 8, minWidth: 26, height: 26, borderRadius: 13, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
  countText: { fontFamily: font.bodyBold, fontSize: 12, color: color.text },
  row: { flexDirection: "row", alignItems: "center", gap: space(3), minHeight: 64, paddingVertical: space(2), borderBottomWidth: 1 },
  nameLine: { flexDirection: "row", alignItems: "center", gap: 6, minWidth: 0 },
  rowName: { flexShrink: 1, fontFamily: font.bodyBold, fontSize: 15, color: color.text },
  rowSub: { fontFamily: font.body, fontSize: 12, color: "#3E4B44" },
  rowDue: { fontFamily: font.bodyBold, fontSize: 12 },
  tag: { flexShrink: 0, fontFamily: font.bodyBold, fontSize: 11, color: "#3E4B44", borderWidth: 1, borderColor: "#C9D3CD", borderRadius: 7, paddingHorizontal: 6, overflow: "hidden" },
  qty: { width: 36, height: 36, borderRadius: radius.btn, borderWidth: 1.5, borderColor: "#C9D3CD", backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  qtyText: { fontFamily: font.bodyBold, fontSize: 14, color: color.text },
  line: { position: "absolute", left: 8, top: 12, bottom: 24, width: 2, backgroundColor: "#E8A33D" },
  node: { position: "absolute", left: -24, top: 4, width: 14, height: 14, borderRadius: 7, borderWidth: 3, borderColor: "#FFFFFF" },
  dayHead: { fontFamily: font.bodyBold, fontSize: 16, marginBottom: space(2) },
  dayCount: { fontFamily: font.bodyBold, fontSize: 13, color: "#56645C" },
  dayCard: { flexDirection: "row", alignItems: "center", gap: space(3), paddingVertical: space(2.5), paddingLeft: space(2.5), paddingRight: space(3), borderRadius: 18 },
  accent: { width: 6, height: 34, borderRadius: 3 },
  allTitle: { fontFamily: font.bodyBold, fontSize: 18, color: color.text, letterSpacing: -0.2 },
  allSub: { fontFamily: font.body, fontSize: 12, color: "#56645C", marginTop: 1 },
  arrow: { width: 40, height: 40, borderRadius: radius.btn, alignItems: "center", justifyContent: "center", borderWidth: 1.5 },
  arrowOn: { backgroundColor: "#12201A", borderColor: "#12201A" },
  arrowOff: { backgroundColor: "#FFFFFF", borderColor: "#DCE4DF" },
  arrowText: { fontFamily: font.bodyBold, fontSize: 22, lineHeight: 24, marginTop: -2 },
  gridQty: { position: "absolute", right: 6, bottom: 6, minWidth: 24, height: 24, borderRadius: 12, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center", paddingHorizontal: 5 },
  gridQtyText: { fontFamily: font.bodyBold, fontSize: 12, color: color.text },
  gridName: { fontFamily: font.bodyBold, fontSize: 13, lineHeight: 16, color: color.text },
  gridDue: { fontFamily: font.bodyBold, fontSize: 12 },
  dots: { flexDirection: "row", justifyContent: "center", gap: 5 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#C9D3CD" },
  dotOn: { width: 18, backgroundColor: "#12201A" },
});
