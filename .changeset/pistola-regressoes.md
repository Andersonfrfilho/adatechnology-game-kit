---
'@adatechnology/game-weapons-three': patch
'@adatechnology/game-characters': patch
'@adatechnology/game-characters-three': patch
---

A meia-volta com uma mão, com duas pistolas ou atrás do escudo volta a manter o cano erguido e a arma à vista em primeira pessoa, e a pistola apanhada do chão sai dele na mão. O golpe em quem volta a cair mira onde o corpo vai estar: a previsão (`FallAgain.foresee`, `createRisenAt`) segue a queda passo a passo e conta a reação ao golpe anterior.

O braço recolhido para desviar de um corpo que cai é solto no tempo que resta até o contato: o soco guardado parava até 6 cm antes da pele, porque a volta tinha velocidade fixa.

A meia-volta não aloca mais conforme o V8 embute ou não uma função: `about-face-alloc` ficava vermelho em cerca de metade das execuções.
