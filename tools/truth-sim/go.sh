#!/bin/bash
# go.sh <label> <seed> [code-dir]: clean the test users, then one hidden-kitchen run.
# With a code dir (for example the frozen baseline in /home/claude/pronto-base),
# Pronto's code and app server come from there (app server on port 8002).
/home/claude/simenv/up.sh >/dev/null
CODE=${3:-/home/claude/pronto-bot}
PORT=8001
# The app server must run the code under test: restart it every run.
if [ "$CODE" = "/home/claude/pronto-bot" ]; then
  for p in $(pgrep -f "app/index.ts"); do case "$(readlink /proc/$p/cwd)" in *pronto-bot*) kill $p;; esac; done; sleep 1
  (nohup /home/claude/simenv/run-app.sh > /tmp/app.log 2>&1 &); sleep 8
fi
if [ "$CODE" != "/home/claude/pronto-bot" ]; then
  PORT=8002
  # The server on 8002 must be this code: restart it if it serves another copy.
  for p in $(pgrep -f "app/index.ts"); do d=$(readlink /proc/$p/cwd); case "$d" in $CODE/*) ;; */pronto-bot/*) ;; *) kill $p;; esac; done
  ok=0; for p in $(pgrep -f "app/index.ts"); do case "$(readlink /proc/$p/cwd)" in $CODE/*) ok=1;; esac; done
  [ $ok = 1 ] || { (CODE=$CODE PORT=8002 nohup /home/claude/simenv/run-app-any.sh > /tmp/app-base.log 2>&1 &); sleep 8; }
fi
sed "s#/home/claude/pronto-bot/supabase/functions#$CODE/supabase/functions#g" ${SCRIPT_SRC:-/home/claude/simenv/truth/run.ts} > /home/claude/simenv/truth/.run-$1.ts
psql -q -h /tmp -p 54329 -U postgres -d pronto -c "delete from participants where auth_user_id::text ~ '^00000000-0000-4000-8000-0000000001[0-9][0-9]$'" >/dev/null
psql -q -h /tmp -p 54329 -U postgres -d pronto -c "delete from auth_deletions where auth_user_id::text ~ '^00000000-0000-4000-8000-0000000001[0-9][0-9]$'" >/dev/null
rm -rf /home/claude/simenv/truth/out-$1
COSTSCALE=${COSTSCALE:-1} CODE=$CODE APP=http://localhost:$PORT SCRIPT=/home/claude/simenv/truth/.run-$1.ts OUT=/home/claude/simenv/truth/out-$1 SEED=$2 /home/claude/simenv/truth/run.sh > /tmp/truth-$1.log 2>&1
tail -1 /tmp/truth-$1.log
