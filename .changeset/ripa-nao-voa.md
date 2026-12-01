---
'@adatechnology/game-destruction-three': patch
---

Uma lasca que pousa de ponta ou de quina girando em torno da linha do pé ao centro não sai mais voando: o chão para esse giro (e o que ele não deixa virar) sem passar a velocidade dele para o centro. Uma ripa de 1,73 m da sauna saía a 60 m/s e ia a 170 m.

A peça que se mexe guarda o seu deslocamento num vetor cheio (não mais `new Array(16).fill(0)`, que o V8 guarda com buracos): o código de matriz do three.js não perde mais a otimização no meio da cena, e a estante com mesa cai de ~800 para ~700 KB por quadro.
