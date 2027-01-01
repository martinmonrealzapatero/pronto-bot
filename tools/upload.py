"""Uploads the large ingredient photos (ingredients/<key>/l.jpg, 1 Jan 2027) to the
public "photos" bucket through the photos-admin function. Run by
.github/workflows/ingredient-photos.yml on this branch only. (18 Dec: t, s and m.)"""
import glob, os, sys, time, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor
URL = os.environ["SUPABASE_URL"].rstrip("/"); TOKEN = os.environ["PHOTOS_UPLOAD_TOKEN"]
def one(path):
    data = open(path, "rb").read()
    for wait in (0, 5, 20, 40):
        time.sleep(wait)
        req = urllib.request.Request(f"{URL}/functions/v1/photos-admin?path={path}", data=data, method="POST",
                                     headers={"x-upload-token": TOKEN, "content-type": "image/jpeg"})
        try:
            urllib.request.urlopen(req, timeout=60).read(); return True
        except urllib.error.HTTPError as e:
            if wait == 40 or e.code in (400, 403, 413, 415): print(f"{path}: HTTP {e.code}"); return False
        except Exception as e:
            if wait == 40: print(f"{path}: {type(e).__name__}"); return False
files = sorted(glob.glob("ingredients/*/l.jpg"))
with ThreadPoolExecutor(5) as ex: ok = list(ex.map(one, files))
print(f"{sum(ok)} files uploaded, {len(ok) - sum(ok)} failed, {len(files)} foods")
sys.exit(0 if files and all(ok) else 1)
