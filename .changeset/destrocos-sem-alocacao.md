---
'@adatechnology/game-terrain': patch
'@adatechnology/game-terrain-three': patch
'@adatechnology/game-test-room': patch
---

Destroços do terreno e pesos sobre armadura sem alocação por quadro: a camada de destroços escreve matriz e cor direto nos vetores da instância, o passo dos destroços e o peso sobre as barras não usam `Math.hypot` nem listas novas, e um peso parado não marca o trecho do terreno para ser desenhado de novo.
