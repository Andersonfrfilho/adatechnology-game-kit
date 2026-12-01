---
'@adatechnology/game-contracts': minor
'@adatechnology/game-interactables': minor
'@adatechnology/game-test-room': minor
'@adatechnology/game-characters-three': patch
'@adatechnology/game-interactables-three': patch
---

O vaso funciona igual em qualquer sala (CLAUDE.md §17): o SDK do objeto passa a marcar o tempo do que antes só a sala de teste fazia. `createUseBody` (game-interactables) pergunta ao corpo do host se ele pode tomar a pose (`ControlledBody.blocked`: sem assento, objeto fora) antes de oferecer o uso, o põe na pose (`begin`), diz o tempo a cada passo (`step`) e o solta ao fim (`end`), também quando o objeto sai do mundo; o vaso junta o que transborda por 0,25 s antes de o host derramar (`spill`) e leva o que o sifão engoliu por 0,5 s (`swallow` com o progresso). A sala só move e desenha (`createBodyActions` vira o `ControlledBody` da sala, `Seating.has`). Um host sem `setBasin`, `spill`, `looseInside`, `swallow` ou corpo recebe o uso recusado com o motivo (`host_lacks`, `needs_body`) em vez de "ok"; fazer 1 e 2 pede as mãos livres pela mesma regra das pias (`handsAreFree`, motivo `needs_free_hand`), e um assento que não existe recusa antes de abrir a tampa (§18). `PLUNGE_STROKE_SECONDS` mora em game-contracts, um só para o vaso e o avatar.
