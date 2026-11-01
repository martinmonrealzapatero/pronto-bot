#!/usr/bin/env python3
"""Runs the interaction suite (interactions.jsonl) through the chat simulator.

One command, from supabase/functions:
    python3 -I tests/sim/run_suite.py                  # everything
    python3 -I tests/sim/run_suite.py --ids FRZ-01,FRZ-02
    python3 -I tests/sim/run_suite.py --priority high --repeat 3

It unlocks the simulator for 2 hours, plans each test's set-up once (saved in
specs.json, so reruns use the same kitchen), plays the steps, checks in code
that no typed message was stored, asks an AI judge to grade the rest, and
writes results.jsonl and test_report.md next to this file. The project key is
read inside this script and never printed or saved. Nothing reaches Telegram.
"""
import argparse, concurrent.futures as cf, json, os, re, subprocess, sys, threading, time, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
REF = "icriegnfvpktzfllagnt"
URL = f"https://{REF}.supabase.co/functions/v1/simulate"
LOCK = threading.Lock()


def project_key():
    out = subprocess.run(["supabase", "projects", "api-keys", "--project-ref", REF, "-o", "json"],
                         capture_output=True, text=True).stdout
    return [k["api_key"] for k in json.loads(out) if k.get("name") == "anon"][0]


KEY = None
MODEL = "small"


def unlock():
    subprocess.run(["supabase", "db", "query", "--linked",
                    "insert into events (event, props) values ('sim_enabled', '{}')"],
                   capture_output=True, text=True)


def call(obj, tries=None):
    # Messages, taps and sends are never repeated: a retry could send twice.
    if tries is None:
        tries = 1 if obj.get("action") in ("say", "tap", "send", "wait", "jobs") else 3
    data = json.dumps(obj).encode()
    for i in range(tries):
        try:
            req = urllib.request.Request(URL, data=data, method="POST", headers={
                "Authorization": f"Bearer {KEY}", "content-type": "application/json"})
            with urllib.request.urlopen(req, timeout=150) as r:
                return json.loads(r.read())
        except Exception as e:  # network hiccup or a 5xx: try again
            err = str(e)
            if hasattr(e, "read"):
                try:
                    err += " " + e.read().decode()[:300]
                except Exception:
                    pass
            time.sleep(2 + 3 * i)
    return {"error": f"call failed: {err[:200]}"}


def parse_buttons(msgs):
    """Each button as (label, data, markup of its message)."""
    out = []
    for m in msgs:
        rows = m.get("buttons") or []
        markup = [[{"text": b.rsplit(" [", 1)[0], "callback_data": b.rsplit(" [", 1)[1].rstrip("]")} for b in row]
                  for row in rows]
        text = (m.get("text") or "")[:400]
        for row in markup:
            for b in row:
                if not b["callback_data"].startswith("http"):
                    out.append((b["text"], b["callback_data"], markup, text))
    return out

MENU = ["🍽️ Ideas", "🧊 Fridge", "❓ Help"]  # the bottom buttons send their label as text


def find_button(desc, buttons, sim):
    clean = re.sub(r"[\[\]]", "", desc).strip().lower()
    for label, data, markup, _ in reversed(buttons):
        if label.strip().lower() == clean:
            return data, markup
    if not buttons:
        return None, None
    # Each button with the start of its message, so "the number of a chicken idea" can be found.
    r = call({"action": "pick", "sim": sim, "description": desc,
              "buttons": [f"{b[0]}   (under: {b[3][:250]})" for b in buttons]})
    i = r.get("index", -1)
    if isinstance(i, int) and 0 <= i < len(buttons):
        return buttons[i][1], buttons[i][2]
    return None, None


