#!/usr/bin/env python3
"""Recipe checker (step 2b). Every recipe must pass before it enters the base.

    python3 -I supabase/recipes/check.py              # all batches
    python3 -I supabase/recipes/check.py batches/03-thai.json   # one batch, against the rest
    python3 -I supabase/recipes/check.py --coverage   # also write coverage.md

Fails a recipe that:
- breaks the meat and egg safety rules (raw or undercooked meat, fish or egg wording,
  raw-egg dishes, or meat/fish/egg with no "cooked through" step);
- lists fewer allergens, or more diets, than its foods imply (computed here from
  foods.json plus the 14-allergen word lists in functions/_shared/safety.ts);
- has more than 8 steps, or non-metric units;
- uses a key food that is not in foods.json (anything else must be listed in extras,
  at most 3 extras);
- is a near-duplicate of another recipe (same kind and mostly the same key foods);
- has a field missing or outside the fixed lists below.
"""
import json, os, re, sys, unicodedata

HERE = os.path.dirname(os.path.abspath(__file__))
FN = os.path.join(os.path.dirname(HERE), "functions")
FOODS = {f["key"]: f for f in json.load(open(os.path.join(HERE, "foods.json")))["foods"]}
PRODUCE = {k for k, f in FOODS.items() if f["group"] == "Produce"}
sys.path.insert(0, HERE)
from tags import auto_tags, balance, OVERRIDES, FISH, POULTRY, RED, PROCESSED, PLANT, DAIRY  # noqa: E402

CUISINES = {"italian", "spanish", "portuguese", "french", "greek", "turkish", "middle_eastern", "north_african",
            "west_african", "indian", "thai", "vietnamese", "chinese", "japanese", "korean", "indonesian", "filipino",
            "mexican", "peruvian", "caribbean", "american", "british", "irish", "german", "central_european",
            "scandinavian", "eastern_european", "georgian", "persian", "ethiopian", "brazilian", "argentinian"}
KINDS = {"pasta", "filled_pasta", "gnocchi", "risotto", "rice", "noodles", "soup", "stew", "curry", "salad", "bowl",
         "stir_fry", "eggs", "omelette", "sandwich", "wrap", "tacos", "flatbread", "pizza", "toast", "tart", "pie",
         "tray_bake", "roast", "grill", "burger", "meatballs", "fritters", "skewers", "gratin", "pancakes", "dumplings",
         "porridge", "dip", "dessert", "cutlet", "fish_plate", "meat_plate", "legumes", "quesadilla"}
TECHNIQUES = {"pan", "oven", "simmer", "no_cook", "grill", "deep_fry", "steam", "boil", "slow_cook"}
MOODS = {"warm", "cold", "fresh", "light", "comfort", "hearty", "spicy", "crunchy", "creamy", "zesty", "smoky",
         "sweet", "quick", "cosy", "festive", "filling", "high_protein"}
DIFFICULTY = {"easy", "medium", "hard"}
DIETS = ["vegetarian", "vegan", "pescatarian", "halal", "kosher"]
FIELDS = ["id", "title", "cuisine", "region", "kind", "minutes", "difficulty", "technique", "moods", "foods",
          "extras", "swaps", "diets", "allergens", "steps", "photo_key"]


def ts_lists():
    """The allergen word lists from safety.ts, so the checker and the app agree."""
    src = open(os.path.join(FN, "_shared", "safety.ts")).read()
    block = re.search(r"const ALLERGENS: Record<string, string\[\]> = \{(.*?)\n\};", src, re.S).group(1)
    out = {}
    for m in re.finditer(r"(\w+): \[(.*?)\]", block, re.S):
        out[m.group(1)] = re.findall(r'"([^"]+)"', m.group(2))
    meat = re.findall(r'"([^"]+)"', re.search(r"const MEAT = \[(.*?)\];", src, re.S).group(1))
    pork = re.findall(r'"([^"]+)"', re.search(r"const PORK = \[(.*?)\];", src, re.S).group(1))
    alcohol = re.findall(r'"([^"]+)"', re.search(r"const ALCOHOL = \[(.*?)\];", src, re.S).group(1))
    # Phrases that hold a word but aren't that food ("butternut" is not butter).
    block = re.search(r"const NOT_THAT: Record<string, string\[\]> = \{(.*?)\n\};", src, re.S).group(1)
    not_that = {a or b: re.findall(r'"([^"]+)"', ws) for a, b, ws in re.findall(r'(?:"([^"]+)"|(\w+)): \[(.*?)\]', block, re.S)}
    return out, meat, pork, alcohol, not_that


