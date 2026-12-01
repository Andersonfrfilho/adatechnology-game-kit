---
'@adatechnology/game-test-room': patch
'@adatechnology/game-weapons-three': patch
---

Hand targets are rotations again: the turn of a body socket (`ModuleHost.bodySlot`) and of a part of a gun is read from world matrices that the unevenly scaled body and gun shear, and was not a unit quaternion (|q| down to 0.9988 on the way to the belt pouch). The room squares the socket's axes before reading its turn (front kept, up squared to it), and the weapons module normalises the turn it reads from a part. The third-person wrist no longer passes its range on that trip (23 handguns and the M79 failed the arm-joint catalogue).
