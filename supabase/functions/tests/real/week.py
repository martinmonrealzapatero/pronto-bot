"""Simulated days with four pilot participants, played by an AI tester.

Each person gets a receipt on day 1, then lives a few days with Pronto: the
background job runs at 15:05 (lunch question) and 18:35 (evening ideas), and
the tester writes, taps and sends label photos as that person would. The clock
is moved, not waited for. At the end a reviewer reads each conversation and
lists the problems a real participant would notice. Run from supabase/:

    python3 -I functions/tests/real/week.py            # all four, 3 days
    python3 -I functions/tests/real/week.py student 2  # one person, 2 days

Cheap models play the participants; the reviewer runs once per person. It stops
before the monthly Claude limit (STOP_AT dollars under it).
"""
import concurrent.futures as cf, json, os, sys, time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "sim"))
sys.path.insert(0, HERE)
import run_suite as R  # noqa: E402
from phrasings import SPEC  # noqa: E402

STOP_AT = 1.0  # dollars left under the monthly limit when the run stops (four people run at once, so a margin)
OUT = os.path.join(HERE, "week_results")


def receipt(store, lines):
    return {"is_receipt": True, "store": store, "date": "", "items": [{"text": t, "price": p} for t, p in lines],
            "discounts": [], "total_off_by": 0, "stated_total": 0, "part": "whole", "hidden_line": False}


PEOPLE = {
    "professional": {
        "who": "Giulia, 34, works long hours in Milan, lives with her partner. Cooks quick dinners, rarely lunch at home. Writes short English messages, often two things at once, and replies late in the evening.",
        "spec": {"servings": 2, "cook_minutes": 20, "meal_slots": "dinner_only"},
        "receipt": json.load(open(os.path.join(HERE, "receipt_esselunga.json"))),
    },
    "family": {
        "who": "Marco, 41, cooks for his wife and two kids (8 and 11). Plans meals, uses lots of pasta, chicken and vegetables, sometimes cooks for 6 when friends visit. Friendly, writes full sentences in English.",
        "spec": {"servings": 4, "cook_minutes": 45, "meal_slots": "lunch_and_dinner"},
        "receipt": receipt("CONAD", [("PETTO POLLO KG 1,1", 9.79), ("MACINATO MISTO 800G", 7.49), ("PENNE RIGATE 1KG", 1.79),
            ("SPAGHETTI N5 500G", 0.99), ("PASSATA POMODORO 700G", 1.19), ("PASSATA POMODORO 700G", 1.19), ("LATTE INTERO 1L", 1.35),
            ("LATTE INTERO 1L", 1.35), ("YOGURT BIANCO 4X125", 1.99), ("MOZZARELLA 3X125G", 2.89), ("PARMIGIANO 300G", 5.49),
            ("UOVA FRESCHE X10", 3.29), ("ZUCCHINE KG 0,8", 1.84), ("CAROTE 1KG", 1.29), ("MELE GOLDEN 1,5KG", 2.49),
            ("BANANE KG 1,2", 2.15), ("PANE IN CASSETTA", 1.59), ("TONNO 3X80G", 3.99), ("PISELLI SURGELATI 1KG", 2.29)]),
    },
    "italian": {
        "who": "Rosa, 58, from Bologna. Writes only in Italian, with typos and no accents, short messages. Cooks traditional dishes, uses a lot of fresh pasta and cured meat. Not very used to bots; sometimes answers questions with a long sentence.",
        "spec": {"servings": 2, "cook_minutes": 45, "meal_slots": "dinner_only"},
        "receipt": receipt("COOP", [("TORTELLINI FRESCHI 250G", 3.49), ("TAGLIATELLE UOVO 250G", 1.99), ("MORTADELLA BOLOGNA 150G", 2.39),
            ("PROSCIUTTO CRUDO 100G", 2.99), ("SQUACQUERONE 250G", 2.29), ("PARMIGIANO REGG. 400G", 7.99), ("SALSICCIA SUINO 400G", 4.19),
            ("RAGU' PRONTO 400G", 2.49), ("BIETOLE 500G", 1.49), ("CIPOLLE DORATE 1KG", 1.19), ("PANE COMUNE 500G", 1.80),
            ("LAMBRUSCO 75CL", 3.99), ("PIADINA X5", 2.19)]),
    },
    "student": {
        "who": "Luca, 19, first-year university student, living alone for the first time in a shared flat in Padova. Cooks for one on a tight budget, not confident in the kitchen, forgets food at the back of the fridge, asks basic questions (how long things keep, can I eat this), writes casual English with slang and typos, sometimes eats at the canteen.",
        "spec": {"servings": 1, "cook_minutes": 15, "meal_slots": "dinner_only"},
        "receipt": receipt("LIDL", [("PASTA FUSILLI 1KG", 0.89), ("TONNO 4X80G", 3.49), ("UOVA X6", 1.79), ("LATTE PS 1L", 0.99),
            ("PIZZA SURGELATA MARGH.", 1.99), ("PETTO POLLO 500G", 4.29), ("PANCARRE'", 1.09), ("PASSATA 700G", 0.79),
            ("MELE 1KG", 1.49), ("NOODLES ISTANT. X5", 1.99), ("FORMAGGIO GRATTUGIATO", 1.69), ("BIRRA X6", 3.99)]),
    },
}

