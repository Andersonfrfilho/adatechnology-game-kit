---
'@adatechnology/game-destruction': minor
'@adatechnology/game-destruction-three': minor
---

Furniture that loses a foot and stands on the ones left is drawn as its frame gives (spec 023, phase 3): `AssemblyFlex.settlement(id)` tells how far down each part hangs as a settlement line, and the renderer draws it through `SettlementView`, as it draws a part whose ground went down. The 4.4 m table held on three legs by two crates on its far end shows its legless corner 4 cm lower. The collision shape does not give yet. Only furniture whose frame can be told is drawn sagging: one with a part that holds of a material without `elastic` data (MDF, plywood, plastic: wardrobes, dressers, bookcases of board) still goes by the old rule and is drawn straight. What the ground took a part down by (`PartVis.settled`) and what its frame sagged by (`PartVis.sagged`) are drawn one over the other.
