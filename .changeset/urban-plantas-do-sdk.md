---
'@adatechnology/game-urban': major
'@adatechnology/game-urban-three': patch
---

The urban kit draws no tree of its own: `drawPine`, `drawTree`, `kit.props.pine`, `kit.props.tree`, the `crown` part (`CrownPart`, `b.crown`) and the `trunk`, `pines` and `crowns` colours of `PropColors` are gone. A neighbourhood pattern always plants through the plant provider: without `providers.plant` it uses `createPlantProvider()` (species of `game-vegetation-species`, drawn by the plant resolver of `game-urban-three`).
