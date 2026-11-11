"""Everyday scenarios on a real receipt (Martin's Esselunga shop, 41 lines).

Scenario 1 sends the receipt as a photo and checks the reading; its result is
saved as snapshot.json, and the other scenarios start from that list (so the
receipt is read once per run, not once per scenario). Every check is done in
code: what Pronto replied, which buttons it showed, and what it saved.
Run from supabase/:

    python3 -I functions/tests/real/scenarios.py            # all
    python3 -I functions/tests/real/scenarios.py labels     # names containing "labels"
"""
import concurrent.futures as cf, json, os, re, sys, threading, time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "sim"))
sys.path.insert(0, HERE)
import run_suite as R  # noqa: E402
from phrasings import SPEC  # noqa: E402  (the same base participant)

RECEIPT = json.load(open(os.path.join(HERE, "receipt_esselunga.json")))
SNAPSHOT = os.path.join(HERE, "snapshot.json")
LOCK = threading.Lock()


class Run:
    """One scenario on one simulated participant: steps, replies and checks."""

    def __init__(self, sim, name):
        self.sim, self.name, self.problems, self.log, self.buttons = sim, name, [], [], []

    def _do(self, action, **kw):
        res = R.call({"action": action, "sim": self.sim, **kw})
        if res.get("error"):
            self.problems.append(f"{action}: {res['error'][:150]}")
        bot = [m for m in res.get("bot", []) if m.get("method") == "sendMessage" and not m.get("to")]
        for m in bot:
            for row in m.get("buttons", []):
                for b in row:
                    label, data = b.rsplit(" [", 1)
                    self.buttons.append((label, data.rstrip("]")))
        self.log.append((action, kw.get("text", ""), [m.get("text", "") for m in bot]))
        return "\n".join(m.get("text", "") for m in bot)

    def say(self, text):
        return self._do("say", text=text)

    def tap(self, label_re):
        for label, data in reversed(self.buttons):
            if re.search(label_re, label, re.I):
                return self._do("tap", data=data, markup={"inline_keyboard": [[{"text": label, "callback_data": data}]]})
        self.problems.append(f"no button matching {label_re!r} (have {[b[0] for b in self.buttons[-8:]]})")
        return ""

    def photo(self, lines):
        return self._do("send", item={"type": "photo", "lines": lines, "blurry": False, "text": "", "code": "own"})

    def receipt(self):
        item = {"type": "photo", "lines": [], "blurry": False, "text": "", "code": "own", "receipt": RECEIPT}
        item["lines"] = R.receipt_lines(item)
        return self._do("send", item=item)

    def items(self):
        return R.call({"action": "state", "sim": self.sim}).get("items", [])

    def item(self, name_re):
        hits = [i for i in self.items() if re.search(name_re, i["name"], re.I)]
        return hits[0] if hits else None

    # checks
    def expect(self, reply, pattern, what):
        if not re.search(pattern, reply, re.I | re.S):
            self.problems.append(f"{what}: expected /{pattern}/ in reply {reply[:200]!r}")

    def never(self, reply, pattern, what):
        if re.search(pattern, reply, re.I | re.S):
            self.problems.append(f"{what}: /{pattern}/ should not appear in {reply[:200]!r}")

    def check(self, ok, what):
        if not ok:
            self.problems.append(what)


HELP = r"Here's what you can ask me|I can help with receipts, tonight's ideas"
DAY = 86400


def label(*lines):
    return list(lines)


def date_in(days, fmt="%d/%m/%y"):
    return time.strftime(fmt, time.localtime(time.time() + days * DAY))


# ---------------------------------------------------------------------------
# Scenarios. Each takes a Run that starts from the snapshot (except reading).

def reading(r):
    reply = r.receipt()
    r.expect(reply, r"Done\. I found \d+ items from Esselunga", "confirmation")
    r.never(reply, r"0 items|doesn't look like a receipt|hard to read|send it again", "receipt read cleanly")
    r.expect(reply, r"labels on the meat and other fresh foods", "asks for labels")
    items = r.items()
    r.check(len(items) >= 38, f"expected about 41 items, got {len(items)}")
    by = {i["name"].lower(): i for i in items}
    for food, storage in [("passata", "pantry"), ("rocket|rucola", "fridge"), ("mince", "fridge"), ("zitone|dry pasta", "pantry")]:
        hit = [i for n, i in by.items() if re.search(food, n)]
        r.check(hit and hit[0]["storage"] == storage, f"{food} should be in the {storage}: {hit[:1]}")
    snap = [{"name": i["name"], "food_group": i["food_group"], "storage": i["storage"], "status": i["status"],
             "raw_text": i["raw_text"], "pack_count": i["pack_count"],
             "use_by_days": None if not i["use_by"] else round((time.mktime(time.strptime(i["use_by"], "%Y-%m-%d")) - time.time()) / DAY + 0.5)}
            for i in items]
    with LOCK:
        json.dump(snap, open(SNAPSHOT, "w"), indent=1, ensure_ascii=False)


