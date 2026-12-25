---
'@adatechnology/game-characters': minor
'@adatechnology/game-characters-three': minor
'@adatechnology/game-crowd': minor
---

A morte na horda. Quem morre já caído continua no chão, e quem morre levantando desaba da pose em que estava e no rumo em que estava, sem se erguer antes nem girar no chão. O morto de uma explosão é desenhado do estouro ao pouso (os corpos de `crowd.thrown`, vivos ou mortos) e chega ao chão já deitado. O lado da queda é escolhido uma vez pela multidão (`store.fallSide`, `Corpse.side`) e o cadáver é o mesmo depois que a câmera vira e volta.

Novos: `fallSideOf`, `FALL_SIDE`, `FREE_SLOT` e `CARRIED_BODY` em `game-crowd` (`fallSideOf` segue exportado por `game-characters-three`); `identity`, `side`, `balance` e `balanceSeconds` em `Corpse`; `fallSide` e `landed` no store; `skeleton.tumblePose`, `skeleton.liftPose`, `skeleton.facePose`, `skeleton.tiltBetween` e o parâmetro `rootWeight` de `skeleton.mixPoses` em `game-characters`; `HordeCrowd.thrown` e `MannequinHorde.flightPoseOf`.
