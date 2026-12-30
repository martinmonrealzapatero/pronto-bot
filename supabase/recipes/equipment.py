# What each recipe needs to be cooked, and what can stand in (Martin, 28 Dec 2026).
# "needs" is a list of groups; a kitchen must have at least one tool of EVERY group.
#   [["oven", "air_fryer"], ["hob"]] = an oven or an air fryer, and a stovetop.
# [] = nothing at all. Oven recipes were judged one by one from their steps, the rest by rule.
# Careful on purpose: a dish that only might work in an air fryer (whole roasts, full pizzas,
# big tarts, layers of raw potato) stays oven only. An air fryer basket holds about 2 portions,
# so for 3 people or more it doesn't replace the oven (AF_MAX).
# Run: python3 equipment.py  -> writes equipment.json and prints what each kitchen can cook.
import json, glob, os, re, collections
HERE = os.path.dirname(os.path.abspath(__file__))
AF_MAX = 2
H, O, A, M, B = "hob", "oven", "air_fryer", "microwave", "blender"

L = lambda s: s.split()
# Oven only.
OVEN = L("greek-spanakopita-tart pizza-margherita pizza-speck-funghi pizza-mortadella-ricotta pizza-tuna-onion-peppers white-pizza-potato-broccoli torta-salata-spinaci quiche-lorraine torta-salata-salame-cheese tomato-ricotta-puff-tart pastry-mushroom-leek-tart pastry-apple-thin-tart turkish-pide-cheese-egg potato-leek-gorgonzola-bake scamorza-mushroom-potato-bake anchovies-potato-tray gratin-provencal-tian whole-chicken-roast-veg pork-ribs-oven-honey-soy festive-turkey-roast-veg pork-cabbage-apple-roast festive-beef-roast-veg-mustard greek-lemon-chicken-potatoes baked-fish-potato-crust-tomato festive-baked-fish-tomato-herb")
# Oven or air fryer (small pieces, or a small dish that is already cooked and only browns).
OVEN_AF = L("salmon-broccoli-tray salmon-cherry-tomato-tray sausage-potato-broccoli-tray chicken-aubergine-tomato-tray mexican-chicken-enchiladas caribbean-jerk-chicken north-african-fish-chermoula greek-pastitsio-quick salmone-al-forno parmigiana-melanzane cavolfiore-gratinato bacalhau-style-fish-potato shepherds-pie american-bbq-chicken-tray leek-gratin-ham cauliflower-cheese orange-salad-chicken-festive burger-bowl-wedges hummus-bowl-cauliflower baked-fennel-parmesan salmon-en-croute baked-brie-honey pork-apples-mustard fish-orange-fennel-olives pesto-salmon-green-beans argentinian-beef-empanadas roast-chicken-root-veg salmone-patate-limone smoky-pork-paprika-potatoes trout-style-fish-leeks cauliflower-chickpea-tray pollo-finocchio-arancia festive-salmon-orange-fennel festive-chicken-red-cabbage-apple smoky-chickpea-sweet-pepper-tray festive-stuffed-pumpkin argentinian-chicken-chimichurri-veg stuffed-peppers-rice-turkey stuffed-courgettes-ricotta-peas baked-oats-carrot-orange egg-bites-courgette-feta cauliflower-tacos-roast lentils-roast-fennel-orange pastry-salmon-spinach-parcels pastry-turkey-apple-rolls tofu-tray-peppers-courgette seitan-mushroom-potato-pan asparagus-salmon-tray brussels-pancetta-chestnut-style endive-ham-gratin anchovies-baked-breadcrumbs meat-skewers-tray-peppers")
# Oven, air fryer or a pan on the stovetop.
ANY = L("cheese-tomato-toast-hot tuna-sweetcorn-melt indian-raita-chicken-tikka levantine-chicken-shawarma turkish-imam-bayildi greek-gigantes middle-eastern-baba-ganoush-plate croque-monsieur hummus-veg-wrap brie-apple-toast pesto-chicken-tray-bake gnocchi-sausage-peppers couscous-roast-veg-feta speck-brie-toast chicken-fajita-tray white-fish-provencal frittata-peppers-potatoes-oven papillote-salmon-leek-carrot japanese-miso-salmon-greens indian-tandoori-fish-tray fish-tacos-cabbage-yogurt chickpeas-tomato-feta-baked flatbread-courgette-ricotta-lemon lahmacun-style-beef-flatbread toast-ham-cheese-tomato toast-brie-strawberry toast-salami-mozzarella-tomato toast-gorgonzola-apple cold-cucumber-yogurt-soup-chickpeas")
# Oven in the recipe, but the stovetop is needed anyway and can do the whole dish.
HOB = L("mexican-sopa-de-tortilla peruvian-lomo-saltado peruvian-lomo-saltado-chicken georgian-chkmeruli ravioli-burro-salvia gnocchi-sorrentina patatas-bravas-eggs american-mac-and-cheese baked-tortellini-tomato irish-colcannon-salmon chicken-peperonata salmon-rice-bowl-veg farro-style-rice-salad-veg salmon-lentils-dijon salmon-panzanella irish-salmon-champ caribbean-jerk-salmon-slaw toast-leek-cheese yogurt-pancakes-orange plain-baked-fish-potato-spinach")
# A microwave does it too.
MICRO = L("jacket-potato-tuna cottage-cheese-potato-radish baked-apples-oats-yogurt")
# Stovetop or microwave.
HOB_MICRO = set(L("broccoli-cheese-scramble potato-broccoli-cheese-bowl sweetcorn-tomato-egg-cup"))
SPUD_HOB = L("jacket-potato-lentil-tomato baked-potato-steamed-egg-spinach")
# Of the oven lists above, those that also need the stovetop for a part.
ALSO_HOB = set(L("greek-spanakopita-tart torta-salata-spinaci quiche-lorraine pastry-mushroom-leek-tart white-pizza-potato-broccoli scamorza-mushroom-potato-bake festive-beef-roast-veg-mustard pork-cabbage-apple-roast mexican-chicken-enchiladas caribbean-jerk-chicken greek-pastitsio-quick parmigiana-melanzane cavolfiore-gratinato bacalhau-style-fish-potato shepherds-pie leek-gratin-ham cauliflower-cheese burger-bowl-wedges baked-fennel-parmesan salmon-en-croute pork-apples-mustard pesto-salmon-green-beans argentinian-beef-empanadas smoky-pork-paprika-potatoes festive-chicken-red-cabbage-apple festive-stuffed-pumpkin argentinian-chicken-chimichurri-veg stuffed-peppers-rice-turkey lentils-roast-fennel-orange pastry-salmon-spinach-parcels endive-ham-gratin turkish-imam-bayildi frittata-peppers-potatoes-oven papillote-salmon-leek-carrot japanese-miso-salmon-greens"))
# Boiling water for couscous: any stovetop or microwave.
WATER = set(L("couscous-chickpea-cucumber-feta thai-tofu-skewers-peanut salmon-courgette-skewers fish-orange-fennel-olives cauliflower-chickpea-tray pollo-finocchio-arancia couscous-roast-veg-feta white-fish-provencal"))
# Can't be made well by mashing, grating or chopping by hand.
BLENDER = set(L("gazpacho peruvian-aji-de-gallina"))
# Under a grill, on a ridged pan or on skewers: a pan, the oven or the air fryer all work.
GRILL_PLUS_HOB = set(L("indonesian-chicken-satay prawn-mushroom-skewers-rice vietnamese-turkey-noodle-bowl welsh-rarebit"))