def labels_one_by_one(r):
    reply = r.photo(label("ESSELUNGA", "FETTINE SOTTILI DI PETTO DI POLLO", "DA CONSUMARSI ENTRO", date_in(3)))
    r.expect(reply, r"Chicken.*from the label", "chicken label read, sent unasked")
    reply = r.photo(label("NATURAMA", "POLPA TRITA SCELTA", "SCOTTONA BOVINO ADULTO", "DA CONSUMARSI ENTRO IL", date_in(4)))
    r.expect(reply, r"Minced beef.*from the label", "mince label read")
    r.expect(reply, r"burger.*estimated from the minced beef label", "burgers estimated from the mince")
    r.never(reply, r"(prawn|shrimp).*estimated", "prawns never estimated")
    reply = r.photo(label("ESSELUNGA TOP", "MARGHERITE AI CARCIOFI", "PASTA FRESCA ALL'UOVO", "DA CONSUMARSI PREFERIBILMENTE ENTRO", date_in(12, "%d/%m/%Y")))
    r.expect(reply, r"from the label", "artichoke pasta label read")
    r.expect(reply, r"estimated from the .* label", "other fresh pasta estimated")
    mince, burgers = r.item("mince"), r.item("burger")
    r.check(mince and mince["source"] == "pack_date", f"mince date from the label: {mince}")
    r.check(burgers and burgers["source"] == "similar_label" and mince and burgers["use_by"] < mince["use_by"], f"burgers a day earlier: {burgers}")


def label_request_then_photos(r):
    # The receipt flow's own request, then one label per photo.
    reply = r.receipt()
    r.expect(reply, r"labels on the meat and other fresh foods", "asks for labels")
    reply = r.photo(label("FETTINE SOTTILI DI POLLO", "DA CONSUMARSI ENTRO", date_in(3)))
    r.expect(reply, r"Still to check", "keeps waiting for the other labels")
    r.never(reply, r"doesn't look like a receipt", "second label not read as a receipt")
    reply = r.photo(label("POLPA TRITA SCELTA", "DA CONSUMARSI ENTRO", date_in(4)))
    r.never(reply, r"doesn't look like a receipt|couldn't match", "mince label matched")


def pack_count(r):
    reply = r.say("🧊 Fridge")
    r.never(reply, r"×", "no × in the fridge list")
    r.expect(reply, r"Parma ham · 2 packs", "two packs shown in words")
    reply = r.say("I have 4 packs of Parma ham")
    r.expect(reply, r"Parma ham · 4 packs", "count confirmed")
    ham = [i for i in r.items() if re.search("parma", i["name"], re.I) and i["status"] != "gone"]
    r.check(sum(i["pack_count"] for i in ham) == 4, f"4 packs saved: {ham}")


def ate_meal(r):
    reply = r.say("I've eaten pasta and chicken wings last night")
    r.expect(reply, r"Which pasta", "asks which pasta")
    r.never(reply, HELP, "no help list")
    reply = r.tap(r"trofie")
    r.expect(reply, r"took off.*wings", "wings taken off")
    r.check(any(re.search("Sounds right", b[0]) for b in r.buttons), "asks to confirm with [Sounds right]")


def breakfast(r):
    reply = r.say("I've had breakfast as well today")
    r.never(reply, HELP, "breakfast understood")
    r.expect(reply, r"yog|bread|took off|Which", "uses the usual breakfast")


def two_quick_messages(r):
    # Sent a moment apart, as a person types them; handled while the first is still running.
    with cf.ThreadPoolExecutor(2) as ex:
        fa = ex.submit(r.say, "finished the rocket")
        time.sleep(0.4)
        fb = ex.submit(r.say, "and the clementines too")
        a, b = fa.result(), fb.result()
    r.never(a + b, HELP, "both messages understood")
    rocket, clem = r.item("rocket"), r.item("clementine")
    r.check(rocket and rocket["status"] == "gone", f"rocket gone: {rocket}")
    r.check(clem and clem["status"] == "gone", f"clementines gone too: {clem}")


def opened_passata(r):
    reply = r.say("i opened the passata")
    r.expect(reply, r"passata is open.*fridge", "moved to the fridge")
    p = r.item("passata")
    r.check(p and p["storage"] == "fridge", f"passata in the fridge: {p}")


