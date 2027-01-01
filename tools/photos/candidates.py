#!/usr/bin/env python3
"""Dish photo candidates (step 2c). Runs in GitHub Actions only (photo sites are
unreachable from Claude's workspace). No AI: search, filter, dedupe, contact sheets.

    python3 tools/photos/candidates.py OUTDIR

Reads tools/photos/queue.txt (one photo_key per line, from supabase/recipes/batches),
searches Pixabay with up to 3 queries per dish (dish name, main foods, cuisine + kind),
keeps photos at least 1200 px wide whose tags share a word with the dish, drops
near-duplicates by perceptual hash (among candidates and against tools/photos/library.json),
and writes numbered contact sheets of 4 dishes x 6 candidates (24 per sheet) plus
candidates.json (Pixabay id, page, author, tags, image URL, hash) for the publish step.
The key is read from PIXABAY_API_KEY and never printed.
"""
import io, json, os, re, sys, time, urllib.parse, urllib.request
from PIL import Image, ImageDraw, ImageFont
import imagehash

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
HERE = os.path.join(ROOT, "tools", "photos")
KEY = os.environ.get("PIXABAY_API_KEY", "").strip()
# Source for this run: tools/photos/source.txt ("pixabay" by default, or "openverse").
# Openverse is keyless; only public-domain and CC0 photos are taken, so no credit line is owed in the app.
_src = os.path.join(os.path.dirname(os.path.abspath(__file__)), "source.txt")
SOURCE = (open(_src).read().strip() if os.path.exists(_src) else "pixabay") or "pixabay"
MIN_W = 1200 if SOURCE == "pixabay" else 1000
OUT = sys.argv[1]
PER_ROW, ROWS = 9, 4
CELL_W, CELL_H, HEAD = 320, 240, 34
STOP = {"with", "and", "the", "style", "a", "of", "in", "on", "al", "alla", "di", "e", "con", "de", "la", "le", "s"}
FOOD_WORDS = {"food", "dish", "meal", "cuisine", "lunch", "dinner", "breakfast", "plate", "bowl", "cooking", "dessert"}


def recipes():
    out = {}
    d = os.path.join(ROOT, "supabase", "recipes", "batches")
    for f in sorted(os.listdir(d)):
        for r in json.load(open(os.path.join(d, f)))["recipes"]:
            out.setdefault(r["photo_key"], r)
    # Common fridge foods (Kitchen rows): queue keys "food_<key>", one clear subject on a plain background.
    for f in json.load(open(os.path.join(ROOT, "supabase", "recipes", "foods.json")))["foods"]:
        out.setdefault("food_" + f["key"], {"photo_key": "food_" + f["key"], "title": f["label"], "foods": [f["key"]],
                                            "kind": "ingredient", "cuisine": "", "aliases": f.get("aliases", [])})
    for k in MORE:
        out.setdefault(k, {"photo_key": k, "title": k[5:].replace("_", " "), "foods": [k[5:]], "kind": "ingredient", "cuisine": "", "aliases": []})
    return out


def words(text):
    return [w for w in re.findall(r"[a-zà-ü]+", text.lower()) if w not in STOP and len(w) > 2]


