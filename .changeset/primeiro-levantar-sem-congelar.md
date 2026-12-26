---
'@adatechnology/game-characters': patch
---

A primeira vez que um corpo se levanta do chão não congela mais a página: `createRiseMotion` lê o que toca o chão nas chaves do clipe que recebeu, em vez de resolver de novo cada postura (2,2 a 2,7 s num quadro). O levantar é o mesmo, número por número.
