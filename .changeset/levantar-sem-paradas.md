---
'@adatechnology/game-characters': minor
'@adatechnology/game-characters-three': patch
'@adatechnology/game-crowd': minor
'@adatechnology/game-test-room': patch
---

Levantar do chão sem paradas e girar no chão como quem rola. O corpo que vira de costas ou de lado para a barriga mantém a cabeça apontada para onde estava (antes girava 90 a 180 graus sobre o chão, como um ponteiro) e por isso levanta olhando para outro lado: quem põe o corpo de pé depois de um `*_get_up_*` soma `ground.endHeadingOf(animação)` ao giro do corpo. O jogador em terceira pessoa, os bonecos, a luta e os pedestres da sala já fazem isso.

Novos: `ground.endHeadingOf`, `ground.turnBody`, `ground.axisOf`, `heading`/`axis` nas chaves de chão, a postura `fours_back`, `RISE_ONSET`, `RISE_PUSH_CARRY`, `FreeWalk.turned`; em `game-crowd`, `moveBy` recebe o giro (opcional).

Em primeira pessoa (ou com a arma na mão) a vista gira junto com o corpo durante o giro no chão, em vez de ficar olhando para dentro do tronco, e volta suavemente no trecho final da subida, com o corpo virando junto: o jogador termina olhando para onde olhava antes da queda (somado o que o mouse mexeu). `createRiseView().step` recebe o `dt` do quadro.

O pedestre que levanta virado só anda depois de estar a menos de 60 graus do caminho, e quem para para reclamar só se vira depois de de pé. `FreeWalk.turned` passa a não devolver nada e a partir da vista atual quando o corpo a seguia. `Player.update` da sala aceita o tempo do tombo à parte (parado na pausa). A rasteira em primeira pessoa só levanta a vista no fim da subida.

Ao levantar, o lugar do jogador vai até onde o quadril ficou (`RoomViewControl.moveBy`, novo: anda pelo chão e para no que está no caminho) antes de o corpo voltar ao rumo, então ele fica de pé onde levantou, sem o salto de até 1 m nem o escorregão. Se uma parede segura o jogador, o corpo volta para o lado livre aos poucos. `moveBy` do jogador da sala passa a funcionar também em áreas fora da borda da arena (antes não saía do lugar, nem quando empurrado). O pedestre virado por ter levantado continua virando antes de andar mesmo que os outros o segurem no meio do giro.

Dívida conhecida: no empurrão de lado o ponto mais arrastado do corpo ainda soma 33,5 cm no giro (homem de 1,76 m; a meta era 30).
