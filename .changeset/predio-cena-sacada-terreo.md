---
'@adatechnology/game-destruction': patch
'@adatechnology/game-floorplan-structure': patch
'@adatechnology/game-floorplan-three': patch
'@adatechnology/game-characters-three': patch
---

A sacada do térreo apoia no solo, ou no piso da casa e em pilares nos cantos de fora quando o piso é elevado (ficava presa por um canto só e desabava em repouso); a laje da unidade no térreo do prédio também apoia no solo. O validador acusa peça sem altura (`PART_WITHOUT_HEIGHT`) e laje num só pilar de canto (`SLAB_ON_ONE_CORNER`). `redundancy: Infinity` dimensiona a estrutura só para o repouso, sem a conta de cada pilar perdido, e a área de casas aceita `structure` com essas opções. Os colisores da casa não procuram mais o andar por nome a cada passo. Pessoas vivas da horda podem estar num andar (`HordeCivilian.y`).
