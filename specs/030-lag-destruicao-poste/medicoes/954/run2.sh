#!/bin/bash
# usage: run2.sh <A|B|B0|BN> <kind> <out.json> [frames]
W=/home/miyazaki/orca/workspaces/adatechnology-game-kit-wt
side=$1; kind=$2; out=$3; frames=${4:-660}; variant=page
case $side in
  A) tree=perf-rpg-A2; other=perf-rpg-B2; port=4320;;
  B) tree=perf-rpg-B2; other=perf-rpg-A2; port=4321;;
  B0) tree=perf-rpg-B2; other=perf-rpg-A2; port=4321; variant=page-tw0;;
  C) tree=perf-rpg-C2; other=perf-rpg-A2; port=4323;;
  BN) tree=perf-rpg-B2; other=perf-rpg-A2; port=4322;;
esac
cd $W/perf-rpg
ROOM_EXPLOSION_PAGE=$W/$tree/examples/test-room/dist/floorplan-test-area/sala-casas.html ROOM_EXPLOSION_OTHER_PAGE=$W/$other/examples/test-room/dist/floorplan-test-area/sala-casas.html ROOM_EXPLOSION_URL=http://localhost:$port/floorplan-test-area/sala-casas.html ROOM_EXPLOSION_VARIANTS=$variant ROOM_EXPLOSION_KINDS=$kind ROOM_EXPLOSION_THROTTLES=1 ROOM_EXPLOSION_STAGE_THROTTLES=1 ROOM_EXPLOSION_ROUNDS=0 ROOM_EXPLOSION_STAGE_ROUNDS=1 ROOM_EXPLOSION_FRAME_PARTS=1 ROOM_EXPLOSION_BUDGET=deadline ROOM_EXPLOSION_PACE=1 ROOM_EXPLOSION_FRAME_SERIES=700 ROOM_EXPLOSION_FRAMES=$frames ROOM_EXPLOSION_OUT=$out node tools/gpu/perf-gate.mjs room-explosion