# Foods whose plain name finds dishes instead: better searches, and tags the photo must have.
MORE = {
    # 1 Jan 2027: liver had no photo of its own and showed a raw steak (Martin).
    "food_liver": (['any:raw liver', 'any:beef liver', 'any:veal liver', 'any:calf liver', 'any:chicken liver', 'any:liver meat', 'any:leber fleisch'], 'liver leber livers'),
    # 26 Dec 2026: one photo per type of food, so no food is left with an icon (Martin).
    "food_fruit_salad": (['any:fruit salad bowl', 'any:mixed fruit cup'], 'salad fruits'),
    "food_vegetable_soup": (['any:minestrone', 'any:vegetable soup bowl'], 'soup minestrone'),
    "food_cream_soup": (['any:pumpkin soup', 'any:cream soup bowl'], 'soup'),
    "food_curry": (['any:chicken curry rice', 'any:curry dish', 'any:vegetable curry'], 'curry'),
    "food_stew": (['any:beef stew', 'any:goulash'], 'stew goulash'),
    "food_pasta_salad": (['any:pasta salad'], 'salad'),
    "food_grain_salad": (['any:rice salad', 'any:couscous salad', 'any:quinoa salad'], 'couscous quinoa rice'),
    "food_lasagne": (['any:lasagne', 'any:lasagna'], 'lasagna lasagne'),
    "food_parmigiana": (['any:eggplant parmesan', 'any:parmigiana', 'any:aubergine casserole', 'any:moussaka'], 'eggplant aubergine parmigiana moussaka'),
    "food_grilled_vegetables": (['any:grilled vegetables'], 'grilled vegetables'),
    "food_sushi": (['any:sushi plate', 'any:sushi rolls'], 'sushi'),
    "food_onigiri": (['any:onigiri', 'any:rice ball japanese'], 'onigiri'),
    "food_chicken_nuggets": (['any:chicken nuggets'], 'nuggets'),
    "food_meat_ragu": (['any:bolognese sauce', 'any:ragu', 'any:minced meat sauce'], 'bolognese ragu ragout'),
    "food_creamy_sauce": (['any:bechamel', 'any:cream sauce', 'any:white sauce bowl', 'any:cheese sauce'], 'sauce bechamel'),
    "food_strawberry_yogurt": (['any:strawberry yogurt', 'any:fruit yogurt'], 'yogurt yoghurt'),
    "food_blueberry_yogurt": (['any:blueberry yogurt', 'any:berry yogurt'], 'yogurt yoghurt'),
    "food_raspberry_yogurt": (['any:raspberry yogurt', 'any:raspberry yoghurt dessert'], 'yogurt yoghurt'),
    "food_mango_yogurt": (['any:mango yogurt', 'any:mango lassi', 'any:peach yogurt'], 'yogurt yoghurt lassi'),
    "food_kefir": (['any:kefir', 'any:buttermilk glass', 'any:ayran'], 'kefir buttermilk yogurt ayran milk'),
    "food_smoothie": (['any:smoothie glass', 'any:fruit smoothie'], 'smoothie smoothies'),
    "food_tiramisu": (['any:tiramisu'], 'tiramisu'),
    "food_pudding": (['any:chocolate pudding', 'any:vanilla pudding', 'any:chocolate mousse'], 'pudding mousse custard'),
    "food_panna_cotta": (['any:panna cotta'], 'panna cotta pannacotta'),
    "food_fresh_anchovies": (['any:fresh anchovies', 'any:sardines fresh', 'any:sardines raw'], 'anchovies anchovy sardines sardine'),
    "food_oat_milk": (['any:oat milk', 'any:oat drink', 'any:plant milk'], 'oat oats'),
    "food_chocolate_milk": (['any:chocolate milk glass', 'any:cocoa drink'], 'cocoa chocolate'),
    "food_crisps": (['any:potato chips', 'any:potato crisps bowl'], 'chips crisps'),
    "food_mixed_nuts": (['any:mixed nuts', 'any:nuts assortment'], 'nuts'),
    "food_cake": (['any:cake slice', 'any:cream cake'], 'cake'),
    "food_crostata": (['any:jam tart', 'any:crostata', 'any:fruit tart'], 'tart crostata'),
    "food_pizza": (['any:pizza margherita', 'any:pizza'], 'pizza'),
    "food_fish_fingers": (['any:fish fingers', 'any:fish sticks'], 'fish'),
    "food_risotto": (['any:mushroom risotto', 'any:risotto'], 'risotto'),
    "food_mixed_vegetables": (['any:frozen vegetables', 'any:mixed vegetables diced', 'any:vegetable mix'], 'vegetables vegetable'),
    "food_tahini": (['any:tahini', 'any:sesame paste'], 'tahini sesame'),
    "food_ketchup": (['any:ketchup bowl', 'any:ketchup'], 'ketchup'),
    "food_red_wine": (['any:red wine glass'], 'wine'),
    "food_sparkling_wine": (['any:prosecco glass', 'any:champagne glass'], 'champagne prosecco sparkling'),
    "food_water": (['any:water bottle', 'any:mineral water glass'], 'water'),
    "food_soft_drink": (['any:cola glass ice', 'any:soft drink', 'any:lemonade glass'], 'cola coke lemonade soda'),
    "food_porridge": (['any:porridge bowl', 'any:oatmeal bowl'], 'porridge oatmeal'),
    "food_muesli": (['any:muesli', 'any:granola bowl', 'any:cereal bowl'], 'muesli granola cereal cereals'),
    "food_popcorn": (['any:popcorn bowl', 'any:popcorn'], 'popcorn'),
    "food_sandwich": (['any:sandwich', 'any:club sandwich'], 'sandwich sandwiches'),
    "food_wrap": (['any:wrap tortilla chicken', 'any:burrito', 'any:wrap sandwich'], 'wrap burrito tortilla wraps'),
    "food_chocolates": (['any:chocolate pralines', 'any:assorted chocolates', 'any:chocolate truffles'], 'pralines chocolates praline truffles'),
    "food_salt": (['any:salt bowl', 'any:sea salt'], 'salt'),
    "food_baking_soda": (['any:baking soda', 'any:baking powder', 'any:bicarbonate'], 'soda baking powder'),
    "food_supplements": (['any:vitamin capsules', 'any:supplement pills', 'any:capsules'], 'capsules supplements vitamins pills supplement'),
    "food_spices": (['any:spices spoons', 'any:ground spices'], 'spices spice'),
    "food_quiche": (['any:quiche', 'any:savory pie'], 'quiche'),
    "food_frittata": (['any:frittata', 'any:omelette', 'any:spanish tortilla omelette'], 'omelette omelet frittata tortilla'),
    "food_dumplings": (['any:gyoza', 'any:dumplings'], 'gyoza dumplings dumpling'),
    "food_noodles": (['any:asian noodles', 'any:noodles wok'], 'noodles noodle'),
    "food_fries": (['any:french fries'], 'fries'),
    "food_sweets": (['any:candy', 'any:gummy bears', 'any:sweets'], 'candy sweets gummy candies'),
    "food_cereal_bar": (['any:granola bar', 'any:cereal bar', 'any:energy bar'], 'bar bars granola'),
    "food_cold_cuts": (['any:cold cuts platter', 'any:charcuterie', 'any:salami ham platter'], 'cold charcuterie salami ham'),
    "food_pastries": (['any:pastries bakery', 'any:danish pastry', 'any:cream puffs'], 'pastries pastry'),
    "food_bread_rolls": (['any:bread rolls', 'any:buns bread', 'any:rolls bakery'], 'rolls roll buns bun'),
    "food_groceries": (['any:groceries bag', 'any:grocery shopping bag food', 'any:paper bag groceries'], 'groceries grocery'),
    "food_baby_leaves": (['any:mixed salad leaves', 'any:baby leaf salad', 'any:green salad leaves'], 'leaves salad lettuce'),
    "food_raw_meat": (['any:raw meat assortment', 'any:raw meat butcher'], 'meat'),
    "food_falafel": (['any:falafel'], 'falafel'),
    "food_plant_burger": (['any:veggie burger patty', 'any:vegan patties'], 'veggie vegan patty patties'),
    "food_tea": (['any:cup of tea', 'any:tea bag cup'], 'tea'),
    "food_cooked_veg": (['any:steamed vegetables', 'any:cooked vegetables plate'], 'vegetables'),
    "food_fruit_juice": (['any:apricot juice', 'any:peach juice', 'any:multivitamin juice', 'any:juice glass fruit'], 'juice nectar'),
    "food_capers": (['any:pickled capers', 'any:caper berries', 'any:capers jar', 'any:kapern'], 'caper capers kapern caperberries'),
    "food_plant_milk": (['any:oat milk glass', 'any:vegan milk', 'any:milk bottle oats', 'any:nut milk'], 'milk'),
    "food_bechamel": (['any:white sauce', 'any:bechamel sauce', 'any:cream sauce bowl', 'any:alfredo sauce', 'any:garlic sauce dip'], 'sauce bechamel dip'),
    "food_biscuits": (['any:shortbread biscuits', 'any:cookies', 'any:tea biscuits', 'any:digestive biscuits', 'any:oat cookies'], 'cookies biscuits cookie biscuit'),
    "food_arancini": (['any:arancini', 'any:croquettes', 'any:rice balls fried'], 'arancini croquettes croquette'),
    "food_spirits": (['any:whisky glass', 'any:liqueur glass', 'any:rum glass', 'any:gin bottle'], 'whisky whiskey liqueur rum gin alcohol'),
    "food_vanilla_yogurt": (['any:vanilla yogurt', 'any:yogurt spoon jar', 'any:greek yogurt bowl'], 'yogurt yoghurt'),
    "food_swordfish": (['any:fish steak raw', 'any:fish steaks market', 'any:swordfish steak'], 'swordfish steak steaks'),
    "food_poultry_pieces": (['any:raw rabbit meat', 'any:raw chicken legs', 'any:raw poultry pieces'], 'rabbit chicken poultry'),
    "food_iced_tea": (['any:iced tea', 'any:ice tea lemon'], 'tea'),
    "food_hot_chocolate_powder": (['any:cocoa powder bowl'], 'cocoa'),
    "food_baby_food": (['any:baby food puree jar', 'any:apple puree jar', 'any:fruit puree'], 'puree baby applesauce'),
    "food_pet_food": (['any:pet food bowl', 'any:dog food kibble', 'any:cat food'], 'dog cat pet kibble'),
    # 26 Dec 2026: general photos for the Kitchen sections Bread and Ready meals (Martin: no icons).
    "food_section_bread": (["any:assorted bread loaves", "any:bread bakery variety", "any:bread rolls loaf", "bread"], "bread breads loaf loaves bakery"),
    "food_section_bread_wraps": (["any:sliced bread board", "any:rustic bread", "any:flatbread bread", "any:baguette bread"], "bread breads loaf baguette flatbread tortilla"),
    "food_section_fresh_pasta": (["any:fresh pasta", "any:homemade pasta tagliatelle", "any:ravioli fresh", "any:tortellini"], "ravioli tortellini tagliatelle fettuccine homemade pasta"),
    "food_section_ready": (["any:lasagna", "any:lasagne dish", "any:meal prep containers", "any:pasta sauce pesto", "any:casserole"], "lasagna lasagne prep container containers pesto casserole"),
    # 24 Dec 2026: ingredients without a photo (Martin).
    "food_tempeh": (["any:tempeh", "any:tempe", "any:fermented soybeans"], "tempeh tempe"),
    "food_seitan": (["any:vegan schnitzel", "any:vegan roast", "any:meat substitute", "any:vegetarian sausage slices", "any:veggie meat", "any:mock meat"], "seitan substitute vegan veggie meatless"),
    "food_scamorza": (["any:scamorza", "any:provola", "any:provolone", "any:caciocavallo", "any:smoked cheese"], "scamorza provola provolone caciocavallo smoked cheese"),
    "food_asiago": (["any:asiago cheese", "any:alpine cheese", "any:mountain cheese"], "asiago cheese"),
    "food_cottage_cheese": (["any:cottage cheese", "any:curd cheese", "any:granular cheese"], "cottage curd quark cheese"),
    "food_primo_sale": (["any:paneer", "any:farmer cheese", "any:ricotta", "any:halloumi", "any:fresh goat cheese", "any:cheese basket mold", "any:pecorino fresh"], "paneer ricotta halloumi primosale farmer queso fresh"),
    "food_cuttlefish": (["any:cuttlefish market", "any:cuttlefish raw", "any:sepia seafood", "any:cuttlefish food"], "cuttlefish sepia calamari squid"),
    "food_swordfish": (["any:fish steaks", "any:fish slices raw", "any:raw fish fillet", "any:swordfish market", "any:grilled fish steak", "any:fish fillet ice"], "swordfish fish"),
    "food_octopus": (["any:octopus raw market", "any:octopus seafood", "any:octopus food"], "octopus"),
    "food_surimi": (["any:surimi sticks", "any:crabstick", "any:crab meat stick", "any:seafood sticks", "any:imitation crab", "any:kani"], "surimi crabstick crabsticks kani imitation sticks"),
    "food_rabbit": (["any:rabbit stew", "any:roast rabbit", "any:kaninchen braten", "any:hare meat", "any:rabbit food dish meat", "any:lapin", "any:conejo"], "rabbit hare lapin conejo braten"),
    "food_whole_chicken": (["any:raw chicken whole", "any:whole chicken", "any:raw poultry", "any:chicken carcass"], "chicken poultry"),
    "food_meat_skewers": (["any:raw meat skewers", "any:shashlik raw", "any:meat skewers", "any:kebab skewers"], "skewers skewer shashlik kebab"),
    "food_frankfurter": (["any:frankfurter", "any:wiener sausage", "any:hot dog sausages", "any:vienna sausages"], "frankfurter wiener sausage sausages wieners frankfurters"),
    "food_mascarpone": (["cream cheese bowl", "mascarpone cheese", "clotted cream", "quark bowl"], "mascarpone quark curd cheese"),
    "food_cream": (["whipped cream bowl", "cream jug", "sour cream", "pouring cream"], "cream"),
    "food_soft_cheese": (["cream cheese", "fresh cheese", "cheese spread", "soft cheese", "cottage cheese"], "cheese quark"),
    "food_bresaola": (["dried beef slices", "beef carpaccio", "cured meat slices", "cold cuts", "air dried meat"], "beef carpaccio bresaola cured dried coldcuts jamon"),
    "food_pastry": (["puff pastry dough", "rolled dough", "pie crust dough", "shortcrust", "dough rolling pin"], "dough crust"),
    "food_passata": (["tomato sauce", "tomato puree", "tomato sauce jar", "marinara sauce"], "sauce puree ketchup passata"),
    "food_soy_sauce": (["any:soy sauce", "any:soya sauce", "any:soy", "any:dip sauce sushi", "any:dark sauce bowl", "any:shoyu"], "soy soya shoyu sauce"),
    "food_mayonnaise": (["any:mayonnaise", "any:mayo", "any:aioli", "any:tartar sauce", "any:garlic dip", "any:remoulade"], "mayonnaise mayo aioli remoulade dip tartar mayonaise"),
    "food_stock": (["bouillon", "broth bowl", "clear soup", "chicken broth"], "bouillon broth stock"),
    "food_tomato_paste": (["tomato paste", "tomato concentrate", "ketchup bowl", "tomato pesto"], "paste ketchup concentrate puree"),
    "food_vinegar": (["balsamic vinegar", "apple cider vinegar", "vinegar bottle", "oil and vinegar"], "vinegar balsamic"),
    "food_breadcrumbs": (["any:breadcrumbs", "any:bread crumbs", "any:panko", "any:crumbs", "any:crumble", "any:rusk"], "crumbs breadcrumbs crumb panko crumble breadcrumb"),
    "food_piadina": (["tortilla flatbread", "flatbread stack", "wheat tortilla"], "tortilla flatbread pita"),
    "food_tortellini": (["tortellini"], "tortellini"),
}

