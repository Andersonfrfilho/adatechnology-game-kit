---
'@adatechnology/game-contracts': minor
'@adatechnology/game-characters': minor
'@adatechnology/game-characters-three': minor
'@adatechnology/game-kit-defaults': minor
---

O alcance das juntas sai do quadro principal (§14): categoria `characters.joint-reach` (`WORKER_KIND_ID.CHARACTER_JOINT_REACH`, `skeleton.jointReachKind`, também no worker do `game-kit-defaults`), com `skeleton.jointReachOf`, `skeleton.restReachOf` e `skeleton.provisionalReachOf`. A área do manequim abre com a fileira espaçada por um alcance provisório pela estatura e a reespaça uma vez, quando todos os alcances chegam; `ready()` da área espera por eles, `play.ready()` não.
