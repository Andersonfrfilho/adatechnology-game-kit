import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { createAnimalsThree } from '@adatechnology/game-animals-three'
import { createRng, skeleton as pureSkeleton } from '@adatechnology/game-characters'
import { bakeBody, buildInstancedBody, createBestBuilder, createMannequin, createPersonBuilder, HAIR_CUTS, mannequinGpu } from '@adatechnology/game-characters-three'
import { mannequinGridOf, mannequinMeasuresOf, mannequinRowOf } from '@adatechnology/game-characters-three/testing'
import { getAgePreset } from '@adatechnology/game-characters-people'
import { UNDEAD_TYPES } from '@adatechnology/game-characters-undead'
import { SPECIES } from '@adatechnology/game-animals-species'
import { engine as floorplanEngine } from '@adatechnology/game-floorplan'
import { register as registerCommercial } from '@adatechnology/game-floorplan-commercial'
import { register as registerResidential } from '@adatechnology/game-floorplan-residential'
import { register as registerStructure } from '@adatechnology/game-floorplan-structure'
import { create as createHouseRenderer } from '@adatechnology/game-floorplan-three'
import { createHousehold } from '@adatechnology/game-interactables-household'
import { createMeshApi } from '@adatechnology/game-interactables-three'
import { createGoodsItems } from '@adatechnology/game-items-goods'
import { buildItem, SHAPES, SHIPPED_MODELS } from '@adatechnology/game-items-three'
import { create as createProps, TYPE_DEFS } from '@adatechnology/game-props3d'
import { buildPrimitive, clearTemplateCache, generate } from '@adatechnology/game-shapes'
import type { PrimitiveNode, ShapeSchema } from '@adatechnology/game-shapes'
import { shapeGeometries } from '@adatechnology/game-shapes-three'
import { createVehicleKit } from '@adatechnology/game-vehicles'
import { fleetGroups, installFleet } from '@adatechnology/game-vehicles-fleet'
import { createVehiclesThree } from '@adatechnology/game-vehicles-three'
import { defaultVegetationSpecies, defaultVehicleFleet } from '@adatechnology/game-kit-defaults'
import { createUrban } from '@adatechnology/game-urban'
import type { UrbanBuilder } from '@adatechnology/game-urban'
import { generateNetworks } from '@adatechnology/game-urban/networks'
import { createStreetRunoff, createUrbanThree } from '@adatechnology/game-urban-three'
import * as GameVegetation from '@adatechnology/game-vegetation'
import * as GameVegetationAdapter from '@adatechnology/game-vegetation/three'
import * as GameVegetationSpecies from '@adatechnology/game-vegetation-species'
import { createNursery, createVegetationTestModule } from '@adatechnology/game-vegetation-three/testing'
import { buildShieldModel, buildWeaponModelById, MODEL_ENTRIES } from '@adatechnology/game-weapons-three'
import * as THREE from 'three'

import type { BenchEntry } from './timing'

