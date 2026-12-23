---
'@adatechnology/game-characters-three': minor
'@adatechnology/game-destruction-three': patch
'@adatechnology/game-kit-scene': minor
'@adatechnology/game-vehicles-three': minor
'@adatechnology/game-weapons-three': patch
---

Fewer draw calls in a battle on a street, with the same picture. A vehicle a blast touched draws through its level of detail in `standVehicle` (batched near, fused far in the shape its damage left: `VehicleLod.hit()`), instead of part by part; the gun of `createFirearmInHand` is a mesh per material; the bodies of `createSurvivorBodies` are batched and have every clip they move with compiled when they are made, not at the first step of the retreat; the paint of the bays, the kerbs and the beds of `attachStreet` are batched; a glass shard is drawn in one pass.
