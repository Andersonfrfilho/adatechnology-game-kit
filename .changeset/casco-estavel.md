---
'@adatechnology/game-vehicles': minor
'@adatechnology/game-vehicles-three': minor
'@adatechnology/game-vehicles-fleet': minor
'@adatechnology/game-kit-defaults': minor
---

Cascos de colisão estáveis a mudanças locais: cada peça do veículo é dividida sozinha até nenhum casco flutuar mais que o nível do modelo (`hullLevel`, `fleetHullLevelOf`, `DivisionLimits.level`), então mudar uma peça muda só os cascos dela (antes a divisão seguia uma ordem global até o teto da classe e redistribuía os cortes pelo carro inteiro). O corte fica entre o eixo cujas metades somam a menor caixa e o maior lado, o que deixar as metades flutuando menos (`cutsOf`), e a área flutuante é amostrada a no máximo 25 cm em faces grandes. `planDivision` passa a receber `{ maxHulls, level }` no lugar do número de cascos.
