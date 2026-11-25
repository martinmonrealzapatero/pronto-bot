# One-off: candidate step photos from Pexels (Pexels License: free, no
# attribution needed). Unsplash now refuses searches without a key (401, 25 Nov).
# Needs the repository secret PEXELS_KEY (free key from pexels.com/api).
# mode=candidates: 6 small candidates per key into candidates/<key>/ plus meta.json.
# mode=final: download the picks in picks.json at 1200 px, 4:3, into tavola-app/assets/steps/.
import json, os, sys, time, urllib.request, urllib.parse
from io import BytesIO
from PIL import Image
UA = {"User-Agent": "Mozilla/5.0 (tavola step photos, one-off)", "Authorization": os.environ.get("PEXELS_KEY", "")}
fails = 0
def get(url):
    global fails
    for i in range(2):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=12).read()
        except Exception as e:
            print("retry", url[:90], e, flush=True); time.sleep(2)
    fails += 1
    if fails >= 8: sys.exit("too many failures, stopping")
    return None
here = os.path.dirname(__file__)
mode = sys.argv[1]
if mode == "candidates":
    q = json.load(open(os.path.join(here, "queries.json")))
    meta = {}
    for key, words in q.items():
        raw = get("https://api.pexels.com/v1/search?per_page=20&orientation=landscape&query=" + urllib.parse.quote(words))
        print(key, "ok" if raw else "FAILED", flush=True)
        if not raw: continue
        res = [r for r in json.loads(raw).get("photos", []) if r.get("width", 0) >= 1600][:6]
        os.makedirs(os.path.join(here, "candidates", key), exist_ok=True)
        meta[key] = []
        for n, r in enumerate(res):
            img = get(r["src"]["medium"])
            if not img: continue
            open(os.path.join(here, "candidates", key, f"{n}.jpg"), "wb").write(img)
            meta[key].append({"n": n, "id": r["id"], "by": r["photographer"], "link": r["url"], "alt": r.get("alt"), "big": r["src"]["original"]})
        time.sleep(1)
    json.dump(meta, open(os.path.join(here, "candidates", "meta.json"), "w"), indent=1)
elif mode == "final":
    picks = json.load(open(os.path.join(here, "picks.json")))
    meta = json.load(open(os.path.join(here, "candidates", "meta.json")))
    out = os.path.join(here, "..", "..", "tavola-app", "assets", "steps"); os.makedirs(out, exist_ok=True)
    src = ["# Step photos (Pexels License: free to use, no attribution required)\n"]
    for key, n in picks.items():
        m = next(x for x in meta[key] if x["n"] == n)
        img = get(m["big"] + "?auto=compress&w=1600")
        im = Image.open(BytesIO(img)).convert("RGB"); W, H = im.size
        th = int(W * 3 / 4)
        if th <= H: im = im.crop((0, (H - th) // 2, W, (H - th) // 2 + th))
        else: tw = int(H * 4 / 3); im = im.crop(((W - tw) // 2, 0, (W - tw) // 2 + tw, H))
        im.resize((1200, 900), Image.LANCZOS).save(os.path.join(out, f"{key}.jpg"), quality=82, optimize=True, progressive=True)
        src.append(f"- {key}.jpg: {m['link']} by {m['by']}")
    open(os.path.join(out, "SOURCE.md"), "w").write("\n".join(src) + "\n")
