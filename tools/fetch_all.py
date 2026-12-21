"""Copies every cookbook recipe's photo (l, m, s) from the app's public photo
store into this branch, so all recipe photos are kept on GitHub (Martin, 21 Dec)."""
import os, sys, time, urllib.request
BASE = "https://icriegnfvpktzfllagnt.supabase.co/storage/v1/object/public/photos/dishes"
keys = [k.strip() for k in open("keys.txt") if k.strip()]
fail = 0
for k in keys:
    os.makedirs(f"dishes/{k}", exist_ok=True)
    for s in "lms":
        for wait in (0, 5, 20):
            time.sleep(wait)
            try:
                data = urllib.request.urlopen(f"{BASE}/{k}/{s}.jpg", timeout=60).read()
                assert data[:2] == b"\xff\xd8"
                open(f"dishes/{k}/{s}.jpg", "wb").write(data); break
            except Exception as e:
                if wait == 20: print(f"{k}/{s}: {type(e).__name__}"); fail += 1
print(f"{len(keys)} recipes, {fail} files failed")
sys.exit(1 if fail else 0)
