---
'@adatechnology/game-audio': minor
'@adatechnology/game-characters': minor
'@adatechnology/game-characters-three': minor
'@adatechnology/game-characters-undead': minor
'@adatechnology/game-contracts': minor
'@adatechnology/game-crowd': minor
'@adatechnology/game-destruction-three': patch
'@adatechnology/game-floorplan-three': patch
'@adatechnology/game-fluids': patch
'@adatechnology/game-kit-defaults': minor
'@adatechnology/game-test-room': minor
'@adatechnology/game-vfx': minor
'@adatechnology/game-vfx-three': patch
'@adatechnology/game-weapons-three': minor
---

O zumbi comum que não corre (`walker`) no manequim novo, com tudo o que o antigo tinha: anda arrastado, procura pelo som, agarra, morde, investe de perto (um por vez em cada presa), cai conforme a pancada, levanta, rasteja sem as pernas e perde membros; só a cabeça o mata. O jogador se solta do abraço e da mordida com uma tecla rápida, empurra ou chuta quem está perto, manca (`spareLeg`), pula mureta (`RoomAvatar.vault`) e leva arma branca na mão (`BodyGuns.wield`). `TestRoom.placePlayer` põe o jogador num lugar.