ALLERGEN_WORDS, MEAT_WORDS, PORK_WORDS, ALCOHOL_WORDS, NOT_THAT = ts_lists()
# What each common food contains, by key (the word lists can't see "tortellini" = eggs from a key).
KEY_ALLERGENS = {
    "gluten": {"dry_pasta", "fresh_pasta", "filled_pasta", "gnocchi", "bread", "sliced_bread", "flatbread", "pastry",
               "pizza_dough", "couscous", "flour", "soy_sauce", "breadcrumbs", "oats", "stock", "seitan", "surimi", "meatballs"},
    "eggs": {"eggs", "fresh_pasta", "filled_pasta", "mayonnaise", "surimi", "meatballs"},
    "milk": {"milk", "butter", "yogurt", "greek_yogurt", "mozzarella", "parmesan", "pecorino", "ricotta", "mascarpone",
             "cream", "soft_cheese", "gorgonzola", "hard_cheese", "feta", "brie", "pesto", "filled_pasta", "scamorza", "cottage_cheese", "primo_sale", "meatballs"},
    "fish": {"salmon", "white_fish", "tuna_tin", "smoked_salmon", "swordfish", "tuna_steak", "anchovies", "surimi", "herring", "kimchi"},
    "crustaceans": {"prawns", "surimi", "kimchi"},  # kimchi is usually made with fish sauce or salted shrimp
    "molluscs": {"mussels", "clams", "squid", "octopus", "cuttlefish"},
    "tree_nuts": {"pesto"},
    "soy": {"soy_sauce", "tofu", "tempeh", "seitan"},
    "celery": {"celery", "stock"},
    "mustard": {"mustard"},
    "sulphites": {"white_wine", "vinegar"},
}
MEAT_KEYS = {"chicken_breast", "chicken_thighs", "minced_beef", "beef_steak", "burger", "pork_loin", "sausage", "turkey",
             "ham", "prosciutto", "salami", "pancetta", "speck", "bresaola", "mortadella", "filled_pasta", "whole_chicken", "veal",
             "lamb", "rabbit", "pork_ribs", "meatballs", "meat_skewers", "frankfurter", "liver"}
PORK_KEYS = {"pork_loin", "sausage", "ham", "prosciutto", "salami", "pancetta", "speck", "mortadella", "pork_ribs", "meatballs",
             "meat_skewers", "frankfurter"}
COOK_KEYS = {"chicken_breast", "chicken_thighs", "minced_beef", "beef_steak", "burger", "pork_loin", "sausage",
             "turkey", "salmon", "white_fish", "prawns", "eggs", "mussels", "clams", "squid", "octopus", "cuttlefish", "swordfish",
             "tuna_steak", "anchovies", "whole_chicken", "veal", "lamb", "rabbit", "pork_ribs", "meatballs", "meat_skewers", "frankfurter", "liver"}
ALCOHOL_KEYS = {"white_wine"}

RAW_DISH = re.compile(r"tartare|tartar\b|carpaccio|\bcrud[oa]\b|sushi|sashimi|ceviche|poke\b|raw (meat|beef|steak|mince|chicken|pork|fish|salmon|tuna|egg|eggs|yolk)", re.I)
RAW_EGG = re.compile(r"tiramis|\braw eggs?\b|uova crude|mayonnaise|maionese|zabaglione|eggnog|mousse", re.I)
EGG_SAFE = re.compile(r"egg[- ]free|without eggs?|no eggs?|senza uova|cooked eggs?|pasteuri[sz]ed", re.I)
UNDERCOOKED = re.compile(r"to your liking|runny|soft[- ]?(boiled|yolk|set)|jammy|dippy|sunny[- ]side|over[- ]easy|\brare\b|medium[- ]rare|still pink|slightly pink|a little pink|pink in the (middle|centre|center)", re.I)
NEGATED = re.compile(r"\b(?:no|not|never|without|nothing|none|\w+n't)\b(?:\s+(?:longer|any|more|trace|sign|of|the|a|bit|is|are|still|left|liquid|or))*\s+(?:runny|jammy|pink|rare)\b", re.I)
SERVED_RAW = re.compile(r"\b(serve[sd]?|eat(en)?|enjoy(ed)?)\s+(it\s+)?raw\b|\bcrud[oa]\b|carpaccio", re.I)
COOKED_CUE = re.compile(r"cooked through|no (longer )?pink|until (fully )?(cooked|set|firm|opaque|done)|fully (cooked|set)|piping hot|hard[- ]boiled|\bopaque\b|flakes? easily|75 ?°C|set all the way", re.I)
NON_METRIC = re.compile(r"\bcups?\b|\boz\b|ounces?|\blbs?\b|pounds?|°F|fahrenheit|\binch(es)?\b|\bquarts?\b|\bpints?\b|sticks? of butter", re.I)


