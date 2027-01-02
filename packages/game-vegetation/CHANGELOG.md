# @adatechnology/game-vegetation

## 0.6.3

### Patch Changes

- Updated dependencies [e66699d]
  - @adatechnology/game-contracts@0.65.0

## 0.6.2

### Patch Changes

- Updated dependencies [d1d37a8]
- Updated dependencies [d732b1b]
- Updated dependencies [af273df]
  - @adatechnology/game-contracts@0.64.0

## 0.6.1

### Patch Changes

- Updated dependencies [be54dff]
- Updated dependencies [7d7ff03]
- Updated dependencies [5e5b16e]
- Updated dependencies [ef6ce5a]
- Updated dependencies [3de5b97]
- Updated dependencies [d3378a1]
- Updated dependencies [3e41802]
- Updated dependencies [217b308]
- Updated dependencies [7c85a59]
- Updated dependencies [cb904c5]
- Updated dependencies [32f4776]
- Updated dependencies [78a0fbf]
- Updated dependencies [fc84838]
  - @adatechnology/game-contracts@0.63.0

## 0.6.0

### Minor Changes

- 5f23085: The lot's ground: `concrete` (parking, side yards, backyards) is laid as `concrete_slab` and `deck_floor` (the deck round a pool) as `wood_floor`, both were grass; a ground with no surface now throws `UnknownGroundSurfaceError`. Planters: no plant leaves the planter's footprint (a wall it stands against stays clear): a placement may carry `within` (`PlantBox`), and `fitPlacement` (used by `buildLot`) shrinks the crown to the box and moves it inside.

## 0.5.0

### Minor Changes

- c6629cd: `showLotPlant` and `returnPlantToLot` undo the hide of a plant of a merged lot. A pole or tree brought down stops no walk, a tree or wire taken out of its merged drawing goes back when its stage is taken down, and the street's obstacles are one list, rebuilt only on a world event of theirs or a change of level.

## 0.4.0

### Minor Changes

- d651052: The street of the houses room stands in the world by the assemblies `attachStreet` uses: parked cars, poles and trees stop shots and walking bodies, and the lamps follow the hour of the room's weather. `AreaSite` takes `step`, `collide` and `solids`; `standTrees`, `standParking` and `bindPlantParts` are new; a standing pole is drawn by its instanced pieces until it is first touched (`attachPowerNetworks` option `standPoles`).

  `StreetWorld.destruction` of `createStreetSite` now takes the world and renderer of a `KitWorld`.

### Patch Changes

- 565e12b: A part can be a thin slab with a convex outline: `PartShape` `{ kind: 'prism', outline, height }`, the outline in the part's own x-z plane and the height along its y (turn the part to lay it in any plane). `checkSpec` takes a convex outline of 3 points or more; `isConvexOutline`, `outlineArea` and `partShapeSize` (the box round any shape) are new in game-contracts. In game-destruction a ray, a blast (distance, projected area), the mass, the bounds and the nearest surface follow the outline, not the box round it, and a broken prism's fragments are born inside its outline; it bends, rests and spans as the plate of its box. game-destruction-three binds a drawn mesh to a prism part by its outline, and `prismGeometry` (game-shapes-three) draws one.
- Updated dependencies [565e12b]
- Updated dependencies [e0c0444]
- Updated dependencies [d651052]
  - @adatechnology/game-contracts@0.62.0

## 0.3.2

### Patch Changes

- Updated dependencies [f20cf7e]
  - @adatechnology/game-contracts@0.61.0

## 0.3.1

### Patch Changes

- Updated dependencies [a188b1f]
- Updated dependencies [9a6f9c3]
  - @adatechnology/game-contracts@0.60.0

## 0.3.0

### Minor Changes

- 46f0787: `plantDestructibleSpec` (game-vegetation): a plant as a destructible object of the contract, in the runtime SDK (it lived only in the test area): one part per piece, joints from each piece to what it grows from, the root anchored. A pot can hang from a ceiling hook (`PotSpec.hang`, piece `hanger`), and the new `hanging_fern` species is a Boston fern hung in a cachepot. A mango's stalk reaches into its fruit, a fruit hangs from the piece its stalk is in, a crown clear of its branch hangs from the wood it touches, and a clipped crown's leader reaches its highest branch.
- 499d75c: No plant z-fights (CLAUDE.md §13): `generate` and `buildLot` push apart, by 2.3 mm, faces closer than twice the game depth precision (a conifer's skirt now has its dark underside a centimetre below its top, a pot is closed under its soil). Leaves, flowers, spines and a hanging pot's cords of a separable plant are passable (`userData.destructionPassable`, `isPassablePiece`): shots and blades hit them, bodies go through them. game-destruction-three: a loose piece is met by its meshes that are not passable, and an object with a passable part is always tried by a ray.

### Patch Changes

- 2fa8113: Flowers are drawn with the foliage's material (flat, both faces, vertex-coloured; roughness 0.85 instead of 0.7): a plant, a lot or a house that has leaves and flowers uses one material for both, not two. The houses went from 18 to 20 materials when their plants came from the vegetation SDK (wood, foliage and flowers in place of the house's one plant material) and are back at 19, inside their recorded cost.
- 756a954: `separateFaces` gives the same bytes for less work: welded vertices are found by an integer table instead of a string per vertex, the pair search reads flat arrays, and after a push only the faces that moved are measured again and only their pairs tested again (`SEPARATE_WORK` counts the pairs and the gap tests).
- Updated dependencies [62e8b6a]
- Updated dependencies [8f92f2f]
- Updated dependencies [dc97a9e]
- Updated dependencies [f9b37c3]
  - @adatechnology/game-contracts@0.59.0

## 0.2.1

### Patch Changes

- 106c0f5: No `any` in the public types: `ShapeGenerator<TParams>`, `Composer<TParams>` and `PoleShapeBuilder<TSpec>` take the params type of the entry (a registry still holds entries with different params), and `Devtools.db` is a typed `MarksDatabase`.

## 0.2.0

### Minor Changes

- 0b3c030: Geometria das peças de madeira (spec 001, T7.2a, V8 do Viveiro): `PlantPiece`, `LotPiece` e `userData.destructionPart` ganham `radius`, `length`, `axis` e `base` nos troncos, galhos, caules, braços e raquetes, para a regra de corte saber a grossura, o comprimento e o rumo; `ctx.pieceGeom` deixa o arquétipo dar o seu. Confere com o bundle do artefato do Viveiro em 8 espécies e 5 sementes (`comparacoes/vegetacao/`).

## 0.1.0

### Minor Changes

- 13c8e6d: Initial release (0.1.0): deterministic procedural low-poly vegetation (15 archetypes, 3 LODs, conditions and seasons, scatter and lot merging, optional three.js adapter with shader wind and actor bend) plus a JSON pack of 71 species with en / pt-BR names and regional planting tables.
