---
'@adatechnology/game-characters': minor
'@adatechnology/game-characters-three': patch
---

O boneco levanta do chão com o joelho da mão dominante primeiro. Sentado depois de um empurrão para trás, ele não rola mais de lado: o calcanhar dominante desliza no chão até o joelho subir, a outra perna fica estendida e a mão oposta vai ao chão, depois vem o outro joelho e a outra mão, o peso passa para cima dos pés e ele sobe de cócoras (firme) ou um pé de cada vez com o dominante à frente (cansado, às vezes bambeando). De bruços, e em toda subida que rola para a barriga (de costas, de lado, do quadril), o joelho dominante vem para baixo do quadril com a outra perna estendida, depois o outro, nunca os dois juntos. API nova no `game-characters` (`skeleton.ground`): `SEAT_RISE`, `seatRiseIdOf` e `firmRiseIdOf` (a subida firme de cada mão: o id sem mão é a forma do lado que ele já traz primeiro, a outra é `<id>_firm_<lado>`), e o `fallOf` com a mão escolhe a forma firme dela. No `game-characters-three`, o jogador pede ao entrar no modo as subidas da sua mão e pede de novo quando troca de mão (o canhoto não caía na sala).
