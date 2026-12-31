"""Balance tags for recipes (meal-scoring design, 2 Dec 2026), worked out from the recipe itself.
veg 0/1/2, protein, carb, fried, rich, and the balance score 0-10 (same formula as
functions/_shared/scoring.ts balanceScore). A recipe may override a tag with "tags": {...};
check.py then verifies the override is consistent with its foods."""
import re

VEG_MINOR = {"garlic", "lemon", "basil", "parsley", "onion"}
FISH = {"salmon", "white_fish", "prawns", "tuna_tin", "smoked_salmon", "mussels", "clams", "squid", "octopus", "cuttlefish",
        "swordfish", "tuna_steak", "anchovies", "herring"}
POULTRY = {"chicken_breast", "chicken_thighs", "turkey", "whole_chicken", "rabbit"}  # white meat
RED = {"minced_beef", "beef_steak", "burger", "pork_loin", "veal", "lamb", "pork_ribs", "meatballs", "meat_skewers", "liver"}
PROCESSED = {"sausage", "ham", "prosciutto", "salami", "pancetta", "speck", "bresaola", "mortadella", "frankfurter", "surimi"}
PLANT = {"chickpeas", "beans", "lentils", "hummus", "tofu", "tempeh", "seitan"}
DAIRY = {"mozzarella", "ricotta", "feta", "hard_cheese", "soft_cheese", "gorgonzola", "greek_yogurt", "yogurt", "brie", "pecorino", "mascarpone", "scamorza", "cottage_cheese", "primo_sale"}
REFINED = {"dry_pasta", "fresh_pasta", "filled_pasta", "rice", "bread", "sliced_bread", "flatbread", "pastry", "pizza_dough", "couscous", "flour"}
RICH_FOODS = {"cream", "mascarpone", "gorgonzola", "pastry"}
FRIED = re.compile(r"shallow-fry|deep-fry|deep fry|in plenty of oil|golden and crisp|fry [^.]*(breadcrumbs|batter)|(breadcrumbs|batter)[^.]*fry", re.I)
RICH = re.compile(r"white sauce|béchamel|cheese sauce", re.I)
WHOLE = re.compile(r"wholemeal|whole ?grain|integrale|brown rice|dark bread|rye", re.I)


# Reviewed by hand (2 Dec): where the words mislead the rules.
OVERRIDES = {
    "spaghetti-aglio-olio": {"fried": False},  # garlic warmed in oil, nothing fried
    "indian-palak-paneer-style": {"veg": 2},  # spinach is most of the dish
}


def auto_tags(r, produce):
    foods = set(r["foods"])
    extras = " ".join(r["extras"]).lower()
    text = " ".join([r["title"]] + r["steps"])
    veg_n = len([f for f in foods if f in produce and f not in VEG_MINOR])
    if veg_n == 0 and foods & {"chopped_tomatoes", "passata"}:
        veg_n = 1  # a tomato sauce counts as some veg
    veg = 2 if veg_n >= 2 or (veg_n >= 1 and r["kind"] == "salad") else 1 if veg_n == 1 else 0
    if foods & FISH: protein = "fish"
    elif foods & POULTRY: protein = "poultry"
    elif foods & RED: protein = "red"
    elif foods & PLANT or "tofu" in extras: protein = "plant"
    elif foods & PROCESSED: protein = "processed"
    elif "eggs" in foods: protein = "egg"
    elif foods & DAIRY: protein = "dairy"
    else: protein = "none"
    if "oats" in foods or WHOLE.search(text + " " + extras): carb = "whole"
    elif foods & REFINED or "noodles" in extras or "udon" in extras: carb = "refined"
    elif foods & {"potato", "gnocchi"}: carb = "potato"
    else: carb = "none"
    fried = r["technique"] == "deep_fry" or r["kind"] in {"cutlet", "fritters"} or bool(FRIED.search(text))
    rich = bool(foods & RICH_FOODS) or bool(RICH.search(text)) or r["kind"] in {"gratin", "pie", "tart", "dessert"}
    t = {"veg": veg, "protein": protein, "carb": carb, "fried": fried, "rich": rich}
    t.update(OVERRIDES.get(r["id"], {}))
    t.update(r.get("tags", {}))
    return t


def balance(t):
    veg = [0, 2, 4][t["veg"]]
    protein = {"plant": 2, "fish": 2, "poultry": 2, "egg": 2, "dairy": 1, "red": 1, "processed": 0, "none": 0}[t["protein"]]
    carb = 2 if t["carb"] == "whole" else 1
    return veg + protein + carb + (0 if t["fried"] else 1) + (0 if t["rich"] else 1)
