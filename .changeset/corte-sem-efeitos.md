---
'@adatechnology/game-physics-jolt': patch
'@adatechnology/game-destruction-three': patch
---

Com o passo cortado no giro, o Jolt empurrava para fora de uma sobreposição n vezes mais rápido (a fração dele é por passo): um destroço feito dentro de um armário subia 0,4 m e
um galho cortado era jogado da árvore e quebrava no chão. A fração agora é dividida pelo corte, e o empurrão por segundo é o mesmo com ou sem ele. Uma peça dormindo
que perde uma parte (a porta de um armário) acorda o que estava sobre essa parte, que antes ficava dormindo no ar.
