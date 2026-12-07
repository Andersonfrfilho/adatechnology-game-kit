---
'@adatechnology/game-destruction-three': patch
---

A loose piece whose passable meshes declare their solids (a crown's clump cores, `userData.solids`) is held by those solids, also when they are its only box (a crown whose fruit broke off was held by the box round its leaves, under the ground, and pushed down at 7 m/s), and touches the ground by their corners. A loose piece carries the debris on it only as far as its own motion moved it in the update: a piece put somewhere (back over the ground by the engine's net) no longer throws what lay on it (a crown put back 6.8 m up flung its splinters 9 km).
