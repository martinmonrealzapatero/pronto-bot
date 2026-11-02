"""Phrasing test: how Pronto understands everyday messages.

Each line in phrasings.json is a message as people really write it (sloppy,
Italian, two requests in one) with what Pronto must make of it. Only the
message router runs (the small model, a fraction of a cent each); nothing is
acted on and no message is stored. Run from supabase/functions:

    python3 -I tests/real/phrasings.py            # all
    python3 -I tests/real/phrasings.py opened     # only phrasings containing "opened"
"""
import concurrent.futures as cf, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "sim"))
import run_suite as R  # noqa: E402  (the simulator's helpers)

SIM = 8

# A kitchen with every food the phrasings name.
def item(name, group, storage="fridge", days=4, **extra):
    return {"name": name, "food_group": group, "storage": storage, "use_by_days": days, "status": "full",
            "frozen_days_ago": None, "thawed_days_ago": None, "staple": False, "pack_size": "", "pack_count": 1, **extra}

KITCHEN = [
    item("Chicken breast", "raw_meat", days=1), item("Spicy chicken wings", "raw_meat", days=1),
    item("Minced beef", "raw_meat", days=1), item("Beef burgers", "raw_meat", days=1),
    item("Trofie pasta", "fresh_pasta"), item("Meat tortelloni", "fresh_pasta"),
    item("Zitone dry pasta", "pantry", "pantry", 300), item("Tomato passata", "pantry", "pantry", 300),
    item("Parma ham", "cured_meat"), item("Whole milk", "dairy"), item("Greek yoghurt", "dairy"),
    item("Eggs", "eggs", days=14), item("Mozzarella", "dairy"), item("Spinach", "leafy", days=2),
    item("Bread", "bread", "pantry", 3), item("Kiwi", "fruit_veg_hardy"),
    {**item("Salmon fillet", "raw_meat", "freezer", None), "frozen_days_ago": 5},
    {**item("Peas", "steam_veg", "freezer", None), "frozen_days_ago": 20},
]

SPEC = {
    "exists": True, "status": "approved", "code_age_days": 3, "consent_allergy": True, "consent_diet": True,
    "allergies": [], "diets": [], "other_avoid": [], "dislikes": "", "time_zone": "Europe/Rome",
    "meal_slots": "dinner_only", "servings": 2, "cook_minutes": 30, "items": KITCHEN, "receipt_days_ago": 1,
    "pending": "none", "ideas_sent": False, "ideas_days_ago": 0, "recipe_planned": 0, "bot_paused": False,
    "setup_done": True, "screen": "none", "presay": "",
}


def check(case, got):
    problems = []
    if not got or "category" not in got:
        return [f"no answer: {str(got)[:120]}"]
    if got["category"] not in case["cat"]:
        problems.append(f"understood as {got['category']}, expected {' or '.join(case['cat'])}")
    for want in case["foods"]:
        names = want["name"].split("|")
        hit = [f for f in got.get("foods", []) if any(n.lower() in f["name"].lower() for n in names)]
        if not hit:
            problems.append(f"no food matching '{want['name']}' (got {[f['name'] for f in got.get('foods', [])]})")
        elif not any(f["change"] == want["change"] for f in hit):
            problems.append(f"'{want['name']}' as {[f['change'] for f in hit]}, expected {want['change']}")
    if case.get("value") and str(got.get("value", "")).strip() != case["value"]:
        problems.append(f"value {got.get('value')!r}, expected {case['value']}")
    if case.get("meal") and got.get("meal") != case["meal"]:
        problems.append(f"meal {got.get('meal')}, expected {case['meal']}")
    if case.get("setting") and got.get("setting") != case["setting"]:
        problems.append(f"setting {got.get('setting')}, expected {case['setting']}")
    return problems


def main():
    R.KEY = R.project_key()
    R.unlock()
    cases = json.load(open(os.path.join(HERE, "phrasings.json")))
    if len(sys.argv) > 1:
        cases = [c for c in cases if sys.argv[1].lower() in c["text"].lower()]
    R.call({"action": "teardown", "sim": SIM})
    r = R.call({"action": "setup", "sim": SIM, "spec": SPEC})
    if r.get("error"):
        sys.exit(f"setup failed: {r['error']}")
    try:
        with cf.ThreadPoolExecutor(max_workers=6) as ex:
            got = list(ex.map(lambda c: R.call({"action": "route", "sim": SIM, "text": c["text"]}), cases))
    finally:
        R.call({"action": "teardown", "sim": SIM})
    failed = 0
    for case, g in zip(cases, got):
        problems = check(case, g)
        if problems:
            failed += 1
            print(f"FAIL  {case['text']!r}: {'; '.join(problems)}")
    print(f"\n{len(cases) - failed}/{len(cases)} understood correctly")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
