#!/usr/bin/env python3
"""Writes the recipe migration: the table (if missing) plus every checked recipe,
upserted by id. Run after check.py passes:
    python3 -I supabase/recipes/gen_sql.py ../migrations/<timestamp>_recipes.sql
The recipes travel as one JSON value inside $json$ quotes, so no text needs escaping."""
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
TABLE = open(os.path.join(HERE, "table.sql")).read()
sys.path.insert(0, HERE)
from tags import auto_tags, balance  # noqa: E402
from equipment import needs  # noqa: E402
PRODUCE = {f["key"] for f in json.load(open(os.path.join(HERE, "foods.json")))["foods"] if f["group"] == "Produce"}
FULL = json.load(open(os.path.join(HERE, "full.json")))  # written by full/compile.py
recs = []
ONLY = next((a[7:] for a in sys.argv if a.startswith("--only=")), "")  # one night's dishes: supabase/recipes/new/<name>.json
# --new: only the dishes that wait for their photo (tools/night). The app shows each one once its photo is live.
NEW = "--new" in sys.argv; FOLDER = os.path.join(HERE, "new" if NEW else "batches")
for f in sorted(os.listdir(FOLDER)):
    if f.endswith(".json") and (not ONLY or f == ONLY + ".json"):
        recs += json.load(open(os.path.join(FOLDER, f)))["recipes"]
for r in recs:
    t = auto_tags(r, PRODUCE)
    r.update({"veg": t["veg"], "protein": t["protein"], "carb": t["carb"], "fried": t["fried"], "rich": t["rich"], "balance": balance(t), "needs": needs(r), "full_steps": FULL[r["id"]]})
data = json.dumps(recs, ensure_ascii=False, separators=(",", ":"))
assert "$json$" not in data
sql = ("-- New cookbook dishes, safe to run twice. No personal data. Roll back: delete the ids below from public.recipes." if NEW else TABLE) + f"""
-- {len(recs)} recipes, upserted by id.
insert into public.recipes (id, title, cuisine, region, kind, minutes, difficulty, technique, moods, foods, extras,
  swaps, diets, allergens, steps, photo_key, veg, protein, carb, fried, rich, balance, needs, full_steps)
select r.id, r.title, r.cuisine, r.region, r.kind, r.minutes, r.difficulty, r.technique,
  array(select jsonb_array_elements_text(r.moods)), array(select jsonb_array_elements_text(r.foods)),
  array(select jsonb_array_elements_text(r.extras)), r.swaps, array(select jsonb_array_elements_text(r.diets)),
  array(select jsonb_array_elements_text(r.allergens)), array(select jsonb_array_elements_text(r.steps)), r.photo_key, r.veg, r.protein, r.carb, r.fried, r.rich, r.balance, r.needs, r.full_steps
from jsonb_to_recordset($json${data}$json$::jsonb) as r(id text, title text, cuisine text, region text, kind text,
  minutes int, difficulty text, technique text, moods jsonb, foods jsonb, extras jsonb, swaps jsonb, diets jsonb,
  allergens jsonb, steps jsonb, photo_key text, veg int, protein text, carb text, fried boolean, rich boolean, balance int, needs jsonb, full_steps jsonb)
on conflict (id) do update set title = excluded.title, cuisine = excluded.cuisine, region = excluded.region,
  kind = excluded.kind, minutes = excluded.minutes, difficulty = excluded.difficulty, technique = excluded.technique,
  moods = excluded.moods, foods = excluded.foods, extras = excluded.extras, swaps = excluded.swaps, diets = excluded.diets,
  allergens = excluded.allergens, steps = excluded.steps, photo_key = excluded.photo_key, veg = excluded.veg,
  protein = excluded.protein, carb = excluded.carb, fried = excluded.fried, rich = excluded.rich, balance = excluded.balance, needs = excluded.needs, full_steps = excluded.full_steps,
  updated_at = now();
"""
open(sys.argv[1], "w").write(sql)
print(len(recs), "recipes ->", sys.argv[1], f"({len(sql)//1024} KB)")
