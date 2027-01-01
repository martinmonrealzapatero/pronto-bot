#!/usr/bin/env python3
"""Full recipes: amounts per person, step cards and one version per kitchen tool (Martin, 30 Dec 2026).
The short text files NN.txt in this folder are the source; this checks them and writes ../full.json.
    python3 -I supabase/recipes/full/compile.py [NN]      (NN: show errors of one batch only)

  # recipe-id
  = rice 60g, chilli 1 pinch            amounts for ONE person that differ from the usual (USUAL below)
  Title > food, food > pan medium: text || pot low: text      at most 2 parts; foods that go in now
  @OA Title > ...                       only for these tools: O oven, A air fryer, H stovetop, M microwave, B blender, N no blender
Text shortcuts: ~rice ~pasta ~couscous ~potato ~toast ~flat (warm flatbread) (a whole part). "oven 200/25: ... {t}" gives the
oven temperature and minutes; the air fryer version is worked out (20 degrees lower, a fifth less time).
{tray} {dish}: the right thing for the oven or the air fryer basket.
"""
import glob, itertools, json, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__)); UP = os.path.dirname(HERE)
FOODS = {f["key"]: f for f in json.load(open(UP + "/foods.json"))["foods"]}
NEEDS = json.load(open(UP + "/equipment.json"))
RECIPES = {r["id"]: r for f in sorted(glob.glob(UP + "/batches/*.json")) + sorted(glob.glob(UP + "/new/*.json")) for r in json.load(open(f))["recipes"]}
NAMES = {"chestnuts": "Chestnuts", "endive": "Endive", "kale": "Kale", "parmesan": "Parmesan", "soft_cheese": "Soft cheese", "hard_cheese": "Hard cheese", "brie": "Brie", "scamorza": "Scamorza",
  "chicken_thighs": "Chicken thighs", "beef_steak": "Beef steak", "pork_loin": "Pork loin", "white_fish": "White fish", "tuna_steak": "Tuna steak", "surimi": "Surimi",
  "lamb": "Lamb", "meatballs": "Raw meatballs", "ham": "Cooked ham", "prosciutto": "Prosciutto", "pancetta": "Pancetta", "frankfurter": "Frankfurters", "fresh_pasta": "Fresh egg pasta",
  "filled_pasta": "Filled pasta", "flatbread": "Wraps or flatbread", "pastry": "Pastry", "passata": "Passata", "chopped_tomatoes": "Tinned tomatoes", "beans": "Beans", "white_wine": "White wine",
  "burger": "Beef burger", "salmon": "Salmon", "turkey": "Turkey", "veal": "Veal", "meat_skewers": "Meat skewers"}