UA = {"User-Agent": "Mozilla/5.0 (TavolaPhotoBot; +https://github.com/martinmonrealzapatero)"}
DIAG = []


def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30)


def search(q):
    url = "https://pixabay.com/api/?" + urllib.parse.urlencode({
        "key": KEY, "q": q.removeprefix("any:")[:95], "image_type": "photo", "safesearch": "true", "min_width": 1200,
        "per_page": 50, **({} if q.startswith("any:") else {"category": "food"})})
    try:
        hits = json.load(get(url)).get("hits", [])
        DIAG.append({"query": q, "hits": len(hits)})
        return hits
    except Exception as e:
        DIAG.append({"query": q, "error": f"{type(e).__name__} {getattr(e, 'code', '')}"})
        return []
    finally:
        time.sleep(0.8)  # well under 100 requests a minute


def search_openverse(q):
    url = "https://api.openverse.org/v1/images/?" + urllib.parse.urlencode({
        "q": q[:95], "license": "cc0,pdm", "page_size": 20, "mature": "false"})
    for attempt in range(3):
        try:
            res = json.load(get(url)).get("results", [])
            DIAG.append({"query": q, "hits": len(res)})
            out = []
            for h in res:
                if (h.get("license") or "").lower() not in ("cc0", "pdm"):
                    continue
                if (h.get("provider") or "").lower() == "flickr":
                    continue  # Flickr refuses downloads from the publish step (HTTP 403)
                out.append({"id": h["id"], "pageURL": h.get("foreign_landing_url") or "", "user": h.get("creator") or "",
                            "tags": ", ".join([t.get("name", "") for t in h.get("tags") or []] + [h.get("title") or ""]),
                            "largeImageURL": h["url"], "webformatURL": f"https://api.openverse.org/v1/images/{h['id']}/thumb/",
                            "imageWidth": h.get("width") or 0, "imageHeight": h.get("height") or 0,
                            "licence": "CC0" if h["license"].lower() == "cc0" else "Public Domain Mark",
                            "provider": h.get("provider") or ""})
            return out
        except urllib.error.HTTPError as e:
            DIAG.append({"query": q, "error": f"HTTPError {e.code}"})
            if e.code == 429:
                time.sleep(30); continue
            return []
        except Exception as e:
            DIAG.append({"query": q, "error": type(e).__name__})
            return []
        finally:
            time.sleep(2.5)
    return []


