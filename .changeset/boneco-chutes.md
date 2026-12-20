---
'@adatechnology/game-characters': minor
'@adatechnology/game-characters-three': minor
'@adatechnology/game-contracts': minor
'@adatechnology/game-kit-defaults': minor
---

Chutes com as duas pernas e rasteira: chute frontal, lateral e circular e a rasteira em pé, de qualquer perna e guarda, feitos para o esqueleto de cada corpo e medidos em captura de movimento (CMU, 100STYLE, ACCAD: tempos, alturas, alcance, velocidade do pé, pé de apoio girando no circular, pelve sobre o pé de apoio). Os chutes são resolvidos fora do quadro (`characters.kick-keys` no worker do kit), mirados com a cinemática inversa da perna (`createKickLeg`), defendidos com antebraço, canela, passo atrás ou para o lado e pé levantado; o corpo atingido é empurrado e dobra, curva sobre a costela ou a perna cede; a rasteira derruba (pelve abaixo de 45 % da estatura em cerca de 0,27 s) ou faz tropeçar, e o corpo levanta pelos clipes de chão. No modo jogar do boneco: K, K K, Shift+K, J e Alt para a perna da frente; os lutadores também chutam o jogador.

A queda e o tropeço ficam genéricos no SDK (`fallOf`, `staggerOf`, `FALL_MEASURED`): o contrato já tem as causas `shove`, `knockout` e `bump` documentadas; só `sweep` está feita.
