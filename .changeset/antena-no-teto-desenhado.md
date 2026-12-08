---
'@adatechnology/game-vehicles': patch
'@adatechnology/game-vehicles-fleet': patch
---

A antena de vareta dos carros fica de pé no teto desenhado, não na linha de onde o teto é desenhado mais um palpite: a do táxi flutuava 20 cm sobre o fim do teto, a das picapes de `kit.car` 4 mm e a do `family_hatch` 6 mm. O pé é lido no teto (`roofFoot` na frota, sonda no teto de `kit.car`) e a antena é marcada como peça de teto (`userData.roofMount`), então a guarda da frota a confere. `CarDetailCtx.roofTop` dá o teto desenhado ao `extra` de cada modelo.
