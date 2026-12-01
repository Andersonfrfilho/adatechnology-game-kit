---
'@adatechnology/game-contracts': minor
'@adatechnology/game-player': minor
'@adatechnology/game-items-three': minor
'@adatechnology/game-test-room': minor
---

A mão livre abre a porta (a pistola ou o copo ficam na outra mão, `RoomDoorOptions.hand`), e o que tem alça vai pendurado pela alça: `CARRY_HANDLE_TAG` marca a alça no modelo (o balde marca a sua), `gripOnHandle`/`gripOfItem(size, hand, handle)` e `HANDS_DEFAULTS.byHandle` (um balde de 10 kg vai numa mão só, pela alça), `hangingCarryPose` leva o braço ao lado do corpo.
