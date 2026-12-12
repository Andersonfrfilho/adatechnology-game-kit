---
'@adatechnology/game-fluids': minor
'@adatechnology/game-fluids-three': minor
'@adatechnology/game-kit-defaults': minor
'@adatechnology/game-test-room': patch
---

Liquid lies where it lands: pools join only when they touch (`mergeDistance` is now the gap bridged, default 0), a pool is drawn as thick as `stainThickness` says with a rounded edge and follows the ground under it, and the test room no longer lays a flat floor surface over its ground (`groundPorosity` says how much the ground soaks up).
