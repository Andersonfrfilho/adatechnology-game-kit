---
'@adatechnology/game-vehicles': patch
'@adatechnology/game-vehicles-fleet': patch
---

A janela da porta termina com a porta: onde o vidro lateral passava da borda de trás da porta (que acaba no arco da roda), ele é dividido ali (`doorGlassSplits` e `splitSidePolys`, com as mesmas bordas das zonas de dano, `carDoorEdges`). A parte sobre a porta vai com ela ao abrir; o resto vira vidro fixo sob uma barra preta de 4 cm, ou carroceria quando sobra menos de 15 cm. Corrige o vidro que ficava no ar atrás da porta aberta nos hatches, no `v8_coupe`, no `large_suv` e no `monster_truck`. O teste de aceitação da frota reprova vidro da porta que passa mais de 4 cm da pele dela.
