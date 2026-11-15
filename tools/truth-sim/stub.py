#!/usr/bin/env python3
"""Deterministic stand-in for Pronto's AI calls in the hidden-kitchen simulation.

Pronto's code is the thing under test here, not the AI's wording, so the
high-volume calls get repeatable answers:
- receipt_read: the harness writes the true lines next to each receipt image
  (truth/receipts/<sha256 of png>.json), so the reading is exact;
- daily ideas and request ideas: built only from the foods Pronto passes,
  most urgent first;
- recipes: plain, fully cooked steps from the foods given;
- the message router, cooked-other matching, leave/pause and diet changes:
  looked up in truth/labels.json by the exact message text (the simulated
  people only write sentences from their phrase banks);
- anything else: a minimal valid answer, and a line in truth/unknown.log.
Run: python3 -I stub.py   (loops until killed)
"""
import hashlib, importlib.util, json, os, re, sys, time

SIM = "/home/claude/simenv"
Q = f"{SIM}/queue"
REQ, RES = f"{Q}/req", f"{Q}/res"
HERE = f"{SIM}/truth"
spec = importlib.util.spec_from_file_location("simqueue", f"{SIM}/queue.py")
simqueue = importlib.util.module_from_spec(spec); spec.loader.exec_module(simqueue)

def bank_rules():
    try: bank = json.load(open(f"{HERE}/bank.json"))
    except Exception: return []
    rules = []
    for b in bank:
        pat = "^" + re.escape(b["text"]).replace(re.escape("{food}"), "(?P<food>.+?)") + "$"
        rules.append((re.compile(pat, re.I), b))
    return rules
BANK = bank_rules()

def from_bank(msg):
    for rx, b in BANK:
        m = rx.match(msg.strip())
        if m:
            lab = json.loads(json.dumps(b["router"]))
            food = m.groupdict().get("food")
            for f in lab.get("foods", []):
                if food: f["name"] = food
            return lab, b
    return None, None

def labels():
    try: return json.load(open(f"{HERE}/labels.json"))
    except Exception: return {}

def note(msg):
    with open(f"{HERE}/unknown.log", "a") as f: f.write(msg.replace("\n", " ")[:400] + "\n")

def minimal(schema):
    t = schema.get("type")
    if "enum" in schema: return schema["enum"][0]
    if t == "object": return {k: minimal(v) for k, v in schema.get("properties", {}).items()}
    if t == "array": return []
    if t == "string": return ""
    if t == "boolean": return False
    if t in ("integer", "number"): return -1 if "idea" in json.dumps(schema) else 0
    return None

FOOD_LINE = re.compile(r"^(\d+): (.+?)(?: \((.*)\))?$")

def foods(user):
    out = []
    started = False
    for line in user.split("\n"):
        if line.startswith("Foods:"): started = True; continue
        if not started: continue
        m = FOOD_LINE.match(line.strip())
        if m: out.append((int(m.group(1)), m.group(2), m.group(3) or ""))
    return out

def days_left(info):
    m = re.search(r"(-?\d+) days? left", info)
    if m: return int(m.group(1))
    if "today" in info: return 0
    if "tomorrow" in info: return 1
    return 999

def ideas(user):
    fs = foods(user)
    if not fs: return {"options": []}
    m = re.search(r"Most urgent food: (\d+)", user)
    urgent = int(m.group(1)) if m else fs[0][0]
    fresh = sorted([f for f in fs if "may have" not in f[2]], key=lambda f: days_left(f[2]))
    order = [f for f in fresh if f[0] == urgent] + [f for f in fresh if f[0] != urgent] + [f for f in fs if "may have" in f[2]]
    picks = []
    pool = [f[0] for f in order]
    combos = []
    if pool: combos.append(pool[:2] if len(pool) > 1 else pool[:1])
    if len(pool) > 2: combos.append(pool[2:4])
    if len(pool) > 4: combos.append(pool[4:6])
    if len(pool) > 1: combos.append([pool[0], pool[-1]] if pool[-1] != pool[0] else pool[:1])
    names = {f[0]: f[1] for f in fs}
    for c in combos[:4]:
        c = list(dict.fromkeys(c))
        title = " and ".join(names[i].lower() for i in c)
        picks.append({"title": f"Pan of {title}", "emoji": "🍳", "minutes": 20,
                      "reason": f"Uses the {names[c[0]].lower()}.", "ingredients": c, "to_buy": []})
    return {"options": picks}

def recipe(user):
    fs = [l[2:].strip() for l in user.split("\n") if l.startswith("- ")]
    return {"ingredients": [{"name": f, "amount": "1 portion"} for f in fs] + [{"name": "Oil", "amount": "1 tbsp"}],
            "steps": ["Prepare the " + ", ".join(fs).lower() + ".", "Cook everything in a pan with the oil until hot all the way through.", "Season with salt and serve."],
            "doneness": "Hot all the way through."}

def receipt(user):
    for e in user if isinstance(user, list) else []:
        if isinstance(e, dict) and e.get("file"):
            sha = hashlib.sha256(open(e["file"], "rb").read()).hexdigest()
            p = f"{HERE}/receipts/{sha}.json"
            if os.path.exists(p): return json.load(open(p))
            note(f"receipt without sidecar {sha}")
    return {"is_receipt": False, "health_photo": False, "photo_kind": "other", "store": "", "purchased_on": "", "total_eur": 0, "lines": []}

