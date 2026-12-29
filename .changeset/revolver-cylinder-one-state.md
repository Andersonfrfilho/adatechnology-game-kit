---
'@adatechnology/game-weapons-three': patch
'@adatechnology/game-characters-three': patch
---

O tambor do revólver no corpo mostra a munição da arma (`FirearmInHand.loaded`, `rounds` ao criar, `MannequinGunner.loaded`), como na primeira pessoa: cheias e gastas saem dela ao pegar, sacar, trocar, no par e na recarga. Sai a contagem própria de giros do corpo; ao baixar o cão sem tiro o tambor volta com o polegar. `CylinderChange.fired` vira `spent` e `SidearmActions.fired` sai.
