# @adatechnology/game-shapes

The kit's single 3D generator. A shape is a JSON document (primitives, extrusions, lathes, a cheap boolean, transforms, groups, named parts,
materials by id, LOD rules, instancing hints); `generate` turns it into typed-array buffers per material, ready for one draw call each. No
renderer, no dependency: it runs the same in a page, a Web Worker or Node, and the same input always gives the same bytes.

Every generator is a line-by-line port of three.js r160's (`BoxGeometry`, `CylinderGeometry`, `ConeGeometry`, `SphereGeometry`,
`PlaneGeometry`, `CircleGeometry`, `RingGeometry`, `LatheGeometry`, `TorusGeometry`, `ExtrudeGeometry` for straight outlines), and baking uses
three's matrix arithmetic in three's order, so the arrays are **bit-identical** to what three builds. That is what lets the kit's packages move
their builders here without any scene golden changing. `@adatechnology/game-shapes-three` turns the buffers into meshes.

Design and rules: `specs/001-migracao-entregas-dos-times/design/T9-game-shapes-e-desempenho.md`.

## Install

```sh
pnpm add @adatechnology/game-shapes
```

Browser without a bundler (the global is `GameShapes`):

```html
<script src="https://unpkg.com/@adatechnology/game-shapes/dist/index.global.js"></script>
```

## Usage

```ts
import { generate, type ShapeSchema } from '@adatechnology/game-shapes'

const stool: ShapeSchema = {
  version: 1,
  name: 'stool',
  materials: { wood: { color: 0x8a643c, roughness: 0.8 }, metal: { roughness: 0.35, metalness: 0.7 } },
  root: {
    kind: 'group',
    children: [
      { kind: 'cylinder', name: 'seat', material: 'wood', color: 0x8a643c, radiusTop: 0.18, radiusBottom: 0.18, height: 0.04, radialSegments: 16, position: [0, 0.46, 0] },
      // the same leg three times: an instancing hint
      { kind: 'cylinder', material: 'metal', color: 0x9a9ea2, radiusTop: 0.012, radiusBottom: 0.012, height: 0.44, radialSegments: 6, position: [0.12, 0.22, 0],
        instances: [{ heading: 0 }, { heading: 2.094 }, { heading: 4.189 }] },
      { kind: 'group', part: 'lid', position: [0, 0.48, 0], children: [{ kind: 'box', size: [0.1, 0.01, 0.1], material: 'wood' }] },
      { kind: 'point', name: 'sit', position: [0, 0.5, 0], data: { seat: true } },
    ],
  },
  lod: [{ distance: 12, detail: 0.5, minSize: 0.02 }],
  cullDistance: 40,
}

const buffers = generate(stool, { seed: 1 })
buffers.levels[0].batches // [{ material: 'wood', part: null, positions, normals, uvs, colors, indices, ranges, bounds }, { material: 'wood', part: 'lid', ... }]
buffers.levels[0].instanced // [{ material: 'metal', geometry, matrices (16 per copy), count: 3 }]
buffers.parts // [{ id: 'lid', position: [0, 0.48, 0], matrix }]
buffers.points // [{ name: 'sit', part: null, position: [0, 0.5, 0], data: { seat: true } }]
buffers.stats // { vertices, triangles, batches, instances, primitives }
```

