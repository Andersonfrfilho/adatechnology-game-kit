---
'@adatechnology/game-characters': minor
'@adatechnology/game-characters-three': minor
---

Ao socar quem está no chão, as pernas do jogador desviam do corpo deitado: `skeleton.createLegsClear` leva os pés, o giro e o corpo para fora da pele dele (`BodySkin`), quadro a quadro. O corpo anda sobre o chão pelo que falta ao braço, para o punho chegar, e com a mira fora do braço o golpe só vai a um braço deitado quando nada mais está ao alcance.

O quadro do aperto custa bem menos: o plano do agachamento (`StrikeStoop`) não refaz o que não mudou, um golpe já planejado começa do plano feito (`StoopRequest.planned`), e o lugar dos pés é procurado aos poucos nos quadros do agachamento.
