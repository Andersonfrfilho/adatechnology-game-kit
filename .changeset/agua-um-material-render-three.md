---
'@adatechnology/game-render-three': minor
'@adatechnology/game-fluids-three': patch
'@adatechnology/game-characters-three': patch
---

O material do corpo de um líquido (`liquidBodyMaterial`) mora agora no `game-render-three`, o adaptador compartilhado: o `game-fluids-three` desenha os líquidos com ele (e continua a reexportá-lo) e a água nas mãos do `game-characters-three` o importa de lá, sem um adaptador de domínio importar outro. Continua um material só para a água em todo lugar.
