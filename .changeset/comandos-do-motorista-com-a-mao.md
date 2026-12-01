---
'@adatechnology/game-player': minor
'@adatechnology/game-vehicles-three': minor
'@adatechnology/game-vehicles-driving': minor
'@adatechnology/game-audio': minor
---

A mão do motorista vai ao comando antes de ele responder. `createDrivingHands().work(mão, comando, segurado?, lugar?)` (`game-player`) leva a mão do
aro ao comando, `update` devolve o comando alcançado no passo, toques seguidos esperam a vez e a mão fica no mesmo lugar para clicar de novo.
`controlPlaceOf`, `controlGrip` e `controlHand` (`game-vehicles-three`) dizem onde fica cada comando nos 69 veículos: buzina no volante, as duas
alavancas e o painel. Rádio de comunicação nas viaturas (`game-vehicles-driving`): comando `comm`, tecla segurada `talk`, estado `comm`, evento
`transmit`, opção `commRadio` e recusa `no_comm_radio`; sons `comm_key` e `comm_squelch` (`game-audio`).
