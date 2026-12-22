---
'@adatechnology/game-characters': minor
'@adatechnology/game-characters-three': patch
'@adatechnology/game-crowd': minor
---

Levantar do chão sem paradas e girar no chão como quem rola. O corpo que vira de costas ou de lado para a barriga mantém a cabeça apontada para onde estava (antes girava 90 a 180 graus sobre o chão, como um ponteiro) e por isso levanta olhando para outro lado: quem põe o corpo de pé depois de um `*_get_up_*` soma `ground.endHeadingOf(animação)` ao giro do corpo. O jogador em terceira pessoa, os bonecos, a luta e os pedestres da sala já fazem isso.

Novos: `ground.endHeadingOf`, `ground.turnBody`, `ground.axisOf`, `heading`/`axis` nas chaves de chão, a postura `fours_back`, `RISE_ONSET`, `RISE_PUSH_CARRY`, `FreeWalk.turned`; em `game-crowd`, `moveBy` recebe o giro (opcional).

Em primeira pessoa (ou com a arma na mão) a vista gira junto com o corpo durante o giro no chão, em vez de ficar olhando para dentro do tronco.
