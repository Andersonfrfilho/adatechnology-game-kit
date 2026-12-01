---
'@adatechnology/game-vehicles-three': patch
---

Os colisores do carro não se refazem a cada chamada por mudanças que não conseguem representar: a pose de uma peça (o capô que, aberto pela explosão, se aproxima do batente sem nunca chegar, 1e-14 por quadro) é comparada com tolerância de 1e-4, e o vértice de uma lâmpada derretendo só conta depois de andar 1 mm desde a última vez. O movimento lento se soma e é tomado. A comparação dos vértices não aloca mais por chamada.
