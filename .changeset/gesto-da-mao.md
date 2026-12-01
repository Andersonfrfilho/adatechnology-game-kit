---
'@adatechnology/game-contracts': minor
'@adatechnology/game-player': minor
'@adatechnology/game-interactables': minor
'@adatechnology/game-floorplan-three': minor
'@adatechnology/game-test-room': minor
---

Toda ação de controle tem o gesto do corpo (CLAUDE.md §18): `BodyGesture` (apertar, girar, virar a tecla, riscar o fósforo, despejar, pôr dentro, virar o recipiente, guardar na mochila, ler, puxar) no contrato, com `ItemControl.gesture`/`at` e `ModuleHost.gesture`; tempo, fases e pose da mão no `game-player` (`createGestureTimeline`, `gestureHandPose`, `gestureHandOf`: a mão livre trabalha e a arma fica na outra); `GESTURE_OF_ACTION` e `GESTURE_OF_USE` no `game-interactables` (TV, interruptor, disjuntor, torneira, fogão, gás, máquina, lixeira, pote); a casa (`HOUSE_GESTURES`: portas de correr, portão, caixa de correio, cortina, gaveta, armário, interruptor) e a sala tocam o gesto e só então mexem na coisa. O kit-audit §18 passa a ler as interações da casa.

Quem toca o gesto é o `game-player` (`createGestureHands`: o corpo anda até o ponto, se abaixa, a mão vai e a coisa reage quando ela chega; para se o corpo cai), usado pela sala e por qualquer jogo com corpo. `gestureHandOf` escolhe a mão que segura a coisa para `put_in` e `pour` e a livre para o resto, e devolve `null` com as duas mãos ocupadas (`freeHandOf`); `start` diz por que recusou (`busy`, `hands_full`, `no_body`). `ModuleHost.gesture` devolve `false`, e o host diz o motivo, quando nada foi feito; um host sem corpo o deixa de fora. A casa entrega o gesto de cada alvo (`gestureOfHouseTarget`). `HandsRules.byHandle` é opcional (`HANDS_BY_HANDLE`), para regras escritas antes da alça. O botão de um programa (máquina de lavar) é lido do spec (`devicePointOf`: a interação do aparelho, a peça que mostra que está ligado ou a tomada), nunca pelo id que a interação recebeu.
