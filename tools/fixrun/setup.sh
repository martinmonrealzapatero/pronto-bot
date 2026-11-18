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
echo "OK: ready"
