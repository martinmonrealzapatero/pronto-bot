#!/usr/bin/env python3
"""Publish picked dish photos (step 2c). Runs in GitHub Actions only.

    python3 tools/photos/publish.py

Reads tools/photos/picks.json: {"candidates": "<path to candidates.json>",
"picks": {"<photo_key>": {"cell": "001-A3", "reason": "clear"} or {"cell": null, "reason": "lookalike"}}}.
For each pick: downloads the Pixabay large image, stores 3 sizes (1200, 600 and 160 px wide,
JPEG) in the public Supabase Storage bucket "photos" under dishes/<photo_key>/, and records
the photo with its credit and licence in tools/photos/library.json. Rejections are recorded
in tools/photos/rejected.json so the gap list knows. Uploads go through the photos-admin function with a one-run token
(PHOTOS_UPLOAD_TOKEN, set by the workflow); never printed.
"""
import io, json, os, sys, time, urllib.error, urllib.parse, urllib.request
from PIL import Image
import imagehash

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
HERE = os.path.join(ROOT, "tools", "photos")
URL = os.environ["SUPABASE_URL"].rstrip("/")
TOKEN = os.environ["PHOTOS_UPLOAD_TOKEN"]
SIZES = {"l": 1200, "m": 600, "s": 160}
BUCKET = "photos"


def upload(path, data):
    req = urllib.request.Request(f"{URL}/functions/v1/photos-admin?path={path}", data=data, method="POST",
                                 headers={"x-upload-token": TOKEN, "content-type": "image/jpeg"})
    try:
        return urllib.request.urlopen(req, timeout=60).status, ""
    except urllib.error.HTTPError as e:
        return e.code, e.read()[:200].decode(errors="replace")


def download(url):
    """Fetch an image, waiting and retrying when the site says too many requests (HTTP 429)."""
    for wait in (0, 20, 60):
        time.sleep(wait)
        try:
            data = urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (TavolaPhotoBot)"}), timeout=60).read()
            return Image.open(io.BytesIO(data)).convert("RGB")
        except urllib.error.HTTPError as e:
            if e.code != 429 or wait == 60:
                raise


def fresh_large(pid):
    key = os.environ.get("PIXABAY_API_KEY", "").strip()
    if not key:
        raise RuntimeError("link expired and no PIXABAY_API_KEY")
    url = "https://pixabay.com/api/?" + urllib.parse.urlencode({"key": key, "id": pid})
    hits = json.load(urllib.request.urlopen(url, timeout=30)).get("hits", [])
    if not hits:
        raise RuntimeError("photo no longer on Pixabay")
    return hits[0]["largeImageURL"]


def main():
    picks = json.load(open(os.path.join(HERE, "picks.json")))
    cand = json.load(open(os.path.join(ROOT, picks["candidates"])))
    cells = {c["cell"]: (k, c) for k, v in cand["dishes"].items() for c in v["candidates"]}
    lib_path, rej_path = os.path.join(HERE, "library.json"), os.path.join(HERE, "rejected.json")
    lib = json.load(open(lib_path)) if os.path.exists(lib_path) else {}
    rej = json.load(open(rej_path)) if os.path.exists(rej_path) else {}
    done = 0
    for key, p in picks["picks"].items():
        if not p.get("cell"):
            rej[key] = p.get("reason", "none fit"); continue
        k2, c = cells[p["cell"]]
        if k2 != key:
            sys.exit(f"{key}: cell {p['cell']} belongs to {k2}")
        try:
            try:
                img = download(c["large"])
            except urllib.error.HTTPError as e:
                # Pixabay's image links expire after about a day: ask the API for a fresh one.
                if e.code not in (400, 403, 404, 410) or c.get("provider", "pixabay") != "pixabay":
                    raise
                print(f"{key}: link expired, asking Pixabay for a fresh one")
                img = download(fresh_large(c["id"]))
        except Exception as e:
            # A refused download must not stop the run: record it and go on.
            print(f"{key}: download failed ({type(e).__name__} {getattr(e, 'code', '')} {str(e)[:80]}), left without a photo")
            rej[key] = "download refused"; continue
        if p.get("crop"):  # part of the photo, as fractions: left, top, right, bottom
            x0, y0, x1, y1 = p["crop"]
            img = img.crop((round(x0 * img.width), round(y0 * img.height), round(x1 * img.width), round(y1 * img.height)))
        paths = {}
        for name, w in SIZES.items():
            im = img.copy()
            if im.width > w:
                im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
            buf = io.BytesIO(); im.save(buf, "JPEG", quality=82, optimize=True)
            path = f"foods/{key[5:]}/{name}.jpg" if key.startswith("food_") else f"dishes/{key}/{name}.jpg"
            code, msg = upload(path, buf.getvalue())
            if code >= 300:
                sys.exit(f"upload failed {key} {name}: HTTP {code} {msg}")
            paths[name] = f"{URL}/storage/v1/object/public/{BUCKET}/{path}"
        src = c.get("source", "pixabay")
        lib[key] = {"kind": "food" if key.startswith("food_") else "dish", "source": src, ("pixabay_id" if src == "pixabay" else f"{src}_id"): c["id"],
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
