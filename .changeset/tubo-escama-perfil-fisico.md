---
'@adatechnology/game-contracts': patch
'@adatechnology/game-destruction': patch
'@adatechnology/game-destruction-three': patch
'@adatechnology/game-shapes-three': patch
---

O furo do mundo (`Hole`) diz o calibre do projétil e até onde ele entrou (`caliber`, `penetration`: o caminho quando atravessa; senão a regra que o parou, linear ou NDRC modificado). No tubo, a cratera de entrada esmaga no meio um túnel da largura do calibre até a profundidade da penetração (NDRC: cratera e depois túnel), e a escama de saída é o tronco de cone do tampão de cisalhamento (lado reto do túnel à borda), escolhida por `TubeCrater.exit` e não pela face. As chaves das lascas cobrem uma parede de qualquer espessura.