name = lambda k: NAMES.get(k) or (FOODS[k]["label"] if k in FOODS else k[0].upper() + k[1:])
# For one person, as part of a main dish.
USUAL = dict(x.split("=") for x in """onion=0.5 garlic=1 clove|potato=200g|carrot=1|tomato=1|cherry_tomato=100g|courgette=0.5|bell_pepper=0.5|aubergine=0.5|mushroom=100g|salad_leaves=50g|rocket=30g|spinach=80g|broccoli=150g|cauliflower=150g
cucumber=0.5|celery=1 stick|leek=0.5|green_beans=100g|peas=80g|fennel=0.5|pumpkin=200g|cabbage=120g|lemon=0.5|apple=1|banana=1|orange=1|strawberries=100g|avocado=0.5|kiwi=1|basil=5 leaves|parsley=1 tbsp|asparagus=120g|artichoke=2|radicchio=80g|chard=120g
brussels_sprouts=120g|beetroot=100g|sweetcorn=80g|endive=1|kale=80g|radish=4|eggs=2|milk=100ml|butter=10g|yogurt=80g|greek_yogurt=80g|mozzarella=80g|parmesan=20g|pecorino=20g|ricotta=100g|mascarpone=40g|cream=50ml|soft_cheese=60g|gorgonzola=40g|hard_cheese=40g|feta=50g|brie=50g|scamorza=70g|cottage_cheese=100g|primo_sale=80g
chicken_breast=150g|chicken_thighs=180g|minced_beef=120g|beef_steak=150g|burger=1|pork_loin=150g|sausage=120g|turkey=140g|salmon=140g|white_fish=150g|prawns=120g|tuna_tin=80g|mussels=400g|clams=300g|squid=150g|octopus=150g|cuttlefish=150g|swordfish=150g|tuna_steak=150g|anchovies=120g|surimi=80g|whole_chicken=0.25|veal=140g|lamb=170g|rabbit=250g|pork_ribs=350g|meatballs=140g|meat_skewers=2|liver=130g|herring=70g|persimmon=1|pineapple=120g|chestnuts=50g|kimchi=60g|coconut_milk=120ml
ham=50g|prosciutto=40g|salami=40g|pancetta=40g|speck=40g|bresaola=50g|mortadella=50g|hummus=60g|olives=30g|smoked_salmon=60g|frankfurter=2|tofu=150g|tempeh=120g|seitan=120g|fresh_pasta=125g|filled_pasta=150g|gnocchi=200g|bread=70g|sliced_bread=2 slices|flatbread=1|pastry=70g|pizza_dough=250g|passata=120ml|chopped_tomatoes=200g|dry_pasta=90g|rice=75g|pesto=2 tbsp|chickpeas=120g|beans=120g|lentils=120g|couscous=70g
flour=1 tbsp|sugar=1 tsp|soy_sauce=1 tbsp|mayonnaise=1 tbsp|mustard=1 tsp|jam=1 tbsp|honey=1 tsp|stock=0.5 cube|tomato_paste=1 tbsp|vinegar=1 tbsp|white_wine=40ml|oats=50g|breadcrumbs=20g""".replace("onion=0.5 garlic", "onion=0.5|garlic").replace("\n", "|").split("|"))
# Extras the dish can't do without; every other extra (herbs, spices, nuts) is optional.
MUST = {"coconut milk": "120ml", "rice noodles": "70g", "glass noodles": "50g", "udon noodles": "200g", "soba noodles": "80g", "wheat noodles": "80g", "noodles": "80g", "polenta": "70g", "tahini": "1 tbsp", "peanut butter": "1 tbsp",
  "red curry paste": "1 tbsp", "green curry paste": "1 tbsp", "yellow curry paste": "1 tbsp", "massaman paste": "1 tbsp", "miso": "1 tbsp", "miso paste": "1 tbsp", "doenjang": "1 tbsp", "gochujang": "1 tbsp", "pearl barley": "60g", "brown rice": "75g",
  "rice paper": "3 sheets", "halloumi": "80g", "plantain": "1", "chickpea flour": "60g", "chestnuts": "50g", "baking powder": "0.5 tsp", "tamarind": "1 tsp", "chilli bean paste": "1 tsp"}
HERBS = {"mint", "dill", "thyme", "rosemary", "coriander", "sage", "tarragon", "marjoram", "chives", "oregano", "parsley"}
NUTS = {"walnuts", "peanuts", "pistachios", "almonds", "pine nuts", "pumpkin seeds", "sesame seeds", "sunflower seeds"}
def extra_usual(x):
    if x in MUST: return MUST[x]
    if x in HERBS: return "1 tsp"
    if x in NUTS: return "1 tbsp" if x != "sesame seeds" else "1 tsp"
    if x in ("spring onion", "spring onions"): return "1"
    if x in ("ginger",): return "1 cm piece"
    if x in ("fish sauce", "mirin", "kecap manis", "chilli sauce", "chilli oil", "sesame oil", "vinegar", "capers"): return "1 tsp"
    if x == "lime": return "0.5"
    if x == "olives": return "30g"
    if x in ("bay leaf", "bay leaves", "star anise", "cloves", "dried lime", "lemongrass"): return "1"
    return "1 pinch" if x in ("chilli", "saffron", "chilli flakes", "scotch bonnet", "nutmeg", "cardamom", "black pepper", "gochugaru", "allspice") else "0.5 tsp"
AMOUNT = re.compile(r"^(\d+(?:\.\d+)?)\s*(g|ml|cloves?|slices?|sticks?|leaves|tbsp|tsp|cubes?|pinch(?:es)?|cm piece|sheets?|handfuls?|sprigs?)?$")
def amount(s):
    m = AMOUNT.match(s.strip())
    if not m: raise ValueError(f"amount '{s}'")
    u = (m[2] or ""); u = {"cloves": "clove", "slices": "slice", "sticks": "stick", "cubes": "cube", "pinches": "pinch", "sheets": "sheet", "handfuls": "handful", "sprigs": "sprig"}.get(u, u)
    return float(m[1]), u
