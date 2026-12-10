import type * as THREE_NS from 'three'
import { markKitOrigin } from '@adatechnology/game-contracts'
import type { AnimationClipSpec, DestructibleSpec, TestableItem } from '@adatechnology/game-contracts'
import { plantDestructibleSpec, plantPartId } from '@adatechnology/game-vegetation'
import type { Archetype, Condition, PlantMesh, PlantSection, PlantSpec } from '@adatechnology/game-vegetation'

import type { MaterialsLike, SpeciesSdk, VegetationSdk } from './types'

/** The seed of every plant of the area (the Viveiro's module fixes it, so the plants are the same in every run). */
export const PLANT_SEED = 3

export type PlantDefKind = 'tree' | 'shrub' | 'hedge' | 'flower' | 'cactus' | 'pot' | 'tuft'

/** One item of the area: a species of the pack (or a variant of it) and how it is built. */
export type PlantDef = {
  readonly id: string
  /** The species the plant is generated from (default: `id`). */
  readonly base?: string
  readonly kind: PlantDefKind
  readonly sway: boolean
  /** Fields of the species spec replaced for this item. */
  readonly over?: Readonly<Record<string, number>>
  /** The name, `[pt-BR, en]`, when the species name does not fit the variant. */
  readonly name?: readonly [string, string]
  readonly condition?: Condition
  /** Plants side by side (a hedge is 4 sections joined by their stems). */
  readonly segments?: number
  readonly movable?: boolean
}

/** The 18 items of the Viveiro's module, in its order. */
export const PLANT_DEFS: readonly PlantDef[] = [
  { id: 'mango_tree', kind: 'tree', sway: true },
  // young mango trees (same species, thin trunk): the 15 and 30 cm trunks on which the SDK documents the number of axe swings
  { id: 'mango_young_15', base: 'mango_tree', kind: 'tree', sway: true, over: { height: 1.7, trunkRadius: 0.1, crownRadius: 1.0 }, name: ['Mangueira jovem (tronco de 15 cm)', 'Young mango tree (15 cm trunk)'] },
  { id: 'mango_young_30', base: 'mango_tree', kind: 'tree', sway: true, over: { height: 1.7, trunkRadius: 0.17, crownRadius: 1.2 }, name: ['Mangueira jovem (tronco de 30 cm)', 'Young mango tree (30 cm trunk)'] },
  { id: 'yellow_ipe', kind: 'tree', sway: true },
  { id: 'coconut_palm', kind: 'tree', sway: true },
  { id: 'banana_with_bunch', kind: 'tree', sway: true },
  { id: 'araucaria', kind: 'tree', sway: true },
  { id: 'dead_tree', kind: 'tree', sway: true, condition: 'dead' },
  { id: 'hibiscus_shrub', kind: 'shrub', sway: true },
  { id: 'boxwood_hedge', kind: 'hedge', sway: true, segments: 4 },
  { id: 'rose_bush_red', kind: 'shrub', sway: true },
  { id: 'sunflower', kind: 'flower', sway: true },
  { id: 'mandacaru', kind: 'cactus', sway: false },
  { id: 'prickly_pear', kind: 'cactus', sway: false },
  { id: 'crown_cactus', kind: 'cactus', sway: false },
  { id: 'potted_fern', kind: 'pot', sway: true, movable: true },
  { id: 'potted_cactus', kind: 'pot', sway: false, movable: true },
  { id: 'lawn_tuft', kind: 'tuft', sway: true },
]

const KIND_OF_ARCHETYPE: Readonly<Record<Archetype, PlantDefKind>> = {
  broadleaf_tree: 'tree', dead_tree: 'tree', palm: 'tree', banana: 'tree', conifer: 'tree', shrub: 'shrub', vine: 'shrub', flower_plant: 'flower', grass_tuft: 'tuft', fern: 'tuft',
  rosette: 'tuft', columnar_cactus: 'cactus', paddle_cactus: 'cactus', globe_cactus: 'cactus', potted: 'pot',
}

