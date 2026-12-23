---
"@adatechnology/game-characters": minor
"@adatechnology/game-characters-three": minor
---

O golpe do jogador dá o passo que falta para chegar: soco, chute, rasteira e empurrão em alguém além do braço ou da perna levam o corpo até lá (`STRIKE_STEP.max`, 0,60 m, ou `strikeStep`), com os pés pisando de verdade, pelas regras de movimento da sala; andar para trás cancela. Quem levou o último soco continua sendo o alvo por 2,5 s: se recuou para fora do alcance, o soco vai atrás com o passo inteiro e o seguinte encosta. Núcleo genérico em `skeleton.strikeStepOf`, `createStrikeStep` e `createStepFeet`, com o alcance vindo como parâmetro (serve às armas brancas).
