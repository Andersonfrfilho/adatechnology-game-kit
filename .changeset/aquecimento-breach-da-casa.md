---
'@adatechnology/game-contracts': minor
'@adatechnology/game-render-three': minor
'@adatechnology/game-floorplan-three': patch
---

O primeiro tiro numa parede de casa ou de muro de lote não liga mais programa de shader no meio do jogo. A casa leva na própria cena as sondas do seu rombo (`userData[WARM_UP_PROBES_KEY]`, contrato novo `WarmUpProbesSource` no `game-contracts`): a casca de cada material de parede que pode ser cortado e os tijolos instanciados com e sem cor, feitos pelos mesmos construtores do jogo (`shellMaterial`, `unitsMaterial`). O aquecimento da cena do `game-render-three` acha essas sondas em qualquer objeto da cena e as desenha com ela, então toda sala que desenha a casa (a área de plantas, a sala das casas, o jogo) liga os programas na carga, e não só a sala que registrava a parede-alvo à mão.
