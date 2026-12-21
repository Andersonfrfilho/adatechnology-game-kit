#!/bin/bash
# usage: run.sh <A|B> <out.json>  (A = main na base do PR, porta 4340; B = perf/leitor-tubo, porta 4341)
W=/home/miyazaki/orca/workspaces/adatechnology-game-kit-wt
side=$1; out=$2
case $side in A) port=4340; me=perf-leitor-tubo-base; other=perf-leitor-tubo;; B) port=4341; me=perf-leitor-tubo; other=perf-leitor-tubo-base;; esac
cd $W/perf-leitor-tubo
ROOM_EXPLOSION_PAGE=$W/$me/examples/test-room/dist/floorplan-test-area/sala-casas.html ROOM_EXPLOSION_OTHER_PAGE=$W/$other/examples/test-room/dist/floorplan-test-area/sala-casas.html ROOM_EXPLOSION_URL=http://localhost:$port/floorplan-test-area/sala-casas.html ROOM_EXPLOSION_VARIANTS=page ROOM_EXPLOSION_KINDS=pole-mg ROOM_EXPLOSION_THROTTLES=1 ROOM_EXPLOSION_STAGE_THROTTLES=1 ROOM_EXPLOSION_ROUNDS=0 ROOM_EXPLOSION_STAGE_ROUNDS=1 ROOM_EXPLOSION_FRAME_PARTS=1 ROOM_EXPLOSION_BUDGET=deadline ROOM_EXPLOSION_PACE=1 ROOM_EXPLOSION_FRAME_SERIES=700 ROOM_EXPLOSION_FRAMES=300 ROOM_EXPLOSION_OUT=$out node tools/gpu/perf-gate.mjs room-explosion
