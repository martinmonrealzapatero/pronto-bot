#!/bin/bash
cd /home/claude/simenv/truth
for s in 1 2 3; do ./go.sh base-s$s $s /home/claude/pronto-base; ./go.sh v4-s$s $s; done
for s in 4 5; do ./go.sh fbase-s$s $s /home/claude/pronto-base; ./go.sh fv4-s$s $s; done
for s in 1 2; do COSTSCALE=0.5 ./go.sh hbase-s$s $s /home/claude/pronto-base; COSTSCALE=0.5 ./go.sh hv4-s$s $s; COSTSCALE=2 ./go.sh dbase-s$s $s /home/claude/pronto-base; COSTSCALE=2 ./go.sh dv4-s$s $s; done
echo FINAL DONE