One primitive on its own, not baked (exactly three's arrays, from a shared template cache):

```ts
import { buildPrimitive } from '@adatechnology/game-shapes'
const cylinder = buildPrimitive({ kind: 'cylinder', radiusTop: 0.5, radiusBottom: 0.35, height: 1, radialSegments: 14 })
cylinder.type // 'CylinderGeometry'
```

## Nodes

Common fields: `name` (named range in `ranges`), `part` (a movable part: its transform is the pivot, relative to the root; its children are baked
in the part's space), `material` (id, inherited), `color` (`0xRRGGBB` or `'#rrggbb'`, inherited), `uv` (atlas cell `{ u0, v0, u1, v1 }`),
`position` / `rotation` / `rotationOrder` / `scale` (three's `Object3D` composition, order `XYZ` by default), or `heading` + `position` (a rotation
about +y built as a rotation matrix), or `matrix` (16 numbers, column-major), `instances` (draw the node once per entry), `minDetail` (LOD), `tags`.

| Kind | Parameters (defaults are three's) |
|---|---|
| `group` | `children` |
| `box` | `size: [w, h, d]`, `segments` |
| `cylinder` | `radiusTop`, `radiusBottom`, `height`, `radialSegments`, `heightSegments`, `openEnded`, `thetaStart`, `thetaLength` |
| `cone` | `radius`, `height`, `radialSegments`, `heightSegments`, `openEnded`, `thetaStart`, `thetaLength` |
| `sphere` | `radius`, `widthSegments`, `heightSegments`, `phiStart`, `phiLength`, `thetaStart`, `thetaLength` |
| `plane` | `width`, `height`, `widthSegments`, `heightSegments` |
| `circle`, `ring` | as three's `CircleGeometry`, `RingGeometry` |
| `lathe` | `points: [[x, y], ...]`, `segments`, `phiStart`, `phiLength` |
| `torus` | `radius`, `tube`, `radialSegments`, `tubularSegments`, `arc` |
| `extrude` | `shape: { outer, holes? }` (straight edges), `depth`, `steps`, `bevel: false \| { thickness, size, offset, segments }` |
| `difference` | `size`, `subtract: [{ min: [x, y], max: [x, y] }]`: a box minus prisms through it along z (walls with windows and doors) |
| `mesh` | `positions`, `normals?` (computed when missing), `uvs?`, `indices?` |
| `point` | `data`: an anchor reported in `points` |
| `custom` | `generator`, `params`: a function registered with `registerGenerator(name, (params, { random, seed, detail, path }) => node)` |

The JSON Schema ships as `@adatechnology/game-shapes/schema.json` (`SHAPE_SCHEMA`); `validateShape(doc)` checks the same rules without a schema
engine and returns one message per problem with its path; `generate` throws on an invalid shape (pass `validate: false` to skip the check).

## Options

| Option | Meaning |
|---|---|
| `seed` | Seed of custom generators (each node gets its own stream from seed, generator and node path) |
| `colors` | `'linear'` (three's working space, default), `'srgb'` or `'none'` |
| `indexed` | `false` for non-indexed batches |
| `materials`, `fallbackMaterial` | Material ids the host draws; any other id becomes the fallback |
| `materialAlias` | `{ metal: 'plain' }`: ids that share a draw (as when two ids share one material instance) |
| `instancing: { minCount }` | Instance identical leaf primitives repeated at least `minCount` times (off by default) |
| `levels` | Only these level indices |
| `generators` | Custom generators for this call only |
| `solids` | Each batch lists the solids it was baked from (`batch.solids`, see below). Off by default: without it the output is the same bytes |

## Solids: what a physics engine holds the piece by

With `solids: true` every `ShapeBatch` has `solids`: one `ShapeSolid` per primitive baked into it, in the order they were, in the batch's space.

```ts
{ kind: 'box', center: [x, y, z], half: [hx, hy, hz], rotation: [qx, qy, qz, qw], vertexStart: 0, vertexCount: 24 }
```

It is the primitive's own box carried by the node's transform, turned as it was drawn. A box is the box. A cylinder, a cone or a sphere is the box around
**that one** primitive (2r x h x 2r): four legs are four solids, never the box around them and the air between them. A transform that shears has no such box:
the solid is then the box around it along the batch's axes, marked `fitted`. `vertexStart` and `vertexCount` say which vertices of the batch the primitive
added.

A collision made from this list needs no vertex read back, and cannot take the air inside a hollow thing for solid (spec 019). The mesh api of
`@adatechnology/game-interactables-three` puts it in `mesh.userData.solids`, and `@adatechnology/game-destruction-three` holds the mesh by it.

## Buffers

`ShapeBuffers = { key, levels: [{ distance, detail, batches, instanced }], parts, points, materials, cullDistance, stats }`. A batch is one
(part, material): `positions`, `normals`, `uvs` (`Float32Array`), `colors`, `indices` (`Uint16Array`, `Uint32Array` above 65 535 vertices),
`ranges` and `bounds`. Batches come in the order of first use, the static body first. Every array owns its buffer: `transferablesOf(buffers)`
lists them for `postMessage`; cached results are shared and read-only (`cloneBuffers` before deforming). `shapeKey(schema, options)` is the
64-bit cache key; `mergeTransformed(pieces)` is three's `toNonIndexed` + `applyMatrix4` + join, for merging existing geometry.

## Cache and workers

The pool hands its jobs to the game's worker coordinator (`@adatechnology/game-workers`, CLAUDE.md §14) as the `shapes.generate` kind
(`shapesGenerateKind`, lane `build`): one set of workers for the whole game, each job by its priority among the game's other work.

```ts
import { createShapeCache, createShapePool } from '@adatechnology/game-shapes'
import { createKitWorkers } from '@adatechnology/game-kit-defaults' // the kit's coordinator, shapes.generate included

const workers = createKitWorkers()
const cache = createShapeCache({ maxEntries: 512, maxBytes: 128 * 1024 * 1024 }) // LRU by shapeKey, counted in bytes of the arrays
const pool = createShapePool({ workers, cache })
const house = await pool.generateMany(rooms.map((schema) => ({ schema, options: { seed } })))

// a game with a worker file of its own lists the kind there, with its custom generators registered globally
import { installWorkerHost } from '@adatechnology/game-workers'
import { registerGenerator } from '@adatechnology/game-shapes'
import { shapesGenerateKind } from '@adatechnology/game-shapes/worker-kinds'
registerGenerator('my.rocks', rocks)
installWorkerHost(self, [shapesGenerateKind /* , the game's other kinds */])
```

- A cache hit resolves at once; a key already in flight shares its promise; otherwise the job goes to the coordinator and every array comes
  back transferred (zero copy), normals made in the same kernel. The result is shared: read-only.
- A job a worker cannot make (a custom generator it does not know) is made in the calling thread with the same bytes; a job whose options
  carry `generators` (functions) always runs there. With no workers (`workers: 0`) every job runs there, with the same cache and sharing.
- A worker result is byte-equal to `generate` in the calling thread for the same key (tests with `worker_threads`, and in the test room:
  `examples/test-room/shots/shapes-coordinator.png`).
- Legacy, before the coordinator: `size` and `spawn` give the pool workers of its own running `installShapeWorker`
  (`@adatechnology/game-shapes/worker`). They still work; with `workers` they are ignored.

## LOD and instancing

A `lod` rule `{ distance, detail, minSize?, minSegments? }` regenerates the tree with round segment counts times `detail` (never below
`minSegments`, default 3), leaves out nodes with `minDetail > detail` and leaves smaller than `minSize`, and bakes the parts at rest into the
static body. Instance a node when the same geometry repeats tens of times or is placed at run time; merge when copies are few or coloured per
vertex.

## Generators by instance

`createShapes({ packs, patch, remove })` makes a set of generators of its own. `packs` is a list of objects `{ [name]: ShapeGenerator }` (`[{ 'my.stones': stones }]`); later packs replace earlier ones with the same name.
`patch` replaces a generator by name, `remove` lists names to take out. `shapes.generate` looks custom nodes up in that set only. For a pool use `createShapePool({ generators: shapes.record(), isolatedGenerators: true })`: its jobs then run in the calling thread and never see the global registry.

## Subdivision (Catmull-Clark)

`catmullClarkStep(quads, count)` is one level of Catmull-Clark over a quad mesh (four vertex indices per face; every edge in one face, a border, or in two with opposite directions). It is pure geometry: no renderer, typed arrays only,
the same input gives the same bytes. The result is a **stencil**: a sparse linear map from the old vertices to the new ones that depends on the connectivity only (`stencil.offsets/sources/weights`, row r = new vertex r), plus the next level's quads and
`edgePoint(a, b)`, `facePoint(f)`, `faceOf(a, b)` to find the new vertices. `applyStencil(stencil, positions, out?)` subdivides any cage of that topology (x, y, z per vertex) with a sparse product, so a body builder pays for the stencil once per
topology and for a product per body. `refineGrid(grid, step)` follows a structured grid of vertex indices (rows by periodic columns) through a level (2R - 1 rows by 2C columns).

Rules: face point = average of the corners; interior edge point = average of its two ends and the two face points beside it (a border edge: its middle); interior vertex of valence n = (Q + 2R + (n - 3) V) / n; border vertex = (E1 + 6 V + E2) / 8.

`catmullClarkLimit(quads, count, positions)` gives the **limit surface** of a quad mesh: each vertex at the place it ends up if subdivided without end (interior: (n^2 V + 4 sum E + sum F) / (n (n + 5)); border: (E1 + 4 V + E2) / 6) and its unit limit normal (the tangents are the first Fourier mode of the subdivision matrix, so it is exact at a vertex of any valence; NaN on the border, which has no cross-border tangent here). The limit of a vertex does not change when the mesh is subdivided: it is the way to measure a shape without measuring the resolution it was cut into quads at (a column of grid, the dihedral of one edge).
New vertices come in the order: the old ones (vertex points keep their index), one per edge, one per face. Extraordinary vertices (valence other than 4) are G1; elsewhere the limit surface is C2.

The stencil of a fixed topology is data: `packStencil` / `unpackStencil` turn it into base64 text and back, bit for bit, so a package can generate it in a build step, commit the result and never compute it at run time (the lower trunk of the
mannequin, `game-characters-three`, does: `pnpm --filter @adatechnology/game-characters-three gen:pelvis-stencils`).

## Português

Gerador único de 3D do kit: forma em JSON vira buffers por material, puro, por semente, pronto para worker e cache. Os geradores são portes linha a
linha do three r160 e o resultado é igual bit a bit, por isso os pacotes migram sem mudar nenhum golden de cena. O desenho em three.js fica no
`@adatechnology/game-shapes-three`. O `createShapePool({ workers })` gera nos workers do coordenador do jogo (categoria `shapes.generate`; o `size`/`spawn` antigo continua como legado) e o `createShapeCache` guarda
os resultados por chave.
