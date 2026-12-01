---
'@adatechnology/game-vfx': minor
'@adatechnology/game-destruction-three': patch
---

A fumaça, o pó e o vapor param nos sólidos do host e passam só pelos furos: `VfxWorld.solid(id, query)` recebe o mundo sólido, e a fumaça de uma explosão nasce do lado da carga. O renderizador de destruição declara o mundo de destruição (`world.raycast`, que passa onde as unidades saíram).
