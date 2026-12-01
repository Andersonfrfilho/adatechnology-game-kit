---
'@adatechnology/game-physics-jolt': patch
'@adatechnology/game-destruction-three': patch
---

A body the kit asked to be swept (`continuous`) is not swept, before each fixed step, while it moves along with a moving body that is not swept and that it touches
(`settleSweeps`): Jolt sweeps a body against the others where they already are at the end of the step, so a thin board carried by the body it lies on (the back of a
bookcase torn off as the case falls onto it) was stopped where that body had already come to, and the body came on into it (a shelf 14 cm into the 2 cm back at 30
frames a second, the back left 35 cm up with a book in it). What moves across what it touches is still swept. Removes a debug line left in the plastic hinge.