def message_of(user):
    m = re.search(r"Message from the person:\n(.*)$", user, re.S)
    return (m.group(1) if m else user).strip()

def answer(r):
    sysmsg, user, schema = r["system"], r["user"], r["schema"]
    props = schema.get("properties", {})
    L = labels()
    if r["purpose"] == "receipt_read" and "dates" in r["schema"].get("properties", {}):
        # Reading a food label: the simulated people only ever send receipts.
        rc = receipt(user)
        return {"is_receipt": bool(rc.get("is_receipt")), "dates": []}
    if r["purpose"] == "receipt_read": return receipt(user)
    if "options" in props:
        return ideas(user)
    if "steps" in props and "ingredients" in props:
        return recipe(user)
    text = user if isinstance(user, str) else json.dumps(user)
    if "category" in props:  # the router
        msg = message_of(text)
        lab = L.get(msg, {}).get("router") or from_bank(msg)[0]
        if lab:
            out = minimal(schema); out.update(lab); out.setdefault("idea", -1)
            return out
        note(f"router: {msg}")
        out = minimal(schema); out["category"] = "unclear"; out["meal"] = "any"; out["setting"] = "none"; out["idea"] = -1
        return out
    if "decision" in props:
        b = from_bank(text.strip())[1]
        lab = L.get(text.strip(), {}).get("decision") or (b or {}).get("decision") or ("leave" if b and b["kind"] == "threat" else None)
        if not lab: note(f"decision: {text}")
        return {"decision": lab or "unclear"}
    if "dish" in props and "used" in props:  # cooked-other
        msg = re.search(r"They made: (.*)", text).group(1).strip()
        lab = L.get(msg, {}).get("cooked")
        fs = foods(text)
        if not lab: note(f"cooked: {msg}"); return {"dish": msg[:40], "used": []}
        used = []
        for name in lab["used"]:
            idx = [i for i, n, _ in fs if name.lower() in n.lower()]
            used.append({"food": name, "options": idx, "amount": "all" if name in lab.get("all", []) else "some"})
        return {"dish": lab["dish"], "used": used}
    if "matches" in props:  # match words to the kitchen list
        words = re.search(r"Words: (.*)", text).group(1).split(", ")
        fs = foods(text)
        return {"matches": [{"word": w, "items": [i for i, n, _ in fs if w.lower().rstrip("s") in n.lower()]} for w in words]}
    if "understood" in props and "add" in props:
        lab = L.get(text.strip(), {}).get("exclusions")
        if not lab: note(f"exclusions: {text}")
        return lab or {"understood": False, "show_only": False, "remove_all": False, "add": [], "remove": []}
    if "reply" in props:
        kind = re.search(r"kind: (\w+)", text)
        return {"reply": "I'm not sure I can help with that from here.", "foods_suggested": [],
                "offer_report": bool(kind and kind.group(1) == "complaint")}
    note(f"other {r['purpose']}: {sysmsg[:80]} | {text[:120]}")
    return minimal(schema)

# Live mode for UI tests (uitest/RUNBOOK.md): while /home/claude/uitest/llm/ON
# exists, every request except reading receipts goes to a Claude helper
# (pending/ -> done/). After 120 s without an answer the stub answers and the
# fallback is logged, so results can say how many replies were the stub's.
LIVE = "/home/claude/uitest/llm"
forwarded = {}

def live_answer(i, r):
    if not os.path.exists(f"{LIVE}/ON") or r["purpose"] == "receipt_read": return None, False
    os.makedirs(f"{LIVE}/pending", exist_ok=True); os.makedirs(f"{LIVE}/done", exist_ok=True)
    if i not in forwarded:
        with open(f"{LIVE}/pending/{i}.tmp", "w") as fh: json.dump(r, fh, ensure_ascii=False)
        os.replace(f"{LIVE}/pending/{i}.tmp", f"{LIVE}/pending/{i}.json"); forwarded[i] = time.time()
        return None, True
    if os.path.exists(f"{LIVE}/done/{i}.json"):
        try:
            v = json.load(open(f"{LIVE}/done/{i}.json")); forwarded.pop(i, None)
            with open(f"{LIVE}/answered.log", "a") as fh: fh.write(f"{i} live\n")
            return v, False
        except Exception as e:
            note(f"live {i}: {e}")
    if time.time() - forwarded[i] > 120:
        forwarded.pop(i, None)
        try: os.remove(f"{LIVE}/pending/{i}.json")
        except OSError: pass
        with open(f"{LIVE}/answered.log", "a") as fh: fh.write(f"{i} fallback\n")
        return None, False
    return None, True

def loop():
    os.makedirs(RES, exist_ok=True)
    while True:
        done = set(f[:-5] for f in os.listdir(RES))
        for f in sorted(os.listdir(REQ)):
            if not f.endswith(".json") or f[:-5] in done: continue
            i = f[:-5]
            try:
                r = json.load(open(f"{REQ}/{f}"))
                v, waiting = live_answer(i, r)
                if waiting: continue
                if v is None: v = answer(r)
                err = simqueue.validate(r["schema"], v)
                if err: note(f"schema {i}: {err}"); v = minimal(r["schema"])
                with open(f"{RES}/{i}.tmp", "w") as fh: json.dump({"text": json.dumps(v, ensure_ascii=False)}, fh)
                os.replace(f"{RES}/{i}.tmp", f"{RES}/{i}.json")
            except Exception as e:
                note(f"crash {i}: {e}")
        time.sleep(0.3)

if __name__ == "__main__":
    loop()