def plain(text):
    """Lower case, accents off, "stir-fry" as two words: the same reading as plain() in safety.ts."""
    t = text.lower().replace("ß", "ss").replace("ø", "o").replace("æ", "ae").replace("œ", "oe")
    t = "".join(c for c in unicodedata.normalize("NFD", t) if not unicodedata.combining(c))
    t = re.sub(r"[’‘`´]", "'", t)
    return re.sub(r"[^\S\n]+", " ", re.sub(r"(?<=\S)[-_‐‑–](?=\S)", " ", t))


def pass_over(phrase, text):
    """Takes a NOT_THAT phrase out of the text; ^ and $ tie it to the start and end of a food name, as in safety.ts."""
    start = r"(^\s*|[;,.:|(\n]\s*)" if phrase.startswith("^") else r"((?<![^\W\d_]))"
    end = r"(?=\s*(?:$|[;,.:|)\n\d]|(?:al )?kg\b))" if phrase.endswith("$") else ""
    return re.sub(start + re.escape(phrase.removeprefix("^").removesuffix("$")) + end, r"\1|", text)


def words_hit(text, words):
    """isBlocked from safety.ts, without its rule for shortened receipt words (extras are written in full):
    short words match whole, longer ones anywhere, NOT_THAT phrases are passed over."""
    as_written, read = f" {unicodedata.normalize('NFC', text.lower())} ", f" {plain(text)} "
    for w in words:
        word = w.split(":", 1)[1] if ":" in w and w in NOT_THAT else w
        t = as_written if re.search(r"[à-ÿ]", word) else read
        if word not in t:
            continue
        for phrase in NOT_THAT.get(w, []):
            t = pass_over(phrase, t)
        if re.search(r"(?<![^\W\d_])" + re.escape(word) + r"s?(?![^\W\d_])", t) if len(word) <= 4 else word in t:
            return True
    return False


def computed(r):
    keys = set(r["foods"])
    extras_text = " ; ".join(r["extras"])
    allergens = set()
    for a, ks in KEY_ALLERGENS.items():
        if keys & ks:
            allergens.add(a)
    for a, ws in ALLERGEN_WORDS.items():
        if words_hit(extras_text, ws):
            allergens.add(a)
    has_meat = bool(keys & MEAT_KEYS) or words_hit(extras_text, MEAT_WORDS)
    has_fish = bool(allergens & {"fish", "crustaceans", "molluscs"})
    has_pork = bool(keys & PORK_KEYS) or words_hit(extras_text, PORK_WORDS) or "filled_pasta" in keys
    has_alcohol = bool(keys & ALCOHOL_KEYS) or words_hit(extras_text, ALCOHOL_WORDS)
    honey = "honey" in keys or "honey" in extras_text.lower()
    diets = set()
    if not has_meat and not has_fish:
        diets.add("vegetarian")
        if not allergens & {"milk", "eggs"} and not honey:
            diets.add("vegan")
    if not has_meat:
        diets.add("pescatarian")
    if not has_pork and not has_alcohol:
        diets.add("halal")
    if not has_pork and not allergens & {"crustaceans", "molluscs"}:
        if "rabbit" not in keys: diets.add("kosher")
    return sorted(allergens), [d for d in DIETS if d in diets]


