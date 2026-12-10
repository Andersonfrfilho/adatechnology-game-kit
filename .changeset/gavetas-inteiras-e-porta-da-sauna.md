---
'@adatechnology/game-test-room': minor
---

Folha desenhada em várias peças (a gaveta da penteadeira e da escrivaninha: frente, puxador e caixa; a porta da sauna: tábua, vidro e maçaneta) é uma folha só: a mão a pega pela frente e o clipe `open_*` move todas as peças juntas (`RoomLeaf.parts`, `createItemLeaves`). Sentar num assento cujo caminho de entrada passa por uma folha do próprio objeto (a sauna) abre a folha com a mão antes de o corpo passar (`SeatingOptions.openWay`); fechada e sem abrir, o corpo não entra. `pushable` do item é lido vivo. E também alcança os usos do objeto em que o corpo está (o box do chuveiro: shampoo na mão debaixo da água), com a mão livre e o olhar em nada, ou com uma peça na mão (`AimedActionsOptions.around`, `RoomControls.standingIn`).
