---
'@adatechnology/game-characters': minor
'@adatechnology/game-characters-three': minor
'@adatechnology/game-weapons-three': patch
---

A mão e a pistola não tremem mais andando nem correndo, nas duas câmeras. A corrida tem a fase aérea que faltava (`DemoSequence.push`, `RUN_PUSH`): o corpo troca de pé sem o tranco de 9 g de um quadro. A vista pelos olhos do corpo não bate mais num limite seco, e o que está nas mãos é posto no olho do mesmo quadro (`MannequinAvatar.steadiedEye`), não no do anterior. Correndo, a arma baixa pende de um braço que cede ao sobe e desce do tronco, numa inclinação que o punho alcança.
