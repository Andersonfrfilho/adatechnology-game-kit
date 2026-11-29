---
'@adatechnology/game-contracts': minor
'@adatechnology/game-destruction': minor
'@adatechnology/game-destruction-three': minor
'@adatechnology/game-interactables': minor
'@adatechnology/game-interactables-household': patch
'@adatechnology/game-test-room': patch
'@adatechnology/game-kit-defaults': patch
---

Uma peça quebra nos sólidos de que é feita, não na caixa que os envolve. `PartSpec.solids` (contrato) lista os sólidos da peça no espaço dela (as tábuas de um
armário, as almofadas e a estrutura de um sofá, as fiadas de uma churrasqueira); o plano de fragmentos corta cada um com a sua parte do orçamento, e nenhum
fragmento sai do ar entre eles. Tábua sem veio (MDF, parede de plástico, chapa) racha a partir do ponto atingido em placas irregulares (`shard`), nunca em
retângulos de corte reto; espuma (`splitForm: 'granules'`) rasga em pedaços do seu tamanho, não em lajes da espessura da almofada. Furo em metal mostra o anel
de aço nu em volta (a marca `dent` da família metal, que o renderer ignorava). `PartDestruction.units` (interactables) diz a alvenaria de uma peça; a churrasqueira
e a lareira da casa são de tijolo maciço assentado, e o tiro derruba tijolos onde acerta.

O fogo e a fumaça têm estilo configurável: `RendererOptions.fireStyle` (`'volumetric'`, o padrão, ou `'particles'`) vale para as partes que queimam e para os
lugares que um host mantém em chamas com `renderer.burnAt(key, point, radius, seconds)` / `stopBurn(key)` (mancha de combustível, zona do molotov, chão em chamas),
que antes a sala e o kit-defaults desenhavam com partículas por quadro. A placa de uma tábua sem veio fica dentro da tábua (girada, não invade a vizinha).
