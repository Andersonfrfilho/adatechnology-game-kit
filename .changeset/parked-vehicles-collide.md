---
'@adatechnology/game-kit-scene': minor
'@adatechnology/game-vehicles-three': minor
---

Parked vehicles collide: `attachStreet` stands each parked vehicle in the world as the destructible of its model (`standVehicle`, also exported for loose vehicles), so shots, blasts and debris stop on it, and `StreetPack.footprints` tells the ground each takes for a walk grid. `createVehiclesThree` exports `primaryPaint` and records the body colour in `group.userData.color`.
