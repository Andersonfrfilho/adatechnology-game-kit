---
'@adatechnology/game-contracts': minor
'@adatechnology/game-interactables': minor
'@adatechnology/game-player': minor
'@adatechnology/game-test-room': patch
'@adatechnology/game-floorplan-three': patch
---

Controles de registro (chuveiro, torneira, boca do fogão, válvula do gás): o controle diz para que lado o registro gira agora (`ItemControl.turn`: eixo e ângulo no objeto, abrindo para um lado e fechando para o outro) e o gesto `turn` gira a mão em volta desse eixo e para esse lado (`HostGesture.turn`, `GestureHandParams.turn`), em vez de girar sempre um quarto de volta para o mesmo lado. Vale na sala de teste e na casa.
