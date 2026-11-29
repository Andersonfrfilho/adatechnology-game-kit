---
'@adatechnology/game-destruction-three': minor
'@adatechnology/game-test-room': patch
---

A piece in the hand is a body of its own mass pulled toward the hand by the hand's strength (`engine-hold.ts`, `HOLD_NEWTONS`, `holdForceOf`), no longer a kinematic body: a can taken from a pantry no longer throws the pantry, and what the held piece meets feels only its weight and an arm's quickness. `DestructionRenderer.loadOn(objectId)` gives the weight resting on a piece (`engine-load.ts`), and the test room's hands count it: a chair under a wardrobe is pinned (`hud.pinned`) instead of lifting the wardrobe.
