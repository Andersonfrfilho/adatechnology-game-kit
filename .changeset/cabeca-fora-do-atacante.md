---
'@adatechnology/game-characters': minor
'@adatechnology/game-characters-three': patch
---

O corpo que se dobra com um golpe não leva mais a cabeça para dentro de quem bateu: `skeleton.createHeadRoom` recua o quadril, com os pés no lugar, só o que falta de espaço entre a cabeça dele e o olho e a cabeça do outro (`skeleton.HEAD_ROOM`: folgas, limite e tempos). Na sala de teste, a meio metro, o soco na barriga deixa de abrir a cabeça do alvo na câmera em primeira pessoa, e a dobra continua inteira. A folga vale também antes do golpe: o alvo inclinado na guarda recua devagar enquanto o punho vem (`HEAD_ROOM.near`), e o queixo não aparece mais aberto no quadro do contato.