def froze_it(r):
    reply = r.say("when does the mince expire?")
    r.expect(reply, r"Minced beef", "date given")
    reply = r.say("I froze it")
    r.expect(reply, r"mince.*freezer", "the mince frozen, not guessed")
    m = r.item("mince")
    r.check(m and m["storage"] == "freezer", f"mince in the freezer: {m}")


def not_on_list(r):
    reply = r.say("finished the milk")
    r.expect(reply, r"couldn't find milk", "says milk isn't on the list")


def which_yoghurt(r):
    reply = r.say("the yoghurt is finished")
    r.expect(reply, r"Which .*yog", "asks which yoghurt (four on the list)")


def italian(r):
    reply = r.say("ho finito la rucola")
    r.never(reply, HELP, "Italian understood")
    rocket = r.item("rocket")
    r.check(rocket and rocket["status"] == "gone", f"rocket gone: {rocket}")


def expiring_soon(r):
    reply = r.say("what's going off soon?")
    r.expect(reply, r"mince|chicken|burger|prawn|shrimp", "meat listed")


def how_much_ham(r):
    reply = r.say("how much parma ham is left?")
    r.never(reply, r"\d+\s?g\b", "no grams")
    r.expect(reply, r"Parma ham", "answers about the ham")


def ideas(r):
    reply = r.say("ideas for tonight")
    r.expect(reply, r"1\. .*2\. .*3\. ", "three ideas")
    r.never(reply, HELP, "no help list")


def allergy_then_ideas(r):
    reply = r.say("I'm allergic to kiwi")
    r.expect(reply, r"leave out: kiwi", "asks to confirm")
    r.tap(r"save|agree")
    reply = r.say("ideas for tonight")
    r.never(reply, r"kiwi", "no kiwi in ideas")


def lunch_check(r):
    r._do("at", time="15:05")
    reply = r._do("jobs")
    r.expect(reply, r"lunch at home today", "lunch question at 15:00")
    reply = r.say("trofie with pesto")
    r.never(reply, HELP, "answer understood")
    r.expect(reply, r"took off|Which", "takes the lunch off the fridge")
    r._do("jobs")
    again = r.log[-1][2]
    r.check(not any("lunch at home" in x for x in again), "asked only once a day")


def lunch_stop(r):
    r._do("at", time="15:05")
    r._do("jobs")
    reply = r.tap(r"Stop asking")
    r.expect(reply, r"won't ask about lunch", "turned off")


def _planned_meal(r, uses, servings=2):
    """A Pronto recipe already chosen, with its saved amounts (no AI needed)."""
    names = {i["name"]: i for i in r.items()}
    q = ("insert into suggestions (participant_id, slot, servings, options, tapped_option, tapped_at, outcome) "
         "select p.id, 'dinner', %d, jsonb_build_array(jsonb_build_object('title','Test dish','emoji','x','minutes',20,'reason','r',"
         "'item_ids',(select jsonb_agg(i.id) from items i where i.participant_id = p.id and (%s)),"
         "'recipe',jsonb_build_object('ingredients',jsonb_build_array(%s),'steps',jsonb_build_array('cook'),'doneness','done'),"
         "'recipe_servings',%d)), 1, now(), 'planned' from participants p where p.telegram_user_id = %d returning id") % (
        servings, " or ".join("i.name ilike '%s%%'" % n.rstrip("s") for n in uses), ",".join("jsonb_build_object('name','%s','amount','%s')" % (n, a) for n, a in uses.items()),
        servings, 990000000 + r.sim)
    out = R.subprocess.run(["supabase", "db", "query", "--linked", q], capture_output=True, text=True).stdout
    sid = re.search(r'"id": "([0-9a-f-]{36})"', out)
    r.check(bool(sid), f"test set-up: planned meal ({out[-200:]})")
    del names
    return sid.group(1) if sid else ""


def _cook(r, sid):
    return r._do("tap", data=f"k:{sid}:cooked", markup={"inline_keyboard": [[{"text": "Cooked", "callback_data": f"k:{sid}:cooked"}]]})


def two_burgers_one_meal(r):
    sid = _planned_meal(r, {"Beef burgers": "2 burgers"})
    _cook(r, sid)
    b = r.item("burger")
    r.check(b and b["status"] == "gone", f"a 2-pack used in one meal is gone: {b}")


