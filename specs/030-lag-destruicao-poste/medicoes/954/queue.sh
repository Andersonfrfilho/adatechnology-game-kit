#!/bin/bash
D=/tmp/claude-1000/prints/medicao-954
PAIRS=${PAIRS:-4}
load() { cut -d' ' -f1 /proc/loadavg; }
quiet() { awk -v l="$1" -v m="$2" 'BEGIN{exit !(l<m)}'; }
perms=("A B C" "C A B" "B C A" "C B A" "A C B" "B A C")
one() { # side kind tag extra-env
  local side=$1 kind=$2 tag=$3 pair=$4 frames=660
  local out=$D/$kind-$side-$pair.json
  [ $kind = pole-mg ] && frames=300
  for try in 1 2 3; do
    until quiet "$(load)" 3; do sleep 15; [ $(date +%s) -ge 1797847200 ] && return 1; done
    l0=$(load); t0=$(date +%s)
    $D/run2.sh $side $kind $out $frames > $D/$kind-$side-$pair.log 2>&1
    l1=$(load); ok=0; quiet "$l0" 3 && quiet "$l1" 4 && [ -s $out ] && ok=1
    echo "{\"pair\":$pair,\"kind\":\"$kind\",\"side\":\"$side\",\"try\":$try,\"load0\":$l0,\"load1\":$l1,\"valid\":$ok,\"secs\":$(( $(date +%s)-t0 ))}" >> $D/queue.jsonl
    echo "$(date +%T) pair $pair $kind $side try $try load $l0 -> $l1 valid $ok" >> /tmp/claude-1000/prints/medicao-954-progress.md
    [ $ok = 1 ] && return 0
    mv $out $D/invalid-$kind-$side-$pair-$try.json 2>/dev/null
  done
}
for i in $(seq 1 $PAIRS); do
  for kind in pole-rpg pole-mg; do
    for side in ${perms[$(( (i-1) % 6 ))]}; do one $side $kind x $i; done
  done
done
for kind in pole-rpg pole-mg; do one BN $kind x 1; done
echo QUEUE_DONE >> $D/queue.log
