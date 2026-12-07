---
'@adatechnology/game-vegetation': patch
---

`separateFaces` gives the same bytes for less work: welded vertices are found by an integer table instead of a string per vertex, the pair search reads flat arrays, and after a push only the faces that moved are measured again and only their pairs tested again (`SEPARATE_WORK` counts the pairs and the gap tests).
