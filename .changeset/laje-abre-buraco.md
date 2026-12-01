---
'@adatechnology/game-destruction': minor
'@adatechnology/game-floorplan-structure': minor
'@adatechnology/game-floorplan-three': minor
---

A blast under or on a concrete slab opens a hole in it, as it does in a wall. The slab is cast as blocks over its steel, like a beam or a pillar
(`CAGED_ROLES`, now exported and read by the house's own spec too): before, it was one box, and a C4 charge 10 cm under a floor took 2% of the whole
panel's hit points and left no mark. The breach view draws parts lying flat (`PlaneAxes`: its mask runs along u and v for a slab, along the wall and up
for a wall), so the hole is cut where the world opened it, with the slab's mesh and its bars showing at the edge. Each slab panel now covers only its own
share of the slab (`footprint` cut to its rectangle): it kept the whole slab's footprint, so every panel drew the whole ceiling, seven copies stacked in
the townhouse (z-fighting, seven times the triangles), and the copies of the other panels covered the hole one of them opened.

The blocks of a slab hang from its edges by its steel (`unheldSlabCells`, read by `unsupportedCells` for a part thin along y): a block that has no path of
standing blocks to the slab's edge comes down, a hole at a corner drops nothing that still has a way round it. `BREACH_GRID_CAP` and `thinAxisOf` are
exported so the house's breach view lays a large slab in the same merged units the world does, and decides that a part lies flat by the same rule. Blocks
of cast concrete laid bare stand 2 mm apart (`CAST_GAP`): drawn touching, their faces lay back to back in one plane.
