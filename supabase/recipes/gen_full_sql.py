#!/usr/bin/env python3
"""Writes the database change that puts the full steps (full.json) on the recipes, and nothing else. Safe to run twice.
    python3 -I supabase/recipes/gen_full_sql.py supabase/migrations/<timestamp>_full_recipes.sql"""
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
load = lambda f: json.load(open(os.path.join(HERE, f)))
full, needs = load("full.json"), load("equipment.json")
data = json.dumps({k: {"f": v, "n": needs[k]} for k, v in full.items()}, ensure_ascii=False, separators=(",", ":"))
assert "$json$" not in data
open(sys.argv[1], "w").write(f"""-- Full steps, amounts and tool versions for {len(full)} recipes (Martin, 30 Dec): supabase/recipes/full. Safe to run twice.
-- Roll back: alter table public.recipes drop column full_steps;
alter table public.recipes add column if not exists full_steps jsonb;
update public.recipes r set full_steps = x.value->'f', needs = x.value->'n'
from jsonb_each($json${data}$json$::jsonb) x
where r.id = x.key and (r.full_steps is distinct from x.value->'f' or r.needs is distinct from x.value->'n');
""")
print(len(full), "recipes,", len(data.encode()) // 1024, "KB")
