---
'@adatechnology/game-destruction': minor
'@adatechnology/game-destruction-three': minor
---

Furniture that loses a foot and stands on the ones left is drawn as its frame gives (spec 023, phase 3): `AssemblyFlex.settlement(id)` tells how far down each part hangs as a settlement line, and the renderer draws it through `SettlementView`, as it draws a part whose ground went down. The 4.4 m table held on three legs by two crates on its far end shows its legless corner 4 cm lower. The collision shape does not give yet.
