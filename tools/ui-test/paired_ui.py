#!/usr/bin/env python3
"""Old vs new app on the same people (same accounts, same dice).
Per section: happy share (4-5) with 95% Wilson intervals for each version,
and the paired change in score with a 95% bootstrap interval.
Strict: "better" only if the interval of the paired change is above 0.
Usage: paired_ui.py <old-round> <new-round>"""
import glob, json, math, random, sys

OLD, NEW = sys.argv[1], sys.argv[2]
SECTIONS = ["chat", "replies", "fridge", "quick_check", "you", "receipt", "overall", "easy_to_learn"]

def load(r):
    out = {}
    for f in glob.glob(f"/home/claude/uitest/results/{r}/*.json"):
        if f.endswith("personas.json"): continue
        d = json.load(open(f))
        if d.get("run_invalid") or d.get("test_invalid"): continue
        out[d["id"]] = d
    return out

def score(d, s):
    x = d.get("sections", {}).get(s, {})
    return x.get("score") if x.get("used") and isinstance(x.get("score"), (int, float)) else None

def wilson(k, n, z=1.96):
    if not n: return (0, 0)
    p = k / n; dd = 1 + z * z / n; c = p + z * z / (2 * n); r = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))
    return ((c - r) / dd, (c + r) / dd)

a, b = load(OLD), load(NEW)
both = sorted(set(a) & set(b))
print(f"{OLD} vs {NEW}: {len(both)} people tested on both")
random.seed(11)
for s in SECTIONS:
    sa = [score(a[i], s) for i in both]; sb = [score(b[i], s) for i in both]
    ha = [x for x in sa if x is not None]; hb = [x for x in sb if x is not None]
    pairs = [(x, y) for x, y in zip(sa, sb) if x is not None and y is not None]
    line = f"  {s:13}"
    for name, h in (("old", ha), ("new", hb)):
        if h:
            k = sum(1 for x in h if x >= 4); lo, hi = wilson(k, len(h))
            line += f" {name} {k}/{len(h)} happy ({lo:.0%}-{hi:.0%}), mean {sum(h)/len(h):.1f};"
        else: line += f" {name} not used;"
    if len(pairs) >= 3:
        d = [y - x for x, y in pairs]
        bs = sorted(sum(random.choice(d) for _ in d) / len(d) for _ in range(2000))
        lo, hi = bs[50], bs[1949]
        verdict = "better" if lo > 0 else ("worse" if hi < 0 else "no clear change")
        line += f" paired change {sum(d)/len(d):+.2f} (95% {lo:+.2f} to {hi:+.2f}, n={len(d)}): {verdict}"
    print(line)
ka = [a[i].get("would_keep_using") for i in both]; kb = [b[i].get("would_keep_using") for i in both]
print(f"  would keep using: old {sum(1 for x in ka if x)}/{len(both)}, new {sum(1 for x in kb if x)}/{len(both)}")
