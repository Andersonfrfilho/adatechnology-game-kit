---
'@adatechnology/game-destruction': minor
'@adatechnology/game-destruction-three': minor
'@adatechnology/game-physics': patch
'@adatechnology/game-physics-jolt': patch
---

Móvel que perde um pé cede como o material e a construção dele mandam (spec 023). `assemblyFlex` resolve a estrutura do móvel (flexão e torção das peças pelo `MaterialDef.elastic`, rigidez dos parafusos pela EN 1995-1-1) e diz para onde o peso foi e que giro a energia solta começa; o renderer usa isso no lugar do empurrão fixo de 1 rad/s. Mesa longa tomba, mesa curta balança e fica, contrapeso na ponta oposta segura. Um corpo que começa a cair devagar não é mais posto para dormir no meio da queda. `MassProperties.inertia` passa a ser opcional (os momentos da forma na massa dada).
