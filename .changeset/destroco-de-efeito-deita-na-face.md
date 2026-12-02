---
"@adatechnology/game-vfx": patch
---

O destroço de efeito (os pedaços da oficina e os das explosões) deita numa face em qualquer tamanho, de 5 cm a 2 m: no repouso fica na face mais próxima do chão em que pode ficar (placa e tábua deitam, roda de lado), mantendo o lado de cima e a direção (`rest-pose.ts`). Antes o giro travava x e z em quarto de volta e o apoio era o menor lado, e de 40 a 60% dos pedaços paravam na aresta, com o capô de um carro enterrado em quase 1 m. O apoio é a meia altura real da pose, também nos quiques, o giro padrão sai da velocidade da ponta (não de 12 rad/s para qualquer tamanho), o pedaço parado empilha sobre os parados embaixo, e o que cai sobre o topo de um sólido declarado pelo host (`VfxWorld.solid`) também deita numa face, sobre o topo. `debrisRest: 'labQuarterTurn'` mantém a regra das páginas do time, bit a bit, só para os registros que comparam o porte.
