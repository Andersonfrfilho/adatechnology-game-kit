---
'@adatechnology/game-weapons-three': patch
---

Barra de armas: as ferramentas que a Galeria não desenhou (martelo, machado, cutelo, facão, taco, pé de cabra e as outras 30 desenhadas por um item do `game-items-three`) ganham a miniatura do modelo que a mão segura, não mais a caixa genérica do balcão. Causa: o gerador de miniaturas (`tools/weapon-thumbnails`) desenhava o prop de caixas para toda arma sem modelo da Galeria; agora usa o mesmo `buildWeaponModel` da mão (item, explosivo do arremessável, e só então o prop).
