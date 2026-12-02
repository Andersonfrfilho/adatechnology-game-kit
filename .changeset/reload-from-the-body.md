---
'@adatechnology/game-weapons-three': minor
'@adatechnology/game-characters-three': minor
'@adatechnology/game-test-room': minor
'@adatechnology/game-contracts': patch
---

A reload takes what it loads from a real place of the body (the vest's magazine row, the belt pouch, the dump bag: new body sockets `pouchChest`, `pouchBelt`, `pouchBag` and `ModuleHost.bodySlot`), carries it to the gun in the hand and the old magazine falls as a physics body. A hand that goes to a part of the gun (charging handle, slide, bolt handle, safety) now stays outside the gun's solids and a hand on a part that turns turns with it.