PLACES = {"pan", "pot", "oven", "air_fryer", "microwave", "tray", "bowl", "board", "grill", "blender", "plate", "none"}
HEATS = {"off", "low", "medium", "high", "oven"}
SHORT = {
  "rice": {"H": ("pot", "low", "Put the rice in a pot with twice as much water and a pinch of salt. Bring to the boil, put the lid on, turn the heat to low and cook about 12 minutes (check the packet, times vary), until the water is gone and the rice is soft."),
           "M": ("microwave", "high", "Put the rice in a deep microwave-safe bowl with twice as much water and a pinch of salt. Cover loosely and cook on full power about 12 minutes (check the packet, times vary), until the water is gone. Leave it to stand 3 minutes.")},
  "pasta": {"H": ("pot", "high", "Bring a pot of salted water to a full boil and cook the pasta about 10 minutes (check the packet, times vary). Keep half a cup of the cooking water, then drain.")},
  "couscous": {"H": ("bowl", "off", "Put the couscous in a bowl, pour over the same amount of boiling water, cover with a plate and leave about 5 minutes (check the packet, times vary). Loosen it with a fork."),
               },
  "potato": {"H": ("pot", "medium", "Cut the potatoes into 2 cm chunks. Cover with cold salted water, bring to the boil and cook about 15 minutes, until a knife slides in easily. Drain.")},
  "toast": {"H": ("pan", "medium", "Toast the bread in a dry pan about 2 minutes per side, until golden (a toaster works too)."),
            "O": ("oven", "oven", "Toast the bread on a rack in the oven at 200°C about 5 minutes, until golden (a toaster works too)."),
            "A": ("air_fryer", "high", "Toast the bread in the air fryer at 180°C about 3 minutes, until golden (a toaster works too).")},
  "flat": {"H": ("pan", "medium", "Warm the flatbread in a dry pan about 1 minute per side."), "O": ("oven", "oven", "Warm the flatbread in the oven for the last 3 minutes."), "A": ("air_fryer", "high", "Warm the flatbread in the air fryer about 1 minute."),
           "M": ("microwave", "high", "Warm the flatbread in the microwave about 20 seconds.")},
}
SHORT["couscous"]["M"] = SHORT["couscous"]["H"]
WORDS = [(r"\b(simmer)\b(?! \()", " (bubble gently on low heat)"), (r"\b(knead)\b(?! \()", " (press and fold with your hands)"), (r"\b(deglaze)\b", ""), (r"\b(fold)( in| through)\b(?! \()", " (turn over gently, don't stir hard)"),
  (r"\b(whisk)\b(?! \()", " (beat with a fork or whisk)"), (r"\b(baste)\b(?! \()", " (spoon the juices over)"), (r"\b(sear)\b(?! \()", " (brown quickly over high heat)")]
MEAT = {"liver": "The liver is cooked all the way through, with no pink in the middle.", "chicken_breast": "The chicken is white all the way through, with no pink, and its juices are clear.", "chicken_thighs": "The chicken has no pink near the bone and its juices are clear.", "whole_chicken": "The thickest part of the thigh has no pink and its juices are clear.",
  "turkey": "The turkey is white all the way through, with no pink.", "minced_beef": "The mince is brown all the way through, with no pink.", "beef_steak": "The beef is cooked through, with no pink inside.", "burger": "The burger is brown all the way through, with no pink.",
  "pork_loin": "The pork is cooked through, with no pink, and its juices are clear.", "sausage": "The sausage has no pink inside.", "pork_ribs": "The meat comes away from the bone easily, with no pink.", "veal": "The veal is cooked through, with no pink.", "lamb": "The lamb is cooked through, with no pink inside.",
  "rabbit": "The rabbit comes away from the bone easily, with no pink.", "meatballs": "Cut one meatball open: no pink inside.", "meat_skewers": "Cut the thickest piece open: no pink inside.",
  "salmon": "The salmon flakes easily with a fork and is the same light pink all the way through.", "white_fish": "The fish is white all the way through and flakes easily with a fork.", "prawns": "The prawns are pink and firm all the way through.", "mussels": "The mussels have opened. Throw away any that stay closed.",
  "clams": "The clams have opened. Throw away any that stay closed.", "squid": "The squid is white and firm all the way through.", "octopus": "A knife slides into the thickest part of the octopus easily.", "cuttlefish": "The cuttlefish is white all the way through and tender.",
  "swordfish": "The swordfish is the same colour all the way through and flakes easily.", "tuna_steak": "The tuna is the same light colour all the way through, with no red.", "anchovies": "The anchovies are white all the way through.", "eggs": "The egg whites and yolks are fully set."}
