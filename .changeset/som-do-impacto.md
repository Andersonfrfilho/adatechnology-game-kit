---
'@adatechnology/game-contracts': minor
'@adatechnology/game-test-room': minor
'@adatechnology/game-characters-three': minor
'@adatechnology/game-audio': patch
---

O golpe que acerta um boneco soa. Porta nova `ModuleHost.bodySounds` (`HostBodySounds`: `swing` e `hit`) e `blockedSoundId`; `TestRoom.bodySoundsPlayed`. Na área dos bonecos soam jogador → boneco, boneco → jogador e boneco → boneco (dupla e luta), com som próprio no golpe defendido; nas lutas entre outros, os impactos dividem o grupo de vozes `body_blow` e os movimentos, o `body_swing`. O soco no rosto e o empurrão ficam mais altos, e o movimento do soco e do chute, mais baixo.
