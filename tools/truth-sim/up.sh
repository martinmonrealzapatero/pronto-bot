#!/bin/bash
# Brings the local test environment up: Postgres, the app server, the stub model.
pg_isready -h /tmp -p 54329 >/dev/null || su postgres -c "$(ls -d /usr/lib/postgresql/*/bin|tail -1)/pg_ctl -D /home/claude/simenv/pgdata -o '-p 54329 -k /tmp' -l /tmp/pg.log start" >/dev/null
sleep 2
curl -s -o /dev/null -X POST localhost:8001 -d '{}' || { (nohup /home/claude/simenv/run-app.sh > /tmp/app.log 2>&1 &); sleep 8; }
pgrep -f "stub.py" >/dev/null || (cd /home/claude/simenv/truth && nohup python3 -I stub.py > /tmp/stub.log 2>&1 &)
sleep 1
echo "pg: $(pg_isready -h /tmp -p 54329 | cut -d- -f2) app: $(curl -s -o /dev/null -w '%{http_code}' -X POST localhost:8001 -H 'x-dev-user: 00000000-0000-4000-8000-000000000001' -d '{"action":"me"}') stub: $(pgrep -f stub.py | head -1)"
