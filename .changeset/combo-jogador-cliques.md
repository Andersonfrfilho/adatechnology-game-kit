---
'@adatechnology/game-player': minor
'@adatechnology/game-contracts': minor
'@adatechnology/game-test-room': minor
'@adatechnology/game-characters-three': patch
---

Cliques seguidos encadeiam o combo do jogador. `createStrikeChain` (game-player) guarda o clique dado durante um golpe e solta o próximo golpe na janela do atual (os últimos 40 % da volta à guarda, `STRIKE_CHAIN_DEFAULTS`), um só: o excesso é descartado; uma pausa maior que o `reset` do combo depois da volta à guarda recomeça a cadeia. A sala de teste usa a fila no soco de mãos nuas (antes o clique antes do impacto se perdia) e conta os passos do combo por ela; um corpo canhoto (`RoomAvatar.lead` 'R') joga os passos com as mãos trocadas, o jab sempre na mão da frente. `BlowPhases` ganha `end` (o corpo de volta à guarda), dado pelo boneco e pelo corpo do jogador. A página da sala começa com o combo ligado (`?combo=0` desliga).
