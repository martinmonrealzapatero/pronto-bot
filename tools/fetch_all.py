"""Copies every cookbook recipe's photo (l, m, s) from the app's public photo
store into this branch, so all recipe photos are kept on GitHub (Martin, 21 Dec).
16 downloads at a time (the first run, one at a time, was too slow)."""
import os, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
BASE = "https://icriegnfvpktzfllagnt.supabase.co/storage/v1/object/public/photos/dishes"
keys = [k.strip() for k in open("keys.txt") if k.strip()]
jobs = [(k, s) for k in keys for s in "lms"]
for k in keys: os.makedirs(f"dishes/{k}", exist_ok=True)
def get(job):
    k, s = job
    for wait in (0, 3, 10):
        time.sleep(wait)
        try:
            data = urllib.request.urlopen(f"{BASE}/{k}/{s}.jpg", timeout=20).read()
            if data[:2] != b"\xff\xd8": raise ValueError("not a jpeg")
            open(f"dishes/{k}/{s}.jpg", "wb").write(data); return None
        except Exception as e:
            err = f"{k}/{s}: {type(e).__name__}"
    return err
with ThreadPoolExecutor(16) as ex:
    fails = [e for e in ex.map(get, jobs) if e]
print("\n".join(fails[:20]))
print(f"{len(keys)} recipes, {len(jobs) - len(fails)} files copied, {len(fails)} failed")
sys.exit(1 if fails else 0)
