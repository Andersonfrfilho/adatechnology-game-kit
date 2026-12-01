---
'@adatechnology/game-interactables': patch
---

Lavar uma parte do corpo leva à mão o que o uso precisa primeiro (a escova, o sabonete, o shampoo) e o devolve onde estava no fim: antes, o motor pedia o uso
na mão sem item nenhum (`playUse(clip, undefined)`), então o corpo não segurava nada e as poses de escovar e de passar shampoo não entravam.
