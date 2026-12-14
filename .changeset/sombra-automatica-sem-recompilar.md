---
'@adatechnology/game-graphics-three': patch
'@adatechnology/game-kit-defaults': patch
---

The screen no longer blinks under the automatic graphics mode. Turning the sun's shadow off keeps the lights' program state (no shadow pass and no reading of the map, through uniforms and flags), so no shader program is linked again in the middle of the game, and the wait of a shader warm-up is no longer counted by the tuner as the cost of a frame.
