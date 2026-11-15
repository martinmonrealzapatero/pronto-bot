#!/usr/bin/env python3
"""Random personas for a UI round. Every trait, the account (which of the 40
simulated households, at which life stage) and the task list are drawn at
random. Usage: personas.py <round> <how many> [seed]"""
import json, os, random, sys

rnd = random.Random(int(sys.argv[3]) if len(sys.argv) > 3 else None)
ROUND, N = sys.argv[1], int(sys.argv[2])

STAGES = {"day 1 (just started, almost empty)": "005", "about 2 weeks in": "002",
          "about a month in": "003", "about 3 months in (long, partly stale list)": "004"}
TRAITS = {
    "age": ["19-24", "25-34", "35-49", "50-64", "65+"],
    "tech_comfort": ["very low", "low", "medium", "high", "very high"],
    "patience": ["very low", "low", "medium", "high"],
    "eyesight": ["fine", "fine", "fine", "needs larger text", "colour-blind (red-green)"],
    "language": ["English", "English", "Italian first, okay English", "English second language"],
    "household": ["lives alone", "couple", "flatmates", "family with kids"],
    "cooking": ["rarely cooks", "cooks some evenings", "cooks most days"],
    "goal": ["waste less food", "save money", "quick weeknight dinners", "eat healthier", "just curious"],
    "mood_today": ["calm", "busy", "tired", "annoyed", "in a good mood"],
    "habit": ["taps fast without reading", "reads everything carefully", "explores every tab",
              "skeptical of AI apps", "gets lost easily", "uses one thumb on the bus"],
}
TASKS = [
    "find out what you could cook tonight",
    "see what is in your fridge and what goes off first",
    "tell Pronto you finished a food",
    "add a supermarket receipt (photo)",
    "change something about you (servings, meal times or diet)",
    "tell Pronto you had friends over and they ate a lot",
    "find out what Pronto does with your data",
    "do the quick check of foods Pronto is unsure about",
    "ask Pronto a cooking question (for example how long leftovers keep)",
    "find a food that is about to go off and decide what to do with it",
    "say something to Pronto in your own words about your week",
    "just look around and decide if you'd keep this app",
]
RECEIPTS = "/home/claude/uitest/receipts"

# Weighted towards the likely pilot group (Martin, 15 Nov): about 60% students
# and young adults in Milan, 40% anyone.
def pilot_like(p):
    p["age"] = rnd.choice(["19-24", "19-24", "25-34"])
    p["household"] = rnd.choice(["lives alone", "flatmates", "flatmates", "couple"])
    p["language"] = rnd.choice(["English", "Italian first, okay English", "Italian first, okay English", "English second language"])
    p["tech_comfort"] = rnd.choice(["medium", "high", "high", "very high", "low"])
    p["group"] = "student/young adult in Milan"
    return p

out = []
pngs = sorted(f for f in os.listdir(RECEIPTS) if f.endswith(".png"))
for k in range(1, N + 1):
    stage = rnd.choice(list(STAGES))
    acct = f"00000000-0000-4000-8000-0000000{STAGES[stage]}{rnd.randint(1, 40):02d}"
    p = {"id": f"{ROUND}-P{k:02d}", "stage": stage, "account": acct,
         **{t: rnd.choice(v) for t, v in TRAITS.items()},
         "tasks": rnd.sample(TASKS, rnd.randint(3, 5)),
         "random_tap_chance": rnd.choice([0.05, 0.1, 0.2, 0.3]),
         "max_actions": rnd.randint(18, 30),
         "receipt_file": f"{RECEIPTS}/{rnd.choice(pngs)}" if pngs else None,
         "dice_seed": rnd.randint(1, 10**9), "group": "anyone"}
    if rnd.random() < 0.6: p = pilot_like(p)
    out.append(p)
os.makedirs(f"/home/claude/uitest/results/{ROUND}", exist_ok=True)
json.dump(out, open(f"/home/claude/uitest/results/{ROUND}/personas.json", "w"), indent=1)
print(json.dumps(out, indent=1))
