---
'@adatechnology/game-floorplan-three': patch
'@adatechnology/game-vegetation': minor
---

The lot's ground: `concrete` (parking, side yards, backyards) is laid as `concrete_slab` and `deck_floor` (the deck round a pool) as `wood_floor`, both were grass; a ground with no surface now throws `UnknownGroundSurfaceError`. Planters: no plant leaves the planter's footprint (a wall it stands against stays clear): a placement may carry `within` (`PlantBox`), and `fitPlacement` (used by `buildLot`) shrinks the crown to the box and moves it inside.
