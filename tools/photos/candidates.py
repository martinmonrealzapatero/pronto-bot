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
OUT = sys.argv[1]
PER_ROW, ROWS = 6, 4
CELL_W, CELL_H, HEAD = 320, 240, 34
STOP = {"with", "and", "the", "style", "a", "of", "in", "on", "al", "alla", "di", "e", "con", "de", "la", "le", "s"}
FOOD_WORDS = {"food", "dish", "meal", "cuisine", "lunch", "dinner", "breakfast", "plate", "bowl", "cooking", "dessert"}


def recipes():
    out = {}
    d = os.path.join(ROOT, "supabase", "recipes", "batches")
    for f in sorted(os.listdir(d)):
        for r in json.load(open(os.path.join(d, f)))["recipes"]:
            out.setdefault(r["photo_key"], r)
    return out


def words(text):
    return [w for w in re.findall(r"[a-zà-ü]+", text.lower()) if w not in STOP and len(w) > 2]


UA = {"User-Agent": "Mozilla/5.0 (TavolaPhotoBot; +https://github.com/martinmonrealzapatero)"}
DIAG = []


def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30)


def search(q):
    url = "https://pixabay.com/api/?" + urllib.parse.urlencode({
        "key": KEY, "q": q[:95], "image_type": "photo", "safesearch": "true", "min_width": 1200,
        "per_page": 30, "category": "food"})
    try:
        hits = json.load(get(url)).get("hits", [])
        DIAG.append({"query": q, "hits": len(hits)})
        return hits
    except Exception as e:
        DIAG.append({"query": q, "error": f"{type(e).__name__} {getattr(e, 'code', '')}"})
        return []
    finally:
        time.sleep(0.8)  # well under 100 requests a minute


def fetch(url):
    return Image.open(io.BytesIO(get(url).read())).convert("RGB")


def font(size):
    for p in ("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf"):
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def main():
    if not KEY:
        sys.exit("PIXABAY_API_KEY missing")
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
        main_foods = " ".join(f.replace("_", " ") for f in r["foods"][:3])
        queries = [title, f"{main_foods} {r['kind'].replace('_', ' ')}", f"{r['cuisine'].replace('_', ' ')} {r['kind'].replace('_', ' ')}"]
        dish_words = set(words(r["title"])) | set(words(r["kind"].replace("_", " "))) | set(words(main_foods))
        picked = []
        for q in queries:
            for h in search(q):
                if h["id"] in seen_ids or h.get("imageWidth", 0) < 1200:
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
                picked.append({"id": h["id"], "page": h["pageURL"], "user": h.get("user"), "tags": h.get("tags"),
                               "large": h["largeImageURL"], "w": h["imageWidth"], "h": h["imageHeight"],
                               "hash": str(ph), "query": q, "_img": img})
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
