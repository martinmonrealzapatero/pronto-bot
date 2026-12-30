#!/usr/bin/env python3
"""New cookbook dishes from one line each (tools/night/dishes.txt) plus their full steps (supabase/recipes/full/16.txt)
into supabase/recipes/new/16.json, in the shape check.py wants. The short steps are the full ones, so they can't differ.
    python3 -I tools/night/build_batch.py
Line: id | title | cuisine | kind | technique | minutes | moods | foods | extras | difficulty"""
import json, os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); sys.path.insert(0, ROOT + "/supabase/recipes")
import check
out = []
for l in open(ROOT + "/tools/night/dishes.txt"):
    if not l.strip() or l[0] == "#": continue
    i, t, c, k, te, m, mo, fo, ex, di = [x.strip() for x in l.split("|")]
    out.append({"id": i, "title": t, "cuisine": c, "region": "Everyday", "kind": k, "minutes": int(m), "difficulty": di or "easy", "technique": te, "moods": mo.split(), "foods": fo.split(),
                "extras": [e.strip() for e in ex.split(",") if e.strip()], "swaps": [], "diets": [], "allergens": [], "steps": [], "photo_key": "need_dish_" + i.replace("-", "_")})
full = os.path.join(ROOT, "supabase/recipes/full.json"); full = json.load(open(full)) if os.path.exists(full) else {}
for r in out:
    r["allergens"], r["diets"] = check.computed(r)
    v = full.get(r["id"])
    if v: r["steps"] = [f"{c['title']}. " + " ".join(p["text"] for p in c["parts"]) for c in v["versions"][0]["cards"]]
    if v: r["steps"] = [x.replace("half a cup of", "about 100 ml of") for x in r["steps"]] + ([f"Check that it is cooked through. {v['doneness']}"] if v["doneness"] else [])
os.makedirs(ROOT + "/supabase/recipes/new", exist_ok=True)
json.dump({"recipes": out}, open(ROOT + "/supabase/recipes/new/16.json", "w"), ensure_ascii=False, indent=1); print(len(out), "dishes")
