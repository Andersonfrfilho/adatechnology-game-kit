# @adatechnology/game-floorplan-three

The three.js renderer of `@adatechnology/game-floorplan`: it draws a generated plan as a house (walls, doors, windows, floors, slabs, stairs, roofs, gutters, lot,
furniture, lights, mirrors, cars, utilities) and binds it to the destruction of its structure. It is the port of the team's `Casa3DSDK` (Visor de casas 3D) and
`AndaresSDK` (floor navigator), literally: same geometry, same draws, same seeded random, so a plan looks the same as on the team's page
(`tests/golden-scene.test.ts` compares the scene node by node with the page's, for six plans).

```ts
import * as THREE from 'three'
import { engine } from '@adatechnology/game-floorplan'
import { register as residential } from '@adatechnology/game-floorplan-residential'
import { register as structure } from '@adatechnology/game-floorplan-structure'
import { createDestruction } from '@adatechnology/game-destruction'
import { createDestructionRenderer } from '@adatechnology/game-destruction-three'
import { create } from '@adatechnology/game-floorplan-three'

residential(engine, { region: 'br' })
structure(engine)
const plan = engine.generate('townhouse', { seed: 7, state: 'normal' })

const world = createDestruction({ seed: 1 })
const scene = new THREE.Scene()
const renderer = create(THREE, {
  destruction: world,
  destructionRenderer: createDestructionRenderer(THREE, { scene, world }),
  fleet, // optional: { build(kind, { quality, seed }) } of game-vehicles-fleet
  locale: 'en', // or 'pt-BR', or a table of messages
})
const house = renderer.build(plan, { quality: 'high', night: false })
scene.add(house.group)

// every frame
house.update(dt, performance.now(), camera.position) // doors, laundry, wind, distance LOD
```

## What it draws

| Part | Where |
|---|---|
| walls, doors, windows, floors, slabs, stairs, baseboards, outbuildings, building shell | `house.floors[i]` (one group per floor), `house.doors`, `house.stairs` |
| lot: ground, street, sidewalk, lot wall, gates, zones, fence | `house.lot` |
| roof, tiles, gutters | `house.roof`, `house.gutters` |
| furniture (`game-props3d` plus the house's own builders) | in the floor groups, merged by material; `renderer.types` is the map |
| lamps, switches, room lights | `house.lights`, `house.toggleLight(room)` |
| mirrors (the nearest one reflects when the camera is in its room) | `house.chooseMirror(camera)` |
| cars (needs a `fleet`) | `house.cars`, `renderer.cars` |
| solar panels, water, electrical, pipes | `house.solar`, `house.water`, `house.electrical` |

`house.group` is the root. Everything is merged to one mesh per group and material (a draw call each); only what moves stays apart.

## Furniture as a destructible spec

`furnitureSpec(THREE, type, { w?, d?, h?, seed?, options? })` runs the team's builder of `type` (`bookcase`, `shelf_unit`, `dining_table`, `coffee_table`... the keys of `renderer.types`) unchanged, with a recording stand-in for the drawing api, and returns `{ spec, build(THREE), top, size }`: one part per drawn box or cylinder (`wood_0`, `plain_17`: builder material key and drawing order), with the colour the builder gave it. Sizes default to the catalogue entry (`residentialItems`; `catalog` overrides it), `seed` drives the builder's random (the books), so the same seed gives the same piece.

```ts
import { furnitureSpec } from '@adatechnology/game-floorplan-three'
const shelf = furnitureSpec(THREE, 'bookcase') // 1.2 x 0.35 x 2 m: uprights, back, boards and books
world.add(shelf.spec, { id: 'shelf', position: [-3.5, 0, 0] })
scene.add(shelf.build(THREE)) // meshes named by part id
const table = furnitureSpec(THREE, 'dining_table', { w: 1.6, d: 0.8, h: 0.78, options: { chairs: false } })
table.top // { part: 'wood_0_b2', y: 0.78, parts: ['wood_0_b0', ...] }: what loose things rest on (a solid wooden top is boards: it breaks board by board where it is hit)
const tree = furnitureSpec(THREE, 'tree_small', { vegetationSpecies: defaultVegetationSpecies() }) // a plant or a planter needs the species pack (else MissingVegetationSpeciesError)
```

`tapSpec(THREE, { kind: 'counter' | 'wall', reach? })` does the same for the team's tap (`counterTap` of the sink, `wallTap` of the laundry tub): the steel parts of the base, column, spout and lever, and `spout`, where the water thread starts (the thread itself is not drawn).

Materials: `wood` is `wood_hard` (`wood_soft` under 3.5 cm: boards, panels), `metal` is `steel`, `plain` is `plastic` (`paper` on shelves and racks: the books), `fabric`, `glass` and `plant` keep their name; `options.materials` overrides any key. Parts that touch the floor are anchored. Joints come from `inferJoints` (screws between wood...), except that paper rests on what it lies on with a weak `resting` joint, so books fall when their board breaks, and is not joined to its neighbours. `options.chairs: false` drops what the builder draws in a frame of its own (a table's chairs). Planes and leaves have no volume and are left out.

## A wall as the houses build it

`wallPiece(THREE, { w, h, thickness?, finish?, color?, house? })` is a free-standing wall (a target wall, a garden wall) made exactly like the walls of the houses: `wallPlan` gives a one-storey plan whose only wall is exterior on both sides, with the houses' masonry construction, and its structure is `buildStructure` of `game-floorplan-structure` without a roof (the wall on the strip footing, the concrete bond beam on it). The house renderer draws it (plaster and paint, baseboard, sidewalk) and gives the spec a house gives (`house.structure.spec()`: the plastered brick wall with its layers, units and breach, the bond beam with its rebar). `build(THREE)` returns the drawn wall with each mesh labelled by its part (`userData.destructionPart`), centred on the origin along x.

```ts
import { wallPiece } from '@adatechnology/game-floorplan-three'
const wall = wallPiece(THREE, { w: 10, h: 3 })
world.add(wall.spec, { id: 'target_wall', position: [0, 0, -11] })
scene.add(wall.build(THREE))
```

Any wall a scene, an area or a game needs is made this way, never drawn on its own: the same look and the same load path as the houses, so a change to the houses shows on every wall.

## Bound to the destruction

With `destruction` (a world of `game-destruction`) and `destructionRenderer` (`game-destruction-three`), the house registers itself in the world on first need
(`house.destruction.activate()`, or the first hit through `house.damage`):

- **One part per wall**, with the assembly of its masonry (units, breach, layers) and **the rebar of reinforced concrete on slabs, beams, pillars and stairs**.
- **Shadow batches in a frame-budget queue (spec 010).** The still meshes cast from shadow-only batches. An owner (the room) makes one `createHouseShadowQueue()`, registers its `deferredQueue()` with the frame budget and passes it as `shadowQueue` to every house; without it each house merges its own chunks in `update` with 2 ms.
- **A vertex range per piece.** Every wall, slab, window, door... knows its range in the merged mesh (`house.structure.meshesOf(id)`); the renderer's `bind` gets them,
  so fracture and collapse hide the range and the renderer lets the fragments fall. `house.destruction.reset()` puts everything back.
- **Brick courses at LOD 0.** A masonry wall that reaches stage 2 stops being a box: its range collapses and it is drawn again as instanced units (running bond,
  one instance per unit) without the ones inside the opening; the units around the edge show the bare brick. At LOD 1 and 2 the box comes back.
- **Nothing loose at load.** What is attached in the real world is joined in the destruction world, so the house is one group when it loads: lot walls and
  poles are set in the ground (`holder: 'ground'`, the joint `JOINT_BY_MATERIALS` gives the material against concrete: brick mortar, steel bolt), thresholds
  are bedded on the floor, gates and the mailbox door hang on the lot wall beside them (`hinge`, `slide` for a sliding gate), the shower door on the bathroom
  wall, the doors and drawers of the furniture on the floor the furniture stands on (`hinge`, `slide`), exposed conduits are clamped to the wall they run on,
  the gas cylinder rests on the floor (`resting`), and the wires hang on the poles. A piece declares it on its record (`holder`, or `holdOn: 'floor' | 'wall'`
  with `holdJoint`); it comes off only when that joint breaks. A piece that says what holds it and finds nothing (no floor under it, no wall in reach, not on the
  ground floor, its foot not at or in the terrain) is listed in `house.structure.unheld`; the load test wants it empty for every house of the catalogue. Interactive pieces left open are
  measured shut.
- **Set in the ground as deep as it is buried.** A piece set in the ground holds as its buried base does (`embedmentStrength` of game-destruction, by the soil data):
  a pole declares the usual rule (`postEmbedment`: a tenth of its height and 0.6 m, its 22 cm shaft), a lot wall its ground beam (`GROUND_BEAM_DEPTH`) along its
  length, and a piece drawn below the terrain counts what is buried (`destruction/hold.ts`). A foot at or below the terrain (read at the lowest corner of the
  footprint) is anchored, never floating.
- **Known limit: furniture doors and drawers hang on the floor, not on their cabinet.** The cabinet's carcass is not a part of the destruction world, so its doors and
  drawers are held by the floor the furniture stands on (the storey's slab, or the ground on the ground floor) until the carcass is a part: today they come off when the
  hinge or slide breaks or the floor goes, not when the carcass does.
- **Spall decal and rebar cage** come from the destruction renderer (decals on hits, instanced bars when the concrete is exposed).
- `house.damage(id, point, type, amount)` keeps the legacy behaviour (hp of the part, `onDamage`) and becomes a hit in the world.

## Buried pipes and craters

`createHouseBuriedPipes(THREE, house.group)` reads the sewer (NBR 8160: branches at 0.25 m, the collector falling 1 % to the inspection box at the front of the lot) and the rain pipes (NBR 10844: 0.3 m at the sand box, falling to the kerb)
of a house built with its construction stages, as `PipePiece`s of `game-urban`. `crater({ x, z, radius, depth }, { isRaining })` asks the street's rule (`breachOf`): a pipe whose top the bowl reaches is drawn in the hole, one it gets down to the centre line of
breaks there (a gap) and leaks (`leakOfPipe`: sewage runs, the rain pipe only in the rain). Nothing is drawn until a bowl reaches a pipe. The houses area wires it to the host's `onCrater` and `addTap`.

## Floor navigator

`createFloorNavigator()` is the team's AndaresSDK: a 10 cm grid per floor, stairs with banisters and U-turns, path fields, occlusion of the floors above.

```ts
import { createFloorNavigator, navigationDefOf, bindNavigator } from '@adatechnology/game-floorplan-three'

const navigator = createFloorNavigator()
navigator.register(navigationDefOf(house, { id: 'home', own: true })) // heights, wall colliders, flights, floor groups
const binding = bindNavigator(navigator, 'home', house) // wall stage 2 opens cells; a wall or slab that falls changes the grid
navigator.blocked(x, z, floor) // 1 blocked, 0 free, -1 use the ground grid
```

`createHouseNavObstacles(houses)` is what the houses put on the ground for a walker's grid (a `NavObstacleSource` of `game-contracts`, written into the horde's grid by
`bindNavObstacles` of `game-crowd`): the ground-floor walls, lot walls, fences, barricade boards and the doors and gates, in the world. Route the renderer's `onCollider`
to `colliderChanged` and a door or gate that opens comes out of `changes()`; a wall the destruction cuts comes out in what stands of it (`breach.standing`).

## Injected, never read from globals

| Option | What |
|---|---|
| `fleet` | cars (`game-vehicles-fleet`) |
| `reflector` | `THREE.Reflector` for the mirrors |
| `props` | `game-props3d` (default: the package's dependency) |
| `interactives` | `{ GameInteractables, GameInteractablesHousehold, GameInteractablesThree, adapter?, adapterOptions? }`: the interactable kit in place of the static furniture. The adapter (plan to kit objects) is `@adatechnology/game-floorplan-interactables` by default; `adapter` injects a game's own (an object with `plan`/`add`/`createWorld`/`blockedOf`, or a factory with `create()`), `adapterOptions` goes to `create()` (registries, `seedKey`, texts). |
| `vegetation` | `{ GameVegetation: { ...core, ...three }, GameVegetationSpecies }`. The species pack is required for a plan with plants (`{ GameVegetationSpecies: defaultVegetationSpecies() }` of `game-kit-defaults`); without it the build throws `MissingVegetationSpeciesError` naming the option: the house never draws a plant of its own nor leaves one out. `GameVegetation` defaults to the package's `game-vegetation`. |
| `textures`, `atlas`, `materials` | the app's replacements |
| `seedKey` | maps an id of the plan to the key its seeded draws use (to reproduce a scene drawn with other ids) |

Everything the house says to the player (prompts, messages) is in `locales` (`en`, `pt-BR`).

## Geometry

The kernel's three is `shapeGeometries(THREE)` of `@adatechnology/game-shapes-three`: the primitive templates the accumulator copies (box,
cylinders of 12 and 6 sides, the open cone, sphere, plane), the breach units, the fragments, the mirrors and the test area's specimens are made
by game-shapes, bit-identical to three's (`tests/exact-golden.test.ts`) and cached by parameters across renderers. The accumulator itself (one
mesh per group and material) keeps its own arithmetic: its transform, normals and world-projected uvs are not three's matrix order, so moving
it onto the core bake would change bytes (see the T9 design, §7.3).

## Build

`dist/index.js` (ESM, three.js and the other packages external), `dist/index.d.ts`, and `dist/index.global.js` exposing `GameFloorplanThree` (three.js is the page's own `THREE`).

See `.claude/skills/kit-casas/references/game-floorplan-three.md` for the API and `MIGRATION.md` for the Portuguese names the Visor de casas 3D used.

## Em português

Desenho em three.js das plantas do `game-floorplan`: porte literal do `Casa3DSDK` (Visor de casas 3D) e do `AndaresSDK` (navegação por andares). Paredes, portas, janelas,
pisos, lajes, escadas, telhado, calhas, lote, móveis, luzes, espelhos e carros; cada peça sabe a faixa de vértices que ocupa na malha fundida para a destruição
(fratura, colapso, fileiras de tijolo no LOD 0, decalque de lascamento e armadura aparente). Os pacotes (frota, interativos, vegetação, espelho) são injetados. Os
textos vêm de `locales` (`en`, `pt-BR`).

## Effect lights in the rooms

With a `LightBudget` (`host.lights`), the room lights of `lighting({ budget })` keep their slots and their masks. The lights of effects (a blast, a fire, a flare) hold the other slots: `renderer.effectLights({ budget }).update(houses)`, once a frame after the budget's `present`, points the mask of each lit one at the room where its point is, and at the rooms either side of an open door or window within 2.5 m of it, so a grenade lights the room it goes off in and not the next one. A light whose point is in no room (a street lamp, a fire in the yard) is an outdoor light: it lights the outside of the houses and, inside, only the rooms behind an outer window or open outer door that faces it, within its reach; walls, roofs and closed doors keep it out (`update(houses, camera)`: the camera orders the houses whose interiors it stays out of, 32 room boxes at most). Only the room lamps of `lighting()` add the faint fill to the faces turned away from them. `effectLights` gives the house materials the mask itself, with or without `lighting()`. `lighting()` does this by itself for the slots it does not lease. The renderer option `effectLightsIndoors: false` brings back the old behaviour (an effect light reaches no house surface). The houses area has a layer `room_lights` that turns the house's own lamps on with these masks.

### A street that brings its own poles (`serviceFrom`)

`renderer.build(plan, { serviceFrom: [u, y, v] })`, for a plan generated with `streetPoles: true`: the point of the house's frame where the service drop leaves the street's pole. The house then draws
no grid poles of its own (no neighbouring poles 22 m away, no grid wires): one drop sags from that point to `serviceEntrance.drop[0]` (the entrance post's head, or the facade over the meter),
held by the ground at the street's end. Without it the house draws its own pole, the two neighbours and the grid, as before.

A plan generated with `street: 'network'` (`serviceEntrance.street`) is on a street whose utility network (`game-urban/networks`) brings the poles: the house never draws a
neighbouring pole nor the grid, with or without `serviceFrom` (give it the start of the network's `service_drop` to the lot). Its entrance is the meter post (padrão, 6 m) or, with no
front yard, a mast up the facade; with the interactables kit the kit draws the post (`service_entrance`, one object) and the house does not. In this mode `house.electrical.pole` is
that meter post, not the utility's pole.


### The works around the houses in the test area (`FloorplanTestOptions.site`)

`createFloorplanTestModule({ site })` takes an `AreaSite` (`@adatechnology/game-floorplan-three/testing`): the works around the houses, staged in the same sequence as the house's own nine construction levels (one control, one reveal): its
`before` stages come first, the house's levels follow (the house is not on the lot until they come), its `after` stages end the sequence. The examples' street (`examples/floorplan-test-area/src/street`, `?street=1`) is one: trenches and buried
networks, backfill and base, asphalt with kerb, inlets and covers, sidewalk with planting beds and trees, poles with the overhead lines; then the house; then its connections. With a site the plans are generated for a street with a utility network.
