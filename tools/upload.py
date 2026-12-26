"""Uploads Tavola's 483 new dish photos (dishes/<key>/{l,m,s}.jpg) to the public
"photos" bucket through the photos-admin function. Run by
.github/workflows/dish-photos.yml on this branch only."""
import json, os, sys, time, urllib.error, urllib.request
URL = os.environ["SUPABASE_URL"].rstrip("/"); TOKEN = os.environ["PHOTOS_UPLOAD_TOKEN"]
M = json.load(open("dishes/manifest.json"))
done = fail = 0
for m in M:
    k = m["key"]; d = m.get("folder", "dishes")
    for s in "lms":
        data = open(f"{d}/{k}/{s}.jpg", "rb").read()
        for wait in (0, 5, 20):
            time.sleep(wait)
            req = urllib.request.Request(f"{URL}/functions/v1/photos-admin?path={d}/{k}/{s}.jpg", data=data, method="POST",
                                         headers={"x-upload-token": TOKEN, "content-type": "image/jpeg"})
            try:
                urllib.request.urlopen(req, timeout=60).read(); done += 1; break
            except urllib.error.HTTPError as e:
                msg = e.read()[:150].decode(errors="replace")
                if wait == 20 or e.code in (400, 403, 413, 415): print(f"{k}/{s}: HTTP {e.code} {msg}"); fail += 1; break
            except Exception as e:
                if wait == 20: print(f"{k}/{s}: {type(e).__name__}"); fail += 1
print(f"{done} files uploaded, {fail} failed, {len(M)} dishes")
sys.exit(1 if fail else 0)
