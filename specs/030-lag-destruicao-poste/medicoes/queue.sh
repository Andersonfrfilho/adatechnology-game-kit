#!/bin/bash
# fila da medicao do PR 945: pares alternados A/B, pole-rpg e pole-mg; carga < 3 no inicio e < 4 no fim de cada rodada
D=/tmp/claude-1000/prints/medicao-945
PAIRS=${PAIRS:-6}
load() { cut -d' ' -f1 /proc/loadavg; }
quiet() { awk -v l="$1" -v m="$2" 'BEGIN{exit !(l<m)}'; }
for i in $(seq 1 $PAIRS); do
  for kind in pole-rpg pole-mg; do
    if [ $((i % 2)) = 1 ]; then order="A B"; else order="B A"; fi
    for side in $order; do
      frames=660; [ $kind = pole-mg ] && frames=300
      for try in 1 2 3; do
        out=$D/$kind-$side-$i.json
        waited=0
        until quiet "$(load)" 3; do sleep 15; waited=$((waited+15)); [ $waited -ge 43200 ] && exit 3; done
        l0=$(load); t0=$(date +%s)
        FRAMES_SERIES=700 $D/run1.sh $side $kind $out $frames > $D/$kind-$side-$i.log 2>&1
        l1=$(load)
        ok=0; quiet "$l0" 3 && quiet "$l1" 4 && [ -s $out ] && ok=1
        echo "{\"pair\":$i,\"kind\":\"$kind\",\"side\":\"$side\",\"try\":$try,\"load0\":$l0,\"load1\":$l1,\"valid\":$ok,\"waited\":$waited,\"secs\":$(( $(date +%s)-t0 ))}" >> $D/queue.jsonl
        echo "$(date +%T) pair $i $kind $side try $try load $l0 -> $l1 valid $ok" >> /tmp/claude-1000/prints/medicao-945-progress.md
        [ $ok = 1 ] && break
        mv $out $D/invalid-$kind-$side-$i-$try.json 2>/dev/null
      done
    done
  done
done
echo QUEUE_DONE >> $D/queue.log
