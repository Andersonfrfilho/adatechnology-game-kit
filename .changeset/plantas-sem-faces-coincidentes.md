---
'@adatechnology/game-vegetation': minor
'@adatechnology/game-destruction-three': patch
---

No plant z-fights (CLAUDE.md §13): `generate` and `buildLot` push apart, by 2.3 mm, faces closer than twice the game depth precision (a conifer's skirt now has its dark underside a centimetre below its top, a pot is closed under its soil). Leaves, flowers, spines and a hanging pot's cords of a separable plant are passable (`userData.destructionPassable`, `isPassablePiece`): shots and blades hit them, bodies go through them. game-destruction-three: a loose piece is met by its meshes that are not passable, and an object with a passable part is always tried by a ray.
