#!/bin/bash
# 90-day runs: label, seedbase, [code]
for i in 1 2 3; do DAYS=90 SCRIPT_SRC=/home/claude/simenv/truth/chaos.ts ./go.sh $1-s$i $(( $2 + i )) ${3:-}; done
