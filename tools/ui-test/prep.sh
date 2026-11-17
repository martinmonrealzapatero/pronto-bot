#!/bin/bash
# Before each batch: every account back to the same starting state, dice counters reset.
# Usage: prep.sh <persona-ids...>
set -e
psql -q -h /tmp -p 54329 -U postgres -d postgres -c "select pg_terminate_backend(pid) from pg_stat_activity where datname='pronto' and pid <> pg_backend_pid()" > /dev/null
pg_restore -h /tmp -p 54329 -U postgres -d pronto --clean --if-exists -j 4 /home/claude/uitest/stages.dump 2> /tmp/restore.err || true
psql -q -h /tmp -p 54329 -U postgres -d pronto -f /home/claude/pronto-bot/supabase/migrations/20261117110000_items_units_left.sql
psql -q -h /tmp -p 54329 -U postgres -d pronto -f /home/claude/pronto-bot/supabase/migrations/20261117120000_app_messages_quiet.sql
psql -q -h /tmp -p 54329 -U postgres -d pronto -c "delete from auth_deletions where auth_user_id::text like '00000000-0000-4000-8000-0000000%'"
for id in "$@"; do
  seed=$(python3 -c "import json;print([p['dice_seed'] for p in json.load(open('/home/claude/uitest/results/panelA/personas.json')) if p['id']=='$id'][0])")
  rm -f /home/claude/uitest/run/dice-$seed.n
done
rm -rf /home/claude/uitest/llm/pending/* /home/claude/uitest/llm/done/* /home/claude/uitest/llm/working-* 2>/dev/null || true

# The app server caches table ids: after a restore it must restart.
for p in $(pgrep -f "app/index.ts"); do case "$(readlink /proc/$p/cwd)" in *pronto-bot*) kill $p;; esac; done
sleep 1; (setsid nohup /home/claude/simenv/run-app.sh > /tmp/app.log 2>&1 < /dev/null &)
for i in $(seq 1 30); do sleep 1; curl -s -m 2 -o /dev/null -X POST localhost:8001 -d '{}' && break; done
echo app restarted
