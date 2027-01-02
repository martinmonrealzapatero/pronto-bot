// A photo for every food, never an icon (Martin, 26 Dec). Two layers around the exact photos in
// kitchen.tsx (photoFor):
//  1. MADE: dishes, drinks and products whose name mentions an ingredient that isn't what you see
//     (aubergine parmigiana, jam, almond drink, black pepper). They come before the exact match.
//  2. byType: nothing matched, so a photo of that type of food (sesame rolls show bread rolls).
// Keys are folders in the public "photos" bucket. The first rule that fits wins, so order matters.
import type { Item } from "./api";
import { emoji } from "./food";

const i = (k: string) => `ingredients/${k}`;
const f = (k: string) => `foods/${k}`;

const MADE: [RegExp, string][] = [
  // Not food, or used in tiny amounts.
  [/\b(dog|cat|pet) (food|treats?|biscuits?)|cibo per (cani|gatti)/i, f("pet_food")],
  [/supplement|integrator|\bvitamins?\b|melatonin|collagen/i, f("supplements")],
  [/bicarbonat|baking (soda|powder)|\blievito\b|\byeast\b/i, f("baking_soda")],
  [/baby food|omogeneizzat|homogeni[sz]ed/i, f("baby_food")],
  [/(black|white|ground) pepper\b|peppercorn|^\s*pepper\s*$|pepe nero|^\s*pepe\s*$/i, i("black_peppercorns")],
  [/^\s*((fine|coarse|sea|table|rock|kosher|flaky|iodised|a pinch of) )*salt( (and|&) pepper)?\s*$|^\s*sale\b/i, f("salt")],
  [/curry (powder|paste)|garam masala|spice mix|mixed spices|\bspices\b|paprika(?!.*(crisp|chip))|seasoning|\bspezie\b/i, f("spices")],
  [/chil+i flakes/i, i("dried_chilli_flakes")],
  // Sweet things.
  [/chocolate (ice ?cream|gelato)|gelato al cioccolat/i, i("chocolate_ice_cream")], [/sorbet/i, i("raspberry_sorbet")], [/gelato|ice ?cream/i, i("vanilla_ice_cream")],
  [/tiramis/i, f("tiramisu")], [/panna ?cotta/i, f("panna_cotta")], [/pudding|budino|mousse|cr[eè]me caramel|custard/i, f("pudding")],
  [/quiche|torta (salata|rustica)|savou?ry (pie|tart)/i, f("quiche")],
  [/crostat|(jam|fruit) tart/i, f("crostata")], [/panettone/i, i("panettone")], [/pandoro|colomba|sponge cake|pan di spagna/i, i("sponge_cake")],
  [/(rice|corn) ?cakes?|gallett/i, i("rice_cakes")], [/cheesecake|\bcakes?\b(?! flour)|\btort[ae]\b|muffin|plum ?cake|merendin|brownie/i, f("cake")],
  [/cream-filled|[eé]clair|\bbign|cannol|pasticcin|sfogliatell|danish pastr|\bpastries\b/i, f("pastries")],
  [/cornett[oi]|croissant/i, i("croissants")],
  [/(cereal|granola|muesli|protein|energy|snack|nut|fruit) bars?\b|barrett/i, f("cereal_bar")],
  [/savoiard|lady ?finger/i, i("savoiardi")], [/biscott(?!at)|biscuit|cookie|frollin|\bwafer|digestive|shortbread/i, f("biscuits")],
  [/muesli|granola|cereals?\b|corn ?flakes/i, f("muesli")], [/porridge/i, f("porridge")],
  [/chicken nugget|nuggets?\b|popcorn chicken/i, f("chicken_nuggets")], [/pop ?corn/i, f("popcorn")],
  [/(chocolate|cocoa) (milk|drink)|latte (e|al) (cacao|cioccolat)/i, f("chocolate_milk")],
  [/chocolate chips|gocce di cioccolat/i, i("chocolate_chips")],
  [/nutella|(chocolate|hazelnut|gianduia) (hazelnut )?spread|crema (di nocciol|spalmabil)/i, i("chocolate_spread")],
  [/pralin|\bchocolates\b|rocher|cioccolatin/i, f("chocolates")], [/white chocolate|cioccolato bianco/i, i("white_chocolate")], [/chocolate|cioccolat/i, i("dark_chocolate")],
  [/^cocoa|cocoa powder|cacao (amaro|in polvere)/i, i("cocoa_powder")],
  [/\bcand(y|ies)\b|\bsweets\b|gumm(y|ies)|caramell[ea]|liquorice|liquirizia|marshmallow/i, f("sweets")],
  [/apricot (jam|preserve)|(marmellata|confettura) di albicocc/i, i("apricot_jam")], [/peach jam/i, i("peach_jam")], [/cherry jam|(marmellata|confettura) di cilieg/i, i("cherry_jam")],
  [/fig jam/i, i("fig_jam")], [/raspberry jam/i, i("raspberry_jam")], [/\bjam\b|marmellat|confettur|marmalade/i, i("strawberry_jam")],
  // Potatoes that aren't raw, and snacks.
  [/french fries|\bfries\b|oven chips|patat(e|ine) fritte/i, f("fries")], [/crisps|(potato|tortilla|corn|vegetable) chips|\bchips\b|nachos|patatine|pringles/i, f("crisps")],
  // Yogurt by flavour; other flavours show plain yogurt.
  [/smoothie|frullat|drink(ing|able) yogh?urt|yogurt da bere/i, f("smoothie")],
  [/(strawberr|fragol).*(yogh?urt|skyr|kefir)|(yogh?urt|skyr|kefir).*(strawberr|fragol)/i, f("strawberry_yogurt")],
  [/(raspberr|lampon).*(yogh?urt|skyr|kefir)|(yogh?urt|skyr|kefir).*(raspberr|lampon)/i, f("raspberry_yogurt")],
  [/(blueberr|mirtill|forest|berries|bosco|blackberr).*(yogh?urt|skyr|kefir)|(yogh?urt|skyr|kefir).*(blueberr|mirtill|forest|berries|bosco|blackberr)/i, f("blueberry_yogurt")],
  [/(mango|passion|tropical|exotic).*(yogh?urt|skyr|kefir)|(yogh?urt|skyr|kefir).*(mango|passion|tropical|esotic)/i, f("mango_yogurt")],
  [/yogh?urt|skyr|\bkefir/i, i("natural_yogurt")],
  // Drinks.
  [/almond (milk|drink)|(latte|bevanda) (di |alla )?mandorl/i, i("almond_milk")], [/soy(a)? ?(milk|drink)|(latte|bevanda) (di |alla )?soia/i, i("soy_milk")],
  [/(oat|rice|hazelnut|coconut|spelt|plant|vegan)[- ](based )?(milk|drink)|(latte|bevanda) (di |d'|all'|al |alla )?(avena|riso|nocciol\w*|cocco|vegetale)/i, f("plant_milk")],
  [/iced? tea|\bt(h)?[eè] freddo|estath/i, f("iced_tea")],
  [/orange juice|succo (di |d')aranci|spremuta/i, i("orange_juice")], [/apple juice|succo di mela/i, i("apple_juice")], [/tomato juice|succo di pomodoro/i, i("tomato_juice")],
  [/carrot juice/i, i("carrot_juice")], [/pomegranate juice/i, i("pomegranate_juice")], [/lemon (juice|zest)|succo di limone/i, i("lemons")], [/lime juice/i, i("limes")],
  [/juice|\bsucc[oi]\b|\bnectar\b/i, f("fruit_juice")],
  [/\bcola\b|\bcoke\b|fanta\b|sprite\b|soft drink|aranciata|lemonade|limonata|chinotto|tonic water|energy drink/i, f("soft_drink")],
  [/\bcapers?\b|\bcapperi\b/i, f("capers")], [/gherkin|cetriolini|pickles\b/i, i("gherkins")],
  [/vinegar|\baceto\b/i, f("vinegar")],
  [/prosecco|spumante|champagne|sparkling wine|franciacorta/i, f("sparkling_wine")], [/red wine|vino rosso|chianti|barbera|nebbiolo|merlot|cabernet|montepulciano|lambrusco|\bvino\b(?!.*bianc)/i, f("red_wine")], [/\bwine\b|vino bianco/i, i("white_wine")],
  [/whisk|\brum\b|vodka|\bgin\b|liqueur|liquore|grappa|limoncello|aperol|campari|brandy|spirits/i, f("spirits")], [/\bbeer\b|\bbirra\b/i, i("wheat_beer")],
  [/^\s*((still|sparkling|mineral|natural|cold|warm|hot|boiling|tap|pasta|cooking) )*water\s*$|\bacqua\b/i, f("water")],
  [/\btea\b|\btè(?![a-z])|tisana|camomill/i, f("tea")],
  // Dishes and ready food.
  [/\b(cooked|steamed|boiled|saut[eé]ed|stir[- ]fried) (mixed )?(vegetables|veg|veggies)\b|(vegetables|verdur[ae]) ?\(?(cooked|steamed|cott[ae]|lessat[ae]|al vapore)/i, f("cooked_veg")],
  [/(uncooked|raw|frozen) (mixed )?(minestrone|vegetables)|minestrone mix|soffritto|(mixed|frozen mixed) (frozen )?vegetables|verdure miste/i, f("mixed_vegetables")],
  [/onigiri|rice triangle/i, f("onigiri")], [/sushi|\bmaki\b|nigiri|uramaki/i, f("sushi")], [/gyoza|dumpling|wonton/i, f("dumplings")], [/noodle|ramen|pad thai|\budon\b/i, f("noodles")],
  [/vellutat|velout|cream of|(pumpkin|carrot|squash) soup|crema di (zucca|verdur|carot)/i, f("cream_soup")], [/\bsoups?\b|zupp|minestr|ribollita/i, f("vegetable_soup")],
  [/\bcurry\b(?! leaves)|tikka masala|korma/i, f("curry")], [/(beef|meat|lamb|cooked) stew|\bstew\b|goulash|brasato|casserole/i, f("stew")],
  [/parmigiana di|(aubergine|eggplant) parmi?[gs]|\bparmigiana\b(?! regg)|moussaka/i, f("parmigiana")],
  [/lasagn[ae]\b(?! sheets)(?!.*fresh)|cannelloni|pasta al forno/i, f("lasagne")],
  [/pasta salad|insalata di pasta/i, f("pasta_salad")], [/(rice|farro|barley|couscous|quinoa|grain|spelt|bulgur) salad|vegetable couscous|insalata di (riso|farro|orzo|cous)/i, f("grain_salad")],
  [/fruit salad|macedonia|mixed fruit|fruit cup/i, f("fruit_salad")], [/risott/i, f("risotto")],
  [/tortell|raviol|cappellett|mezzelun|agnolott|margherite|fagottin|filled pasta/i, f("filled_pasta")], [/gnocchi(?!.*(sauce|salad))/i, f("gnocchi")],
  [/\bpizza\b(?! (dough|base|sauce))(?<!(pasta|impasto|base) (per )?pizza)/i, f("pizza")],
  [/frittat|omelett?e?\b/i, f("frittata")], [/arancin|croquett|crocchett|suppl[iì](?![a-z])/i, f("arancini")], [/fish (finger|stick)|bastoncini/i, f("fish_fingers")],
  [/breaded.*fish|fish.*breaded|(pesce|merluzzo) impanat/i, i("breaded_fish_fillets")], [/breaded|cotolett|impanat|schnitzel|cordon bleu/i, i("breaded_raw_schnitzel")],
  [/meatball|polpett/i, i("pork_meatballs")], [/falafel/i, f("falafel")],
  [/(veggie|vegan|vegetable|vegetarian|plant|soy|lentil|bean)[- ](based )?(burger|patt)|burger (vegetal|vegan|di soia)/i, f("plant_burger")], [/seitan/i, f("seitan")],
  [/burrito|fajita|(chicken|filled|kebab|tuna|salad) wrap/i, f("wrap")], [/sandwich(?!es? (bread|loaf))(?! (bread|loaf))|tramezzin/i, f("sandwich")],
  [/rotisserie|roast(ed)? (whole )?chicken(?! (wing|leg|thigh|breast))|pollo (arrosto|allo spiedo)/i, i("roasted_whole_chicken")],
  [/roast(ed)? (sliced )?(meat|beef)|roastbeef|sliced roast meat|arrosto/i, i("roast_beef")],
  [/\brag[uù](?![a-zù])|bolognese|meat sauce/i, f("meat_ragu")], [/carbonara|b[eé]chamel|besciamell|alfredo|cream sauce/i, f("cream")],
  [/ketchup/i, f("ketchup")], [/tahin/i, f("tahini")],
  [/(grilled|griglia).*(vegetable|aubergine|courgette|pepper|artichoke|verdur|melanzan|zucchin|peperon|carciof)|(verdure|melanzane|zucchine|peperoni|carciofi) (alla griglia|grigliat)/i, f("grilled_vegetables")],
  [/^(?!.*(graham|cheese)).*\bcrackers?\b/i, i("water_crackers")],
  [/sun-?dried tomato|pomodori secchi/i, i("sun_dried_tomatoes_in_oil")], [/tuna (chunks |fillets? )?in |(canned|tinned) tuna|tonno (in scatola|sott|all)/i, f("tuna_tin")],
  [/(seed|sunflower|vegetable|rapeseed|peanut) oil|olio di semi/i, i("sunflower_oil")], [/(unsalted|sweet-cream|salted) .*butter/i, f("butter")],
  // Raw foods whose name points at the wrong photo.
  // "Veal liver" showed a raw steak (Martin, 1 Jan). Not a sausage, a pâté or a finished dish.
  [/^(?!.*(sausage|p[aâ]t[eé]|spread|cooked|breaded|\boil\b|cipoll|onion|\b(with|and|con|e|alla|al)\b)).*\b(livers?|fegat(o|ini|elli))\b/i, f("liver")],
  // Sausage is what you see, whatever flavours it: "Fennel sausage" showed fennel (Martin, 31 Dec).
  // Only when the sausage is the food: a stew or pasta with sausage isn't raw sausages.
  [/^(?!.*(smoked|cured|cooked|dried|dry |chorizo|venison|vegan|vegetarian|veggie|plant|wurstel|würstel|frankfurt|\b(with|and|e|con)\b.*(sausage|salsicc))).*\b(sausages?|salsicc[a-z]*)( (al|alla|di|ai) [a-zà-ù ]+)?\s*$/i, i("bratwurst")],
  [/\b(netted |cantaloupe )?melons?\b(?!.*pan)|\bmelone\b/i, i("charentais_melon")], [/butter beans|white beans/i, i("cannellini_beans")], [/(baby|mixed|salad) (salad )?(leaves|leaf)|insalatina|misticanza/i, f("baby_leaves")], [/lamb.s lettuce|songino|valerianella/i, i("lamb_s_lettuce")], [/iceberg/i, i("iceberg_lettuce")], [/broad beans|\bfave\b/i, i("fava_beans")],
  [/(white|green)( seedless)? grapes|uva bianca/i, i("ripe_green_table_grapes")],
  [/date tomato/i, i("cherry_tomatoes")], [/swordfish|pesce spada/i, f("swordfish")], [/rabbit|coniglio/i, f("rabbit")],
  [/(yellow|gold(en)?|sun ?gold) kiwi|kiwi\w* (gold|giall)/i, f("yellow_kiwi")],
  [/chicken (legs?|thighs?|drumsticks?|pieces)|cosce di pollo|sovracosc/i, f("poultry_pieces")],
  [/anchovy paste|pasta d'acciug/i, i("anchovy_fillets")], [/fresh (raw )?anchov|alici fresche/i, f("fresh_anchovies")],
  [/cooked ham|prosciutto cotto/i, i("cooked_ham")], [/prosciutto(?!.*(pasta|pizza))|parma ham/i, i("prosciutto_crudo")], [/cold cuts|cured meats|affettat|\bsalumi\b/i, f("cold_cuts")],
  [/(burger|sesame) (buns?|rolls?)|panini.*sesam/i, i("sesame_buns")], [/(?<!(spring|swiss|sausage) )\brolls?\b|\bpanini?\b|michett|rosett[ae]\b|(?<!hot cross )\bbuns?\b/i, f("bread_rolls")],
  [/sandwich (loaf|bread)|pan ?carr|pan ?bauletto/i, f("sliced_bread")], [/dough ball|bakery dough/i, f("pizza_dough")],
  [/spreadable cheese|cheese spread/i, i("cream_cheese")], [/aged hard cheese/i, f("parmesan")], [/\bstock\b|broth|\bbrodo\b|bouillon/i, f("stock")],
];

// By type, for what's left: the kind of food comes from the same rules that used to pick the icon
// (the receipt's own choice, then the name, then the food group).
const BY_TYPE: Record<string, string> = {
  "🥣": i("natural_yogurt"), "🧃": f("fruit_juice"), "🍯": i("honey"), "🍲": f("vegetable_soup"), "🍕": f("pizza"), "🥙": i("flour_tortillas"), "🫓": i("flour_tortillas"),
  "🥐": i("croissants"), "🍪": f("biscuits"), "🍫": i("dark_chocolate"), "🍨": i("vanilla_ice_cream"), "🍰": f("cake"), "🌿": i("parsley"), "🌱": f("plant_burger"),
  "🥛": i("milk"), "🥚": i("eggs"), "🧈": f("butter"), "🍝": f("dry_pasta"), "🧀": f("hard_cheese"), "🍄": i("mushrooms"), "🥓": f("cold_cuts"), "🍗": f("poultry_pieces"),
  "🥩": f("raw_meat"), "🦐": i("prawns"), "🦪": i("mussels"), "🦑": i("squid"), "🐟": f("white_fish"), "🍚": i("rice"), "🍞": i("bread"), "🫘": i("cannellini_beans"),
  "🌾": i("bulgur"), "🫛": i("peas"), "🎃": i("pumpkin"), "🥬": f("baby_leaves"), "🍅": i("tomatoes"), "🥕": i("carrots"), "🥒": i("cucumber"), "🌶️": i("chilli_peppers"),
  "🫑": i("bell_peppers"), "🥦": i("broccoli"), "🥔": i("potatoes"), "🧅": i("onions"), "🧄": i("garlic"), "🍆": i("aubergines"), "🌽": i("sweetcorn"), "🫒": i("green_olives"),
  "🥑": i("hass_avocados"), "🥭": i("mango"), "🥝": i("kiwi"), "🍍": i("pineapple"), "🥥": i("coconut"), "🍉": i("watermelon"), "🍈": i("charentais_melon"), "🍒": i("cherries"),
  "🍑": i("peaches"), "🍎": i("apples"), "🍌": i("bananas"), "🍊": i("oranges"), "🍋": i("lemons"), "🫐": i("blueberries"), "🍓": i("strawberries"), "🍇": i("grapes"),
  "🍐": i("pears"), "🍷": f("red_wine"), "🍺": i("wheat_beer"), "💧": f("water"), "☕": i("coffee"), "🍵": f("tea"), "🧂": f("salt"), "🥜": f("mixed_nuts"),
  "🥨": i("water_crackers"), "🍿": f("crisps"), "🍘": i("rice_cakes"), "🍽️": f("ready_meal"),
};
const LEFT: [RegExp, string][] = [
  [/basil sauce/i, f("pesto")], [/(fish|worcester\w*|teriyaki|oyster|hoisin|ponzu|dark) sauce|tamari/i, f("soy_sauce")],
  [/\bcream\b|cr[eè]me fra|\bpanna\b/i, f("cream")], [/flour|starch|farina|fecola|amido|maizena/i, i("wheat_flour")], [/sugar|zucchero|sweetener/i, i("white_sugar")],
  [/pine nut|pinoli/i, i("roasted_pine_nuts")], [/cinnamon|cannella/i, i("cinnamon_sticks")], [/vanilla|vaniglia/i, i("vanilla_pods")], [/nutmeg|noce moscata/i, i("nutmeg")],
  [/oregano|origano|cumin|coriander powder|za'?atar|herbes|dried herbs/i, f("spices")], [/anchov|acciug|\balici\b/i, i("anchovy_fillets")],
  [/\bham\b/i, i("cooked_ham")], [/tortilla|\bpitt?a\b/i, i("flour_tortillas")],
];
const SAUCE = /sugo|salsa|sauce|condiment/i;

export function madeKey(name: string): string | null {
  for (const [re, k] of MADE) if (re.test(name)) return k;
  return null;
}
export function typeKey(it: Item): string {
  if (/\boil\b|\bolio\b/i.test(it.name)) return i(/seed|sunflower|semi|girasole/i.test(it.name) ? "sunflower_oil" : "olive_oil");
  for (const [re, k] of LEFT) if (re.test(it.name)) return k;
  if (SAUCE.test(it.name)) return f("passata");
  if (/salad|insalat/i.test(it.name)) return f("salad_leaves");
  const e = emoji(it);
  if (it.group === "fresh_pasta" && (e === "🍝" || !BY_TYPE[e])) return f("fresh_pasta");
  return BY_TYPE[e] ?? f("groceries");
}
