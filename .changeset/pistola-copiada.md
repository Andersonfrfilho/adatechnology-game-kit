---
'@adatechnology/game-weapons-three': patch
---

`buildWeaponModelById` monta cada pistola ou revólver uma vez e, da segunda em diante, copia a árvore já juntada (`model-copy.ts`): 3 a 5 vezes mais rápido (TH380 de 0,43 para 0,11 ms na mesma máquina), com os nós, as posições e os materiais que esquentam próprios de cada arma. O desenho é o mesmo, vértice por vértice. A primeira de cada modelo custa o que custava.