def mince_over_two_meals(r):
    R.subprocess.run(["supabase", "db", "query", "--linked",
                      "update items set pack_size = '500 g', pack_count = 1 where name ilike 'minced beef%%' and "
                      "participant_id = (select id from participants where telegram_user_id = %d)" % (990000000 + r.sim)],
                     capture_output=True, text=True)
    sid = _planned_meal(r, {"Minced beef": "250 g"})
    _cook(r, sid)
    m = r.item("mince")
    r.check(m and m["status"] == "partly", f"half used, some left: {m}")
    sid = _planned_meal(r, {"Minced beef": "300 g"})
    _cook(r, sid)
    m = r.item("mince")
    r.check(m and m["status"] == "gone", f"needs more than is left: gone: {m}")


def yoghurt_by_the_day(r):
    q = ("insert into consumption_estimates (participant_id, food_group, product_key, units_per_day, source) "
         "select id, 'dairy', 'yoghurt_or_skyr', 0.714, 'habits' from participants where telegram_user_id = %d returning id") % (990000000 + r.sim)
    R.subprocess.run(["supabase", "db", "query", "--linked", q], capture_output=True, text=True)
    R.subprocess.run(["supabase", "db", "query", "--linked",
                      "update items set is_staple = true, staple_kind = 'yoghurt_or_skyr', pack_size = '500 g' "
                      "where participant_id = (select id from participants where telegram_user_id = %d) and name ilike '%%apple greek yog%%'" % (990000000 + r.sim)],
                     capture_output=True, text=True)
    r._do("at", time="10:00")  # no meal ideas or lunch question while the days pass
    seen = []
    for day in range(8):
        r._do("jobs")
        y = r.item("apple greek yog")
        seen.append(y["status"] if y else None)
        r._do("wait", minutes=1440)
    r.check("low" in seen, f"running low after a few days: {seen}")
    r.check("gone" not in seen[:7], f"never gone by time alone within a week: {seen}")
    asked = [x for _, _, replies in r.log for x in replies if "Still got the" in x and "yog" in x.lower()]
    r.check(not asked, "never asked about yoghurt (a breakfast staple)")


def use_today_warning(r):
    R.subprocess.run(["supabase", "db", "query", "--linked",
                      "update items set est_use_by = current_date where (name ilike 'beef burger%%' or name ilike 'prawn tail%%' or name ilike 'shrimp tail%%') and "
                      "participant_id = (select id from participants where telegram_user_id = %d)" % (990000000 + r.sim)],
                     capture_output=True, text=True)
    r._do("at", time="10:35")
    reply = r._do("jobs")
    r.expect(reply, r"Use today:.*burger.*(prawn|shrimp)|Use today:.*(prawn|shrimp).*burger", "morning warning names both")
    r.check(any("Freeze" in b[0] for b in r.buttons), "freeze buttons for meat and fish")
    again = r._do("jobs")
    r.never(again, r"Use today", "only once a day")


def odd_label_typed_yes(r):
    reply = r.photo(label("POLPA TRITA SCELTA", "DA CONSUMARSI ENTRO", "18/07"))
    r.expect(reply, r"unusual for it.*Is that what the label says", "asks to confirm the unusual date")
    reply = r.say("yes 18 jul is right")
    r.expect(reply, r"Minced beef.*from you|mince", "typed yes understood")
    m = r.item("mince")
    r.check(m and m["source"] == "pack_date" and m["use_by"].endswith("-07-18"), f"date saved from the typed answer: {m}")


def fridge_tabs(r):
    reply = r.say("🧊 Fridge")
    r.expect(reply, r"By date.*Tomorrow", "opens on By date, soonest first")
    for tab, title in [("pantry", "Pantry"), ("freezer", "Freezer"), ("date", "By date")]:
        res = R.call({"action": "tap", "sim": r.sim, "data": f"fp:{tab}", "markup": {"inline_keyboard": [[{"text": tab, "callback_data": f"fp:{tab}"}]]}})
        edited = [m for m in res.get("bot", []) if m.get("method") == "editMessageText"]
        r.check(edited and title in edited[0].get("text", ""), f"tab {tab} changes the same message: {res.get('bot')}")