/** The item of a species the Viveiro's 18 do not list, built as its archetype is (a pot is a movable piece, a cactus does not sway). */
export function plantDefOfSpecies(species: SpeciesSdk, id: string): PlantDef {
  const spec = species.toSpec(id)
  const kind = KIND_OF_ARCHETYPE[spec.archetype]
  // a pot set down is carried loose; one hung from its hook hangs there
  const hung = spec.archetype === 'potted' && spec.pot?.hang !== undefined
  return { id, kind, sway: kind !== 'cactus', ...(kind === 'pot' && !hung ? { movable: true } : {}) }
}

/** The id of a mesh or a joint: lower case, runs of other characters turned into one `_` (`crown:flowers` becomes `crown_flowers`). */
export const sanitize = plantPartId

/** What `buildObject` records in `userData.veg` of each piece mesh. */
export type PieceMeta = {
  id: string
  piece: string
  kind: string
  sub: string | null
  base: string
  parent: string | null
  seg: number
  materialKey: string
  radius?: number
  length?: number
  axis?: [number, number, number]
  /** Where the plant of this section stands along x in the object (sections of a hedge are side by side). */
  dx: number
}

type Three = typeof THREE_NS
type Mutable<T> = { -readonly [K in keyof T]: T[K] }

/** Radians of sway, by kind of piece. */
const SWAY_AMPLITUDE: Record<string, number> = { trunk: 0.004, branch: 0.012, crown: 0.03, fruit: 0.04, stem: 0.025, arm: 0, pad: 0, pot: 0, soil: 0 }

