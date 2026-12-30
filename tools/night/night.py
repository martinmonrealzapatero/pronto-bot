#!/usr/bin/env python3
"""One night's new dishes, from one text file to everything the app needs (Martin, 30 Dec 2026). Rules: PLAYBOOK.md here.
    python3 -I tools/night/night.py <name> [--drop]      reads tools/night/dishes/<name>.txt (name: 20261231)
Per dish: a line "## id | title | cuisine | kind | technique | minutes | moods | foods | extras | difficulty | tools | photo"
followed by its steps as in supabase/recipes/full/compile.py. tools: "H", "OA", "OA H", "HM", "-" for nothing.
photo: a key from the order's photos (a good photo that has no dish yet), or "look: what the picture must show" for ChatGPT.
Writes supabase/recipes/new/<name>.json, full/<name>.txt, full.json, equipment.json, the database file, .github/deploy-migration.txt
and /tmp/night-photos.json (for tools/missing.py dishes, in the photo repo). Any problem: it says which dish, and nothing is
written for publishing. --drop leaves those dishes out and goes on with the rest."""
import json, os, re, subprocess, sys, datetime
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); R = ROOT + "/supabase/recipes"; sys.path.insert(0, R)
import check
NAME, DROP = sys.argv[1], "--drop" in sys.argv
assert re.fullmatch(r"\d{8}[a-z]?", NAME), "name: the day, like 20261231"
new, full, bad, looks, blocks = f"{R}/new/{NAME}.json", f"{R}/full/{NAME}.txt", {}, [], []
for l in open(f"{ROOT}/tools/night/dishes/{NAME}.txt"):
    if l.startswith("## "): blocks.append((l[3:].strip(), []))
    elif l.strip() and not l.startswith("//"): blocks[-1][1].append(l.strip())
seen = open(ROOT + "/supabase/functions/_shared/photo-seen.ts").read()
HIDDEN = set("garlic onion soy_sauce vinegar sugar honey flour butter lemon mustard mayonnaise milk white_wine tomato_paste breadcrumbs parsley basil cream stock".split())  # as in tools/photos/build_seen.py
taken = {r["photo_key"] for d in ("batches", "new") for f in os.listdir(f"{R}/{d}") if f.endswith(".json") and f != NAME + ".json" for r in json.load(open(f"{R}/{d}/{f}"))["recipes"]}
def run(*a): p = subprocess.run([sys.executable, "-I", *a], capture_output=True, text=True, cwd=ROOT); return p.returncode, (p.stdout + p.stderr).strip()
def dish(line):
    i, t, c, k, te, m, mo, fo, ex, di, to, ph = [x.strip() for x in line.split("|", 11)]
    own = not ph.startswith("look:")
    if own:
        # A photo we already have: it shows exactly this dish's foods (described by eye in photo-seen.ts), and no other dish has it.
        hit = re.search(rf"\n  {re.escape(ph)}: (\{{.*\}}),\n", seen)
        if not hit or '"extra": true' not in hit[1] or ph in taken: raise ValueError(f"no free photo {ph}")
        v = json.loads(hit[1]); sauce = {"passata", "chopped_tomatoes"} if v.get("sauce") == "red" or v["form"] == "curry" else set()  # tomato in the sauce isn't seen as a food
        shown, mine = set(v["see"]) - HIDDEN - sauce, set(fo.split()) - HIDDEN - sauce
        if shown != mine: raise ValueError(f"photo {ph} shows {sorted(shown)}, the dish has {sorted(mine)}")
    r = {"id": i, "title": t, "cuisine": c, "region": "Everyday", "kind": k, "minutes": int(m), "difficulty": di or "easy", "technique": te, "moods": mo.split(), "foods": fo.split(), "extras": [e.strip() for e in ex.split(",") if e.strip()],
         "swaps": [], "diets": [], "allergens": [], "steps": [], "photo_key": ph if own else "need_dish_" + i.replace("-", "_"), "tools": to if to != "-" else ""}
    r["allergens"], r["diets"] = check.computed(r)
    if not own: looks.append({"key": r["photo_key"], "dish": t, "look": ph[5:].strip(), "form": k, "see": [f for f in r["foods"] if f not in check.BASE][:4]})
    return r
def write(left):
    looks.clear(); recs = []
    for line, _ in left:
        try: recs.append(dish(line))
        except (ValueError, KeyError) as e: bad[line.split("|")[0].strip()] = repr(e)
    json.dump({"recipes": recs}, open(new, "w"), ensure_ascii=False, indent=1)
    open(full, "w").write("".join("# " + line.split("|")[0].strip() + "\n" + "\n".join(s) + "\n" for line, s in left if line.split("|")[0].strip() not in bad))
    run(R + "/equipment.py"); _, out = run(R + "/full/compile.py", NAME)
    for l in out.split("\n"):
        if " | " in l: bad.setdefault(l.split(" | ")[0], l.split(" | ", 1)[1])
    v = json.load(open(R + "/full.json"))
    for r in recs:
        if r["id"] in v: r["steps"] = [f"{c['title']}. " + " ".join(p["text"] for p in c["parts"]) for c in v[r["id"]]["versions"][0]["cards"]]; r["steps"] = [x.replace("half a cup of", "about 100 ml of") for x in r["steps"]] + ([f"Check that it is cooked through. {v[r['id']]['doneness']}"] if v[r["id"]]["doneness"] else [])
    json.dump({"recipes": recs}, open(new, "w"), ensure_ascii=False, indent=1)
    run(R + "/equipment.py"); _, out = run(R + "/check.py", f"{NAME}.json")
    for r in recs:  # an honest time: more than the longest step alone
        t = [int(b or a) for a, b in re.findall(r"(\d+)(?:\s*(?:-|–|to)\s*(\d+))? minutes?", " ".join(r["steps"]))]
        if t and max(t) >= r["minutes"]: bad[r["id"]] = f"says {r['minutes']} minutes, but one step alone takes {max(t)}"
    for l in out.split("\n"):
        m = re.match(r"FAIL \S+ (\S+): (.+)", l)
        if m: bad[m[1]] = (bad.get(m[1], "") + "; " + m[2]).strip("; ")
    return recs
recs = write(blocks)
for i, w in bad.items(): print(i, "|", w)
if bad and DROP:
    out = set(bad); blocks = [b for b in blocks if b[0].split("|")[0].strip() not in out]; bad.clear(); recs = write(blocks)
if bad or not recs:
    for f in (new, full): os.path.exists(f) and os.remove(f)
    run(R + "/equipment.py"); run(R + "/full/compile.py"); print(len(bad), "dishes to fix. Nothing written."); sys.exit(1)
mig = f"{datetime.datetime.now(datetime.timezone.utc):%Y%m%d%H%M%S}_night_{NAME}.sql"
code, out = run(R + "/gen_sql.py", f"{ROOT}/supabase/migrations/{mig}", "--new", f"--only={NAME}"); print(out)
if code: sys.exit(1)
open(ROOT + "/.github/deploy-migration.txt", "a").write(mig + "\n")  # each file runs once (tools/deploy/db_changes.py)
json.dump(looks, open("/tmp/night-photos.json", "w"), ensure_ascii=False)
print(len(recs), "dishes ready,", len(recs) - len(looks), "with a photo we already have,", len(looks), "for ChatGPT")
