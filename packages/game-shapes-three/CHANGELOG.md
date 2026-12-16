# @adatechnology/game-shapes-three

## 0.6.1

### Patch Changes

- Updated dependencies [cf70d61]
  - @adatechnology/game-shapes@0.6.0

## 0.6.0

### Minor Changes

- 565e12b: A part can be a thin slab with a convex outline: `PartShape` `{ kind: 'prism', outline, height }`, the outline in the part's own x-z plane and the height along its y (turn the part to lay it in any plane). `checkSpec` takes a convex outline of 3 points or more; `isConvexOutline`, `outlineArea` and `partShapeSize` (the box round any shape) are new in game-contracts. In game-destruction a ray, a blast (distance, projected area), the mass, the bounds and the nearest surface follow the outline, not the box round it, and a broken prism's fragments are born inside its outline; it bends, rests and spans as the plate of its box. game-destruction-three binds a drawn mesh to a prism part by its outline, and `prismGeometry` (game-shapes-three) draws one.

### Patch Changes

- @adatechnology/game-shapes@0.5.18

## 0.5.1

### Patch Changes

- aa2385b: Revisão das ações da pia. O recipiente de beber é o que guarda líquido (`vesselAt`), não um nome. Beber com a mão e lavar pedem as mãos livres (`needs_free_hand`), e um uso sem o movimento do corpo não aparece (`no_animation`) nem termina "ok" sem animação. O corpo vai até a pia (`approach`), e o alcance da mão é medido do ombro (`HAND_USE_SHOULDER`, `HAND_USE_ARM`), então o copo e o prato ficam sob o jato. A próxima pose de uma rotina substitui a anterior da mesma rotina. A pia lê os tamanhos do catálogo, e `releaseObject3D` libera os buffers de instância das malhas instanciadas.
  - @adatechnology/game-shapes@0.5.6

## 0.5.0

### Minor Changes

- a476260: `createHangingCord`: a cord between two moving ends, hung again in place every frame on one geometry. The hose of the M2's tanks uses it instead of building and freeing a tube every frame.

### Patch Changes

- @adatechnology/game-shapes@0.5.5

## 0.4.2

### Patch Changes

- Updated dependencies [1435810]
  - @adatechnology/game-shapes@0.5.0

## 0.4.1

### Patch Changes

- Updated dependencies [18bd23f]
- Updated dependencies [c8b5c71]
- Updated dependencies [e987bbe]
  - @adatechnology/game-shapes@0.4.0

## 0.4.0

### Minor Changes

- 6b829c7: z-fighting guard: `coincidentFaces` (game-shapes) finds triangles on the same plane, facing the same way, that overlap; `coincidentFacesOf(root)` (game-shapes-three) runs it on any three.js object in world space (instances, only what is drawn, the nearest LOD level, decals with polygonOffset skipped) and names the two meshes of each hit.

### Patch Changes

- Updated dependencies [6b829c7]
  - @adatechnology/game-shapes@0.3.0

## 0.3.1

### Patch Changes

- 106c0f5: No `any` in the public types: `ShapeGenerator<TParams>`, `Composer<TParams>` and `PoleShapeBuilder<TSpec>` take the params type of the entry (a registry still holds entries with different params), and `Devtools.db` is a typed `MarksDatabase`.
- Updated dependencies [106c0f5]
  - @adatechnology/game-shapes@0.2.1

## 0.3.0

### Minor Changes

- 455522d: `createCord` and `catenary` move to `@adatechnology/game-shapes-three` (spec 005, D1), so the weapons no longer reach into `game-interactables-three` for them. `game-interactables-three` keeps both exports, `@deprecated`, delegating to the new ones; they are removed in the next major.

### Patch Changes

- Updated dependencies [24b4981]
  - @adatechnology/game-shapes@0.2.0

## 0.2.0

### Minor Changes

- 94f98a3: Memory leaks fixed: what leaves the scene frees its GPU side. New `releaseObject3D` and `discardObject3D` (game-shapes-three) free the geometries, materials, textures and skeletons of a removed tree, keeping what the scene still draws. The test room uses them when it clears or removes things (items, loose pieces, projectiles and charges), the explosives bench frees its blast rings (two canvas labels each) and launched shells, the flying pieces of cut bodies and the ejected rounds free their own geometry, a shattered car pane frees its crack texture, and the characters area stops tracking the wounds of bodies that left the room (each one kept its whole rig in memory). The test areas of cars, plants, the city, animals and items free their helper layers and forget the items that left the scene, and the house scenarios stop listening to the world when they end (each run left a listener collecting every later event). New `markShared` marks resources shared without touching them, and the weapon model kit marks its materials and cached boxes with it, so a weapon put away does not free them for the next one.

## 0.1.1

### Patch Changes

- fcd0be6: The weapon models, the animals and the characters draw their geometry with game-shapes (`shapeGeometries(host)`), with the same bytes as before (exact goldens of 367, 27 and 281 cases). game-weapons-three no longer depends on game-props3d. The IIFE builds of game-props3d, game-interactables-three and game-weapons-three bundle game-shapes. `shapeGeometries` of a namespace it made gives it back.

## 0.1.0

### Minor Changes

- 7320d17: New package: the three.js side of game-shapes. `toGeometry` (three's type, parameters and prototype), `shapeGeometries(THREE)` (three's geometry constructors made by game-shapes, bit-identical, for ported code), `toObject3D` (meshes per batch, part groups, InstancedMesh, LOD), `createMaterials` and `mergeByMaterial` on the core merge.

### Patch Changes

- e29f38d: The first packages on game-shapes. game-props3d: `createShapeRecorder()` draws the props api (and parts) as a game-shapes schema with the mesh api's arithmetic, and `mergeByMaterial` is now the one of game-shapes-three (re-exported). game-interactables-three: `createMeshApi` bakes through the recorder and `generate`, with the same bytes as before (exact golden of 222 cases) and faster. game-items-three: the kit's `T` is `shapeGeometries(THREE)` and `mergeItem` uses game-shapes-three, with the same bytes (exact golden of 147 cases).
- Updated dependencies [ea8b287]
  - @adatechnology/game-shapes@0.1.0
