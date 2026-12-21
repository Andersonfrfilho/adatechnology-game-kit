#!/bin/bash
D=${D:-$(dirname "$0")}
load() { cut -d' ' -f1 /proc/loadavg; }
quiet() { awk -v l="$1" -v m="$2" 'BEGIN{exit !(l<m)}'; }
ORDER=${ORDER:-"A B B A A B"}
n=0
for side in $ORDER; do
  n=$((n+1)); out=$D/pole-mg-$side-$n.json
  for try in 1 2 3; do
    until quiet "$(load)" 3; do sleep 15; done
    l0=$(load)
    flock ~/.cache/adatechnology-game-kit/perf-measure.lock $D/run.sh $side $out > $D/pole-mg-$side-$n.log 2>&1
    l1=$(load); ok=0; [ -s $out ] && quiet "$l1" 4 && ok=1
    echo "$(date +%T) $side run $n try $try load $l0 -> $l1 valid $ok" >> $D/queue.log
    [ $ok = 1 ] && break
    mv $out $D/invalid-$side-$n-$try.json 2>/dev/null
  done
done
echo QUEUE_DONE >> $D/queue.log
