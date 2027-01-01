---
'@adatechnology/game-destruction': patch
'@adatechnology/game-floorplan-structure': patch
'@adatechnology/game-floorplan-three': patch
'@adatechnology/game-characters-three': patch
---

A sacada do térreo rente ao chão apoia no solo (ficava presa por um canto só e desabava em repouso). `redundancy: Infinity` dimensiona a estrutura só para o repouso, sem a conta de cada pilar perdido, e a área de casas aceita `structure` com essas opções. Os colisores da casa não procuram mais o andar por nome a cada passo. Pessoas vivas da horda podem estar num andar (`HordeCivilian.y`).
