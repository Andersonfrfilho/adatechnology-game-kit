---
'@adatechnology/game-physics-jolt': patch
'@adatechnology/game-destruction-three': patch
'@adatechnology/game-destruction': patch
'@adatechnology/game-physics': patch
---

A ray of the destruction world leaves half the garbage it did (2.2 to 1.1 KB in the room after a grenade at the wall), which the smoke that stops at the walls asks
80 to 100 times a frame: the sphere query of the Jolt adapter collects with Jolt's own collector and a one-layer filter of Jolt's own (a JS collector or filter is
called out of the engine per body and per hit, and every call makes an array; 540 to 60 bytes), and moves one transform instead of making a matrix; a sphere cast
keeps its hits and its tables between casts (its hits are the adapter's own, read before the next cast); a short ray's broad phase is one sphere round its middle,
and what it met is stamped instead of a set cleared per ray; a ray tried against a part, an object or a hosted body's part makes nothing until it meets it.
