---
'@adatechnology/game-weapons-three': minor
---

First person draws the gun and the arms at their real size: the first-person layer is seen through the world's own lens (it keeps its cleared depth, so the gun never goes into a wall), a long gun held by both hands is shouldered as the body holds it, and a gun rises until the grips of both hands are in the view. `VIEW_HOLD` no longer has a `fov`; `isShoulderedInView` tells which guns are shouldered.
