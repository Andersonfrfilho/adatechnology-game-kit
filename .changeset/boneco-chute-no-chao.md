---
'@adatechnology/game-characters': minor
'@adatechnology/game-characters-three': patch
---

Chute baixo e pisão em quem está caído (`chute-no-chao`).

- `game-characters`: `KickKind` ganha `low` (peito do pé) e `stomp` (calcanhar); `GROUND_KICK`, `GROUND_KICK_REGIONS`, `groundKickKindOf`, `groundKickRegionOf`, `groundKickPointsOf`, `groundKickAimOf`, `groundKickReactionWeightOf` e `layGroundKickReaction` (a reação do corpo no chão: cabeça vira, costelas encolhem).
- `game-characters-three` (sala de teste): olhando para baixo perto de um corpo no chão, a tecla de chute vira pisão ou chute baixo na cabeça ou nas costelas; olhando reto ou para cima sai o chute normal. O dano é o `FightVitals` dos outros golpes (limitado a 0); corpo nocauteado pelo chute acorda ao levantar; corpo já apagado só reage.
