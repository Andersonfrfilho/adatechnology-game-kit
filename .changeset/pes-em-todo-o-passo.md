---
'@adatechnology/game-test-room': patch
'@adatechnology/game-kit-defaults': minor
---

Os pés do jogador são desenhados ao longo do passo inteiro da sala, não só entre os dois últimos passos do mundo: a 144 quadros por segundo o corpo andava 3 mm num quadro e 11 no outro, e as pernas posadas nesse lugar arrastavam os dois pés. O quadro da sala diz se roda sem ticks (`isPreTick`).
