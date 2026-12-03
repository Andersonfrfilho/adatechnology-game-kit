---
'@adatechnology/game-contracts': minor
'@adatechnology/game-destruction': minor
'@adatechnology/game-destruction-three': patch
'@adatechnology/game-vehicles-three': patch
---

Explodir o carro não refaz mais a forma das peças que só se mexeram. Uma peça de veículo cujas malhas mudaram todas de pose do mesmo jeito (a carroceria balançada pela explosão, a roda na mola, o para-choque solto) devolve os mesmos triângulos com o lugar onde estão agora (`DrawnCollider.mesh.frame`). O mundo da destruição passa isso adiante sem andar vértice por vértice (`HostedMesh.frame`). O motor só move o corpo estático (`setPose`), em vez de montar outra forma de malha (`Shape.Create`). Uma peça amassada, que se separou ou cujo carro monta cascos continua sendo refeita.
