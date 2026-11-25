# One-off: candidate step photos from Unsplash (Unsplash License only, no Unsplash+).
# mode=candidates: 6 small candidates per key into candidates/<key>/ plus meta.json.
# mode=final: download the picks in picks.json at 1200 px, 4:3, into tavola-app/assets/steps/.
import json, os, sys, time, urllib.request, urllib.parse
from io import BytesIO
from PIL import Image
UA = {"User-Agent": "Mozilla/5.0 (tavola step photos, one-off)"}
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
        raw = get("https://unsplash.com/napi/search/photos?per_page=20&query=" + urllib.parse.quote(words))
        print(key, "ok" if raw else "FAILED", flush=True)
        if not raw: continue
        res = [r for r in json.loads(raw).get("results", []) if not r.get("premium") and not r.get("plus")
               and (r.get("width", 0) >= 1600)][:6]
        os.makedirs(os.path.join(here, "candidates", key), exist_ok=True)
        meta[key] = []
        for n, r in enumerate(res):
            img = get(r["urls"]["raw"] + "&w=480&q=70&fm=jpg")
            if not img: continue
            open(os.path.join(here, "candidates", key, f"{n}.jpg"), "wb").write(img)
            meta[key].append({"n": n, "id": r["id"], "by": r["user"]["name"], "link": r["links"]["html"], "alt": r.get("alt_description")})
        time.sleep(1)
    json.dump(meta, open(os.path.join(here, "candidates", "meta.json"), "w"), indent=1)
elif mode == "final":
    picks = json.load(open(os.path.join(here, "picks.json")))
    meta = json.load(open(os.path.join(here, "candidates", "meta.json")))
    out = os.path.join(here, "..", "..", "tavola-app", "assets", "steps"); os.makedirs(out, exist_ok=True)
    src = ["# Step photos (Unsplash License: free to use, no attribution required)\n"]
    for key, n in picks.items():
        m = next(x for x in meta[key] if x["n"] == n)
        info = json.loads(get(f"https://unsplash.com/napi/photos/{m['id']}") or b"{}")
        if info.get("premium") or info.get("plus"): print("skip premium", key); continue
        img = get(info["urls"]["raw"] + "&w=1600&q=85&fm=jpg")
        im = Image.open(BytesIO(img)).convert("RGB"); W, H = im.size
        th = int(W * 3 / 4)
        if th <= H: im = im.crop((0, (H - th) // 2, W, (H - th) // 2 + th))
        else: tw = int(H * 4 / 3); im = im.crop(((W - tw) // 2, 0, (W - tw) // 2 + tw, H))
        im.resize((1200, 900), Image.LANCZOS).save(os.path.join(out, f"{key}.jpg"), quality=82, optimize=True, progressive=True)
        src.append(f"- {key}.jpg: {m['link']} by {m['by']}")
    open(os.path.join(out, "SOURCE.md"), "w").write("\n".join(src) + "\n")
