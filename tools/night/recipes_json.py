#!/usr/bin/env python3
"""All cookbook dishes with their tags and tools, for kitchens.ts: the live ones, and the new ones marked "new"."""
import glob, json, os, sys
R = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))) + "/supabase/recipes"; sys.path.insert(0, R)
from tags import auto_tags; from equipment import needs
P = {f["key"] for f in json.load(open(R + "/foods.json"))["foods"] if f["group"] == "Produce"}
out = []
for f in sorted(glob.glob(R + "/batches/*.json")) + [R + "/new/16.json"]:
    for r in json.load(open(f))["recipes"]:
        r.update(auto_tags(r, P)); r["needs"] = needs(r); r["new"] = "/new/" in f; out.append(r)
json.dump(out, open(sys.argv[1], "w"), ensure_ascii=False)
