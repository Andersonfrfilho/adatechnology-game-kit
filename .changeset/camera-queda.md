---
'@adatechnology/game-test-room': minor
'@adatechnology/game-characters-three': patch
---

A vista de 1ª pessoa acompanha a cabeça do corpo em toda queda (`RoomAvatar.headElevation` e `RoomAvatar.falling`), inclusive a que termina de bruços (empurrão pelas costas): no máximo 25° para cima (o horizonte fica na tela) e 60° para baixo, sem estalo (antes ia a 60° em cerca de 50 ms) e sem o mouse passar desses limites durante a queda. Um corpo que não diz `headElevation` continua indo a 60° para cima, como antes. Na rasteira, a vista só volta ao olhar quando o corpo termina de levantar.