export function createPlants(sdk: VegetationSdk, species: SpeciesSdk, materials: (THREE: Three) => MaterialsLike, seed = PLANT_SEED, extraSpecies: readonly string[] = []) {
  const extraDefs = [...new Set(extraSpecies)].filter((id) => !PLANT_DEFS.some((def) => def.id === id)).map((id) => plantDefOfSpecies(species, id))
  const allDefs = [...PLANT_DEFS, ...extraDefs]
  const defs = new Map(allDefs.map((def) => [def.id, def]))
  const specFor = (def: PlantDef): PlantSpec => {
    const spec = species.toSpec(def.base ?? def.id)
    return def.over ? ({ ...spec, ...def.over } as PlantSpec) : spec
  }
  const cache = new Map<string, PlantMesh>()
  const plantFor = (def: PlantDef, segment: number): PlantMesh => {
    const key = `${def.id}:${segment}`
    let plant = cache.get(key)
    if (!plant) {
      plant = sdk.generate(specFor(def), { seed: seed + segment * 7, ...(def.condition ? { condition: def.condition } : {}) })
      cache.set(key, plant)
    }
    return plant
  }

  // ---- the 3D object ----------------------------------------------------------------------------------------------------------------------
  function buildObject(THREE: Three, def: PlantDef): THREE_NS.Object3D {
    const root = markKitOrigin(new THREE.Group(), { owner: 'game-vegetation-three', kind: 'plant', id: def.base ?? def.id })
    root.name = def.id
    const segments = def.segments ?? 1
    let spacing = 0
    for (let s = 0; s < segments; s++) {
      const plant = plantFor(def, s)
      const object = sdk.createPlantObject(THREE, plant, materials(THREE), { separable: true })
      const prefix = segments > 1 ? `s${s}_` : ''
      const children = object.children.slice()
      if (s === 0 && segments > 1) {
        const g0 = (children[0] as THREE_NS.Mesh).geometry // a plant object is made of meshes
        g0.computeBoundingBox()
        spacing = (g0.boundingBox!.max.x - g0.boundingBox!.min.x) * 0.9
      }
      for (const mesh of children) {
        const piece = mesh.userData.destructionPart
        const bits = String(piece.id).split(':')
        const id = prefix + sanitize(piece.id)
        mesh.name = id
        const dx = (s - (segments - 1) / 2) * spacing
        const meta: PieceMeta = {
          id,
          piece: piece.id,
          kind: piece.kind,
          sub: bits[1] ?? null,
          base: prefix + sanitize(bits[0] as string),
          parent: piece.parent ? prefix + sanitize(piece.parent) : null,
          seg: s,
          materialKey: piece.materialKey,
          radius: piece.radius,
          length: piece.length,
          axis: piece.axis,
          dx,
        }
        mesh.userData.veg = meta
        mesh.position.x += dx
        mesh.castShadow = true
        root.add(mesh)
      }
      if (s === 0) {
        root.userData.collider = plant.collider || null
        root.userData.thorny = !!plant.thorny
      }
    }
    root.userData.speciesId = def.id
    root.userData.separable = true
    root.userData.segments = segments
    return root
  }

  // ---- the destruction spec: the SDK's (`plantDestructibleSpec`), each section where the object drew it ----------------------------------------------
  function buildSpec(root: THREE_NS.Object3D, def: PlantDef): DestructibleSpec {
    const offsets = new Map<number, number>()
    for (const child of root.children) {
      const meta = child.userData.veg as PieceMeta | undefined
      if (meta && !offsets.has(meta.seg)) offsets.set(meta.seg, meta.dx)
    }
    const sections = Array.from({ length: def.segments ?? 1 }, (_, s): PlantSection => ({ plant: plantFor(def, s), offset: [offsets.get(s) ?? 0, 0, 0] }))
    return plantDestructibleSpec(sections, { name: def.id, movable: !!def.movable })
  }

  // ---- the wind -----------------------------------------------------------------------------------------------------------------------------
  function swayClip(def: PlantDef): AnimationClipSpec {
    const plant = plantFor(def, 0)
    const segments = def.segments ?? 1
    const keys: { t: number; parts: Record<string, { rotation: [number, number, number] }> }[] = []
    const N = 8
    const D = 4
    for (let k = 0; k <= N; k++) {
      const ph = (k / N) * Math.PI * 2
      const parts: Record<string, { rotation: [number, number, number] }> = {}
      for (let s = 0; s < segments; s++) {
        const prefix = segments > 1 ? `s${s}_` : ''
        for (const pc of plant.pieces) {
          const a = SWAY_AMPLITUDE[pc.kind] || 0
          if (!a) continue
          if (pc.kind === 'stem' && /(^|:)wood$/.test(pc.id)) continue
          if (def.kind === 'pot' && pc.kind === 'stem' && pc.id.indexOf(':') < 0 && def.id === 'potted_cactus') continue
          const f = pc.id.indexOf(':flowers') > 0 ? 1.6 : 1
          parts[prefix + sanitize(pc.id)] = { rotation: [Math.sin(ph + s) * a * f * 0.6, 0, Math.sin(ph * 1 + 0.7 + s) * a * f] }
        }
      }
      keys.push({ t: (k / N) * D, parts: k === 0 || k === N ? {} : parts })
    }
    return { id: 'sway', duration: D, keys, events: [{ t: 0.2, type: 'sound', data: { key: 'leaves_rustle' } }] } as AnimationClipSpec
  }

  // ---- the items ----------------------------------------------------------------------------------------------------------------------------
  function items(locale: string, defsToUse: readonly PlantDef[] = allDefs): TestableItem[] {
    const loc = String(locale || 'pt-BR').toLowerCase().indexOf('en') === 0 ? 'en' : 'pt-BR'
    return defsToUse.map((def) => {
      const item: Mutable<TestableItem> = {
        id: def.id,
        name: def.name ? (def.name[loc === 'en' ? 1 : 0] as string) : species.name(def.base ?? def.id, loc),
        build: (THREE: unknown) => buildObject(THREE as Three, def), // the room hands its three.js namespace
        spec: (root: unknown) => {
          const spec = buildSpec(root as THREE_NS.Object3D, def)
          ;(root as { userData: Record<string, unknown> }).userData.vegSpec = spec
          return spec
        },
        movable: !!def.movable,
      }
      if (def.sway) item.animations = [swayClip(def)]
      return item
    })
  }

  return { defs, allDefs, specFor, plantFor, buildObject, buildSpec, swayClip, items }
}

export type Plants = ReturnType<typeof createPlants>
