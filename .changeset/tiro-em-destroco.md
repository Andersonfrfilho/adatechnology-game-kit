---
'@adatechnology/game-destruction': patch
'@adatechnology/game-destruction-three': patch
'@adatechnology/game-test-room': patch
---

O tiro acerta o destroço: um tijolo que a explosão jogou (voando ou caído) recebe o tiro no ponto, é empurrado dali e, se o tiro tem a energia que o material pede para quebrar (`world.breakJoules`, a mesma regra das unidades da parede), quebra em pedaços do material; menos que isso, lasca um caco. Antes o tiro atravessava o destroço como se ele não existisse (o mundo de destruição não guarda destroço). Novos: `DestructionRenderer.debrisOnRay` e `strikeDebris`.
