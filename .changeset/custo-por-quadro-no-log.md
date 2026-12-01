---
'@adatechnology/game-test-room': patch
---

`perfWork` (na página da sala, `?perf=work`) conta o trabalho que cada sistema pede por quadro no canal `perf`: raios do mundo de destruição, consultas à física, raios em malhas do three.js e triângulos testados. A linha de cada segundo diz isso por quadro e pelos sistemas que mais pedem, e o quadro lento diz o que os sistemas dele pediram. Os contadores só são postos nesses métodos quando ligado e saem com a sala: desligado, nada é embrulhado. Uma coleta de lixo num quadro lento escreve uma linha `gc_pause` com os KB que cada sistema alocou desde a coleta anterior (o que encheu o heap).
