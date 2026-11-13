#!/bin/bash
# round.sh <label> <seedbase> [code]: one round of the random month, 3 seeds.
for k in 1 2 3; do SCRIPT_SRC=/home/claude/simenv/truth/chaos.ts ./go.sh $1-s$k $(( $2 + k )) $3; done
