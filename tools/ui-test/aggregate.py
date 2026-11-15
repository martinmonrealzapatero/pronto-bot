#!/usr/bin/env python3
"""Per section: how many used it, share scoring 4-5 ("happy"), mean score,
plus issues grouped by section and severity. Usage: aggregate.py <round> [<round> ...]"""
import glob, json, sys, collections as C

SECTIONS = ["chat", "replies", "fridge", "quick_check", "you", "receipt", "overall", "easy_to_learn"]
import math
def wilson(k, n, z=1.96):
    if not n: return (0, 0)
    p = k / n; d = 1 + z*z/n; c = p + z*z/(2*n); r = z*math.sqrt(p*(1-p)/n + z*z/(4*n*n))
    return ((c - r) / d, (c + r) / d)
for rnd in sys.argv[1:]:
    rows = []
    for f in sorted(glob.glob(f"/home/claude/uitest/results/{rnd}/*.json")):
        if f.endswith("personas.json"): continue
        try: rows.append(json.load(open(f)))
        except Exception as e: print("bad file", f, e)
    print(f"== {rnd}: {len(rows)} people")
    for s in SECTIONS:
        sc = [r["sections"][s]["score"] for r in rows if r.get("sections", {}).get(s, {}).get("used") and isinstance(r["sections"][s].get("score"), (int, float))]
        if not sc: print(f"  {s:12} not used"); continue
        k = sum(1 for x in sc if x >= 4); happy = k / len(sc); lo, hi = wilson(k, len(sc))
        # Strict: a pass needs the whole 95% interval at or above 70%; "likely" if only the estimate is.
        flag = "PASS" if lo >= 0.7 else ("likely, not proven" if happy >= 0.7 else "below 70%")
        print(f"  {s:12} n={len(sc):2}  happy={happy:4.0%} (95% {lo:.0%}-{hi:.0%})  mean={sum(sc)/len(sc):.2f}  {flag}")
    keep = [r.get("would_keep_using") for r in rows if r.get("would_keep_using") is not None]
    if keep: print(f"  would keep using: {sum(keep)}/{len(keep)}")
    sev = C.Counter((i.get("section"), i.get("severity")) for r in rows for i in r.get("issues", []))
    print("  issues:", ", ".join(f"{a}/{b}:{n}" for (a, b), n in sev.most_common()))
