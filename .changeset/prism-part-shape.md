---
'@adatechnology/game-contracts': minor
'@adatechnology/game-destruction': minor
'@adatechnology/game-destruction-three': patch
'@adatechnology/game-shapes-three': minor
'@adatechnology/game-floorplan-structure': patch
'@adatechnology/game-floorplan-three': patch
'@adatechnology/game-test-room': patch
'@adatechnology/game-characters': patch
'@adatechnology/game-characters-three': patch
'@adatechnology/game-vegetation': patch
---

A part can be a thin slab with a convex outline: `PartShape` `{ kind: 'prism', outline, height }`, the outline in the part's own x-z plane and the height along its y (turn the part to lay it in any plane). `checkSpec` takes a convex outline of 3 points or more; `isConvexOutline`, `outlineArea` and `partShapeSize` (the box round any shape) are new in game-contracts. In game-destruction a ray, a blast (distance, projected area), the mass, the bounds and the nearest surface follow the outline, not the box round it, and a broken prism's fragments are born inside its outline; it bends, rests and spans as the plate of its box. game-destruction-three binds a drawn mesh to a prism part by its outline, and `prismGeometry` (game-shapes-three) draws one.
