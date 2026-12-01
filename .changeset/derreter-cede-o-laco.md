---
"@adatechnology/game-vehicles-three": patch
---

O cenário `vehicles_melt` queima os 30 s em quatro partes, devolvendo o laço de eventos entre elas (os mesmos quadros de 1/30 s): a página não congela e o worker de teste responde ao vitest.
