---
'@adatechnology/game-characters': minor
'@adatechnology/game-characters-three': patch
---

Guarda de luta, empurrão com a mão aberta e tempo dos golpes do boneco.

- Guarda: cotovelos fechados junto às costelas (um de cada lado da linha média), antebraços quase verticais, punhos na altura da bochecha; base escalonada com o pé de trás girado para fora, joelhos flexionados, ombros a 30 a 45 graus da linha do adversário. Soco direto, uppercut, jab e gancho partem dela e voltam para ela (jab e gancho do corpo antigo eram a imagem espelhada da guarda e foram espelhados).
- Empurrão: parte da pose pronta (mãos no peito), punho em extensão (62 graus, Ryu 1991 e o limite de 70 da junta), palma para a frente, dedos para cima, mãos na altura do ombro, pé de trás empurrando.
- Tempo: golpe toca o ciclo inteiro (guarda parada, golpe, volta, guarda parada, 0,8 a 1,2 s) e as fases de arremesso, contato e retração seguem o nível de habilidade (`SkillLevel`, padrão `untrained`; Sensors 2021, 21(23), 7882). Seletor "Habilidade" na sala do boneco.
- Dados em `src/skeleton/clips/stances.json` e `strike-timing.json`; `tools/body-clips/port-attack-clips.mjs` os aplica. Braço pendurado fica a pelo menos 10 graus do tronco (o uppercut e o chute frontal atravessavam costelas, pelve e coxa).
