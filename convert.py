"""Turns the photos in the bucket "photos" from JPEG into WebP, at the same addresses (Martin's yes, 2 Jan 2027, 12:40).
files.txt: name, md5 and size of every file as it was. Each JPEG comes from its copy on GitHub when the md5 is
the same, else from storage. "keep" first saves copies of the files that GitHub doesn't have."""
import hashlib, io, os, sys, time, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor, ProcessPoolExecutor
import numpy as np
from PIL import Image
U = f"https://{os.environ['PROJECT_REF']}.supabase.co"; T = os.environ["PHOTOS_UPLOAD_TOKEN"]
L = [l.split() for l in open("files.txt") if l.strip()]
TRIAL = {"dishes/mussels_tomato_garlic_bread/l.jpg", "dishes/amatriciana/l.jpg", "dishes/amatriciana/m.jpg", "ingredients/eggs/l.jpg", "ingredients/eggs/t.jpg", "foods/bell_pepper/l.jpg"}
def source(n, md5):
    for d in ("../ing", "../dish", "../copies"):
        p = f"{d}/{n}"
        if os.path.exists(p):
            b = open(p, "rb").read()
            if hashlib.md5(b).hexdigest() == md5: return b, "git"
    with urllib.request.urlopen(f"{U}/storage/v1/object/public/photos/{n}?v={md5[:8]}", timeout=60) as r: b = r.read()
    return (b, "storage") if hashlib.md5(b).hexdigest() == md5 else (None, "changed since, left alone")
def make(x):
    n, md5, _ = x
    try: b, where = source(n, md5)
    except Exception as e: return n, None, f"source {type(e).__name__}", 0, 0
    if b is None or where != "git": return n, None, where + ", no copy: left alone", 0, 0   # never replace a photo without a copy
    im = Image.open(io.BytesIO(b)).convert("RGB"); a = np.asarray(im, float)
    for q in (80, 86, 92):
        o = io.BytesIO(); im.save(o, "WEBP", quality=q, method=6)
        p = 10 * np.log10(65025 / max(1e-9, np.mean((a - np.asarray(Image.open(o).convert("RGB"), float)) ** 2)))
        if p >= 34: break
    w = o.getvalue()
    return (n, w, where, p, len(b)) if len(w) < 0.95 * len(b) else (n, None, "kept as JPEG", p, len(b))
def put(n, w):
    for wait in (0, 5, 20, 40):
        time.sleep(wait)
        try:
            urllib.request.urlopen(urllib.request.Request(f"{U}/functions/v1/photos-admin?path={n}", data=w, method="POST", headers={"x-upload-token": T, "content-type": "image/webp"}), timeout=60).read(); return True
        except urllib.error.HTTPError as e:
            if e.code in (400, 403, 413, 415): print(n, e.code); return False
        except Exception: pass
    print(n, "no answer"); return False
if sys.argv[1:] == ["keep"]:
    notes = {}
    for n, md5, _ in L:
        b, where = source(n, md5); notes[where] = notes.get(where, 0) + 1
        if where == "storage":
            os.makedirs(os.path.dirname(f"/tmp/keep/{n}"), exist_ok=True); open(f"/tmp/keep/{n}", "wb").write(b)
    print("copies:", notes)
elif __name__ == "__main__":
    if open("mode.txt").read().strip() == "trial": L = [x for x in L if x[0] in TRIAL]
    t0 = time.time(); up = bad = old = new = 0; notes = {}; worst = []
    with ProcessPoolExecutor(os.cpu_count()) as pool, ThreadPoolExecutor(10) as net:
        for i in range(0, len(L), 400):
            if time.time() - t0 > 110 * 60: print("out of time at", i); break
            jobs = []
            for n, w, where, p, b in pool.map(make, L[i:i + 400], chunksize=8):
                notes[where] = notes.get(where, 0) + 1
                if w: jobs.append((n, w)); old += b; new += len(w); worst.append((round(float(p), 1), n))
            r = list(net.map(lambda j: put(*j), jobs)); up += sum(r); bad += len(r) - sum(r)
    print(f"{up} replaced, {bad} failed of {len(L)}; {old / 1e6:.1f} MB became {new / 1e6:.1f} MB; sources {notes}; lowest quality {sorted(worst)[:5]}")
    sys.exit(1 if bad else 0)
