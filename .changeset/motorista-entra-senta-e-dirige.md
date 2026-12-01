---
'@adatechnology/game-contracts': minor
'@adatechnology/game-player': minor
'@adatechnology/game-vehicles': minor
'@adatechnology/game-vehicles-three': minor
'@adatechnology/game-test-room': minor
'@adatechnology/game-characters-three': minor
---

O motorista entra, senta, dirige e sai com o corpo. `game-player`: `createVehicleBoarding` (mão na maçaneta, porta abre, senta, puxa a porta; sair ao
contrário; porta trancada só balança) e `createDrivingHands` (mãos no aro, soltam e pegam de novo alternadas, mão na alavanca na troca).
`game-vehicles-three`: `driverStation` (banco do motorista como assento do host, maçaneta, puxador, aro, alavanca) e `leverGate`. `game-vehicles`: volante
que gira na coluna, alavanca do console inclinando por marcha, `SeatSpace.recline` e `doorGrips` em toda porta. `game-contracts`: `ItemSeat.recline`,
`HostSeatState.progress`, `HostReach.walkSeconds` e `onMiss`. `game-test-room`: o assento que anda leva o corpo, o corpo reclina com o encosto e, fora da
arena, levanta onde nada o impede.