def needs(r):
    i, t = r["id"], " ".join(r["steps"]).lower()
    # Dishes from the night run say it themselves (tools/night/night.py): "OA H" = an oven or air fryer, and a stovetop.
    if r.get("tools"): return [[{"O": O, "A": A, "H": H, "M": M, "B": B}[c] for c in g] for g in r["tools"].split()]
    if i in OVEN: n = [[O]]
    elif i in OVEN_AF: n = [[O, A]]
    elif i in ANY: n = [[O, A, H]]
    elif i in HOB: n = [[H]]
    elif i in MICRO: n = [[O, A, M]]
    elif i in HOB_MICRO: n = [[H, M]]
    elif i in SPUD_HOB: n = [[O, A, M], [H]]
    elif r["technique"] == "grill": n = [[H]] if i in GRILL_PLUS_HOB else [[O, A, H]]
    elif r["technique"] == "no_cook":
        if re.search(r"cook the (brown )?(rice)|boiling water over|warm the beans", t): n = [[H, M]]
        elif re.search(r"noodles|cook the prawns|hard-boil|boiling water|dry pan", t): n = [[H]]
        elif re.search(r"\btoast(ed)?\b", t) and not re.search("rye bread", t): n = [[H, O, A]]
        else: n = []
    elif r["kind"] == "porridge": n = [[H, M]]
    else: n = [[H]]
    if i in ALSO_HOB: n = [[H]] if H in n[0] else n + [[H]]
    if i in WATER: n.append([H, M])
    if i in BLENDER: n.append([B])
    return n

def can(n, tools, people=1):
    t = set(tools) - ({A} if people > AF_MAX else set())
    return all(t & set(g) for g in n)

if __name__ == "__main__":
    R = []
    for f in sorted(glob.glob(HERE + "/batches/*.json")) + sorted(glob.glob(HERE + "/new/*.json")): R += json.load(open(f))["recipes"]
    ids = {r["id"] for r in R}
    named = OVEN + OVEN_AF + ANY + HOB + MICRO + SPUD_HOB
    assert len(named) == len(set(named)), [k for k, c in collections.Counter(named).items() if c > 1]
    for s in (named, ALSO_HOB, WATER, BLENDER, GRILL_PLUS_HOB): assert not set(s) - ids, set(s) - ids
    ov = {r["id"] for r in R if r["technique"] == "oven" or re.search(r"\b(oven|roast|bake|baked|tray|gratin)\b", " ".join(r["steps"]), re.I)}
    print("Mentions an oven but not judged by hand:", sorted(ov - set(named) - {r["id"] for r in R if r.get("tools")}))
    print("Judged but no oven in it:", sorted(set(named) - ov))
    out = {r["id"]: needs(r) for r in R}
    json.dump(out, open(HERE + "/equipment.json", "w"), indent=0)
    print(len(R), "recipes;", collections.Counter(json.dumps(v) for v in out.values()).most_common())
    print("no cooking:", [k for k, v in out.items() if not v])
    for name, t, p in [("everything", [H, O, A, M, B], 1), ("stovetop + oven", [H, O], 1), ("stovetop + air fryer, 1-2 people", [H, A], 1), ("stovetop + air fryer, 3+ people", [H, A], 3),
                       ("stovetop only", [H], 1), ("stovetop + microwave", [H, M], 1), ("air fryer + microwave", [A, M], 1), ("microwave only", [M], 1), ("nothing", [], 1)]:
        ok = [r for r in R if can(out[r["id"]], t, p)]
        veg = sum(1 for r in ok if "vegetarian" in r["diets"])
        print(f"{name:36} {len(ok):4} ({100*len(ok)//len(R)}%) vegetarian {veg}")
