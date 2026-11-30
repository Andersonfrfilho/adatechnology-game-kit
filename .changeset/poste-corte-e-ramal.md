---
'@adatechnology/game-destruction': minor
'@adatechnology/game-destruction-three': patch
'@adatechnology/game-interactables': minor
'@adatechnology/game-interactables-three': minor
'@adatechnology/game-interactables-household': patch
---

Poste de entrada: o corte a 30% rompe o aço na sala, o toco chumbado não tomba por uma cratera ao lado e o ramal pende ou rompe pelo material.

- game-destruction: a bala que entra pela faixa cortada de um pilar acha as células que saíram olhando um décimo de milímetro para dentro da peça, e não na face, que fica na borda das células (com o poste longe da origem, o arredondamento a punha fora e os tiros nunca chegavam ao aço). Novo `MaterialDef.tension` (`elasticGPa`, `ultimateMPa`) para aço, cobre e alumínio.
- game-destruction-three: `checkUndermined` respeita o que o mundo diz estar chumbado (`fixedInPlace`), como os outros caminhos que soltam peça.
- game-interactables: `solveSpan`, `hangTail`, `spanStrength` e `polylineLength`: fio lançado entre dois pontos (catenária do comprimento lançado, tração nas pontas, ruptura pelo material); `wires[].span`.
- game-interactables-three: `createSpanWire` desenha esse fio e o reescreve no lugar quando uma ponta se move.
- game-interactables-household: o ramal do padrão é multiplexado de alumínio 2 × 10 mm²; o do gato, cobre 2 × 4 mm².
