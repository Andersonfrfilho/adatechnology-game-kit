---
'@adatechnology/game-weapons': minor
---

Magazines counted one by one: `createMagazineBelt` holds them with a number, their rounds and their mass, `weapon.carry(belt)` makes the reload take one of them, `weapon.oldMagazine` says whether the one that comes out with rounds goes back on the belt (`keep`) or to the ground (`drop`), and `sumMagazines` adds up what is carried. Without `carry` nothing changes.
