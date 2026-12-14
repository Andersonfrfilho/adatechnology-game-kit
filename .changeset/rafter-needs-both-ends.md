---
'@adatechnology/game-contracts': minor
'@adatechnology/game-load-path': minor
'@adatechnology/game-destruction': minor
'@adatechnology/game-floorplan-structure': patch
---

A part can declare the supports it needs (`JointSpec.required`, `SupportEdge.required`): it stands only while, for each key on its supports, at least one of them still carries it. A needed support bears by contact: it carries while both parts stand, its joint torn or not. The load path rule (`solveSupports`), the destruction world and the sizing of the structure read it the same way. The rafters of a gable roof need their foot (the wall plate) and their head (the ridge), so cutting the wall under one side drops that side instead of leaving its rafters hanging from the ridge.
