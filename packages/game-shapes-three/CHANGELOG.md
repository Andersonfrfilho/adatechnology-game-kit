# @adatechnology/game-shapes-three

## 0.7.0

### Minor Changes

- 22f8efd: O poste de concreto da rede é um tubo centrifugado oco, não uma caixa maciça.

  - `game-urban`: o perfil do mastro era só um rótulo (`concrete_double_t`); todo mastro de concreto era um cilindro maciço de 4 lados, desenhado como prisma quadrado e posto no mundo como caixa. Agora o poste de concreto da rede (`concrete_distribution_double`, `riser_pole` e o poste da rua `DISTRIBUTION`) é `concrete_circular`: redondo, cônico (20 mm/m), 190 mm no topo (Neoenergia DIS-ETE-011 rev. 06, Tabela 2, C-19 de 600 daN), oco com a base aberta (4.2.2.3) e parede `SPUN_POLE_WALL` de 50 mm (escolha de desenho: o mínimo que guarda a gaiola com 15 mm de cobrimento dos dois lados, 4.3.5.1; nem a especificação nem as fichas achadas dão a parede). `isCastTube` diz qual peça é tubo; `castInStretches` marca os trechos (`stretchOf`) e não os assenta de novo.
  - `game-destruction`: um cilindro com `thickness` abaixo do raio é um membro tubo (`ringSectionOf`): os blocos são só os da parede, as barras ficam no meio da parede (`rebarBars` com o anel) e o estribo é circular, a seção que resiste é o anel, um tiro fura a parede, atravessa o oco e atinge a parede de trás por dentro, e um raio que passa por uma brecha encontra a parede do outro lado, não o ar do oco.
  - `game-shapes`: exporta `latheBoxes` (o anel de caixas de um torno oco).
  - `game-shapes-three`: `tubeGeometry` monta o tubo (face de fora, face do oco, anéis das pontas) inteiro ou com células da parede arrancadas (`TubeGaps`): cada célula fica aberta até o oco e a parede quebrada fecha os lados da brecha onde ainda há parede; `userData.tube` guarda de onde o tubo foi montado.
  - `game-destruction-three`: o bloco que um tiro ou uma carga arranca da parede de um tubo (`isTubeGeometry`) abre a célula dela no desenho (`holeTubeMesh`: o tubo é montado de novo com a brecha, o oco aparece por ela) e tira a altura da brecha da caixa de colisão daquele lado; antes o renderizador pintava uma mancha na face, que escondia o oco.
  - `game-urban-three`: o mastro é desenhado como tubo (`mastTubeGeometry`, que agora é o `tubeGeometry` do game-shapes-three, nas três vias: instâncias da rua, peças modulares e o objeto do poste) e colide pelo anel da parede (`mastTubeSolids`), sem caixa no oco.

### Patch Changes

- 51d3001: Concreto armado quebra por uma face irregular: o membro moldado cortado (pilar, viga, poste centrifugado) perde, junto com a faixa do corte, parte dos blocos das faixas vizinhas (`breakRagged`, `CUT_RAGGED`), com os vergalhões expostos atravessando a brecha. No tubo (poste oco), o tiro deixa a cratera do cobrimento lascado em volta do furo na entrada e uma escama maior na saída (`TubeGaps.spalls`).
- fc84838: O furo do mundo (`Hole`) diz o calibre do projétil e até onde ele entrou (`caliber`, `penetration`: o caminho quando atravessa; senão a regra que o parou, linear ou NDRC modificado). No tubo, a cratera de entrada esmaga no meio um túnel da largura do calibre até a profundidade da penetração (NDRC: cratera e depois túnel), e a escama de saída é o tronco de cone do tampão de cisalhamento (lado reto do túnel à borda), escolhida por `TubeCrater.exit` e não pela face. As chaves das lascas cobrem uma parede de qualquer espessura.
- Updated dependencies [e2d3525]
- Updated dependencies [22f8efd]
  - @adatechnology/game-shapes@0.7.0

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
