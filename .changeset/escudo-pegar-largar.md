---
'@adatechnology/game-contracts': minor
'@adatechnology/game-weapons': minor
'@adatechnology/game-weapons-three': minor
'@adatechnology/game-characters-three': minor
'@adatechnology/game-test-room': minor
---

O escudo balístico entra no menu de armas: Shift+J, segurar J e o número, ou E ao lado dele, para pegar e largar. Largado, cai no chão, e a mão apanha o mesmo escudo de lá (`addObject().takeUp`, `ShieldInHand.lift`, `standByShield`). A pancada para no primeiro corpo ou escudo à frente (`against`), só conta no contato, e quem a leva recua em passos (`bashImpulse`, `shoved` em newton-segundo). Escudo contra escudo tem som próprio (`shield_clash`).
