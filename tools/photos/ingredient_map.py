# Builds tavola-app/src/lib/ingredient-photos.ts: which item names get which
# ingredient photo. English names come from the photo list; Italian names
# (Esselunga receipts) are written by hand below. Longest name first, so
# "cherry tomatoes" wins over "tomatoes".
import json, re, sys

M = json.load(open(sys.argv[1]))
KEYS = {m["key"][4:] for m in M}

# Italian names, as regex fragments (matched as whole words, case-insensitive).
IT = {
    "apples": r"mel[ae]", "pears": r"per[ae]", "bananas": r"banan[ae]", "oranges": r"arance?", "lemons": r"limon[ei]",
    "limes": r"lime", "mandarins": r"mandarin[ei]|clementin[ae]", "grapefruit": r"pompelm[io]", "grapes": r"uva",
    "strawberries": r"fragol[ae]", "raspberries": r"lampon[ei]", "blueberries": r"mirtill[io]", "blackberries": r"mor[ae] di rovo",
    "cherries": r"cilieg[ie]e?", "peaches": r"pesc[ah]e", "nectarines": r"nettarin[ae]|pesche noci", "apricots": r"albicocc[ah]e",
    "plums": r"susin[ae]|prugn[ae]", "prunes": r"prugne secche", "figs": r"fich[io]", "kiwi": r"kiwi", "pineapple": r"ananas",
    "mango": r"mango", "papaya": r"papaya", "watermelon": r"anguri[ae]|cocomer[oi]", "melon": r"melon[ei]",
    "pomegranate": r"melagran[ae]", "persimmon": r"cach[io]|kaki", "dates": r"dattero|datteri", "coconut": r"cocco",
    "avocado": r"avocado", "chestnuts": r"castagn[ae]", "walnuts": r"noci", "hazelnuts": r"nocciol[ae]", "almonds": r"mandorl[ae]",
    "pistachios": r"pistacch[io]", "peanuts": r"arachid[ie]|noccioline", "cashews": r"anacardi", "pine": r"", "raisins": r"uvett[ae]|uva passa",
    "tomatoes": r"pomodor[io]", "cherry_tomatoes": r"pomodorin[io]|ciliegin[io]|datterin[io]", "roma_tomatoes": r"pomodori? san marzano|perin[io]",
    "potatoes": r"patat[ae]", "sweet_potatoes": r"patat[ae] dolc[ie]|patate americane", "carrots": r"carot[ae]",
    "onions": r"cipoll[ae]", "red_onions": r"cipoll[ae] ross[ae]|cipolla di tropea", "spring_onions": r"cipollott[io]",
    "shallots": r"scalogn[io]", "garlic": r"aglio", "leeks": r"porr[io]", "celery": r"sedano", "celeriac": r"sedano rapa",
    "fennel": r"finocchi|finocchio", "courgettes": r"zucchin[ae]", "aubergines": r"melanzan[ae]", "cucumber": r"cetriol[io]",
    "bell_peppers": r"peperon[ei]", "chilli_peppers": r"peperoncin[io]", "pumpkin": r"zucca", "butternut_squash": r"zucca butternut",
    "broccoli": r"broccol[io]", "cauliflower": r"cavolfior[ei]", "romanesco_broccoli": r"cavolo romanesco|broccolo romanesco",
    "savoy_cabbage": r"verza|cavolo verza", "white_cabbage": r"cavolo cappuccio( bianco)?", "red_cabbage": r"cavolo cappuccio rosso|cavolo rosso",
    "brussels_sprouts": r"cavolini di bruxelles", "kale": r"cavolo riccio", "tuscan_kale": r"cavolo nero", "spinach": r"spinac[ih]",
    "swiss_chard": r"bietol[ae]|erbett[ae]", "lettuce": r"lattug[ah]", "iceberg_lettuce": r"iceberg", "romaine_lettuce": r"lattuga romana|romana",
    "lamb_s_lettuce": r"valerian[ae]|songino|soncino", "radicchio": r"radicchio", "belgian_endive": r"indivia belga",
    "watercress": r"crescione", "asparagus": r"asparag[io]", "artichokes": r"carciof[io]", "artichoke_hearts": r"cuori di carciofo",
    "green_beans": r"fagiolin[io]", "peas": r"pisell[io]", "fava_beans": r"fav[ae]", "mushrooms": r"fungh[io]|champignon",
    "porcini_mushrooms": r"porcin[io]", "radishes": r"ravanell[io]", "turnips": r"rap[ae]", "beetroot": r"barbabietol[ae]",
    "sweetcorn": r"mais", "okra": r"okra", "ginger": r"zenzero", "rhubarb": r"rabarbaro",
    "basil": r"basilico", "parsley": r"prezzemolo", "rosemary": r"rosmarino", "sage": r"salvia", "thyme": r"timo", "mint": r"menta",
    "dill": r"aneto", "coriander": r"coriandolo", "chopped_chives": r"erba cipollina", "bay_leaves": r"allor[oi]",
    "eggs": r"uov[ao]", "milk": r"latte", "natural_yogurt": r"yogurt (bianco|naturale|intero)", "mozzarella": r"mozzarell[ae]|fior di latte",
    "burrata": r"burrat[ae]", "ricotta": r"ricotta", "pecorino": r"pecorino", "gorgonzola": r"gorgonzola", "fontina": r"fontina",
    "emmental": r"emmental|emmenthal", "gruyere": r"gruy[eè]re", "gouda": r"gouda", "caciocavallo": r"caciocavallo",
    "goat_cheese": r"formaggio di capra|caprino", "cream_cheese": r"formaggio spalmabile|philadelphia", "quark_fresh_cheese": r"quark",
    "paneer": r"paneer", "raclette_cheese": r"raclette", "roquefort": r"roquefort", "manchego": r"manchego",
    "prosciutto_crudo": r"prosciutto crudo|crudo di parma|san daniele", "cooked_ham": r"prosciutto cotto", "speck_alto_adige": r"speck",
    "whole_salami": r"salame", "turkey_breast": r"petto di tacchino|fesa di tacchino", "turkey_ham": r"tacchino arrosto",
    "ground_beef": r"macinat[ao]( di manzo| di bovino)?", "beef_steak": r"bistecc[ah]e?|fettin[ae] di manzo", "roast_beef": r"roast ?beef",
    "veal_cutlets": r"scaloppin[ae]|fettin[ae] di vitello", "veal_shanks": r"ossobuc[oh]i?", "pork_ribs": r"costin[ae] di maiale|puntin[ae]",
    "pork_loin_roast": r"lonza|arista", "lamb_chops": r"costolett[ae] di agnello", "duck_breast": r"petto d'anatra|petto di anatra",
    "chicken_wings": r"ali di pollo|alette di pollo", "roasted_whole_chicken": r"pollo arrosto", "bratwurst": r"bratwurst|wurstel|würstel",
    "smoked_salmon": r"salmone affumicato", "salmon_fillet": r"filett[io] di salmone|salmone", "tuna_steak": r"tonno fresco|trancio di tonno",
    "sea_bream": r"orat[ae]", "prawns": r"gamber[io]|mazzancoll[ae]", "squid": r"calamar[io]", "mussels": r"cozz[ae]", "clams": r"vongol[ae]",
    "scallops": r"capesant[ae]", "hake_fish": r"nasell[io]|merluzz[io]", "red_mullet": r"triglia|triglie", "frozen_fish_fillets": r"filetti di pesce surgelat[io]",
    "anchovy_fillets": r"filetti di acciughe|alici sott'olio|acciughe", "smoked_mackerel": r"sgombro affumicato", "octopus": r"",
    "bread": r"pane", "sliced_white_bread": r"pan ?carr[eè]|pane in cassetta", "wholemeal_bread": r"pane integrale", "rye_bread": r"pane di segale",
    "focaccia_bread": r"focacci[ae]", "ciabatta": r"ciabatt[ae]", "baguette": r"baguette|filone", "breadsticks": r"grissin[io]",
    "croissants": r"cornett[io]|croissant", "panettone": r"panettone", "savoiardi": r"savoiardi", "taralli": r"taralli|tarallini",
    "pizza_dough": r"pasta per pizza|impasto per pizza", "pita_bread": r"pita", "flour_tortillas": r"tortill[ae]|piadin[ae]",
    "fresh_lasagna_sheets": r"lasagne fresche|sfoglia per lasagne", "lasagne_sheets": r"lasagne", "gnocchi": r"gnocch[io]",
    "ravioli": r"ravioli", "fettuccine": r"fettuccine|tagliatelle", "penne": r"penne", "rigatoni": r"rigatoni", "fusilli": r"fusilli",
    "farfalle": r"farfalle", "spaghetti": r"spaghett[io]", "paccheri_pasta": r"paccheri", "ditalini": r"ditalini", "macaroni": r"maccheroni",
    "rice": r"riso", "basmati_rice": r"riso basmati|basmati", "brown_rice": r"riso integrale", "wild_rice": r"riso selvaggio",
    "couscous": r"cous ?cous", "bulgur": r"bulgur", "quinoa": r"quinoa", "oats": r"fiocchi d'avena|avena", "polenta": r"polenta",
    "wheat_flour": r"farina( 00| 0| di grano)?", "semolina": r"semola", "chickpeas": r"ceci", "cannellini_beans": r"cannellini",
    "borlotti_beans": r"borlotti", "kidney_beans": r"fagioli rossi", "black_beans": r"fagioli neri", "brown_lentils": r"lenticchie",
    "red_lentils": r"lenticchie rosse", "soybeans": r"soia", "tofu": r"tofu", "hummus": r"hummus",
    "olive_oil": r"olio (extra ?vergine|d'oliva|di oliva|evo)", "sunflower_oil": r"olio di semi di girasole|olio di girasole",
    "green_olives": r"olive verdi", "black_olives": r"olive nere", "honey": r"miele", "white_sugar": r"zucchero", "brown_sugar": r"zucchero di canna",
    "icing_sugar": r"zucchero a velo", "cocoa_powder": r"cacao( amaro)?", "dark_chocolate": r"cioccolato fondente", "white_chocolate": r"cioccolato bianco",
    "chocolate_spread": r"nutella|crema spalmabile", "peanut_butter": r"burro di arachidi", "maple_syrup": r"sciroppo d'acero",
    "strawberry_jam": r"confettura di fragol[ae]|marmellata di fragol[ae]", "apricot_jam": r"confettura di albicocc[ah]e|marmellata di albicocc[ah]e",
    "coffee": r"caff[eè]", "orange_juice": r"succo d'arancia|spremuta", "apple_juice": r"succo di mela", "white_wine": r"vino bianco",
    "sauerkraut": r"crauti", "gherkins": r"cetriolini", "sun_dried_tomatoes": r"pomodori secchi", "capers": r"",
    "saffron": r"zafferano", "nutmeg": r"noce moscata", "cinnamon_sticks": r"cannella", "cloves": r"chiodi di garofano",
    "black_peppercorns": r"pepe nero", "pink_himalayan_salt": r"sale rosa", "vanilla_pods": r"vaniglia", "star_anise": r"anice stellato",
    "sesame_seeds": r"sesamo", "chia_seeds": r"semi di chia", "flax_seeds": r"semi di lino", "sunflower_seeds": r"semi di girasole",
    "pumpkin_seeds": r"semi di zucca", "mascarpone": r"", "cream": r"", "soy_milk": r"latte di soia|bevanda di soia", "almond_milk": r"latte di mandorla|bevanda di mandorla",
    "rice_cakes": r"gallett[ae] di riso", "vanilla_ice_cream": r"gelato alla vaniglia", "mashed_potatoes": r"pur[eè] di patate",
    "frozen_peas": r"pisell[io] surgelat[io]", "frozen_green_beans": r"fagiolini surgelati", "frozen_strawberries": r"fragole surgelate",
    "hard_boiled_eggs": r"uova sode", "quail_eggs": r"uova di quaglia", "smoked_ham": r"prosciutto affumicato",
    "pancetta": r"", "zoodles": r"spaghetti di zucchine",
}
IT = {k: v for k, v in IT.items() if v and k in KEYS}
# Other everyday English names for the same food (Pronto shows English names).
EN = {
    "mandarins": r"clementines?|tangerines?|satsumas?", "courgettes": r"zucchini", "aubergines": r"eggplants?",
    "white_cabbage": r"cabbages?", "brown_lentils": r"lentils?", "wheat_flour": r"flour",
    "white_sugar": r"sugar", "cooked_ham": r"ham", "prosciutto_crudo": r"parma ham|raw ham|cured ham", "whole_salami": r"salami",
    "green_olives": r"olives?", "chilli_peppers": r"chill?i|chill?ies", "sweetcorn": r"corn", "prawns": r"shrimps?",
    "raw_seasoned_chicken_legs": r"chicken (?:legs?|drumsticks?)", "hake_fish": r"hake", "pork_loin_roast": r"pork loin",
    "smoked_salmon": r"smoked salmon",
    "kiwi": r"kiwi ?fruits?", "broccoli": r"broccoletti", "butternut_squash": r"butternut|squash", "bread": r"loaf",
}
assert set(EN) <= KEYS, set(EN) - KEYS

