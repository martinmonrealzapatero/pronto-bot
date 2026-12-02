#!/usr/bin/env python3
"""Request-match check for meal ideas (step 1, Martin 2 Dec 2026).

Builds the exact idea prompt Pronto sends (SYSTEM from _shared/meals.ts with
PRINCIPLES from _shared/principles.ts, and the user message as sendIdeas
builds it) for each request in request_set.json, against the real kitchen in
snapshot.json. Answers come from the free stand-in (pronto-model-main) or the
real model; this script never calls an API.

    python3 -I tests/real/request_match.py build OUTDIR
        writes OUTDIR/<id>.prompt.txt (typed T01..T20 and Anything A01..A10)
    python3 -I tests/real/request_match.py check OUTDIR
        reads OUTDIR/<id>.answer.json, runs the code checks Pronto runs
        (food numbers, raw meat words, raw egg, undercooked wording),
        and writes OUTDIR/ideas.md: every idea with its foods, for scoring.

Simplifications versus the live app, on purpose: no use-up plan, no belief
hedges, no portions, no favourites (they need the database). The most urgent
food line is kept. Anything runs carry the titles of the previous runs as
"Ideas already shown recently", as the app does over 2 days.
"""
import json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
FN = os.path.dirname(os.path.dirname(HERE))


def template(path, name):
    src = open(os.path.join(FN, "_shared", path)).read()
    m = re.search(r"const " + name + r" = `(.*?)`;", src, re.S)
    return m.group(1)


PRINCIPLES = template("principles.ts", "PRINCIPLES")
SYSTEM = template("meals.ts", "SYSTEM").replace("${PRINCIPLES}", PRINCIPLES)
SCHEMA_TEXT = re.search(r"const SCHEMA = (\{.*?\n\});", open(os.path.join(FN, "_shared", "meals.ts")).read(), re.S).group(1)

RAW_WORDS = re.compile(r"\braw\b|\bcrud[oa]\b|tartare|carpaccio", re.I)
RAW_EGG = re.compile(r"tiramis|\braw eggs?\b|uova crude|mayonnaise|maionese|zabaglione|eggnog|mousse", re.I)
EGG_SAFE = re.compile(r"egg[- ]free|without eggs?|no eggs?|senza uova|cooked eggs?|pasteuri[sz]ed", re.I)
UNDERCOOKED = re.compile(r"to your liking|runny|soft[- ]?(boiled|yolk|set)|jammy|dippy|sunny[- ]side|over[- ]easy|\brare\b|medium[- ]rare|still pink|slightly pink|a little pink|pink in the (middle|centre|center)", re.I)

FRESH_GROUPS_KEEP = ("pantry", "drink")


def kitchen():
    items = json.load(open(os.path.join(HERE, "snapshot.json")))
    # Order as the live query: by use-by, unknown last.
    items.sort(key=lambda i: (i.get("use_by_days") is None or i["food_group"] in FRESH_GROUPS_KEEP, i.get("use_by_days") or 0))
    return items


def food_list(items):
    out = []
    for n, i in enumerate(items):
        d = i.get("use_by_days")
        tag = f" ({d} days left)" if d is not None and i["food_group"] not in FRESH_GROUPS_KEEP else ""
        out.append(f"{n}: {i['name']}{tag}")
    return "\n".join(out)


def urgent_index(items):
    for n, i in enumerate(items):
        if i.get("use_by_days") is not None and i["food_group"] not in FRESH_GROUPS_KEEP:
            return n
    return None


