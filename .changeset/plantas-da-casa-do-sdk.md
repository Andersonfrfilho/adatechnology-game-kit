---
'@adatechnology/game-floorplan-three': major
'@adatechnology/game-props3d': major
---

The house and the props draw no plant of their own (owner, 2026-12-07: plants only from the vegetation SDK, no fallback). game-floorplan-three: `plants.ts` is gone; every plant type of a plan is a species of `game-vegetation-species`, drawn one mesh per piece and specced by `plantDestructibleSpec`, with or without a vegetation package lent to the renderer; a planter laid alone carries the plants of the house's own scatter (`planterPlants`). game-props3d: the plant props (`floor_plant`, `table_plant`, `hanging_plant`, `fruit_tree`, `palm_tree` and the plants of the garden bed and the pergola) are gone from the catalogue; the garden bed is its box and soil, the pergola its wooden frame.
