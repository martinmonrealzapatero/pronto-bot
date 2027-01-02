#!/usr/bin/env python3
"""Adds new dish photos that were looked at one by one (the daily photo run, PLAYBOOK.md).

  python3 tools/photos/add_new.py approved.json NEEDS_JSON UPLOAD_DIR

approved.json: [{"key": "need_...", "file": "/path/photo.png", "source": "pixabay" | "chatgpt",
  and, only where the picture shows something else than was asked for: "form", "see", "shape", "sauce",
  "smooth", "cold", "only", and "crop" [x0,y0,x1,y1] as fractions of the centre square}]. UPLOAD_DIR: a checkout of the branch photos/dish-files.
Writes the note for each photo (seen-notes.txt), two sizes (l and m, as WebP) into UPLOAD_DIR/dishes and its manifest.
Then run build_seen.py and the tests."""
import io, json, os, re, sys
from PIL import Image, ImageCms, ImageOps
ok, needs, out = json.load(open(sys.argv[1])), {n["key"]: n for n in json.load(open(sys.argv[2]))}, sys.argv[3]
notes = open("tools/photos/seen-notes.txt").read(); have = set(re.findall(r"^(\w+) \|", notes, re.M)); lines, man = [], []
foods = set(re.findall(r"\b([a-z_]+): \"", open("supabase/functions/_shared/dish-photo.ts").read())) | {f for m in re.findall(r"see=(\S+)", notes) for f in m.split(",")}
for a in ok:
    k = a["key"]; n = needs.get(k, {})
    assert re.fullmatch(r"need_[a-z0-9_]+", k), k
    if k in have: print("already there:", k); continue
    see = a.get("see", n.get("see")); form = a.get("form", n.get("form")); unknown = [f for f in see if f not in foods]
    if unknown: print(f"note: {k} shows {unknown}, foods the matcher doesn't know yet")
    shape, sauce = a.get("shape", n.get("shape")) or "", a.get("sauce", n.get("sauce")) or ""
    bits = [shape.split(" ")[0]] if shape else []
    if sauce == "smooth" or a.get("smooth"): bits.append("smooth")
    if sauce and sauce != "smooth": bits.append(sauce)
    if shape.endswith("salad") or a.get("cold"): bits.append("salad")
    bits += [f"form={form}", "see=" + ",".join(see)] + ([f"only={a['only']}"] if a.get("only") else [])
    im = Image.open(a["file"]); icc = im.info.get("icc_profile"); im = ImageOps.exif_transpose(im).convert("RGB")
    if icc:
        try: im = ImageCms.profileToProfile(im, ImageCms.ImageCmsProfile(io.BytesIO(icc)), ImageCms.createProfile("sRGB"))
        except Exception: pass
    if a.get("crop"):
        q = min(im.size); ox, oy = (im.width - q) / 2, (im.height - q) / 2; c = a["crop"]
        # Never past the edge of the picture: that leaves a black strip (27 Dec).
        im = im.crop((max(0, round(ox + c[0] * q)), max(0, round(oy + c[1] * q)), min(im.width, round(ox + c[2] * q)), min(im.height, round(oy + c[3] * q))))
        if min(im.size) < 600: print("small after cropping:", k, im.size)
    os.makedirs(f"{out}/dishes/{k}", exist_ok=True)
    for s, w in (("l", 1200), ("m", 600)):
        w = min(w, im.width); im.resize((w, round(im.height * w / im.width)), Image.LANCZOS).save(f"{out}/dishes/{k}/{s}.jpg", "WEBP", quality=80, method=6)  # WebP inside, .jpg outside: see PLAYBOOK, Sizes
    lines.append(f"{k} | {' '.join(bits)}"); man.append({"key": k})
if lines:
    if "# --- Photos made for dishes that had none" not in notes: lines.insert(0, "# --- Photos made for dishes that had none (photo_gaps, daily photo run). Usable by any dish they fit.")
    open("tools/photos/seen-notes.txt", "a").write("\n".join(lines) + "\n")
json.dump(man, open(f"{out}/dishes/manifest.json", "w"), indent=1)
print(len(man), "photos added")
