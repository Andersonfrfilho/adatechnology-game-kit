---
'@adatechnology/game-characters': minor
---

Levantar do chão sem cara de robô e girar no chão sem deslizar. `createRiseMotion` (mesma assinatura) sai de `fall-motion` para `skeleton/rise-motion.ts`: uma curva só pelas chaves (Hermite), os grupos em sequência (a cabeça e os braços depois do quadril), o tronco à frente da pelve ao sair do assento e os braços à frente do quadril indo de quatro; o giro no chão rola sobre o que está no chão e passa por uma postura nova, `prone_tuck_l`/`prone_tuck_r` (os joelhos dobrados e os pés fora do chão a caminho da barriga).

Quebra: saem as exportações `RISE_OVERLAP` e `RISE_HANDS_DOWN` (do antigo `createRiseMotion` em `fall-motion`). Novas: `RISE_DELAY`, `RISE_DELAY_RAMP`, `RISE_END_RAMP`, `RISE_FROM_CROUCH`, `RISE_HOLD_CARRY`, `RISE_LEG_CARRY`, `RISE_SEAT_LEAD`, `RISE_SEAT_HEAD`, `RISE_SEAT_SPAN`, `RISE_FOURS_LEAD`; `RISE_LAST_PUSH` e o tipo `RiseMotion` continuam, agora vindos de `rise-motion`.
