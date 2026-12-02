---
'@adatechnology/game-contracts': minor
'@adatechnology/game-characters-three': minor
'@adatechnology/game-test-room': minor
'@adatechnology/game-weapons-three': patch
---

In third person a gun is held where this body's hand gets to, not at a grown body's metres. `ModuleHost.holdFrame` answers a `HoldFrame` (a `HandPose` with `reach`, the arm's length from the shoulder joint to the middle of the palm); the player avatar measures it from its own bones (`PlayerAvatar.armLength`, `RoomAvatar.armLength`, `ArmReach.length`) and the test room lends it. `BODY_HOLD` keeps the grips of a grown body (`BODY_HOLD.reach` 0.593 m) and a body that reaches less far or farther holds every grip in proportion (hip, handgun, one-hand tool, a gun in each hand, the shouldered grip and a tool put away). A 1.60 m body with arms at 92 % had the weapon hand's palm 2 to 9.6 cm short of its grip with 30 guns of the catalogue (M134, MP5K, MP9, MAC-10, M249, FAL, AWM, RPG-7…); now under 2 cm with all of them.
