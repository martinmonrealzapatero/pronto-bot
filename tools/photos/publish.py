#!/usr/bin/env python3
"""Publish picked dish photos (step 2c). Runs in GitHub Actions only.

    python3 tools/photos/publish.py

Reads tools/photos/picks.json: {"candidates": "<path to candidates.json>",
"picks": {"<photo_key>": {"cell": "001-A3", "reason": "clear"} or {"cell": null, "reason": "lookalike"}}}.
For each pick: downloads the Pixabay large image, stores 3 sizes (1200, 600 and 160 px wide,
JPEG) in the public Supabase Storage bucket "photos" under dishes/<photo_key>/, and records
the photo with its credit and licence in tools/photos/library.json. Rejections are recorded
in tools/photos/rejected.json so the gap list knows. Needs SUPABASE_SERVICE_KEY and
SUPABASE_URL (the workflow fetches the key and masks it); never prints it.
"""
import io, json, os, sys, urllib.request
from PIL import Image
import imagehash

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
HERE = os.path.join(ROOT, "tools", "photos")
URL = os.environ["SUPABASE_URL"].rstrip("/")
SKEY = os.environ["SUPABASE_SERVICE_KEY"]
SIZES = {"l": 1200, "m": 600, "s": 160}
BUCKET = "photos"


def api(method, path, data=None, ctype="application/json"):
    req = urllib.request.Request(f"{URL}/storage/v1/{path}", data=data, method=method,
                                 headers={"Authorization": f"Bearer {SKEY}", "apikey": SKEY, "Content-Type": ctype, "x-upsert": "true"})
    try:
        return urllib.request.urlopen(req, timeout=60).status
    except urllib.error.HTTPError as e:
        return e.code


def main():
    picks = json.load(open(os.path.join(HERE, "picks.json")))
    cand = json.load(open(os.path.join(ROOT, picks["candidates"])))
    cells = {c["cell"]: (k, c) for k, v in cand["dishes"].items() for c in v["candidates"]}
    lib_path, rej_path = os.path.join(HERE, "library.json"), os.path.join(HERE, "rejected.json")
    lib = json.load(open(lib_path)) if os.path.exists(lib_path) else {}
    rej = json.load(open(rej_path)) if os.path.exists(rej_path) else {}
    # Bucket (public read: dish photos are not personal data).
    st = api("POST", "bucket", json.dumps({"id": BUCKET, "name": BUCKET, "public": True}).encode())
    print("bucket:", st)
    done = 0
    for key, p in picks["picks"].items():
        if not p.get("cell"):
            rej[key] = p.get("reason", "none fit"); continue
        k2, c = cells[p["cell"]]
        if k2 != key:
            sys.exit(f"{key}: cell {p['cell']} belongs to {k2}")
        img = Image.open(io.BytesIO(urllib.request.urlopen(urllib.request.Request(c["large"], headers={"User-Agent": "Mozilla/5.0 (TavolaPhotoBot)"}), timeout=60).read())).convert("RGB")
        paths = {}
        for name, w in SIZES.items():
            im = img.copy()
            if im.width > w:
                im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
            buf = io.BytesIO(); im.save(buf, "JPEG", quality=82, optimize=True)
            path = f"dishes/{key}/{name}.jpg"
            code = api("POST", f"object/{BUCKET}/{path}", buf.getvalue(), "image/jpeg")
            if code >= 300:
                sys.exit(f"upload failed {key} {name}: HTTP {code}")
            paths[name] = f"{URL}/storage/v1/object/public/{BUCKET}/{path}"
        src = c.get("source", "pixabay")
        lib[key] = {"kind": "dish", "source": src, ("pixabay_id" if src == "pixabay" else f"{src}_id"): c["id"],
                    "page": c["page"], "author": c["user"], "licence": c.get("licence", "Pixabay Content License"), "hash": str(imagehash.phash(img)), "urls": paths,
                    "reason": p.get("reason", "")}
        rej.pop(key, None)
        done += 1
        print(f"{key}: published")
    json.dump(lib, open(lib_path, "w"), indent=1, sort_keys=True)
    json.dump(rej, open(rej_path, "w"), indent=1, sort_keys=True)
    print(f"{done} published, {len(rej)} without a photo in total, library {len(lib)}")


if __name__ == "__main__":
    main()