RAW = set(MEAT) - {"eggs"}
# Foods that bring the salt themselves (1 Jan 2027: goulash, keema and others never said to salt).
SALTY = re.compile(r"soy|parmesan|pecorino|feta|anchov|caper|olives|bacon|pancetta|prosciutto|miso|fish sauce|stock|\bham\b|pesto|oyster|speck|salami|bresaola|mortadella|smoked salmon|gorgonzola|halloumi|sausage|frankfurter|kimchi|gochujang|herring|doenjang|chilli bean|kecap|mussel|clam|hard cheese|scamorza", re.I)
UNDER = re.compile(r"\b(rare|runny|pink in the middle|slightly pink|soft[- ]boiled|medium[- ]rare|raw)\b", re.I)
OK_UNDER = re.compile(r"no longer (pink|raw)|not raw|no pink|raw (carrot|vegetable|cabbage|courgette|fennel|spinach|onion)", re.I)
# Words of every food, to catch a food in the text that isn't in the recipe.
import unicodedata
fold = lambda s: "".join(c for c in unicodedata.normalize("NFD", s.lower()) if not unicodedata.combining(c))
STEM = {"onion": ["onion"], "garlic": ["garlic"], "potato": ["potato"], "carrot": ["carrot"], "tomato": ["tomato"], "courgette": ["courgette"], "aubergine": ["aubergine"], "mushroom": ["mushroom"], "rocket": ["rocket"], "spinach": ["spinach"], "broccoli": ["broccoli"], "cauliflower": ["cauliflower"],
  "cucumber": ["cucumber"], "celery": ["celery"], "leek": ["leek"], "peas": ["peas"], "fennel": ["fennel"], "pumpkin": ["pumpkin"], "cabbage": ["cabbage"], "lemon": ["lemon"], "apple": ["apple"], "banana": ["banana"], "avocado": ["avocado"], "kiwi": ["kiwi"], "basil": ["basil"], "eggs": ["egg", "eggs"], "milk": ["milk"], "butter": ["butter"],
  "yogurt": ["yogurt"], "mozzarella": ["mozzarella"], "parmesan": ["parmesan"], "pecorino": ["pecorino"], "ricotta": ["ricotta"], "mascarpone": ["mascarpone"], "cream": ["cream"], "gorgonzola": ["gorgonzola"], "feta": ["feta"], "chicken": ["chicken"], "beef": ["beef"], "pork": ["pork"], "sausage": ["sausage"], "turkey": ["turkey"],
  "salmon": ["salmon"], "prawns": ["prawn"], "tuna": ["tuna"], "ham": ["ham"], "speck": ["speck"], "pancetta": ["pancetta"], "hummus": ["hummus"], "olives": ["olives"], "tofu": ["tofu"], "gnocchi": ["gnocchi"], "pasta": ["pasta"], "rice": ["rice"], "pesto": ["pesto"], "chickpeas": ["chickpea"], "lentils": ["lentil"], "beans": ["beans"],
  "couscous": ["couscous"], "flour": ["flour"], "sugar": ["sugar"], "soy": ["soy"], "mayonnaise": ["mayonnaise"], "mustard": ["mustard"], "jam": ["jam"], "honey": ["honey"], "vinegar": ["vinegar"], "wine": ["wine"], "oats": ["oats"], "breadcrumbs": ["breadcrumb"], "walnut": ["walnut"], "peanut": ["peanut"], "almond": ["almond"], "sesame": ["sesame"],
  "parsley": ["parsley"], "mint": ["mint"], "coriander": ["coriander"], "chilli": ["chilli"], "cumin": ["cumin"], "ginger": ["ginger"], "bread": ["bread"], "cheese": ["cheese"], "orange": ["orange"]}
