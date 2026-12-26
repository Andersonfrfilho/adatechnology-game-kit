# @adatechnology/game-props3d

## 1.0.3

### Patch Changes

- Updated dependencies [e2d3525]
- Updated dependencies [51d3001]
- Updated dependencies [22f8efd]
- Updated dependencies [fc84838]
  - @adatechnology/game-shapes@0.7.0
  - @adatechnology/game-shapes-three@0.7.0

## 1.0.2

### Patch Changes

- Updated dependencies [cf70d61]
  - @adatechnology/game-shapes@0.6.0
  - @adatechnology/game-shapes-three@0.6.1

## 1.0.1

### Patch Changes

- Updated dependencies [565e12b]
  - @adatechnology/game-shapes-three@0.6.0
  - @adatechnology/game-shapes@0.5.18

## 1.0.0

### Major Changes

- aca8447: The house and the props draw no plant of their own (owner, 2026-12-07: plants only from the vegetation SDK, no fallback). game-floorplan-three: `plants.ts` is gone; every plant type of a plan is a species of `game-vegetation-species`, drawn one mesh per piece and specced by `plantDestructibleSpec`, with or without a vegetation package lent to the renderer; a planter laid alone carries the plants of the house's own scatter (`planterPlants`). game-props3d: the plant props (`floor_plant`, `table_plant`, `hanging_plant`, `fruit_tree`, `palm_tree` and the plants of the garden bed and the pergola) are gone from the catalogue; the garden bed is its box and soil, the pergola its wooden frame.

### Patch Changes

- 935c8cf: Escorregador (`slide`): a rampa descia por dentro da escada, para trás da plataforma e 0,95 m fora da base da peça. Agora desce para a frente, do lado oposto da escada, termina um degrau acima do chão e a boca apoia em dois pés; a peça cabe na sua base.
- f46ccd5: A lathe can be tilted like a cylinder (`rx`, `rz`, Euler YXZ about its point): `rx = PI / 2` lays its axis along +z. The washing machine's porthole bowl is one shell of glass 4 mm thick turned round the door's axis (flange in the ring, three narrowing steps into the drum) instead of four closed glass discs stacked: a look through the door crossed eight glass faces and the drum's ribs did not show; it now crosses two.
  - @adatechnology/game-shapes@0.5.15

## 0.3.7

### Patch Changes

- Updated dependencies [a476260]
  - @adatechnology/game-shapes-three@0.5.0
  - @adatechnology/game-shapes@0.5.5

## 0.3.6

### Patch Changes

- Updated dependencies [1435810]
  - @adatechnology/game-shapes@0.5.0
  - @adatechnology/game-shapes-three@0.4.2

## 0.3.5

### Patch Changes

- Updated dependencies [18bd23f]
- Updated dependencies [c8b5c71]
- Updated dependencies [e987bbe]
  - @adatechnology/game-shapes@0.4.0
  - @adatechnology/game-shapes-three@0.4.1

## 0.3.4

### Patch Changes

- Updated dependencies [6b829c7]
  - @adatechnology/game-shapes@0.3.0
  - @adatechnology/game-shapes-three@0.4.0

## 0.3.3

### Patch Changes

- Updated dependencies [455522d]
- Updated dependencies [24b4981]
  - @adatechnology/game-shapes-three@0.3.0
  - @adatechnology/game-shapes@0.2.0

## 0.3.2

### Patch Changes

- Updated dependencies [94f98a3]
  - @adatechnology/game-shapes-three@0.2.0

## 0.3.1

### Patch Changes

- fcd0be6: The weapon models, the animals and the characters draw their geometry with game-shapes (`shapeGeometries(host)`), with the same bytes as before (exact goldens of 367, 27 and 281 cases). game-weapons-three no longer depends on game-props3d. The IIFE builds of game-props3d, game-interactables-three and game-weapons-three bundle game-shapes. `shapeGeometries` of a namespace it made gives it back.
- Updated dependencies [fcd0be6]
  - @adatechnology/game-shapes-three@0.1.1

## 0.3.0

### Minor Changes

- e29f38d: The first packages on game-shapes. game-props3d: `createShapeRecorder()` draws the props api (and parts) as a game-shapes schema with the mesh api's arithmetic, and `mergeByMaterial` is now the one of game-shapes-three (re-exported). game-interactables-three: `createMeshApi` bakes through the recorder and `generate`, with the same bytes as before (exact golden of 222 cases) and faster. game-items-three: the kit's `T` is `shapeGeometries(THREE)` and `mergeItem` uses game-shapes-three, with the same bytes (exact golden of 147 cases).

### Patch Changes

- Updated dependencies [7320d17]
- Updated dependencies [ea8b287]
- Updated dependencies [e29f38d]
  - @adatechnology/game-shapes-three@0.1.0
  - @adatechnology/game-shapes@0.1.0

## 0.2.0

### Minor Changes

- 50eee43: Novo `@adatechnology/game-animals-three` 0.1.0 (spec 001, T4.3b e T4.4b): porte literal dos construtores dos Bichos do Vale (`quad`, `bird`, `snake`) e da animação, com os visuais vivo, infectado e morto para as 13 espécies, as vistas de juntas e aberta, e o módulo de teste `createAnimalsTestModule` (`?area=animals`). O `game-props3d` ganha `createNodeSkin` e `collectReferencedNodes`: uma malha de GPU que representa uma árvore inteira de peças, para muitos bichos numa chamada de desenho.
- 32a00c6: `mergeByMaterial(THREE, root, space)`: joins the meshes of an object by material (one mesh per material, matrices baked into the given space). It moved here from `@adatechnology/game-weapons-three` so that the item models can use it too. `three` is an optional peer dependency.

## 0.1.0

### Minor Changes

- 3563fe0: Initial release (0.1.0): 57 procedural low-poly prop builders that only describe primitives through a host-provided api, ported to TypeScript with English naming and an `en` / `pt-BR` locale table.
