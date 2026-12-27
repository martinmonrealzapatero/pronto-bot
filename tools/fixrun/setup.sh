#!/bin/bash
# Prepares a fresh cloud session for the nightly fix run: Deno, then the
# server type check and tests. jsr.io can't be reached from the cloud, so two
# tiny local stand-ins (shim/) replace the jsr imports used in tests.
# Usage (from the repo root): bash tools/fixrun/setup.sh
set -e
cd "$(dirname "$0")/../.."
command -v deno >/dev/null || npm i -g deno >/dev/null 2>&1
command -v deno >/dev/null || export PATH="$(npm prefix -g)/bin:$PATH"
MAP="$PWD/tools/fixrun/shim/map.json"
echo "Deno: $(deno --version | head -1)"
cd supabase/functions
echo "--- server type check"
deno check --import-map="$MAP" app/index.ts telegram/handler.ts jobs/index.ts
echo "--- server tests"
ANTHROPIC_API_KEY=test deno test --allow-env --allow-read --import-map="$MAP" tests/
cd ../..
echo "--- scoring, notification and photo tests"
for t in tools/scoring/*.test.ts tools/recipes/*.test.ts; do
  if grep -q "^Deno.test(" "$t"; then  # written for Deno: Node can't load it
    out=$(ANTHROPIC_API_KEY=test deno test --no-check --allow-env --allow-read --import-map="$MAP" "$t" 2>&1) || { echo "FAILED: $t"; tail -15 <<< "$out"; exit 1; }
    continue
  fi
  out=$(node --experimental-strip-types "$t" 2>&1) && ! grep -q "^FAIL" <<< "$out" || { echo "FAILED: $t"; tail -15 <<< "$out"; exit 1; }
done
echo "OK: ready"