IS = {"tomato": {"tomato", "cherry_tomato", "chopped_tomatoes", "tomato_paste", "passata"}, "chicken": {"chicken_breast", "chicken_thighs", "whole_chicken"}, "beef": {"minced_beef", "beef_steak", "burger"}, "pork": {"pork_loin", "pork_ribs"}, "tuna": {"tuna_tin", "tuna_steak"}, "salmon": {"salmon", "smoked_salmon"},
  "pasta": {"dry_pasta", "fresh_pasta", "filled_pasta"}, "yogurt": {"yogurt", "greek_yogurt"}, "beans": {"beans", "green_beans"}, "soy": {"soy_sauce"}, "wine": {"white_wine"}, "bread": {"bread", "sliced_bread", "flatbread", "breadcrumbs"}, "ham": {"ham", "prosciutto"}, "breadcrumbs": {"breadcrumbs", "bread", "sliced_bread"},
  "cheese": {"hard_cheese", "soft_cheese", "mozzarella", "parmesan", "pecorino", "ricotta", "mascarpone", "gorgonzola", "feta", "brie", "scamorza", "cottage_cheese", "primo_sale", "halloumi"}, "potato": {"potato", "gnocchi"}, "cream": {"cream"}, "rice": {"rice", "brown rice", "rice noodles", "rice paper"}, "mustard": {"mustard", "mustard seeds"},
  "peanut": {"peanuts", "peanut butter"}, "sesame": {"sesame oil", "sesame seeds"}, "chilli": {"chilli", "chilli flakes", "chilli oil", "chilli sauce", "chilli powder", "chilli bean paste"}, "butter": {"butter", "peanut butter"}, "chickpeas": {"chickpeas", "chickpea flour"}, "flour": {"flour", "chickpea flour", "cornflour"},
  "milk": {"milk", "coconut milk"}, "onion": {"onion", "spring onion", "spring onions"}, "walnut": {"walnuts"}, "almond": {"almonds"}, "turkey": {"turkey"}, "ginger": {"ginger"}, "prawns": {"prawns"}}
T = {"O": "oven", "A": "air_fryer", "H": "hob", "M": "microwave"}
def part(s, tool, rid):
    s = s.strip()
    if s.startswith("~"):
        m = re.match(r"~(\w+)\s*(.*)$", s, re.S); opts = SHORT[m[1]]; t = opts.get(tool.get("dry") if m[1] in ("toast", "flat") else tool["wet"]) or opts["H"]
        return {"place": t[0], "heat": t[1], "text": (t[2] + (" " + m[2].strip() if m[2].strip() else ""))}
    m = re.match(r"(\w+)(?: (\w+))?(?: (\d+)/(\d+))?: (.+)$", s, re.S)
    if not m: raise ValueError("part: " + s[:60])
    place, heat, deg, mins, text = m.groups()
    if deg is None and heat and heat.isdigit(): raise ValueError("part: " + s[:60])
    if place == "oven":
        if not deg: raise ValueError("oven needs degrees/minutes: " + s[:60])
        deg, mins = int(deg), int(mins)
        if tool["dry"] == "A":
            deg, mins = deg - 20, max(3, round(mins * .8)); place, heat = "air_fryer", "high"
            text = text.replace("{tray}", "the air fryer basket, in one layer").replace("{dish}", "a small dish that fits your air fryer").replace("{t}", f"in the air fryer at {deg}°C about {mins} minutes (in batches if it doesn't fit, turned halfway)")
        else:
            heat = "oven"; text = text.replace("{tray}", "a tray lined with baking paper").replace("{dish}", "an oven dish").replace("{t}", f"in the oven at {deg}°C about {mins} minutes")
        if "°C" not in text: raise ValueError("oven part without {t}: " + s[:60])
        return {"place": place, "heat": heat, "text": text, "deg": deg}
    if place == "tray": text = text.replace("{tray}", "the air fryer basket" if tool["dry"] == "A" else "a tray lined with baking paper").replace("{dish}", "a small dish that fits your air fryer" if tool["dry"] == "A" else "an oven dish")
    else: text = text.replace("{tray}", "the air fryer basket" if tool["dry"] == "A" else "a tray lined with baking paper").replace("{dish}", "a small dish that fits your air fryer" if tool["dry"] == "A" else "an oven dish")
    heat = heat or "off"
    if place not in PLACES or heat not in HEATS: raise ValueError(f"place/heat {place} {heat}")
    return {"place": place, "heat": heat, "text": text}
