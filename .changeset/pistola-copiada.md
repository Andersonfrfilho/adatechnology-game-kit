---
'@adatechnology/game-weapons-three': patch
---

`buildWeaponModelById` monta cada pistola ou revólver uma vez e, da segunda do mesmo tipo em diante, copia a árvore já juntada (`model-copy.ts`), com os nós, as posições e os materiais que esquentam próprios de cada arma. A CPU do construtor cai cerca de 2 a 3,5 vezes (5 modelos medidos em Node; TH380 de 0,37 para 0,11 ms, máquina carregada); a primeira de cada tipo paga também uma cópia, cerca de 0,1 ms. Não é medida de quadro nem de GPU. O desenho é o mesmo, vértice por vértice.