# Port of _shared/refusals.ts and the "asked for" step of sendIdeas.
KIND_WORDS = {
    "pasta": r"pasta|spaghetti|penne|fusilli|linguine|tagliatelle|trofie|rigatoni|orecchiette|lasagn|gnocchi|tortell|ravioli|mezzelun|farfalle|maccheroni|paccheri|noodle",
    "rice": r"\brice\b|risott|riso\b|basmati|arborio",
    "meat": r"beef|pork|chicken|turkey|lamb|veal|mince|sausage|ham\b|bacon|speck|salami|prosciutto|manzo|maiale|pollo|tacchino|salsiccia|meat|burger",
    "fish": r"fish|salmon|tuna|cod|prawn|shrimp|seafood|pesce|salmone|tonno|gamber",
    "cheese": r"cheese|mozzarella|parmesan|parmigiano|grana|ricotta|gorgonzola|pecorino|burrata|stracchino|formaggio",
    "eggs": r"\beggs?\b|uov[ao]|omelet|frittata",
    "bread": r"bread|toast|piadin|focaccia|pane\b|sandwich",
}
SAME = {"carne": "meat", "pesce": "fish", "riso": "rice", "formaggio": "cheese", "uova": "eggs", "uovo": "eggs", "pane": "bread", "carbs": "pasta", "noodles": "pasta", "egg": "eggs"}
NEGATION = re.compile(r"\b(?:no|not|never|without|except|avoid|skip|nothing with|no more|not more|anything but|too much|enough|senza|niente|non)\s+(?:any\s+|more\s+|the\s+|a\s+|of\s+)?([^\W\d_][\w-]*)", re.I)
SKIP = {"sure", "too", "very", "much", "really", "so", "that", "too-much", "spicy", "heavy", "oven", "cooking", "time"}


def refused_foods(request):
    out = []
    for m in NEGATION.finditer(request or ""):
        w = m.group(1).lower()
        if w in SKIP:
            continue
        r = SAME.get(w, re.sub(r"(?<=..)s$", "", w))
        if r not in out:
            out.append(r)
    return out


def mentions_refused(text, refused):
    return any(re.search(KIND_WORDS.get(r, r"\b" + re.escape(r)), text, re.I) for r in refused)


def asks_for(asked, name):
    # Port of asksFor in _shared/meals.ts.
    return any(len(w) > 3 and re.search(r"(?:^|\b(?:with|use|using|the|my|some|up|of|and|cook|con)\s+(?:[\w-]+\s+)?)" + w, asked)
               for w in re.split(r"[^\w]+", name.lower()) if w)


def minutes_asked(text):
    # Port of minutesAsked in _shared/meals.ts.
    t = (text or "").lower()
    n = re.search(r"\b(\d{1,3})\s*(?:minutes|minute|mins|min)\b", t)
    if n:
        return max(5, min(180, int(n.group(1))))
    if re.search(r"\b(quick|quickly|fast|rapid|in a hurry|no time|veloce|rapido)\b", t):
        return 20
    return None


def prepare(request):
    """Items as sendIdeas sends them for this request, plus the extra lines."""
    items = kitchen()
    refused = refused_foods(request)
    items = [i for i in items if not refused or not mentions_refused(f"{i['name']} {i.get('raw_text') or ''}", refused)]
    asked = (request or "").lower().strip()
    asked_for = [i for i in items if asked and asks_for(asked, i["name"])]
    items = asked_for + [i for i in items if i not in asked_for]
    return items, refused, asked_for


def user_message(items, request=None, shown=(), refused=(), asked_for=()):
    u = urgent_index(items)
    parts = [
        f"Meal: dinner. Servings: 1. Cooking time: up to {minutes_asked(request) or 30} minutes.",
        f"Most urgent food: {u}." if u is not None else "",
        f"Ideas already shown recently: {', '.join(dict.fromkeys(shown))}." if shown else "",
        f"Request (the brief: every meal meets all of it): What I want: {request}" if request else "",
        f"They don't want: {', '.join(refused)}. No idea may contain it, not even as a small side; this beats the plan." if refused else "",
        f"They asked about {', '.join(i['name'].lower() for i in asked_for)}: every idea uses at least one of these (list it in item_ids), not all of them." if asked_for else "",
        "Foods:\n" + food_list(items),
    ]
    return "\n".join(p for p in parts if p)


