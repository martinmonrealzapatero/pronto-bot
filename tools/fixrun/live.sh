#!/bin/bash
# The version that is live right now (Martin, 27 Dec 2026: the nightly run must always follow it).
# Everything goes live by a push to deploy/test-run, so its newest commit is the live one, as long
# as the last successful deploy was of that same commit. Nothing here names a version.
#   bash tools/fixrun/live.sh start    checks out the live version, prints "LIVE <commit>"
#   bash tools/fixrun/live.sh check    just before publishing: is what I started from still live?
# Anything unclear: exit 1. Then publish nothing and tell Martin.
set -euo pipefail
R=martinmonrealzapatero/pronto-bot; B=deploy/test-run
cd "$(git rev-parse --show-toplevel)"; F="$(git rev-parse --git-dir)/fixrun-live"
git fetch -q origin "+refs/heads/$B:refs/remotes/origin/$B"
head=$(git rev-parse "origin/$B")
done=$(gh run list -R "$R" -w deploy.yml -s success -L 1 --json headSha -q '.[0].headSha')
busy=$(gh run list -R "$R" -w deploy.yml -L 5 --json status -q '[.[]|select(.status!="completed")]|length')
[ "$busy" = 0 ] || { echo "STOP: a publish is running right now"; exit 1; }
[ -n "$done" ] && [ "$head" = "$done" ] || { echo "STOP: the last published version (${done:0:7}) isn't the newest on $B (${head:0:7})"; exit 1; }
case "${1:-}" in
  start) [ -z "$(git status --porcelain)" ] || { echo "STOP: unsaved changes here"; exit 1; }
    git checkout -q --detach "$head"; echo "$head" > "$F"; echo "LIVE ${head:0:7}";;
  check) [ "$(cat "$F")" = "$head" ] || { echo "STOP: a newer version (${head:0:7}) went live meanwhile"; exit 1; }
    git merge-base --is-ancestor "$head" HEAD || { echo "STOP: this work isn't built on the live version"; exit 1; }
    echo "OK: still building on the live version ${head:0:7}";;
  *) echo "start or check"; exit 1;;
esac
