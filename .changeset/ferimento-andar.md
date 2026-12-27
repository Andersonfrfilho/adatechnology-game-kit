---
'@adatechnology/game-characters': minor
'@adatechnology/game-characters-three': minor
---

O corpo ferido anda conforme o lugar da ferida. `createWoundGait` (puro) lê o clipe de andar ou correr do próprio corpo e o que ele ainda consegue fazer (`BodyCapabilities`): manca (menos tempo na perna ferida, passo curto, tronco sobre ela), arrasta a perna e não corre, anda curvado com a mão na barriga ou cambaleia. O pé no chão fica onde pousou, a ferida entra e sai aos poucos e o corpo são continua no clipe, bit a bit. No manequim, `MannequinAvatar.setWounds` liga isso ao corpo, `gaits()` devolve as velocidades reduzidas e `onHit` avisa cada golpe levado. No modo jogar e no estande, tiros, golpes e quedas passam a ferir; levantar não cura. Com as duas pernas graves o jogador cai e rasteja, e o boneco fica no chão. O painel ganhou "Sua ferida", "Ferida do boneco mais perto" e, no modo jogar, o boneco que anda de um lado ao outro.
