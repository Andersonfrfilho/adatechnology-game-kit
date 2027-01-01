---
'@adatechnology/game-characters': minor
'@adatechnology/game-characters-three': minor
---

O agarrão em pé das lutas (`createClinch`, `createClinchPose`, `createClinchMove`): colado no outro, o lutador segura os braços dele, os dois giram e andam juntos em passos curtos, e acaba sempre, por empurrão, joelhada, soltura ou porque o agarrado escapou. No modo de jogo do manequim ele vale entre dois bonecos, na luta marcada e contra o jogador, que se solta com qualquer golpe ou andando para trás (`setClinch` no corpo do jogador; `clinch: false` no módulo desliga). Numa luta, quem vai agarrar espera o instante em que o outro sai do golpe em vez de pular para trás, e a distância em que os dois contam como colados (`CLOSE_QUARTERS.near`/`clear`) passa de 0,52/0,62 m para 0,6/0,7 m. Contra o jogador que fica colado, andando para cima ou batendo, o corpo sempre responde com o agarrão ou o pulo: não emenda mais um passo atrás no outro, e pressionado não espera o fim da defesa. O pulo tem intervalo próprio (`CLOSE_QUARTERS.hopEvery`, 8 s; `closeHopReady`, `closeStateActed(state, 'hop')`): colado de novo antes disso, ele agarra.