def problems(r):
    p = []
    for f in FIELDS:
        if f not in r:
            p.append(f"missing {f}")
    if p:
        return p
    if r["cuisine"] not in CUISINES: p.append(f"cuisine '{r['cuisine']}' not in list")
    if r["kind"] not in KINDS: p.append(f"kind '{r['kind']}' not in list")
    if r["technique"] not in TECHNIQUES: p.append(f"technique '{r['technique']}' not in list")
    if r["difficulty"] not in DIFFICULTY: p.append("difficulty")
    bad = [m for m in r["moods"] if m not in MOODS]
    if bad: p.append(f"moods not in list: {bad}")
    if "quick" in r["moods"] and r["minutes"] > 20: p.append("tagged quick but over 20 minutes")
    if not (5 <= r["minutes"] <= 180): p.append("minutes out of range")
    unknown = [k for k in r["foods"] if k not in FOODS]
    if unknown: p.append(f"foods not in the common list (put them in extras): {unknown}")
    if not 2 <= len(r["foods"]) <= 8: p.append("2 to 8 key foods")
    if len(r["extras"]) > 3: p.append("more than 3 pantry extras")
    for s in r["swaps"]:
        if s.get("from") not in r["foods"] or not s.get("to"): p.append(f"swap {s} must replace one of its foods")
    if not 1 <= len(r["steps"]) <= 8: p.append(f"{len(r['steps'])} steps (1 to 8)")
    text = " ".join([r["title"]] + r["steps"])
    if NON_METRIC.search(text): p.append("non-metric unit")
    if RAW_DISH.search(text) or SERVED_RAW.search(text): p.append("raw dish wording")
    if RAW_EGG.search(text) and not EGG_SAFE.search(text): p.append("raw-egg dish")
    if UNDERCOOKED.search(NEGATED.sub(" ", text)): p.append("undercooked wording")
    if set(r["foods"]) & COOK_KEYS and not COOKED_CUE.search(" ".join(r["steps"])):
        p.append("meat, fish or egg with no 'cooked through / until set' step")
    allergens, diets = computed(r)
    # Safe direction only: a recipe may list more allergens than its foods imply
    # (gochujang has wheat, the word lists can't tell) and fewer diets, never the reverse.
    missing = [a for a in allergens if a not in r["allergens"]]
    if missing: p.append(f"allergens missing: {missing}")
    if any(a not in ALLERGEN_WORDS for a in r["allergens"]): p.append("unknown allergen tag")
    wrong = [d for d in r["diets"] if d not in diets]
    if wrong: p.append(f"diet tags not allowed by its foods: {wrong}")
    if any(d not in DIETS for d in r["diets"]): p.append("unknown diet tag")
    if not re.fullmatch(r"[a-z0-9_]+", r["photo_key"]): p.append("photo_key must be snake_case")
    # Balance tags (meal-scoring design): hand overrides must agree with the foods.
    t = auto_tags(r, PRODUCE)
    foods = set(r["foods"])
    if t["veg"] >= 1 and not (foods & PRODUCE or foods & {"chopped_tomatoes", "passata"}): p.append("veg tag without any vegetable")
    need = {"fish": FISH, "poultry": POULTRY, "red": RED, "processed": PROCESSED, "dairy": DAIRY, "egg": {"eggs"}}.get(t["protein"])
    if need is not None and not foods & need: p.append(f"protein tag {t['protein']} without such a food")
    if t["protein"] == "plant" and not (foods & PLANT or "tofu" in " ".join(r["extras"]).lower()): p.append("plant protein tag without legumes or tofu")
    if t["veg"] not in (0, 1, 2) or t["carb"] not in ("whole", "refined", "potato", "none"): p.append("bad tag value")
    if not re.fullmatch(r"[a-z0-9-]+", r["id"]): p.append("id must be a slug")
    return p


# Base foods most dishes share; they don't make two dishes the same.
BASE = {"onion", "garlic", "rice", "soy_sauce", "stock", "flour", "sugar", "lemon", "vinegar", "butter", "parsley",
        "basil", "honey", "breadcrumbs"}


MAINS = FISH | POULTRY | RED | PROCESSED | PLANT | {"eggs"}


