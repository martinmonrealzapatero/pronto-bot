#!/bin/bash
export SUPABASE_DB_URL="postgres://postgres@localhost:54329/pronto"
export LLM_SIM_DIR=/home/claude/simenv/queue
export ENCRYPTION_KEY="ApdgInHA5ntLoJTc3AXopX+4Y0tGXdBRiBKBSeTh5zQ="
export ANTHROPIC_API_KEY=not-used-in-simulation
export TELEGRAM_BOT_TOKEN=000:local-simulation
export SUPABASE_URL=http://localhost
export OWNER_TELEGRAM_ID=111
cd ${CODE:-/home/claude/pronto-bot}/supabase/functions
exec deno run --import-map=/home/claude/simenv/import_map.json --preload=/home/claude/simenv/edge-runtime-local.ts -A ${SCRIPT:-/home/claude/simenv/truth/run.ts}
