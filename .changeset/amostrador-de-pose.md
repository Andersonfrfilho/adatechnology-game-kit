---
'@adatechnology/game-contracts': minor
'@adatechnology/game-test-room': minor
'@adatechnology/game-characters-three': minor
---

Amostrador de pose da matriz de ações (spec 025, TA.0 passo 4). `PoseHost` ganha `key(code, down)`; `createHeadlessRoom` devolve `HeadlessRoom`, a sala com o teclado do jogador (`key` despacha o `KeyboardEvent` na janela; a sala não ganha método). `@adatechnology/game-characters-three/testing` exporta `sampleActionTimeline` (24 amostras por fase em passo fixo de 1/60 s, lidas do corpo que a sala posou), `firstPersonArmOf` (a leitura única do braço de primeira pessoa), `locomotionDriver`, `pickUpDrivers` e `handUseDrivers`.
