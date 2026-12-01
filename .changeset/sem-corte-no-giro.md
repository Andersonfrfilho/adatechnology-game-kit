---
'@adatechnology/game-physics-jolt': patch
'@adatechnology/game-physics': patch
---

O passo fixo não é mais cortado enquanto um corpo gira contra outro que se move (`turnSteps` e `WorldDesc.shortestTurnStep`, do #701, saíram). O corte segurava os livros fora
das prateleiras de uma estante empurrada com força, mas mudava o resto do mundo: um galho cortado quebrava ao cair, destroços de móveis subiam e os cenários estruturais
ficavam 2,4 vezes mais lentos. Ele volta num PR próprio, sem esses efeitos. As correções da destruição do #701 ficam.
