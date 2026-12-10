---
'@adatechnology/game-weapons': minor
'@adatechnology/game-player': minor
'@adatechnology/game-weapons-three': minor
'@adatechnology/game-test-room': patch
---

Guardar a arma (tecla J, spec 025 A4): arma longa vai às costas pela bandoleira só com o acessório `sling` montado; sem ele, cai no chão. `weaponHandsOf(arsenal, id, fitted)` diz se a arma tem bandoleira (`WeaponHands.sling`), `HandWeapon.sling` leva isso ao plano das mãos e `planStow` pendura a arma com bandoleira às costas (`BACK_SLOT`), o peito só com as costas ocupadas. Em 1ª pessoa a mão leva a arma pela vista no caminho entre a mão e o corpo (`HOLSTER_VIEW`, opção `eye` de `createHolsteredWeapons`): antes ela sumia em poucos quadros, sem a mão aparecer. `HeldHands.clear` tira do corpo o que estava guardado ao limpar a sala, e o lugar fica livre para a próxima arma.
