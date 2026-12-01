---
'@adatechnology/game-contracts': minor
'@adatechnology/game-player': minor
'@adatechnology/game-interactables': minor
'@adatechnology/game-floorplan-three': minor
'@adatechnology/game-test-room': minor
---

Toda ação de controle tem o gesto do corpo (CLAUDE.md §18): `BodyGesture` (apertar, girar, virar a tecla, riscar o fósforo, despejar, pôr dentro, virar o recipiente, guardar na mochila, ler, puxar) no contrato, com `ItemControl.gesture`/`at` e `ModuleHost.gesture`; tempo, fases e pose da mão no `game-player` (`createGestureTimeline`, `gestureHandPose`, `gestureHandOf`: a mão livre trabalha e a arma fica na outra); `GESTURE_OF_ACTION` e `GESTURE_OF_USE` no `game-interactables` (TV, interruptor, disjuntor, torneira, fogão, gás, máquina, lixeira, pote); a casa (`HOUSE_GESTURES`: portas de correr, portão, caixa de correio, cortina, gaveta, armário, interruptor) e a sala tocam o gesto e só então mexem na coisa. O kit-audit §18 passa a ler as interações da casa.