def versions(needs):
    """The sets of tools that can make it, best first."""
    out = []
    order = {"oven": 0, "hob": 1, "air_fryer": 2, "microwave": 3, "blender": 4}
    for c in itertools.product(*[sorted(g, key=lambda t: order[t]) for g in needs]) if needs else [()]:
        s = sorted(set(c), key=order.get)
        if s not in out: out.append(s)
    out.sort(key=len)
    return [s for i, s in enumerate(out) if not any(set(o) < set(s) for o in out)]
def build(rid, lines):
    r = RECIPES[rid]; mine = r["foods"] + r["extras"]; over, steps = {}, []
    for l in lines:
        if l.startswith("= "):
            for x in l[2:].split(","):
                k, _, a = x.strip().partition(" "); 
                ks = [m for m in mine if x.strip().startswith(m + " ")]; k = max(ks, key=len) if ks else k; a = x.strip()[len(k):].strip()
                if k not in mine: raise ValueError(f"amount for {k}, not in the recipe")
                over[k] = a
        else:
            m = re.match(r"(?:@([OAHMBN]+) )?([^>]+?) > ([^>]*?) ?> (.+)$", l, re.S)
            if not m: raise ValueError("line: " + l[:70])
            uses = [u.strip() for u in m[3].split(",") if u.strip()]
            for u in uses:
                if u not in mine: raise ValueError(f"{u} is not in the recipe")
            steps.append((m[1] or "", m[2].strip(), uses, [p for p in m[4].split(" || ")]))
    ing = []
    for k in mine:
        q, u = amount(over.get(k) or (USUAL[k] if k in FOODS else extra_usual(k)))
        ing.append({"key": k, "name": name(k), "qty": q, "unit": u, **({"optional": True} if k in r["extras"] and k not in MUST else {})})
    vs = []
    for tools in versions(NEEDS[rid]):
        ts = set(tools); dry = "O" if "oven" in ts else "A" if "air_fryer" in ts else "H" if "hob" in ts else "M" if "microwave" in ts else "H"
        tool = {"dry": dry, "wet": "M" if "microwave" in ts and "hob" not in ts else "H"}
        on = {k for k, v in T.items() if v in ts} | ({"B"} if "blender" in ts else {"N"})
        if not on & set("OAHM"): on |= set()
        cards = []
        for cond, title, uses, parts in steps:
            if cond and not set(cond) & on: continue
            cards.append({"title": title, "uses": [name(u) for u in uses], "parts": [part(p, tool, rid) for p in parts]})
        hot = next(((i, p) for i, c in enumerate(cards) for p in c["parts"] if p.get("deg") and p["place"] == "oven"), None)
        if hot and hot[0] > 0: 
            p0 = cards[0]["parts"][0]; p0["text"] = f"Heat the oven to {hot[1]['deg']}°C. " + p0["text"]
        elif hot: cards[0]["parts"][0]["text"] = f"Heat the oven to {hot[1]['deg']}°C first. " + cards[0]["parts"][0]["text"]
        seen = set()
        for c in cards:
            for p in c["parts"]:
                p.pop("deg", None)
                for rx, why in WORDS:
                    if why and rx not in seen and re.search(rx, p["text"], re.I): p["text"] = re.sub(rx, lambda m: m[0] + why, p["text"], count=1, flags=re.I); seen.add(rx)
        vs.append({"tools": tools, "cards": cards})
    d = [MEAT[f] for f in r["foods"] if f in MEAT and (f != "eggs" or r["kind"] not in ("pancakes", "dessert", "meatballs", "fritters"))][:2]
    if not d and r["kind"] in ("pancakes", "fritters"): d = ["The middle is set and no longer wet."]
    used = {u for *_, us, _ in steps for u in us}
    ing = [i for i in ing if i["key"] in used or i["key"] not in r["extras"]]   # an extra the steps leave out isn't shown
    full = {"ingredients": ing, "versions": vs, "doneness": " ".join(d)}
    return full, problems(r, full)
