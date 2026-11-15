# Paired comparison of two runs on the same seeds and people, with 95%
# bootstrap intervals (resampling people). A difference whose interval
# includes 0 is reported as "no clear difference".
# Usage: python3 -I paired.py <baseline-prefix> <new-prefix> [day]
#   day: optional, read the per-week snapshot nearest to that day (for
#   month-1 numbers inside a longer run).
import glob, json, random, sys

A, B = sys.argv[1], sys.argv[2]
DAY = int(sys.argv[3]) if len(sys.argv) > 3 else None

def load(prefix):
    out = {}
    for f in sorted(glob.glob(f"out-{prefix}-s*/metrics.json")):
        seed = f.split("-s")[-1].split("/")[0]
        for r in json.load(open(f)):
            out[(seed, r["id"])] = r
    return out

def metric(r, k):
    if DAY is not None:
        cut = [w for w in r.get("cum", []) if w["day"] <= DAY]
        if cut:
            c = cut[-1]
            if k in c: return c[k]
    if k == "retained": return 1.0 if r["active"] else 0.0
    if k == "misses": return sum(r.get("missItems", {}).values())
    if k == "noneFit": return r["ideasNoneFit"]
    if k == "questions": return r["questionsSeen"]
    if k == "binned": return r.get("binned", 0)
    if k == "fit": return r["ideaFit"]
    return r.get(k, 0)

a, b = load(A), load(B)
keys = sorted(set(a) & set(b))
print(f"{A} vs {B}: {len(keys)} paired people" + (f", at day {DAY}" if DAY else ""))
random.seed(7)
for k in ["retained", "misses", "noneFit", "questions", "binned"]:
    xa = [metric(a[x], k) for x in keys]; xb = [metric(b[x], k) for x in keys]
    d = [q - p for p, q in zip(xa, xb)]
    ma, mb = sum(xa) / len(xa), sum(xb) / len(xb)
    boots = []
    for _ in range(2000):
        s = [d[random.randrange(len(d))] for _ in d]
        boots.append(sum(s) / len(s))
    boots.sort(); lo, hi = boots[50], boots[1949]
    rel = f"{(mb - ma) / ma * 100:+.0f}%" if ma else "n/a"
    verdict = "no clear difference" if lo <= 0 <= hi else ("higher" if lo > 0 else "lower")
    print(f"  {k:10} {ma:7.3f} -> {mb:7.3f}  ({rel}; diff 95% CI {lo:+.3f} to {hi:+.3f}): {verdict}")