def receipt_lines(item):
    """Prints a receipt from the plan's items, so the arithmetic is always right."""
    r = item.get("receipt") or {}
    if not r.get("is_receipt"):
        return item.get("lines") or ["[PHOTO]"]
    eur = lambda v: f"{v:.2f}".replace(".", ",")
    items = [dict(i) for i in r.get("items", [])]
    disc = r.get("discounts", [])
    if r.get("stated_total") and items:  # make the lines add up to the stated total
        rest = sum(i["price"] for i in items[:-1]) - sum(d["amount"] for d in disc)
        items[-1]["price"] = round(max(0.1, r["stated_total"] - rest), 2)
    total = round(sum(i["price"] for i in items) - sum(d["amount"] for d in disc) + (r.get("total_off_by") or 0), 2)
    date = r.get("date", "")
    rel = re.match(r"-?(\d+) days?", date)  # the plan sometimes writes "-21 days"
    if rel:
        date = time.strftime("%d/%m/%Y", time.localtime(time.time() - int(rel.group(1)) * 86400))
    elif not re.match(r"\d{1,2}/\d{1,2}/\d{4}$", date):
        date = time.strftime("%d/%m/%Y")
    head = [r.get("store", "SUPERMERCATO").upper(), "P.IVA 00000000000", f"DATA {date}", ""]
    body = [f"{i['text'][:26]:<26} {eur(i['price']):>7}" for i in items]
    if r.get("hidden_line") and len(body) > 3:
        body[len(body) // 2] = "~" * 34
    body += [f"{d['text'][:26]:<26} {eur(-d['amount']):>7}" for d in disc]
    tail = ["", f"{'TOTALE EURO':<26} {eur(total):>7}", "PAGAMENTO CARTA", "GRAZIE E ARRIVEDERCI"]
    extra = item.get("lines") or []
    part = r.get("part", "whole")
    half = (len(body) + 1) // 2
    if part == "top":
        return head + body[:half]
    if part == "bottom":
        return body[half:] + tail + extra
    return head + body + tail + extra


def wait_steps(w):
    """'24 hours', '16 minutes', 'until 17:30 local time', 'until next day 17:30', '48 more hours'."""
    w = w.lower()
    acts = []
    m = re.search(r"(\d+)\s*(more\s*)?(hour|minute)", w)
    if m:
        acts.append({"action": "wait", "minutes": int(m.group(1)) * (60 if m.group(3) == "hour" else 1)})
    if "next day" in w or "day 1" in w:
        acts.append({"action": "wait", "minutes": 1440})
    t = re.search(r"(\d{1,2}):(\d{2})", w)
    if t:
        acts.append({"action": "at", "time": f"{t.group(1)}:{t.group(2)}"})
    acts.append({"action": "jobs"})
    return acts


def run_test(t, specs, sim):
    tid = t["id"]
    plan = specs.get(tid)
    if not plan:
        plan = call({"action": "plan", "sim": sim, "test": t, "model": MODEL})
        if "spec" not in plan:
            return {"id": tid, "pass": False, "reason": f"planning failed: {plan}", "sim_problem": True}
        with LOCK:
            specs[tid] = plan
            json.dump(specs, open(os.path.join(HERE, "specs.json"), "w"), indent=1, ensure_ascii=False)
    if "screen" not in plan:  # older cached plans: add the small second plan
        extra = call({"action": "plan_screen", "sim": sim, "test": t})
        if "screen" in extra:
            plan = {**plan, "spec": {**plan["spec"], "screen": extra["screen"], "presay": extra.get("presay", "")}, "screen": True}
            with LOCK:
                specs[tid] = plan
                json.dump(specs, open(os.path.join(HERE, "specs.json"), "w"), indent=1, ensure_ascii=False)
    spec, sends = plan["spec"], list(plan.get("sends", []))
    paused = bool(spec.get("bot_paused"))
    base = {"sim": sim, "paused": paused}
    transcript, said, problems = [], [], []
    r = call({**base, "action": "setup", "spec": spec})
    if r.get("error"):
        return {"id": tid, "pass": False, "reason": f"setup failed: {r['error']}", "sim_problem": True}
    buttons = parse_buttons(r.get("bot", []))
    if r.get("bot"):
        transcript.append({"set-up (bot messages before the test)": r["bot"]})
    # Messages sent before the test to reach its starting point ("kiwi pending").
    presay = spec.get("presay") or ""
    for text in (presay if isinstance(presay, list) else [x.strip() for x in presay.split("||") if x.strip()]):
        said.append(text)  # checked by the no-stored-text scan too
        pre = call({**base, "action": "say", "text": text})
        buttons += parse_buttons(pre.get("bot", []))
        transcript.append({"set-up (an earlier message from the person)": pre.get("bot", [])})
    # "The same receipt was sent an hour ago" / "a near-identical receipt from
    # 3 days ago": the simulator sends that earlier copy for real first.
    if sends and sends[0].get("receipt", {}).get("is_receipt") and re.search(
            r"already (sent|processed)|same receipt|near-identical receipt", t["setup"], re.I):
        first = json.loads(json.dumps(sends[0]))
        days = 3 if re.search(r"near-identical", t["setup"], re.I) else 0
        if days:
            first["receipt"]["date"] = time.strftime("%d/%m/%Y", time.localtime(time.time() - days * 86400))
        first["lines"] = receipt_lines(first)
        pre = call({**base, "action": "send", "item": first})
        for m in pre.get("bot", []):  # confirm it, as the person would have
            for row in m.get("buttons", []):
                for b in row:
                    if "Looks right" in b:
                        d = b.rsplit("[", 1)[1].rstrip("]")
                        call({**base, "action": "tap", "data": d, "markup": {"inline_keyboard": [[{"text": "Looks right", "callback_data": d}]]}})
        # No clock shift: it would move the printed purchase date too.
        transcript.append({"set-up": "the earlier copy of the receipt was sent and confirmed"})
    before = call({**base, "action": "state"})
    waiting_taps = []  # taps whose button hasn't appeared yet

    def tap_now(desc):
        data, markup = find_button(desc, buttons, sim)
        if not data:
            return None
        res = call({**base, "action": "tap", "data": data, "markup": {"inline_keyboard": markup}})
        return res

    for step in t["steps"]:
        acts = []
        if "at" in step:
            acts.append({"action": "at", "time": step["at"]})
        if "say" in step:
            said.append(step["say"])
            acts.append({"action": "say", "text": step["say"]})
        elif "tap" in step and any(m.split(" ", 1)[1].lower() in step["tap"].lower() and m.split(" ", 1)[0] in step["tap"] for m in MENU):
            label = next(m for m in MENU if m.split(" ", 1)[0] in step["tap"])
            acts.append({"action": "say", "text": label})  # a bottom button is a typed message
        elif "tap" in step:
            data, markup = find_button(step["tap"], buttons, sim)
            if not data:
                waiting_taps.append(step["tap"])
                transcript.append({"user": {"tap": step["tap"]}, "bot": "(button not on screen yet; tried again after the next reply)"})
                continue
            acts.append({"action": "tap", "data": data, "markup": {"inline_keyboard": markup}})
        elif "send" in step:
            item = sends.pop(0) if sends else {"type": "photo", "lines": [step["send"]], "blurry": False, "text": "", "code": "own"}
            if item.get("type") in ("photo", "pdf"):
                item = {**item, "lines": receipt_lines(item)}
            acts.append({"action": "send", "item": item})
        elif "wait" in step:
            acts.extend(wait_steps(step["wait"]))
        out = []
        for a in acts:
            res = call({**base, **a})
            if res.get("error"):
                problems.append(f"{a['action']}: {res['error']}")
            out.extend(res.get("bot", []))
        buttons += parse_buttons(out)
        transcript.append({"user": {k: v for k, v in step.items()}, "bot": out})
        # A tap that came too early in the test: try it now the screen has changed.
        for desc in list(waiting_taps):
            res = tap_now(desc)
            if res is not None:
                waiting_taps.remove(desc)
                buttons += parse_buttons(res.get("bot", []))
                transcript.append({"user": {"tap": desc + " (delayed)"}, "bot": res.get("bot", [])})
    for desc in waiting_taps:
        problems.append(f"no button for {desc!r}")
    after = call({**base, "action": "state"})
    found = call({**base, "action": "scan", "texts": said}).get("found", [])
    g = call({"action": "grade", "sim": sim, "model": MODEL, "test": t, "transcript": transcript, "before": before, "after": after})
    call({"action": "teardown", "sim": sim})
    result = {
        "id": tid, "area": t["area"], "priority": t["priority"],
        "pass": bool(g.get("pass")) and not found,
        "reason": ("STORED MESSAGE TEXT in " + ", ".join(found) + ". " if found else "") + g.get("reason", str(g)[:200]),
        "must_not_violated": g.get("must_not_violated", []),
        "outdated": g.get("outdated", False), "sim_problem": g.get("sim_problem", False) or bool(problems),
        "problems": problems, "transcript": transcript,
    }
    return result


def write_report(results, path):
    by_area = {}
    for r in results:
        a = by_area.setdefault(r["area"], [0, 0])
        a[0] += 1
        a[1] += r["pass"]
    lines = ["# Pronto interaction suite: test report", "",
             f"{sum(r['pass'] for r in results)} of {len(results)} passed.", "",
             "| Area | Passed | Total |", "|---|---|---|"]
    for a, (n, p) in sorted(by_area.items()):
        lines.append(f"| {a} | {p} | {n} |")
    lines += ["", "| Id | Area | Priority | Result | Reason |", "|---|---|---|---|---|"]
    order = {"high": 0, "medium": 1, "low": 2}
    for r in sorted(results, key=lambda r: (r["pass"], order.get(r["priority"], 3), r["id"])):
        res = "pass" if r["pass"] else ("not run" if r.get("not_run") else "outdated" if r.get("outdated") else "FAIL")
        note = (r["reason"] or "").replace("|", "/").replace("\n", " ")[:220]
        if r.get("problems"):
            note = "[sim: " + "; ".join(r["problems"])[:80] + "] " + note
        lines.append(f"| {r['id']} | {r['area']} | {r['priority']} | {res} | {note} |")
    open(path, "w").write("\n".join(lines) + "\n")


def main():
    global KEY
    ap = argparse.ArgumentParser()
    ap.add_argument("--ids")
    ap.add_argument("--area")
    ap.add_argument("--priority")
    ap.add_argument("--repeat", type=int, default=1, help="runs per high-priority test")
    ap.add_argument("--workers", type=int, default=6)
    ap.add_argument("--out", default="results.jsonl")
    ap.add_argument("--judge", default="small", choices=["small", "main"], help="model for planning and grading")
    ap.add_argument("--keep", type=float, default=0.75,
                    help="stop starting tests when this many dollars are left under the monthly limit")
    a = ap.parse_args()
    global MODEL
    MODEL = a.judge
    KEY = project_key()
    unlock()
    tests = [json.loads(l) for l in open(os.path.join(HERE, "interactions.jsonl")) if l.strip()]
    if a.ids:
        ids = set(a.ids.split(","))
        tests = [t for t in tests if t["id"] in ids]
    if a.area:
        tests = [t for t in tests if t["area"] == a.area]
    if a.priority:
        tests = [t for t in tests if t["priority"] == a.priority]
    specs_path = os.path.join(HERE, "specs.json")
    specs = json.load(open(specs_path)) if os.path.exists(specs_path) else {}
    jobs = []
    order = {"high": 0, "medium": 1, "low": 2}
    tests.sort(key=lambda t: order.get(t["priority"], 3))  # high first, in case the budget runs out
    for t in tests:
        jobs += [t] * (a.repeat if t["priority"] == "high" else 1)
    results, sims = [], list(range(1, a.workers + 1))
    free = list(sims)
    started = time.time()

    def over_budget():
        m = call({"action": "spend", "sim": 1})
        return bool(m.get("cap")) and m["spent"] >= m["cap"] - a.keep

    def work(t):
        if over_budget():
            return {"id": t["id"], "area": t["area"], "priority": t["priority"], "pass": False,
                    "reason": "not run: monthly spending limit nearly reached", "sim_problem": True,
                    "not_run": True, "problems": [], "transcript": []}
        with LOCK:
            sim = free.pop()
        try:
            r = run_test(t, specs, sim)
            r.setdefault("area", t["area"])
            r.setdefault("priority", t["priority"])
            r.setdefault("problems", [])
            return r
        except Exception as e:
            return {"id": t["id"], "area": t["area"], "priority": t["priority"], "pass": False,
                    "reason": f"runner error: {e}", "sim_problem": True, "problems": [str(e)], "transcript": []}
        finally:
            with LOCK:
                free.append(sim)

    with cf.ThreadPoolExecutor(max_workers=a.workers) as ex:
        for i, r in enumerate(ex.map(work, jobs), 1):
            results.append(r)
            print(f"[{i}/{len(jobs)}] {r['id']:8} {'pass' if r['pass'] else 'FAIL'}  {(r.get('reason') or '')[:110]}", flush=True)
            if time.time() - started > 100 * 60:  # keep the simulator unlocked
                unlock()
                started = time.time()
    # A repeated test passes only if every run passed.
    merged = {}
    for r in results:
        m = merged.get(r["id"])
        if not m:
            merged[r["id"]] = {**r, "runs": [r["pass"]]}
        else:
            m["runs"].append(r["pass"])
            if not r["pass"]:
                merged[r["id"]] = {**r, "runs": m["runs"]}
    final = list(merged.values())
    for r in final:
        r["flaky"] = len(set(r["runs"])) > 1
        r["pass"] = all(r["runs"])
    # Saved results keep the bot's side and step numbers only, never typed text.
    with open(os.path.join(HERE, a.out), "w") as f:
        for r in final:
            saved = {**r, "transcript": [
                {"step": i, "bot": e.get("bot", e)} for i, e in enumerate(r.get("transcript", []))]}
            f.write(json.dumps(saved, ensure_ascii=False) + "\n")
    write_report(final, os.path.join(HERE, "last_run.md"))  # test_report.md is the written-up report
    print(f"\n{sum(r['pass'] for r in final)}/{len(final)} passed; flaky: {[r['id'] for r in final if r['flaky']]}")


if __name__ == "__main__":
    main()
