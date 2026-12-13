---
'@adatechnology/game-contracts': minor
'@adatechnology/game-vegetation': minor
'@adatechnology/game-urban-three': minor
'@adatechnology/game-floorplan-three': minor
'@adatechnology/game-kit-scene': minor
---

The street of the houses room stands in the world by the assemblies `attachStreet` uses: parked cars, poles and trees stop shots and walking bodies, and the lamps follow the hour of the room's weather. `AreaSite` takes `step`, `collide` and `solids`; `standTrees`, `standParking` and `bindPlantParts` are new; a standing pole is drawn by its instanced pieces until it is first touched (`attachPowerNetworks` option `standPoles`).

`StreetWorld.destruction` of `createStreetSite` now takes the world and renderer of a `KitWorld`.