/** A canvas 2d context and document that accept everything and do nothing (the props atlas and the coat and vehicle textures draw on canvases). */
function stubDocument(): Document {
  const gradient = { addColorStop() {} }
  const target: Record<string, unknown> = {
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    createPattern: () => ({}),
    createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (_x: number, _y: number, w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    measureText: (t: string) => ({ width: String(t).length * 6 }),
  }
  const ctx = new Proxy(target, { get: (t, k) => (typeof k === 'symbol' ? undefined : k in t ? t[k] : () => {}), set: () => true })
  const canvas = (): unknown => ({ width: 0, height: 0, style: {}, getContext: () => ctx, addEventListener() {}, tagName: 'CANVAS' })
  return { createElement: canvas, createElementNS: (_ns: string, _tag: string) => canvas() } as unknown as Document
}

/** The light vehicles the bench builds (fused from the full build: the slowest builders of the kit, so only a few). */
export const BENCH_VEHICLES = ['compact_hatch', 'midsize_pickup', 'sport_bike'] as const

/** The game-shapes generators, each through the template cache (cleared) and the bake of one schema. */
const GENERATOR_NODES: Record<string, PrimitiveNode> = {
  box: { kind: 'box', size: [1, 2, 3], segments: [2, 3, 4] },
  cylinder: { kind: 'cylinder', radiusTop: 0.3, radiusBottom: 0.5, height: 1, radialSegments: 32, heightSegments: 4 },
  sphere: { kind: 'sphere', radius: 0.5, widthSegments: 32, heightSegments: 16 },
  torus: { kind: 'torus', radius: 0.4, tube: 0.05, radialSegments: 12, tubularSegments: 48 },
  lathe: { kind: 'lathe', points: [[0, -0.5], [0.3, -0.5], [0.35, -0.2], [0.2, 0.3], [0.1, 0.5], [0, 0.5]], segments: 32 },
  extrude: { kind: 'extrude', shape: { outer: [[0, 0], [0.42, -0.16], [0.5, 0.05], [0.48, 0.3], [0.4, 0.42], [0, 0.22]], holes: [[[0.1, 0.05], [0.2, 0.05], [0.2, 0.15], [0.1, 0.15]]] }, depth: 0.07, bevel: { thickness: 0.015, size: 0.015, segments: 3 } },
}

/** A cabinet of a few dozen primitives and one moving part: the cost of `generate` itself (bake, merge, ranges). */
const CABINET: ShapeSchema = {
  version: 1,
  name: 'bench-cabinet',
  root: {
    kind: 'group',
    children: [
      ...Array.from({ length: 24 }, (_, i) => ({ kind: 'box' as const, size: [0.9, 0.02, 0.4] as [number, number, number], position: [0, 0.1 + i * 0.08, 0] as [number, number, number], material: i % 2 ? 'wood' : 'plain' })),
      ...Array.from({ length: 8 }, (_, i) => ({ kind: 'cylinder' as const, radiusTop: 0.015, radiusBottom: 0.015, height: 0.12, radialSegments: 12, position: [-0.4 + i * 0.11, 2, 0.21] as [number, number, number], material: 'metal' })),
      { kind: 'group', part: 'door', position: [0.45, 0, 0.2], children: [{ kind: 'box', size: [0.9, 2, 0.02], position: [-0.45, 1, 0], material: 'wood' }, { kind: 'sphere', radius: 0.03, widthSegments: 12, heightSegments: 8, position: [-0.85, 1, 0.03], material: 'metal' }] },
    ],
  },
  lod: [{ distance: 12, detail: 0.5 }],
}

export interface EntryOptions {
  /** Keep only the entries whose id contains this. */
  readonly filter?: string
}

/**
 * The builders only the cost census builds (`--cost`): too slow to time, built once to be counted. The rest of the fleet at the quality the bench times its three
 * (`BENCH_VEHICLES`), and the mannequin's anatomy levels.
 */
export function costOnlyEntries(options: EntryOptions = {}): BenchEntry[] {
  const document = stubDocument()
  const vehicleKit = createVehicleKit({ THREE, document, locale: 'en' })
  installFleet(vehicleKit)
  const vehicles = createVehiclesThree(THREE, { kit: vehicleKit, fleet: defaultVehicleFleet() })
  const timed = new Set<string>(BENCH_VEHICLES)
  const keys: string[] = Object.values(fleetGroups).flat()
  const entries = keys.filter((key) => !timed.has(key)).map((key): BenchEntry => ({ id: `vehicles/${key}:lite`, run: () => vehicles.build(key, { quality: 'lite', seed: 7 }) }))
  // the mannequin's anatomy levels (spec 027): the BodyParts3D bones registered on the body, under the see-through skin, under the muscles (one skinned mesh), with the organs (one skinned mesh) or alone.
  // Counted, not timed (each builds the whole body and its anatomy); the asset is preloaded by the CLI, so the level builds in the run
  const childPreset = getAgePreset('child')
  if (!childPreset) throw new Error('shapes-bench: the people catalogue has no child age preset')
  const mannequinRow = mannequinRowOf(childPreset)
  for (const id of ['child', 'average_f', 'average_m', 'full_f'] as const) {
    const body = mannequinRow.find((b) => b.id === id)!
    const skeleton = pureSkeleton.buildSkeleton(pureSkeleton.bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build, muscularity: body.muscularity }))
    for (const level of ['skin_translucent', 'muscles', 'organs', 'skeleton'] as const)
      entries.push({
        id: `characters/mannequin:${id}:${level}`,
        run: () => {
          const mannequin = createMannequin(skeleton, { THREE })
          mannequin.setLevel(level)
          return mannequin.root
        },
      })
  }
  const { filter } = options
  return filter ? entries.filter((e) => e.id.includes(filter)) : entries
}

