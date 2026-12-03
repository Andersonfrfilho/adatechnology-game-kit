---
'@adatechnology/game-vfx': minor
'@adatechnology/game-vfx-three': patch
'@adatechnology/game-terrain-three': patch
'@adatechnology/game-kit-defaults': patch
---

Explosão no chão deixa a cratera à vista. O host diz o que o chão rasgado joga (`VfxOptions.groundDebrisAt`, cores das camadas): com isso, os pedaços da explosão, os da borda e as pedras marcadas na borda saem pequenos (até `GROUND_PIECE_MAX_SIDE`, 14 cm), na cor das camadas do chão e caem em volta do buraco, nunca por cima. O invólucro de botijão, barril, tanque e bomba (`chunks.casing`) segue com a cor e o tamanho do catálogo. Sem o gancho, sobre a água ou com a explosão no alto, tudo sai como antes. O `createKitWorld` liga o gancho ao terreno (`terrainDebrisAt`). `TERRAIN_PIECE_SHAPE` passa a ser exportado.