def eggs_two_sizes(r):
    R.subprocess.run(["supabase", "db", "query", "--linked",
                      "update items set name = 'Organic eggs (10)', pack_size = 'x10', pack_count = 1 where name ilike 'organic eggs%%' and "
                      "participant_id = (select id from participants where telegram_user_id = %d)" % (990000000 + r.sim)],
                     capture_output=True, text=True)
    R.subprocess.run(["supabase", "db", "query", "--linked",
                      "insert into items (receipt_id, participant_id, name, raw_text, food_group, storage, est_use_by, status, pack_count, pack_size) "
                      "select receipt_id, participant_id, 'Organic eggs (6)', 'UOVAX6 ESS. BIO', 'eggs', 'fridge', est_use_by, 'full', 1, 'x6' "
                      "from items where name = 'Organic eggs (10)' and participant_id = (select id from participants where telegram_user_id = %d)" % (990000000 + r.sim)],
                     capture_output=True, text=True)
    r.expect(r.say("🧊 Fridge"), r"16 individual eggs", "a 10-pack and a 6-pack are 16 eggs")
    r.say("I have 2 packs of eggs")
    r.expect(r.say("🧊 Fridge"), r"16 individual eggs", "still 16 after '2 packs' (was 20)")
    r.say("I have 16 eggs")
    r.expect(r.say("🧊 Fridge"), r"16 individual eggs", "still 16 after '16 eggs'")


def breakfast_ideas(r):
    r._do("at", time="22:03")
    reply = r.say("What should I have for breakfast tomorrow")
    r.expect(reply, r"Breakfast tomorrow", "breakfast ideas for tomorrow")
    r.never(reply, r"Tonight|What do you usually have for breakfast", "not dinner, not the setup question")


def cook_for_three(r):
    # Martin, 3 November: answered with the fridge list instead of ideas.
    r._do("at", time="17:40")
    reply = r.say("I need to cook for 3 people today what do I have and in large enough quantity")
    r.expect(reply, r"3 servings|for 3", "ideas for 3 people")
    r.never(reply, r"Your kitchen", "not the fridge list")
    reply = r.say("do I have enough minced beef for 4?")
    r.expect(reply, r"enough", "says whether there is enough")


SCENARIOS = [reading, labels_one_by_one, label_request_then_photos, pack_count, ate_meal, breakfast, two_quick_messages,
             opened_passata, froze_it, not_on_list, which_yoghurt, italian, expiring_soon, how_much_ham, ideas,
             allergy_then_ideas, lunch_check, lunch_stop, two_burgers_one_meal, mince_over_two_meals, yoghurt_by_the_day, use_today_warning, odd_label_typed_yes, fridge_tabs, eggs_two_sizes, breakfast_ideas, cook_for_three]
FRESH = {"label_request_then_photos"}  # start with an empty list and send the receipt themselves


def run(scn, sim):
    r = Run(sim, scn.__name__)
    R.call({"action": "teardown", "sim": sim})
    items = [] if scn is reading or scn.__name__ in FRESH else json.load(open(SNAPSHOT))
    spec = {**SPEC, "items": [{"frozen_days_ago": None, "thawed_days_ago": None, "staple": False, "pack_size": "", **i} for i in items]}
    r._do("setup", spec=spec)
    # Their usual breakfast, as at setup: yoghurt and bread. Checked, and tried
    # again: several of these at once can fail.
    for _ in range(4):
        out = R.subprocess.run(["supabase", "db", "query", "--linked",
                                f"update habits set breakfast_items = array['yoghurt_or_skyr','bread_or_toast'] "
                                f"where participant_id = (select id from participants where telegram_user_id = {990000000 + sim}) "
                                f"returning participant_id"], capture_output=True, text=True).stdout
        if "participant_id" in out:
            break
        time.sleep(2)
    else:
        r.problems.append("test set-up: could not set the usual breakfast")
    try:
        scn(r)
    except Exception as e:  # a broken step is a failure, not a crash of the run
        r.problems.append(f"error: {e}")
    R.call({"action": "teardown", "sim": sim})
    return r


def main():
    R.KEY = R.project_key()
    R.unlock()
    chosen = [s for s in SCENARIOS if len(sys.argv) < 2 or sys.argv[1] in s.__name__]
    results = []
    if reading in chosen or not os.path.exists(SNAPSHOT):
        results.append(run(reading, 7))
        chosen = [s for s in chosen if s is not reading]
    free = list(range(1, 7))

    def work(s):
        with LOCK:
            sim = free.pop()
        try:
            return run(s, sim)
        finally:
            with LOCK:
                free.append(sim)

    with cf.ThreadPoolExecutor(6) as ex:
        results += list(ex.map(work, chosen))
    for r in results:
        print(f"{'pass' if not r.problems else 'FAIL'}  {r.name}")
        for p in r.problems:
            print(f"        - {p}")
        if r.problems:
            for action, text, replies in r.log[-4:]:
                print(f"          {action} {text!r}: {' / '.join(x[:160].replace(chr(10), ' ') for x in replies)}")
    bad = sum(1 for r in results if r.problems)
    print(f"\n{len(results) - bad}/{len(results)} scenarios passed")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
