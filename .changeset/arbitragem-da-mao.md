---
'@adatechnology/game-player': minor
'@adatechnology/game-test-room': patch
---

A escolha de qual alvo cada mão segue (empurrão, trilhos da escada, gesto, peça da mão de apoio, maçaneta da porta, uso, carga e ferramenta na mão) sai da sala de teste e vai para o `game-player` como função pura, `arbitrateHands(sources)`: qualquer jogo que desenhe um corpo põe as mãos no mesmo lugar que a sala (CLAUDE.md §17). A sala só a chama; nada muda no que as mãos fazem.
