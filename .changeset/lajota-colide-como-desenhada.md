---
'@adatechnology/game-destruction-three': patch
---

A lajota partida pelas trincas colide pelos triângulos que desenha (`userData.collidesAsDrawn`). As peças que ficaram na parede colidem como são, e as que caíram não colidem mais. Antes, a colisão era recortada por caixas em volta das peças que saíram, e essas caixas tiravam pedaços das peças vizinhas que ficaram.
