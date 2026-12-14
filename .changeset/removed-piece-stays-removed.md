---
'@adatechnology/game-destruction-three': patch
---

A removed piece stays removed: writing `held` or `sleeping` on a handle still held elsewhere (a furniture push letting go of what a room clear removed) no longer gives it a physics body again, an invisible collider that could carry the player.
