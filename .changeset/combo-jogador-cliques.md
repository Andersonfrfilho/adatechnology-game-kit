---
'@adatechnology/game-player': minor
'@adatechnology/game-contracts': minor
'@adatechnology/game-test-room': minor
'@adatechnology/game-characters-three': minor
---

Cliques seguidos encadeiam o combo do jogador. `createStrikeChain` (game-player) guarda o clique dado durante um golpe e solta o próximo golpe na janela do atual (o contato, `STRIKE_CHAIN_DEFAULTS` e `opensAtOf`), um só: o excesso é descartado; uma pausa maior que o `reset` do combo depois da volta à guarda recomeça a cadeia. A sala de teste usa a fila no soco de mãos nuas e nas ferramentas de soco e do combo (`fists`; antes o clique antes do impacto se perdia), larga o clique guardado com o jogador caído, sentado ou na escada, e conta os passos do combo por ela; um corpo canhoto (`RoomAvatar.lead` 'R') joga os passos com as mãos trocadas, o jab sempre na mão da frente. `BlowPhases` ganha `end` (o corpo de volta à guarda), dado pelo boneco e pelo corpo do jogador. A página da sala começa com o combo ligado (`?combo=0` desliga). A camada de luta do boneco segue a mesma regra (`opensAtOf`) e o golpe encadeado começa do `drive` (a preparação na guarda é pulada): um soco a cada 0,23 a 0,27 s, com a mistura de 0,15 s (`FIGHT_BLEND_CHAIN`) acabando antes do lançamento do próximo. O boneco diz o lado que lidera a guarda (`lead()`).
