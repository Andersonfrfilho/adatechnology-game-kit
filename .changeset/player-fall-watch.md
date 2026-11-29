---
'@adatechnology/game-destruction-three': minor
'@adatechnology/game-test-room': minor
---

The test room watches the player's feet: the first time they are more than 30 cm under the floor it logs a failed check (`player_fell`) with where, how deep, the engine's ground tile under the feet (`DestructionRenderer.groundTileAt`: none, slab or field, updates since laid, dirty, pending), what the body stood on, the stance, whether it was knocked down, its vertical speed and the frame's steps. Explosion lines in the log now say where it went off (x, z).
