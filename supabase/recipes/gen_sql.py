#!/usr/bin/env python3
"""Writes the recipe migration: the table (if missing) plus every checked recipe,
upserted by id. Run after check.py passes:
    python3 -I supabase/recipes/gen_sql.py ../migrations/<timestamp>_recipes.sql
The recipes travel as one JSON value inside $json$ quotes, so no text needs escaping."""
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
TABLE = open(os.path.join(HERE, "table.sql")).read()
recs = []
for f in sorted(os.listdir(os.path.join(HERE, "batches"))):
    if f.endswith(".json"):
        recs += json.load(open(os.path.join(HERE, "batches", f)))["recipes"]
data = json.dumps(recs, ensure_ascii=False, separators=(",", ":"))
assert "$json$" not in data
sql = TABLE + f"""
-- {len(recs)} recipes, upserted by id.
insert into public.recipes (id, title, cuisine, region, kind, minutes, difficulty, technique, moods, foods, extras,
  swaps, diets, allergens, steps, photo_key)
select r.id, r.title, r.cuisine, r.region, r.kind, r.minutes, r.difficulty, r.technique,
  array(select jsonb_array_elements_text(r.moods)), array(select jsonb_array_elements_text(r.foods)),
  array(select jsonb_array_elements_text(r.extras)), r.swaps, array(select jsonb_array_elements_text(r.diets)),
  array(select jsonb_array_elements_text(r.allergens)), array(select jsonb_array_elements_text(r.steps)), r.photo_key
from jsonb_to_recordset($json${data}$json$::jsonb) as r(id text, title text, cuisine text, region text, kind text,
  minutes int, difficulty text, technique text, moods jsonb, foods jsonb, extras jsonb, swaps jsonb, diets jsonb,
  allergens jsonb, steps jsonb, photo_key text)
on conflict (id) do update set title = excluded.title, cuisine = excluded.cuisine, region = excluded.region,
  kind = excluded.kind, minutes = excluded.minutes, difficulty = excluded.difficulty, technique = excluded.technique,
  moods = excluded.moods, foods = excluded.foods, extras = excluded.extras, swaps = excluded.swaps, diets = excluded.diets,
  allergens = excluded.allergens, steps = excluded.steps, photo_key = excluded.photo_key, updated_at = now();
"""
open(sys.argv[1], "w").write(sql)
print(len(recs), "recipes ->", sys.argv[1], f"({len(sql)//1024} KB)")