def near_duplicate(a, b):
    """Same kind and mostly the same main foods (base foods left out, pantry extras counted).
    Another meat, fish, pulse or egg makes it another dish (30 Dec): a tuna wrap isn't a chicken wrap."""
    if a["kind"] != b["kind"] or set(a["foods"]) & MAINS != set(b["foods"]) & MAINS:
        return False
    fa = (set(a["foods"]) - BASE) | {e.lower() for e in a["extras"]}
    fb = (set(b["foods"]) - BASE) | {e.lower() for e in b["extras"]}
    return bool(fa | fb) and len(fa & fb) / len(fa | fb) >= 0.6


def load(paths):
    out = []
    for path in paths:
        for r in json.load(open(path))["recipes"]:
            r["_file"] = os.path.basename(path)
            out.append(r)
    return out


def coverage(recs):
    lines = ["# Recipe base coverage", "", f"{len(recs)} recipes.", "", "## Cuisines", ""]
    def count(fn):
        c = {}
        for r in recs:
            for v in fn(r):
                c[v] = c.get(v, 0) + 1
        return dict(sorted(c.items(), key=lambda x: -x[1]))
    for k, v in count(lambda r: [r["cuisine"]]).items(): lines.append(f"- {k}: {v}")
    lines += ["", "## Moods (requests)", ""]
    mc = count(lambda r: r["moods"])
    for m in sorted(MOODS): lines.append(f"- {m}: {mc.get(m, 0)}{'  GAP' if mc.get(m, 0) < 8 else ''}")
    bal = [r for r in recs if balance(auto_tags(r, PRODUCE)) >= 7]
    lines += ["", f"## Balanced (score 7+): {len(bal)} of {len(recs)} ({100 * len(bal) // max(1, len(recs))}%, target 40%+)", ""]
    for m in ["quick", "light", "comfort", "spicy", "warm", "fresh"]:
        n = sum(1 for r in bal if m in r["moods"]); c = sum(1 for r in recs if m in r["moods"])
        lines.append(f"- {m}: {n} balanced of {c}{'  GAP' if n < 4 else ''}")
    for cu in sorted({r["cuisine"] for r in recs}):
        n = sum(1 for r in bal if r["cuisine"] == cu); c = sum(1 for r in recs if r["cuisine"] == cu)
        if c >= 4: lines.append(f"- {cu}: {n} balanced of {c}{'  GAP' if n < 4 else ''}")
    lines += ["", "## Kinds", ""] + [f"- {k}: {v}" for k, v in count(lambda r: [r["kind"]]).items()]
    fc = count(lambda r: r["foods"])
    lines += ["", "## Common foods (recipes using each; target 4+)", ""]
    gaps = [k for k in FOODS if fc.get(k, 0) < 4]
    lines.append(f"{len(FOODS) - len(gaps)} of {len(FOODS)} foods are in 4 or more recipes. Gaps first: " + ", ".join(f"{k} ({fc.get(k, 0)})" for k in gaps))
    return "\n".join(lines) + "\n"


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    batch_dir = os.path.join(HERE, "batches")
    allp = sorted(os.path.join(batch_dir, f) for f in os.listdir(batch_dir) if f.endswith(".json"))
    # Dishes that wait for their photo (tools/night): in the table, but only shown once the photo is live.
    allp += sorted(os.path.join(HERE, "new", f) for f in os.listdir(os.path.join(HERE, "new")) if f.endswith(".json"))
    recs = load(allp)
    target = set(os.path.basename(a) for a in args) or {r["_file"] for r in recs}
    fails, ids = 0, {}
    for i, r in enumerate(recs):
        if r["_file"] not in target:
            continue
        p = problems(r)
        if r.get("id") in ids: p.append(f"duplicate id (also in {ids[r['id']]})")
        for o in recs[:i]:
            if near_duplicate(r, o): p.append(f"near-duplicate of {o['id']}")
        ids[r.get("id")] = r["_file"]
        if p:
            fails += 1
            print(f"FAIL {r['_file']} {r.get('id')}: " + "; ".join(p))
    n = sum(1 for r in recs if r["_file"] in target)
    print(f"{n} recipes checked, {fails} failed.")
    if "--coverage" in sys.argv:
        open(os.path.join(HERE, "coverage.md"), "w").write(coverage(recs))
        print("coverage.md written")
    sys.exit(1 if fails else 0)


if __name__ == "__main__":
    main()
