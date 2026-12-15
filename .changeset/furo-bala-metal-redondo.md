---
'@adatechnology/game-destruction-three': patch
'@adatechnology/game-vehicles': patch
---

fix(destruction-three): a round through sheet metal (gate leaf, appliance, tube) draws the kit's own bullet mark of a vehicle's skin (`holeMarkGeometry`/`holeMarkMaterial`/`bulletHoleShape` of `game-vehicles`, exported now) instead of a decal of its own (`sheet-puncture.ts`, removed); the car's exit mark and `EXIT_SPREAD` are shared too
