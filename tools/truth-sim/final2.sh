#!/bin/bash
cd /home/claude/simenv/truth
for s in 1 2 3; do ./go.sh v5-s$s $s; done
for s in 4 5; do ./go.sh fv5-s$s $s; done
echo FINAL2 DONE