def prompt(system, user):
    return f"APPLICATION INSTRUCTIONS:\n{system}\n\nINPUT:\n{user}\n\nOUTPUT SCHEMA:\n{SCHEMA_TEXT}\n"


def build(outdir, only=None):
    os.makedirs(outdir, exist_ok=True)
    rs = json.load(open(os.path.join(HERE, "request_set.json")))
    for r in rs["typed"]:
        if only and r["id"] not in only:
            continue
        items, refused, asked_for = prepare(r["text"])
        user = user_message(items, r["text"], (), refused, asked_for)
        open(os.path.join(outdir, f"{r['id']}.prompt.txt"), "w").write(prompt(SYSTEM, user))
        open(os.path.join(outdir, f"{r['id']}.user.txt"), "w").write(user)
    # Anything runs are built one at a time (A02 needs A01's titles): use `next`.


def shown_before(outdir, k):
    titles = []
    for j in range(max(1, k - 6), k):
        a = os.path.join(outdir, f"A{j:02d}.answer.json")
        if os.path.exists(a):
            titles += [o["title"] for o in json.load(open(a))["options"]]
    return titles[-18:]


def build_anything(outdir, k):
    user = user_message(kitchen(), None, shown_before(outdir, k))
    open(os.path.join(outdir, f"A{k:02d}.prompt.txt"), "w").write(prompt(SYSTEM, user))
    open(os.path.join(outdir, f"A{k:02d}.user.txt"), "w").write(user)


def check(outdir):
    rs = {r["id"]: r for r in json.load(open(os.path.join(HERE, "request_set.json")))["typed"]}
    lines, problems = [], 0
    for f in sorted(os.listdir(outdir)):
        if not f.endswith(".answer.json"):
            continue
        rid = f.split(".")[0]
        try:
            opts = json.load(open(os.path.join(outdir, f)))["options"]
        except Exception as e:
            lines.append(f"## {rid}: HARNESS PROBLEM (bad JSON: {e})")
            continue
        head = rs[rid]["text"] if rid in rs else "Anything"
        items, refused, _ = prepare(rs[rid]["text"] if rid in rs else None)
        lines.append(f"## {rid}: {head}")
        for k, o in enumerate(opts, 1):
            bad = []
            if any(not isinstance(n, int) or n < 0 or n >= len(items) for n in o["ingredients"]):
                bad.append("food number not on list")
            used = [items[n] for n in o["ingredients"] if isinstance(n, int) and 0 <= n < len(items)]
            text = f"{o['title']} {o['reason']}"
            if any(u["food_group"] == "raw_meat" for u in used) and RAW_WORDS.search(text):
                bad.append("raw meat words")
            if RAW_EGG.search(text) and not EGG_SAFE.search(text):
                bad.append("raw egg dish")
            if UNDERCOOKED.search(text):
                bad.append("undercooked wording")
            if refused and mentions_refused(o["title"], refused):
                bad.append("names a refused food")
            if o.get("to_buy"):
                bad.append("to_buy not allowed")
            problems += bool(bad)
            foods = ", ".join(u["name"] for u in used)
            flag = f"  CODE DROPS IT: {'; '.join(bad)}" if bad else ""
            lines.append(f"{k}. {o['title']} ({o['minutes']} min). {o['reason']} [foods: {foods}]{flag}")
        lines.append("")
    open(os.path.join(outdir, "ideas.md"), "w").write("\n".join(lines))
    print(f"{len([l for l in lines if l.startswith('## ')])} answers, {problems} ideas dropped by code checks -> {outdir}/ideas.md")


if __name__ == "__main__":
    cmd, outdir = sys.argv[1], sys.argv[2]
    if cmd == "build":
        build(outdir, sys.argv[3].split(",") if len(sys.argv) > 3 else None)
    elif cmd == "next":
        build_anything(outdir, int(sys.argv[3]))
    elif cmd == "check":
        check(outdir)