SLOTS = [("08:45", None, 2), ("13:00", None, 1), ("15:05", "jobs", 3), ("18:35", "jobs", 4), ("21:15", None, 1)]


def live(name, days, sim):
    person = PEOPLE[name]
    transcript, problems = [], []
    base = {"sim": sim}
    R.call({**base, "action": "teardown"})
    spec = {**SPEC, **person["spec"], "items": []}
    r = R.call({**base, "action": "setup", "spec": spec})
    if r.get("error"):
        return {"name": name, "error": r["error"]}
    buttons, recent = [], []

    def record(who, text, bot=None):
        transcript.append({"time": clock, "who": who, "said": text})
        for m in bot or []:
            if m.get("method") != "sendMessage" or m.get("to"):
                continue
            labels = [b.rsplit(" [", 1)[0] for row in m.get("buttons", []) for b in row]
            transcript.append({"time": clock, "who": "Pronto", "said": m.get("text", ""), "buttons": labels})
            recent.append(m.get("text", "")[:600])
            for row in m.get("buttons", []):
                for b in row:
                    label, data = b.rsplit(" [", 1)
                    buttons.append((label, data.rstrip("]")))

    def over_budget():
        m = R.call({"action": "spend", "sim": 1})
        return bool(m.get("cap")) and m["spent"] >= m["cap"] - STOP_AT

    for day in range(1, days + 1):
        for clock_, job, steps in SLOTS:
            clock = f"day {day} {clock_}"
            if over_budget():
                problems.append("stopped early: monthly Claude limit nearly reached")
                break
            R.call({**base, "action": "at", "time": clock_})
            recent.clear()
            if day == 1 and clock_ == "08:45":
                item = {"type": "photo", "lines": [], "blurry": False, "text": "", "code": "own", "receipt": person["receipt"]}
                item["lines"] = R.receipt_lines(item)
                record(name, "(sends a photo of the receipt)", R.call({**base, "action": "send", "item": item}).get("bot"))
            if job:
                record("(clock)", f"{clock_}: background job", R.call({**base, "action": "jobs"}).get("bot"))
            for _ in range(steps):
                today = [t for t in transcript if t["time"].startswith(f"day {day}")][-12:]
                choice = R.call({"action": "persona", "sim": sim, "persona": person["who"], "time": clock, "today": today,
                                 "recent": recent[-4:], "buttons": [b[0] for b in buttons[-10:]]})
                act = choice.get("action")
                if act == "say" and choice.get("text"):
                    record(name, choice["text"], R.call({**base, "action": "say", "text": choice["text"]}).get("bot"))
                elif act == "tap" and choice.get("button"):
                    hit = next(((l, d) for l, d in reversed(buttons) if l.strip().lower() == choice["button"].strip().lower()), None)
                    if not hit:
                        break
                    l, d = hit
                    record(name, f"(taps [{l}])", R.call({**base, "action": "tap", "data": d,
                                                          "markup": {"inline_keyboard": [[{"text": l, "callback_data": d}]]}}).get("bot"))
                elif act == "label" and choice.get("label_lines"):
                    item = {"type": "photo", "lines": choice["label_lines"], "blurry": False, "text": "", "code": "own"}
                    record(name, f"(sends a label photo: {' / '.join(choice['label_lines'])})",
                           R.call({**base, "action": "send", "item": item}).get("bot"))
                else:
                    break
        else:
            if day < days:
                R.call({**base, "action": "wait", "minutes": 1440})  # a day passes: dates and logs move back a day
            continue
        break
    items = R.call({**base, "action": "state"}).get("items", [])
    rev = R.call({"action": "review", "sim": sim, "persona": person["who"], "transcript": transcript,
                  "items": [{k: i[k] for k in ("name", "storage", "status", "use_by", "pack_count")} for i in items]})
    R.call({**base, "action": "teardown"})
    return {"name": name, "transcript": transcript, "problems": problems + [
        f"[{p['severity']}] {p['what']} — {p['quote']}" for p in rev.get("problems", [])]}


def main():
    R.KEY = R.project_key()
    R.unlock()
    names = [n for n in PEOPLE if len(sys.argv) < 2 or sys.argv[1] in n]
    days = int(sys.argv[2]) if len(sys.argv) > 2 else 3
    os.makedirs(OUT, exist_ok=True)
    with cf.ThreadPoolExecutor(4) as ex:
        results = list(ex.map(lambda x: live(x[1], days, x[0] + 1), enumerate(names)))
    for res in results:
        json.dump(res, open(os.path.join(OUT, f"{res['name']}.json"), "w"), indent=1, ensure_ascii=False)
        print(f"\n=== {res['name']}: {len(res.get('transcript', []))} lines")
        for p in res.get("problems", [res.get("error")]):
            print(f"  - {p}")


if __name__ == "__main__":
    main()