def problems(r, full):
    bad, have = [], set(r["foods"]) | set(r["extras"])
    words = set()
    for x in have:
        for w in re.findall(r"[a-z]+", fold(name(x))): words.add(w)
    for v in full["versions"]:
        t = v["tools"]; cards = v["cards"]; text = " ".join(p["text"] for c in cards for p in c["parts"]) ; low = fold(text + " " + " ".join(c["title"] for c in cards))
        if not 1 <= len(cards) <= 8: bad.append(f"{t} {len(cards)} steps")
        used = {u for c in cards for u in c["uses"]}
        for i in full["ingredients"]:
            if i["name"] not in used: bad.append(f"{t} never used: {i['key']}")
        for c in cards:
            if len(c["parts"]) > 2: bad.append("3 parts: " + c["title"])
            if len(c["uses"]) > 7: bad.append("too many foods at once: " + c["title"])
            if len(c["title"]) > 40: bad.append("title too long: " + c["title"])
            for p in c["parts"]:
                if len(p["text"]) > 420: bad.append(f"long part ({len(p['text'])}): " + c["title"])
        for k, ws in STEM.items():
            if any(re.search(r"\b" + w + r"(s|es)?\b", low) for w in ws) and not (IS.get(k, {k}) & have) and not any(re.search(r"\b" + w, " ".join(words)) for w in ws): bad.append(f"{t} names {k}, not in the recipe")
        places = {p["place"] for c in cards for p in c["parts"]}
        if places & {"pan", "pot"} and "hob" not in t: bad.append(f"{t} uses the stovetop")
        if "oven" in places and "oven" not in t or ("oven" not in t and re.search(r"\boven\b", low)): bad.append(f"{t} uses an oven")
        if ("air_fryer" in places or "air fryer" in low) and "air_fryer" not in t: bad.append(f"{t} uses an air fryer")
        if ("microwave" in places) and "microwave" not in t: bad.append(f"{t} uses a microwave")
        if t == ["microwave"] and RAW & have: bad.append("raw meat or fish in a microwave")
        if "hob" not in t and re.search(r"\b(stove(top)?|hob|frying pan|saucepan|skillet)\b", low): bad.append(f"{t} names the stovetop")
        if ("blender" in places) and "blender" not in t: bad.append(f"{t} uses a blender")
        if UNDER.search(OK_UNDER.sub(" ", text)): bad.append("undercooked wording: " + UNDER.search(OK_UNDER.sub(" ", text))[0])
        if RAW & have and not re.search(r"cooked through|no pink|no longer pink|all the way through|flakes|opened|open\b|firm|opaque|clear|tender|falls off|comes away|knife slides", text): bad.append(f"{t} no doneness check in the steps")
        if RAW & have and not re.search(r"\bsalt(ed)?\b|\bseason", text, re.I) and not SALTY.search(text + " " + " ".join(i["name"] for i in full["ingredients"])): bad.append(f"{t} meat or fish without salt: say when to add it")
        if "eggs" in have and r["kind"] not in ("pancakes", "dessert", "fritters", "meatballs", "pie", "tart") and "breadcrumbs" not in have and not re.search(r"\bset\b|hard|10 minutes|cooked through|firm", text): bad.append(f"{t} eggs: not said to be set")
        if re.search(r"\{\w+\}", text): bad.append("shortcut left in the text")
    return list(dict.fromkeys(bad))
if __name__ == "__main__":
    only = sys.argv[1] if len(sys.argv) > 1 else None; out, n_bad = {}, 0
    for f in sorted(glob.glob(HERE + "/[0-9]*.txt")):
        cur, blocks = None, []
        for l in open(f).read().split("\n"):
            if l.startswith("# "): cur = [l[2:].strip()]; blocks.append(cur)
            elif l.strip() and cur is not None: cur.append(l.strip())
        for b in blocks:
            try:
                if b[0] not in RECIPES: raise ValueError("no such recipe")
                if b[0] in out: raise ValueError("twice")
                full, bad = build(b[0], b[1:]); out[b[0]] = full
            except (ValueError, KeyError) as e: bad = [repr(e)]
            if bad:
                n_bad += 1
                if not only or os.path.basename(f).startswith(only): print(b[0], "|", "; ".join(bad))
    json.dump(out, open(UP + "/full.json", "w"), ensure_ascii=False, separators=(",", ":"))
    print(len(out), "of", len(RECIPES), "written,", n_bad, "with problems,", sum(len(v["versions"]) for v in out.values()), "versions")
    sys.exit(1 if n_bad else 0)