/** Every builder the bench knows, in a stable order. */
export function benchEntries(options: EntryOptions = {}): BenchEntry[] {
  const document = stubDocument()
  const entries: BenchEntry[] = []

  // props3d: the 57 builders, drawn through the interactables mesh api (what the house and the test room use)
  const props = createProps(undefined, { document })
  for (const def of TYPE_DEFS) {
    const item = { w: def.w, d: def.d, h: def.h, seed: 'bench' }
    entries.push({
      id: `props3d/${def.id}`,
      run: () => {
        const mesh = createMeshApi(THREE)
        props.builders[def.id](item, mesh.api as never)
        return mesh.finish()
      },
    })
  }

  // household: the 51 types, the same mesh api
  const household = createHousehold({ region: 'br', locale: 'en' })
  for (const type of household.types) {
    entries.push({
      id: `household/${type.id}`,
      run: () => {
        const mesh = createMeshApi(THREE)
        const spec = household.build(type.id, { seed: 3 }, mesh.api)
        return mesh.finish(spec)
      },
    })
  }

  // items: the 24 models of the showcase and the 25 simple shapes
  const goods = createGoodsItems()
  const GAME_ONLY: Record<string, readonly [number, number, number]> = { survivor_diary: [0.16154, 0.21, 0.05452] }
  for (const { entry } of SHIPPED_MODELS) {
    const size = (GAME_ONLY[entry.id] ?? goods.get(entry.id).size) as [number, number, number]
    entries.push({ id: `items/model:${entry.id}`, run: () => buildItem(THREE, { id: entry.id, category: 'x', size, model: entry.id }) })
  }
  for (const shape of SHAPES) {
    entries.push({ id: `items/shape:${shape}`, run: () => buildItem(THREE, { id: shape, category: 'x', size: [0.3, 0.2, 0.12], shape }) })
  }

  // weapons: every model of models.json
  entries.push({ id: 'weapons/ballistic_shield', run: () => buildShieldModel(THREE) })
  for (const id of Object.keys(MODEL_ENTRIES)) entries.push({ id: `weapons/${id}`, run: () => buildWeaponModelById(THREE, id) })

  // animals: the 13 species (the kit makes its coat textures once; the build is the geometry)
  const animals = createAnimalsThree(THREE, { document })
  for (const species of SPECIES) entries.push({ id: `animals/${species.id}`, run: () => animals.build(species, { phase: 0 }) })

  // vehicles: a few, light quality
  const vehicleKit = createVehicleKit({ THREE, document, locale: 'en' })
  installFleet(vehicleKit)
  const vehicles = createVehiclesThree(THREE, { kit: vehicleKit, fleet: defaultVehicleFleet() })
  for (const key of BENCH_VEHICLES) entries.push({ id: `vehicles/${key}:lite`, run: () => vehicles.build(key, { quality: 'lite', seed: 7 }) })

  // characters: the first 12 people of the Retratos, the 13 Bestiário bodies (decay 1, full detail), three bakes, the instanced body and four mannequins
  const people = JSON.parse(readFileSync(fileURLToPath(new URL('../../../specs/001-migracao-entregas-dos-times/game-slice/characters/people.json', import.meta.url)), 'utf8')) as Array<Record<string, unknown>>
  const createCanvas = (): HTMLCanvasElement => document.createElement('canvas') as HTMLCanvasElement
  for (const person of people.slice(0, 12)) {
    entries.push({ id: `characters/person:${String(person.id)}`, run: () => createPersonBuilder(THREE, { random: createRng(77), createCanvas }).buildPerson(person, false) })
  }
  const cards = UNDEAD_TYPES.map((type) => ({ name: type.name['pt-BR'], eye: Number.parseInt(type.eye.color, 16) }))
  const best = createBestBuilder(THREE, { types: cards, random: () => 0.5 })
  for (const card of cards) {
    entries.push({
      id: `characters/best:${card.name}`,
      run: () => {
        best.setLOD(1)
        return best.build({ type: card.name, decay: 1, seed: 2 })
      },
    })
  }
  for (const card of cards.slice(0, 3)) {
    const builders = { buildBest: (spec: Record<string, unknown>, lod: number) => (best.setLOD(lod), best.build(spec)), topMaterial: () => best.topM() }
    entries.push({ id: `characters/bake:${card.name}`, run: () => bakeBody(THREE, builders as never, { type: card.name, decay: 1, seed: 3 }, 1) })
  }
  entries.push({ id: 'characters/instanced:8', run: () => buildInstancedBody(THREE, { segments: 8 }) })
  // the anatomical mannequin (spec 027): a child, the average woman and man and the fullest woman of the row (the skeleton built once; the bench is the drawing)
  const childPreset = getAgePreset('child')
  if (!childPreset) throw new Error('shapes-bench: the people catalogue has no child age preset')
  const mannequinRow = mannequinRowOf(childPreset)
  for (const id of ['child', 'average_f', 'average_m', 'full_f'] as const) {
    const body = mannequinRow.find((b) => b.id === id)!
    const skeleton = pureSkeleton.buildSkeleton(pureSkeleton.bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build, muscularity: body.muscularity }))
    entries.push({ id: `characters/mannequin:${id}`, run: () => createMannequin(skeleton, { THREE }).root })
    // every hair cut on the average woman: the shell is one mesh, so each cut adds one draw call
    if (id === 'average_f') for (const { id: hair } of HAIR_CUTS) entries.push({ id: `characters/mannequin:${id}:hair-${hair}`, run: () => createMannequin(skeleton, { THREE, hair }).root })
  }
  // the mannequin on the GPU (the horde): one body at each level of detail, its index over the bake's attributes and its surfaces (the bake once, kept for the skeleton)
  {
    const body = mannequinRow.find((b) => b.id === 'average_m')!
    const skeleton = pureSkeleton.buildSkeleton(pureSkeleton.bodyMeasuresOf({ stature: body.stature, sex: body.sex, age: body.age, build: body.build, muscularity: body.muscularity }))
    for (const level of [0, 1, 2, 3]) {
      entries.push({
        id: `characters/mannequin-gpu:average_m:level-${level}`,
        run: () => {
          const { baked } = mannequinGpu.bakedMannequinOf(THREE, skeleton, {})
          const batch = mannequinGpu.createSkinnedBatch(THREE, baked, 1)
          const mesh = batch.levels[level]!
          mesh.removeFromParent()
          mesh.visible = true
          if (level === 0) for (const child of [...mesh.children]) mesh.remove(child)
          return mesh
        },
      })
    }
  }
  // one body of each group the area added (short, adolescent, elder, android, weak): the same drawing on other measures, so the cost is read on one of each axis (the timed bench has 15 minutes, and
  // the rest of the grid shares these builders' geometry: the grid tests run on all of them)
  const GROUP_COST_BODIES: readonly string[] = ['short_f', 'teen_m', 'elder_f', 'android_m', 'weak_f']
  for (const body of mannequinGridOf(childPreset)) {
    if (!GROUP_COST_BODIES.includes(body.id)) continue
    const skeleton = pureSkeleton.buildSkeleton(mannequinMeasuresOf(body))
    entries.push({ id: `characters/mannequin:${body.id}`, run: () => createMannequin(skeleton, { THREE }).root })
  }

  // vegetation: the 18 plants of the module and the nursery planted (scenery, lot, colliders, walker)
  const vegetation = createVegetationTestModule({ GameVegetationSpecies, locale: 'en' })
  for (const item of vegetation.items('en')) entries.push({ id: `vegetation/${item.id}`, run: () => item.build(THREE) })
  const vegetationSdk = { ...GameVegetation, ...GameVegetationAdapter }
  entries.push({
    id: 'vegetation/nursery:1',
    run: () => {
      const nursery = createNursery(vegetationSdk as never, GameVegetationSpecies as never, THREE, vegetation.materials(THREE), new THREE.Group(), [0, 0])
      nursery.plant({ seed: 1, quality: 'high', lod: 0, condition: 'healthy', season: 'spring' } as never)
      nursery.showColliders(true)
      nursery.setWalker(true)
      return nursery.group
    },
  })

  // urban: poles, a block, props, the sample sheet of the ten neighbourhoods and the valley terrain (the scene is built once; the bench is the drawing)
  const urbanKit = createUrban()
  const urbanThree = createUrbanThree(THREE, { document: stubDocument() })
  const urbanScene = (run: (b: UrbanBuilder) => void): ReturnType<UrbanBuilder['scene']> => {
    const b = urbanKit.builder({ seed: 7, budget: 99 })
    run(b)
    return b.scene()
  }
  const urbanScenes: Record<string, ReturnType<UrbanBuilder['scene']>> = {
    'pole:concrete': urbanScene((b) => urbanKit.poles.get('concrete_arm').build(b, { x: 0, z: 0, dir: 1, on: true, transformer: true })),
    'pole:flood': urbanScene((b) => urbanKit.poles.get('flood_tower').build(b, { x: 0, z: 0, on: true })),
    block: urbanScene((b) => void urbanKit.block.fill(b, { cx: 30, cz: -20, size: 40, minHeight: 8, maxHeight: 20, k: 3, gap: 0.3, lit: 0.1 })),
    watchtower: urbanScene((b) => urbanKit.props.watchtower(b, 2, -3, true)),
    tent: urbanScene((b) => urbanKit.props.tent(b, 2, 3, 0.4, 6, 8)),
    patterns: urbanScene((b) => void urbanKit.neighbourhoods.composeSampleSheet(b, { ground: { color: 0x1e2124, size: 500 } })),
  }
  for (const [name, scene] of Object.entries(urbanScenes)) entries.push({ id: `urban/${name}`, run: () => urbanThree.draw(scene) })
  // a failing lamp drawn with its own blinking lens (flickerLenses), the way a night street draws it
  const urbanFlickering = createUrbanThree(THREE, { document: stubDocument(), flickerLenses: true })
  const failingPole = urbanScene((b) => urbanKit.poles.get('concrete_arm').build(b, { x: 0, z: 0, dir: 1, on: true, flicker: true }))
  entries.push({ id: 'urban/pole:concrete-failing', run: () => urbanFlickering.draw(failingPole) })
  // the aerial networks of a periphery street with a corner (13 poles, a transformer, a telecom bundle with its splice, drops to six lots), at night with failing lamps
  const networkCut = generateNetworks({
    plan: { id: 'network_bench', scale: 'town', size: [240, 240], districts: [{ id: 'periphery', kind: 'residential_popular', rect: [-120, -120, 120, 120] }], lines: [{ id: 'main_street', kind: 'street', width: 10, points: [[-110, 0], [110, 0]] }, { id: 'side_street', kind: 'street', width: 10, points: [[60, 0], [60, 110]] }] },
    lots: [10, 22, 34].flatMap((x) => [{ id: `north_${x}`, rect: [x, -32.5, x + 12, -7.5] as const }, { id: `south_${x}`, rect: [x, 7.5, x + 12, 32.5] as const }]),
    seed: 5,
  })
  entries.push({ id: 'urban/networks', run: () => urbanFlickering.drawNetworks(networkCut.networks, { isNight: true, lamps: { lit: 0.7, flicker: 0.3 }, surfaceAt: networkCut.surfaceAt }) })
  // the same street's buried networks where they show (covers, grates, hydrants, wing walls, the boxes of each lot) and under the ground (pipes and pits)
  entries.push({ id: 'urban/network-surface', run: () => urbanFlickering.drawNetworkSurface(networkCut.networks, { surfaceAt: networkCut.surfaceAt }) })
  entries.push({ id: 'urban/network-buried', run: () => urbanFlickering.drawBuriedNetworks(networkCut.networks, { surfaceAt: networkCut.surfaceAt }) })
  // the same street with its power underground (from the feed at the map's edge): light columns at night, box lids and pad transformers, the duct bank and its laterals
  const undergroundCut = generateNetworks({
    plan: { id: 'network_bench_underground', scale: 'town', size: [240, 240], districts: [{ id: 'periphery', kind: 'residential_popular', rect: [-120, -120, 120, 120] }], lines: [{ id: 'main_street', kind: 'street', width: 10, points: [[-118, 0], [110, 0]] }, { id: 'side_street', kind: 'street', width: 10, points: [[60, 0], [60, 110]] }] },
    lots: [10, 22, 34].flatMap((x) => [{ id: `north_${x}`, rect: [x, -32.5, x + 12, -7.5] as const }, { id: `south_${x}`, rect: [x, 7.5, x + 12, 32.5] as const }]),
    seed: 5,
    power: { default: 'underground' },
  })
  entries.push({ id: 'urban/networks-underground', run: () => urbanFlickering.drawNetworks(undergroundCut.networks, { isNight: true, lamps: { lit: 0.7, flicker: 0.3 }, surfaceAt: undergroundCut.surfaceAt }) })
  entries.push({ id: 'urban/network-surface-underground', run: () => urbanFlickering.drawNetworkSurface(undergroundCut.networks, { surfaceAt: undergroundCut.surfaceAt }) })
  entries.push({ id: 'urban/network-buried-underground', run: () => urbanFlickering.drawBuriedNetworks(undergroundCut.networks, { surfaceAt: undergroundCut.surfaceAt }) })

  // the rain on an 80 m street after a minute of heavy rain: the water of both gutters (one mesh), the pour into the grates and the downspout's splash (one cloud), the sidewalk's sheet and the wet paving
  entries.push({
    id: 'urban/runoff',
    run: () => {
      const runoff = createStreetRunoff({ THREE, scene: new THREE.Group(), frame: { x0: 0, x1: 80, axisZ: 0, halfRoad: 5, sidewalk: 1.8 }, inlets: [[20.5, -5.2], [60.5, 5.2]], downspouts: [{ at: [30, -6], area: 70 }] })
      for (let t = 0; t < 60; t += 0.25) runoff.step(0.25, 40, 1, 1)
      return runoff.drawn.root
    },
  })

  // houses: the seven typologies of the Visor (seed 3, full quality), the plan drawn once; the bench is the house renderer
  registerResidential(floorplanEngine)
  registerCommercial(floorplanEngine)
  registerStructure(floorplanEngine)
  const houseRenderer = createHouseRenderer(THREE, { document, vegetation: { GameVegetationSpecies: defaultVegetationSpecies() } })
  for (const template of ['single_storey_a', 'apartment_basic', 'townhouse', 'mid_modern_single_storey', 'apartment_modern', 'market', 'pharmacy']) {
    const plan = floorplanEngine.generate(template, { seed: 3, state: 'normal' })
    entries.push({ id: `houses/${template}`, run: () => houseRenderer.build(plan, { quality: 'high', night: false }) })
  }

  // game-shapes: each generator from scratch, the three namespace, and a whole shape
  for (const [name, node] of Object.entries(GENERATOR_NODES)) {
    entries.push({
      id: `shapes/generator:${name}`,
      run: () => {
        clearTemplateCache()
        return buildPrimitive(node)
      },
    })
  }
  const T = shapeGeometries(THREE)
  entries.push({ id: 'shapes/three:cylinder-cached', run: () => new T.CylinderGeometry(0.05, 0.065, 1.1, 24, 2) })
  entries.push({
    id: 'shapes/generate:cabinet',
    run: () => {
      clearTemplateCache()
      return generate(CABINET)
    },
  })

  const { filter } = options
  return filter ? entries.filter((e) => e.id.includes(filter)) : entries
}
