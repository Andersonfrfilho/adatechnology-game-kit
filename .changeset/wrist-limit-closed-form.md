---
'@adatechnology/game-characters-three': patch
---

The wrist limit (`wristAllowedForearm`, `limitHandToForearm`) finds the edge of the wrist's range as the nearest point of the ellipse of the four limits by a fixed bisection instead of a search over 72 points, so the hand no longer jumps along the edge (a sweep of the forearm made jumps of 2.59 rad); `wristAnglesOf` measures the bend as the swing of the hand off the forearm split along the two axes. The limit makes no `Vector3`/`Quaternion` per call (module scratch).
