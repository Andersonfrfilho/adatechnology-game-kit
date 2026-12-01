---
'@adatechnology/game-contracts': minor
'@adatechnology/game-test-room': patch
'@adatechnology/game-weapons-three': patch
---

`HandSeat` answers whether it moved the tool: the room reads the targets again and the arms reach again only then, so a gun is reached for once a frame (it was twice in third person). In first person the tool is seated before the arms are drawn, so they take it in the same frame.