def en_pattern(name):
    w = re.sub(r"[^a-z0-9' ]+", " ", name.lower()).split()
    if not w: return None
    last = w[-1]
    # Singular and plural both match: courgette(s), tomato(es), berry/berries.
    if re.search(r"ies$", last) and len(last) > 4: tail = re.escape(last[:-3]) + "(?:y|ies)"
    elif re.search(r"(?:sh|ch|x|ss|o)es$", last): tail = re.escape(last[:-2]) + "(?:es)?"
    elif re.search(r"[^su]s$", last) and len(last) > 3: tail = re.escape(last[:-1]) + "s?"
    elif re.search(r"[^aeiou]y$", last): tail = re.escape(last[:-1]) + "(?:y|ies)"
    elif re.search(r"(?:sh|ch|x|s|o)$", last): tail = re.escape(last) + "(?:es|s)?"
    else: tail = re.escape(last) + "s?"
    return r"\b" + r"\s+".join([re.escape(x) for x in w[:-1]] + [tail]) + r"\b"

rows = []
for m in M:
    k = m["key"][4:]
    p = en_pattern(m["ingredient"])
    if p: rows.append((len(m["ingredient"]), p, k))
    if k in IT: rows.append((max(len(a) for a in IT[k].split("|")), r"\b(?:" + IT[k] + r")\b", k))
    if k in EN: rows.append((max(len(a) for a in EN[k].split("|")), r"\b(?:" + EN[k] + r")\b", k))
rows.sort(key=lambda r: -r[0])
for _, p, _ in rows: re.compile(p)

out = ["// Generated by tools/photos/ingredient_map.py from the ingredient photo set",
       "// (ChatGPT collection, checked 18 Dec 2026). The longest match wins. Photos live in",
       "// the photos bucket at ingredients/<key>/{t,s,m}.jpg; credits in tools/photos/ingredients-library.json.",
       "export const INGREDIENT_PHOTOS: [RegExp, string][] = ["]
for _, p, k in rows:
    out.append(f"  [/{p.replace('/', r'\/')}/i, {json.dumps(k)}],")
out.append("];")
open(sys.argv[2], "w").write("\n".join(out) + "\n")
print(len(rows), "patterns,", len(IT), "with Italian names")
