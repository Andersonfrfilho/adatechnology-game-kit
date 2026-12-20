#!/bin/bash
# usage: run1.sh <A|B> <kind> <out.json> [frames] [stage-rounds]
W=/home/miyazaki/orca/workspaces/adatechnology-game-kit-wt
side=$1; kind=$2; out=$3; frames=${4:-660}
if [ "$side" = A ]; then main=perf-rpg-A; other=perf-rpg; port=4310; else main=perf-rpg; other=perf-rpg-A; port=4311; fi
cd $W/perf-rpg
ROOM_EXPLOSION_PAGE=$W/$main/examples/test-room/dist/floorplan-test-area/sala-casas.html ROOM_EXPLOSION_OTHER_PAGE=$W/$other/examples/test-room/dist/floorplan-test-area/sala-casas.html ROOM_EXPLOSION_URL=http://localhost:$port/floorplan-test-area/sala-casas.html ROOM_EXPLOSION_VARIANTS=page ROOM_EXPLOSION_KINDS=$kind ROOM_EXPLOSION_THROTTLES=1 ROOM_EXPLOSION_STAGE_THROTTLES=1 ROOM_EXPLOSION_ROUNDS=0 ROOM_EXPLOSION_STAGE_ROUNDS=1 ROOM_EXPLOSION_FRAME_PARTS=1 ROOM_EXPLOSION_BUDGET=deadline ROOM_EXPLOSION_FRAME_SERIES=${FRAMES_SERIES:-0} ROOM_EXPLOSION_PACE=1 ROOM_EXPLOSION_FRAMES=$frames ROOM_EXPLOSION_OUT=$out node tools/gpu/perf-gate.mjs room-explosion