def fetch(url):
    return Image.open(io.BytesIO(get(url).read())).convert("RGB")


def font(size):
    for p in ("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf"):
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def main():
    if SOURCE == "pixabay" and not KEY:
        sys.exit("PIXABAY_API_KEY missing")
    print("source:", SOURCE)
    os.makedirs(OUT, exist_ok=True)
    recs = recipes()
    queue = [l.strip() for l in open(os.path.join(HERE, "queue.txt")) if l.strip() and not l.startswith("#")]
    lib = json.load(open(os.path.join(HERE, "library.json"))) if os.path.exists(os.path.join(HERE, "library.json")) else {}
    lib_hashes = [imagehash.hex_to_hash(v["hash"]) for v in lib.values() if v.get("hash")]
    seen_ids, all_hashes, result = set(), list(lib_hashes), {}
    for key in queue:
        r = recs.get(key)
        if not r:
            print("no recipe for", key); continue
        title = re.sub(r"[-,]", " ", r["title"])
        if r["kind"] == "ingredient":
            # Plain words only: Pixabay finds nothing for "Parmesan / Grana" or "Soft cheese (stracchino, crescenza)"
            t = re.sub(r"\s*\(.*?\)", "", r["title"]).split("/")[0].strip()
            alts = re.findall(r"\((.*?)\)", r["title"])
            alt = alts[0].split(",")[0].strip() if alts else ""
            queries = [f"{t} isolated", f"fresh {t}", t] + ([alt] if alt else [])
            dish_words = set(words(r["title"])) | {w for a in r["aliases"] for w in words(a)}
            if key in MORE:
                queries, tagw = MORE[key]
                dish_words = set(tagw.split())
        main_foods = " ".join(f.replace("_", " ") for f in r["foods"][:3])
        if r["kind"] != "ingredient":
            queries = [title, f"{main_foods} {r['kind'].replace('_', ' ')}", f"{r['cuisine'].replace('_', ' ')} {r['kind'].replace('_', ' ')}"]
            dish_words = set(words(r["title"])) | set(words(r["kind"].replace("_", " "))) | set(words(main_foods))
        picked = []
        if SOURCE == "openverse":
            # Openverse matches all words, so keep queries short: the dish name before "with" or "(",
            # the photo key, then the first food with the kind.
            short = re.split(r"\(| with | in | on ", r["title"], 1)[0].strip()
            keyq = " ".join(w for w in key.split("_") if w not in ("style", "light", "classic", "quick"))
            first = r["foods"][0].replace("_", " ")
            queries = list(dict.fromkeys([short, keyq, f"{first} {r['kind'].replace('_', ' ')}"]))
        for q in queries:
            for h in (search_openverse(q) if SOURCE == "openverse" else search(q)):
                if h["id"] in seen_ids or (h.get("imageWidth") or 0) < MIN_W:
                    continue
                tags = set(words(h.get("tags", "")))
                if not (tags & dish_words):
                    continue
                try:
                    img = fetch(h["webformatURL"])
                except Exception as e:
                    DIAG.append({"fetch_error": f"{type(e).__name__} {getattr(e, 'code', '')}"})
                    continue
                ph = imagehash.phash(img)
                if any(ph - o <= 6 for o in all_hashes):
                    continue
                seen_ids.add(h["id"]); all_hashes.append(ph)
                if key.startswith("food_section_"):  # keep a large copy, to judge the crop at the tile's shape
                    try:
                        big = fetch(h["largeImageURL"]); big.thumbnail((1280, 1280)); big.save(os.path.join(OUT, f"{key}-{len(picked) + 1:02d}.jpg"), quality=88)
                    except Exception as e:
                        DIAG.append({"large_error": type(e).__name__}); continue
                picked.append({"id": h["id"], "page": h["pageURL"], "user": h.get("user"), "tags": h.get("tags"),
                               "large": h["largeImageURL"], "w": h["imageWidth"], "h": h["imageHeight"],
                               "hash": str(ph), "query": q, "_img": img, "source": SOURCE,
                               "licence": h.get("licence", "Pixabay Content License"), "provider": h.get("provider", "")})
                if len(picked) >= PER_ROW:
                    break
            if len(picked) >= PER_ROW:
                break
        result[key] = {"title": r["title"], "candidates": picked}
        print(f"{key}: {len(picked)} candidates")
    # Contact sheets: 4 dishes per sheet, row letter A-D, numbers 1-6.
    keys = list(result)
    f_big, f_small = font(22), font(18)
    sheets = []
    for s in range(0, len(keys), ROWS):
        chunk = keys[s:s + ROWS]
        sheet = Image.new("RGB", (PER_ROW * CELL_W, len(chunk) * (CELL_H + HEAD)), "white")
        d = ImageDraw.Draw(sheet)
        for row, key in enumerate(chunk):
            y = row * (CELL_H + HEAD)
            letter = "ABCD"[row]
            d.text((6, y + 5), f"{letter}  {result[key]['title']}  [{key}]", fill="black", font=f_big)
            for i, c in enumerate(result[key]["candidates"]):
                im = c["_img"].copy(); im.thumbnail((CELL_W - 6, CELL_H - 6))
                x = i * CELL_W
                sheet.paste(im, (x + 3, y + HEAD + 3))
                d.rectangle([x + 3, y + HEAD + 3, x + 46, y + HEAD + 28], fill="black")
                d.text((x + 7, y + HEAD + 5), f"{letter}{i + 1}", fill="white", font=f_small)
                c["cell"] = f"{len(sheets) + 1:03d}-{letter}{i + 1}"
        name = f"sheet-{len(sheets) + 1:03d}.jpg"
        sheet.save(os.path.join(OUT, name), quality=82)
        sheets.append({"sheet": name, "keys": chunk})
    for v in result.values():
        for c in v["candidates"]:
            c.pop("_img", None)
    json.dump({"sheets": sheets, "dishes": result, "diagnostics": DIAG[:200]}, open(os.path.join(OUT, "candidates.json"), "w"), indent=1)
    print(len(sheets), "sheets")


if __name__ == "__main__":
    main()
