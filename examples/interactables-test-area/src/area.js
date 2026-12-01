// Furniture and interactive objects area for the shared destruction test room.
//
// `createFurnitureArea` returns a module that follows the `TestableModule` contract of @adatechnology/game-contracts (types only:
// `@adatechnology/game-contracts`; nothing here imports it at run time): one item per household type, drawn through the three adapter, with
//   - a `DestructibleSpec` derived from the drawing (every static primitive is clustered into a destruction piece; every movable part of the
//     household spec is a piece of its own, tagged by `PartSpec.destruction`),
//   - `animations` for every door, drawer, lid, flap, knob and rocker (derived from the part's `Motion`),
//   - `fluid` for the fixtures that hold water,
//   - scenarios (pt-BR and en) written against the test room's `ScenarioContext`.
import { buildScenarios } from './scenarios.js'
import { createFixtureStreams } from './fixture-streams.js'
import { createSpanWires } from './span-wires.js'

/** @typedef {typeof import('@adatechnology/game-interactables-household')} HouseholdPack */
/** @typedef {typeof import('@adatechnology/game-interactables-three')} InteractablesThree */
/** @typedef {import('@adatechnology/game-interactables-three').ThreeLib} ThreeLib */
/** @typedef {import('@adatechnology/game-interactables-household').Household} Household */
/** @typedef {import('@adatechnology/game-interactables-household').HouseholdApi} HouseholdApi */
/** @typedef {import('@adatechnology/game-props3d').PropsApi} PropsApi */
/** @typedef {import('@adatechnology/game-interactables').ObjectSpec} ObjectSpec */
/** @typedef {import('@adatechnology/game-interactables').PartSpec} PartSpec */
/** @typedef {import('@adatechnology/game-interactables').PartDestruction} PartDestruction */
/** @typedef {import('@adatechnology/game-interactables').Motion} Motion */
/** @typedef {import('@adatechnology/game-contracts').TestableItem} TestableItem */
/** @typedef {'box' | 'cylinder' | 'plane' | 'leaf' | 'lathe'} PrimFn */
/** @typedef {{ key: string; aabb: number[]; vol: number }} PrimShape */
/** @typedef {PrimShape & { fn: PrimFn; args: unknown[]; member?: number }} Prim */
/** @typedef {{ id: string; pivot: number[]; ry: number; prims: Prim[] }} PartRecord */
/** @typedef {{ indices: number[]; box: number[]; vol: number; keys: Set<string>; area: Record<string, number> }} Cluster */
/** @typedef {{ id: string; indices: number[]; box: number[]; vol: number; material: string; key: string; mover: false; tag?: undefined; source?: undefined; solids?: PartSolid[] }} BodyPiece */
/** @typedef {{ id: string; source: PartSpec; indices: number[]; box: number[]; vol: number; material: string; mover: true; tag: Partial<PartDestruction>; key?: undefined; solids?: PartSolid[] }} MoverPiece */
/** @typedef {import('@adatechnology/game-contracts').PartSolid} PartSolid */
/** @typedef {BodyPiece | MoverPiece} AnyPiece */
/** @typedef {import('@adatechnology/game-contracts').PartSpec} DestructionPart */
/** @typedef {{ explodes?: PartDestruction['explodes']; contains?: PartDestruction['contains']; mass?: number; hp?: number; thickness?: number; anchored?: boolean; reinforcement?: DestructionPart['reinforcement']; units?: DestructionPart['units']; structure?: DestructionPart['structure']; layers?: DestructionPart['layers'] }} PartExtra */
/** @typedef {[number, number, number]} Triple */
/** @typedef {NonNullable<import('@adatechnology/game-contracts').DestructibleSpec['joints']>[number]['kind']} JointKind */
/** @typedef {{ position: Triple; rotation: Triple }} PartPose */
/** @typedef {{ source: string; id: string; on: boolean; pose: PartPose; seconds: number; sound: string; requires: string | undefined }} AnimPart */
/** @typedef {{ capacity: number; liters: number; size: number[]; opening: number }} FluidFixture */
/** @typedef {ReturnType<typeof analyse>} FurnitureAnalysis */
/** @typedef {typeof import('@adatechnology/game-interactables').castWithMember} CastWith */

/** @type {Readonly<Record<string, number>>} */
const MAX_PIECES = { service_entrance: 32, service_mast: 24, bbq: 30, clothesline: 24, dog_house: 24, gas_bottle: 6, microwave: 10, washing_machine: 12, tv: 8, fridge_compact: 12, utility_sink: 12, wall_socket: 3, wall_switch: 3 }
const DEFAULT_MAX_PIECES = 18
/** Metres above the floor a piece's foot may stand and still be set in the ground, for a type fixed where it is laid (a pole, a mast). */
const GROUND_TOUCH = 0.02
/** Side of the blocks a reinforced concrete piece comes off in (`PartSpec.units`), metres: one bay of its cage, as the house's members. */
const CAGE_UNIT = 0.1
/** Thinnest concrete piece that holds a cage (two covers and a bar): the pole's rings, a liner or a cap are concrete without steel. */
const CAGE_MIN = 0.1
/**
 * A long upright cylinder of what is set in the ground (the pole's shaft, the mast's pipe) is laid in stretches at least this many diameters long: one cast or one pipe,
 * the bars or the steel running through them all (`STRETCH_JOINT`), so a cut at one height brings down what stands above it whole and leaves the stub. A stretch is at
 * least twice as long as its side, as a member is (NBR 6118 22.4), so each one keeps its own bands.
 */
const STRETCH_DIAMETERS = 2.5
/** The joint between two stretches of one member: the bars of reinforced concrete, the steel itself of a pipe. */
const STRETCH_JOINT = { reinforced: 'rebar', plain: 'weld' }
const WOOD_FAMILY = new Set(['wood_soft', 'wood_hard', 'mdf', 'plywood'])
const METAL_FAMILY = new Set(['steel', 'aluminium', 'cast_iron', 'copper'])
/** Thickness of the cloth over a foam piece of upholstery (m). */
const UPHOLSTERY_COVER = 0.002
// render material key -> destruction material, where the type's body material is not the right answer for that key
/** @type {Readonly<Record<string, Readonly<Record<string, string>>>>} */
const KEY_OVERRIDES = {
  shower: { plain: 'ceramic', metal: 'aluminium', glass: 'tempered_glass' },
  sink_kitchen: { wood: 'mdf' },
  sink_bathroom: { wood: 'mdf' },
  mailbox: { wood: 'steel' },
  sofa: { metal: 'spring_steel' },
  armchair: { metal: 'spring_steel' },
  bed_double: { metal: 'spring_steel' },
  bed_single: { metal: 'spring_steel' },
  box_bed: { metal: 'spring_steel' },
}
// a bowl filled to the brim spills over its lip at the first wobble of the load: it starts at most this much full
const BOWL_FILL_MAX = 0.7
// fixtures that hold water: inner volume (m), litres at the start, where the opening is
/** @type {Readonly<Record<string, FluidFixture>>} */
const FLUIDS = {
  sink_kitchen: { liters: 4, capacity: 14, size: [0.5, 0.16, 0.36], opening: 0.2 },
  sink_bathroom: { liters: 2, capacity: 6, size: [0.34, 0.12, 0.28], opening: 0.15 },
  utility_sink: { liters: 8, capacity: 28, size: [0.5, 0.25, 0.4], opening: 0.22 },
  toilet: { liters: 3, capacity: 6, size: [0.3, 0.18, 0.3], opening: 0.14 },
}
/** @type {Readonly<Record<string, number>>} */
const DENSITY = {
  steel: 7850, aluminium: 2700, cast_iron: 7200, copper: 8900, wood_soft: 550, wood_hard: 750, mdf: 700, plywood: 600, glass: 2500,
  tempered_glass: 2500, ceramic: 2300, plastic: 1000, rubber: 1100, fabric: 250, foam: 40, brick: 1800, concrete: 2400, foliage: 100,
}
// wall thickness of hollow things (appliance shells, sheet metal, ceramic bowls)
/** @type {Readonly<Record<string, number>>} */
const THICKNESS = { steel: 0.0012, aluminium: 0.001, copper: 0.002, plastic: 0.003, ceramic: 0.012, glass: 0.004, tempered_glass: 0.006 }
/** @type {Readonly<Record<string, string>>} */
const SOUND = { door: 'door', drawer: 'drawer', lid: 'lid', flap: 'flap', knob: 'knob', button: 'click', rocker: 'click', breaker: 'click' }

const sanitize = (/** @type {unknown} */ id) =>
  String(id)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
const round = (/** @type {number} */ n, d = 4) => Math.round(n * 10 ** d) / 10 ** d

// ---------------------------------------------------------------------------------------------------------------------------------------
// Geometry of the recorded primitives (axis-aligned boxes in the frame they were drawn in)
// ---------------------------------------------------------------------------------------------------------------------------------------
const rotX = (/** @type {number[]} */ v, /** @type {number} */ a) => [v[0], v[1] * Math.cos(a) - v[2] * Math.sin(a), v[1] * Math.sin(a) + v[2] * Math.cos(a)]
const rotY = (/** @type {number[]} */ v, /** @type {number} */ a) => [v[0] * Math.cos(a) + v[2] * Math.sin(a), v[1], -v[0] * Math.sin(a) + v[2] * Math.cos(a)]
const rotZ = (/** @type {number[]} */ v, /** @type {number} */ a) => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a), v[2]]

/**
 * @param {number[]} c
 * @param {number[]} size
 * @returns {number[]}
 */
function aabbOfBox(c, size, ry = 0, rx = 0, rz = 0) {
  const lo = [Infinity, Infinity, Infinity]
  const hi = [-Infinity, -Infinity, -Infinity]
  for (const sx of [-0.5, 0.5])
    for (const sy of [-0.5, 0.5])
      for (const sz of [-0.5, 0.5]) {
        let v = [sx * size[0], sy * size[1], sz * size[2]]
        if (rz) v = rotZ(v, rz)
        if (rx) v = rotX(v, rx)
        if (ry) v = rotY(v, ry)
        for (let k = 0; k < 3; k++) {
          lo[k] = Math.min(lo[k], c[k] + v[k])
          hi[k] = Math.max(hi[k], c[k] + v[k])
        }
      }
  return [...lo, ...hi]
}

/**
 * Box, volume and render material key of one primitive call.
 * @param {PrimFn} fn
 * @param {unknown[]} a
 * @returns {PrimShape}
 */
function describePrimitive(fn, a) {
  // a = [M, material, ...] (box, cylinder, plane) or [M, x, ...] (leaf)
  if (fn === 'box') {
    const [, material, x, y, z, w, h, d, , ry = 0, rx = 0, rz = 0] = /** @type {Parameters<PropsApi['box']>} */ (a)
    return { key: material, aabb: aabbOfBox([x, y + h / 2, z], [w, h, d], ry, rx, rz), vol: w * h * d }
  }
  if (fn === 'cylinder') {
    const [, material, x, y, z, r, h, , rx = 0, rz = 0, shape] = /** @type {Parameters<PropsApi['cylinder']>} */ (a)
    const tilted = rx || rz
    const k = shape === 'cone' ? 1 / 3 : shape === 'sphere' ? 2 / 3 : 1
    return { key: material, aabb: aabbOfBox([x, tilted ? y : y + h / 2, z], [2 * r, h, 2 * r], 0, rx, rz), vol: Math.PI * r * r * h * k }
  }
  if (fn === 'plane') {
    const [, material, x, y, z, w, h, , ry = 0, rx = 0, rz = 0] = /** @type {Parameters<PropsApi['plane']>} */ (a)
    return { key: material, aabb: aabbOfBox([x, y, z], [w, h, 0.012], ry, rx, rz), vol: w * h * 0.012 }
  }
  if (fn === 'lathe') {
    // the box round the solid of revolution, and its volume by Pappus: 2π × the profile's area moment about the axis (shoelace)
    const [, material, x, y, z, points] = /** @type {Parameters<NonNullable<PropsApi['lathe']>>} */ (a)
    const r = Math.max(...points.map((q) => q[0]))
    const ys = points.map((q) => q[1])
    const lo = Math.min(...ys)
    const hi = Math.max(...ys)
    let moment = 0
    for (let i = 0; i < points.length; i++) {
      const [r0, y0] = points[i]
      const [r1, y1] = points[(i + 1) % points.length]
      moment += ((r0 * y1 - r1 * y0) * (r0 + r1)) / 6
    }
    return { key: material, aabb: [x - r, y + lo, z - r, x + r, y + hi, z + r], vol: Math.max(1e-6, 2 * Math.PI * Math.abs(moment)) }
  }
  // leaf
  const [, x, y, z, w, h, , ry = 0] = /** @type {Parameters<PropsApi['leaf']>} */ (a)
  return { key: 'plant', aabb: aabbOfBox([x, y + h / 2, z], [w, h, w * 0.2], ry), vol: w * h * w * 0.1 }
}

const unionBox = (/** @type {number[]} */ a, /** @type {number[]} */ b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.min(a[2], b[2]), Math.max(a[3], b[3]), Math.max(a[4], b[4]), Math.max(a[5], b[5])]
/** Thickest panel that is a skin on a thicker one (`clusterStatics`), metres; how far apart they may be, and the share of the skin's face the other must cover. */
const SKIN_MAX = 0.004
const SKIN_GAP = 0.001
const SKIN_COVER = 0.9
const thinnestOf = (/** @type {number[]} */ b) => Math.min(b[3] - b[0], b[4] - b[1], b[5] - b[2])
/**
 * The share of the face of the thin box `skin` (across its thinnest axis) that box `under` covers.
 * @param {number[]} skin
 * @param {number[]} under
 */
const coverOf = (skin, under) => {
  const sizes = [skin[3] - skin[0], skin[4] - skin[1], skin[5] - skin[2]]
  const thin = sizes.indexOf(Math.min(...sizes))
  let share = 1
  for (let k = 0; k < 3; k++) {
    if (k === thin) continue
    const overlap = Math.max(0, Math.min(skin[k + 3], under[k + 3]) - Math.max(skin[k], under[k]))
    share *= overlap / Math.max(sizes[k], 1e-9)
  }
  return share
}
const boxVolume = (/** @type {number[]} */ b) => Math.max(1e-9, (b[3] - b[0]) * (b[4] - b[1]) * (b[5] - b[2]))
const boxGap = (/** @type {number[]} */ a, /** @type {number[]} */ b) => {
  const dx = Math.max(0, a[0] - b[3], b[0] - a[3])
  const dy = Math.max(0, a[1] - b[4], b[1] - a[4])
  const dz = Math.max(0, a[2] - b[5], b[2] - a[5])
  return Math.hypot(dx, dy, dz)
}
const centre = (/** @type {number[]} */ b) => [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2]
/** Thinnest side a drawn solid is given (a plane is drawn with none), metres. */
const SOLID_MIN = 0.002
/**
 * The solids a piece is drawn with (each primitive's box), in the piece's own space, centred on its box: the world breaks the piece into fragments of these, never of the
 * air the piece's box holds between them (a cabinet's boards, a sofa's cushions and frame, the courses of a barbecue). A piece of one primitive is its box and needs none.
 * @param {ReadonlyArray<{ aabb: number[] }>} prims
 * @param {number[]} box
 * @returns {PartSolid[] | undefined}
 */
function solidsOf(prims, box) {
  if (prims.length < 2) return undefined
  const c = centre(box)
  return prims.map((p) => {
    const at = centre(p.aabb)
    return {
      center: /** @type {Triple} */ ([round(at[0] - c[0]), round(at[1] - c[1]), round(at[2] - c[2])]),
      size: /** @type {Triple} */ ([0, 1, 2].map((k) => round(Math.max(SOLID_MIN, p.aabb[k + 3] - p.aabb[k])))),
    }
  })
}

/**
 * The box of one primitive of a part in object space, closed pose: the drawn boxes are relative to the pivot and turned by `ry`.
 * @param {PartRecord} rec
 * @param {{ aabb: number[] }} p
 * @returns {number[]}
 */
function primBoxInObject(rec, p) {
  /** @type {number[] | null} */
  let box = null
  for (const sx of [p.aabb[0], p.aabb[3]])
    for (const sy of [p.aabb[1], p.aabb[4]])
      for (const sz of [p.aabb[2], p.aabb[5]]) {
        const v = rec.ry ? rotY([sx, sy, sz], rec.ry) : [sx, sy, sz]
        const w = [v[0] + rec.pivot[0], v[1] + rec.pivot[1], v[2] + rec.pivot[2]]
        box = box ? unionBox(box, [...w, ...w]) : [...w, ...w]
      }
  return /** @type {number[]} */ (box)
}

/**
 * The part's closed-pose box in object space.
 * @param {PartRecord} rec
 */
function partBox(rec) {
  /** @type {number[] | null} */
  let box = null
  for (const p of rec.prims) {
    const b = primBoxInObject(rec, p)
    box = box ? unionBox(box, b) : b
  }
  return box
}

// ---------------------------------------------------------------------------------------------------------------------------------------
// Recording api: sits between the household pack and the mesh api (or nothing)
// ---------------------------------------------------------------------------------------------------------------------------------------
/** @type {readonly PrimFn[]} */
const FNS = ['box', 'cylinder', 'plane', 'leaf', 'lathe']

/**
 * Wraps the api a household pack draws through. Primitives drawn inside `part` go straight to `inner` (and are recorded per part);
 * static primitives are only recorded, and `flush` replays them into the destruction pieces of `plan` (one `part` group per piece), so the
 * drawing and the destruction share the same pieces.
 * @param {HouseholdApi} inner
 */
function createRecorder(inner) {
  /** @type {Prim[]} */
  const statics = []
  /** @type {Map<string, PartRecord>} */
  const parts = new Map()
  /** @type {string[]} */
  const stack = []
  /** @type {HouseholdApi} */
  const api = /** @type {HouseholdApi} */ ({
    light: (/** @type {Parameters<NonNullable<HouseholdApi['light']>>} */ ...a) => inner.light?.(...a),
    /** @type {HouseholdApi['part']} */
    part(id, pivot, ry, draw) {
      stack.push(id)
      parts.set(id, { id, pivot: [...pivot], ry: ry || 0, prims: [] })
      inner.part(id, pivot, ry, draw)
      stack.pop()
    },
  })
  for (const fn of FNS) {
    api[fn] = (/** @type {unknown[]} */ ...args) => {
      const prim = { fn, args, ...describePrimitive(fn, args) }
      if (stack.length) {
        /** @type {PartRecord} */ (parts.get(stack[stack.length - 1])).prims.push(prim)
        ;/** @type {(...args: unknown[]) => void} */ (inner[fn])(...args)
      } else statics.push(prim)
    }
  }
  // `laid`: the statics the pieces were planned on (the analysis lays a long member in stretches), drawn instead of the ones recorded now
  const flush = (/** @type {ReadonlyArray<{ id: string; indices: number[] }>} */ pieces, /** @type {readonly Prim[]} */ laid = statics) => {
    for (const piece of pieces) {
      inner.part(piece.id, [0, 0, 0], 0, () => {
        for (const i of piece.indices) /** @type {(...args: unknown[]) => void} */ (inner[laid[i].fn])(...laid[i].args)
      })
    }
  }
  return { api, statics, parts, flush }
}

/** An api that draws nothing, for the analysis: it takes every primitive the recorder hands on (`FNS`), a lathe drawn inside a moving part (a toilet's seat ring) too. @type {HouseholdApi} */
const NOOP = { part: (_id, _pivot, _ry, draw) => draw(), box() {}, cylinder() {}, plane() {}, leaf() {}, lathe() {}, light() {} }

// ---------------------------------------------------------------------------------------------------------------------------------------
// Analysis: object spec -> destruction pieces, joints, animations
// ---------------------------------------------------------------------------------------------------------------------------------------
/**
 * @param {string} type
 * @param {ObjectSpec} spec
 * @param {string} key
 */
function materialFor(type, spec, key) {
  const body = spec.destruction?.material ?? 'plastic'
  const over = KEY_OVERRIDES[type]?.[key]
  if (over) return over
  if (key === 'glass' || key === 'emissive') return body === 'tempered_glass' ? 'tempered_glass' : 'glass'
  if (key === 'metal') return METAL_FAMILY.has(body) ? body : 'steel'
  if (key === 'wood') return WOOD_FAMILY.has(body) ? body : 'wood_soft'
  if (key === 'foam') return 'foam'
  if (key === 'fabric') return 'fabric'
  if (key === 'plant') return 'foliage'
  return body
}

/** Longest step (m) a wire fixed along the pieces is read at for the piece under it: the seam between two stretches of a pole is found within it. */
const WIRE_RUN_STEP = 0.02

/**
 * The piece a point of the object is fixed on: the one whose box holds it, else the nearest.
 * @param {ReadonlyArray<{ id: string; box: number[] }>} pieces
 * @param {ReadonlyArray<number>} point
 */
function fixedOn(pieces, point) {
  /** @type {{ id: string; box: number[] } | undefined} */
  let best
  let bestGap = Infinity
  for (const pc of pieces) {
    const gap = boxGap(pc.box, [point[0], point[1], point[2], point[0], point[1], point[2]])
    if (gap < bestGap) {
      best = pc
      bestGap = gap
    }
  }
  return best
}

/**
 * The first mesh drawn in a piece's group: what a wire fixed on the piece hangs from.
 * @param {import('three').Object3D | undefined} group
 * @returns {import('three').Mesh | undefined}
 */
function meshOf(group) {
  /** @type {import('three').Mesh | undefined} */
  let found
  group?.traverse((o) => {
    if (!found && /** @type {Partial<import('three').Mesh>} */ (o).isMesh) found = /** @type {import('three').Mesh} */ (o)
  })
  return found
}

/**
 * Lays each long upright cylinder of `statics` in stretches (`STRETCH_DIAMETERS`), in place: the stretches are drawn as the cylinder was, one after the other, and share a
 * `member` number so the joints between them are the member's own.
 * @param {Prim[]} statics
 */
function layInStretches(statics) {
  let member = 0
  for (let i = statics.length - 1; i >= 0; i--) {
    const prim = statics[i]
    if (prim.fn !== 'cylinder') continue
    const [, , , y, , r, h, , rx = 0, rz = 0, shape] = /** @type {Parameters<PropsApi['cylinder']>} */ (prim.args)
    if (rx || rz || (shape !== undefined && shape !== 'cyl' && shape !== 'cyl6') || h < 2 * STRETCH_DIAMETERS * 2 * r) continue
    const count = Math.floor(h / (STRETCH_DIAMETERS * 2 * r))
    const id = member++
    const stretches = Array.from({ length: count }, (_, k) => {
      const args = prim.args.slice()
      args[3] = y + (h * k) / count
      args[6] = h / count
      return { fn: prim.fn, args, member: id, ...describePrimitive(prim.fn, args) }
    })
    statics.splice(i, 1, ...stretches)
  }
}

/**
 * Clusters the static primitives into at most `max` pieces: tiny ones join the nearest piece, then the smallest join their neighbours.
 * @param {string} type
 * @param {ObjectSpec} spec
 * @param {Prim[]} statics
 * @param {CastWith | undefined} castWith what is cast with a stretch of a member (`castWithMember` of game-interactables): a collar round it, a foot or a cap on its end
 * @returns {Cluster[]}
 */
function clusterStatics(type, spec, statics, castWith) {
  const max = MAX_PIECES[type] ?? DEFAULT_MAX_PIECES
  /** @type {Cluster[]} */
  let pieces = statics.map((p, i) => ({ indices: [i], box: p.aabb.slice(), vol: p.vol, keys: new Set([p.key]), area: { [p.key]: p.vol } }))
  const glassy = (/** @type {Cluster} */ p) => p.keys.has('glass') || p.keys.has('emissive')
  const size = (/** @type {Cluster} */ p) => Math.max(p.box[3] - p.box[0], p.box[4] - p.box[1], p.box[5] - p.box[2])
  const merge = (/** @type {Cluster} */ a, /** @type {Cluster} */ b) => {
    a.indices.push(...b.indices)
    a.box = unionBox(a.box, b.box)
    a.vol += b.vol
    for (const k of b.keys) a.keys.add(k)
    for (const [k, v] of Object.entries(b.area)) a.area[k] = (a.area[k] ?? 0) + v
  }
  const absorb = (/** @type {Cluster} */ small) => {
    /** @type {Cluster | null} */
    let best = null
    let bestScore = Infinity
    for (const q of pieces) {
      if (q === small || glassy(q) !== glassy(small)) continue
      const gap = boxGap(small.box, q.box)
      const score = gap * 1000 - Math.log(boxVolume(q.box))
      if (score < bestScore) {
        bestScore = score
        best = q
      }
    }
    if (!best) return false
    merge(best, small)
    pieces = pieces.filter((/** @type {Cluster} */ p) => p !== small)
    return true
  }
  // 0. skins: a panel a few millimetres thin laid on the face of a thicker one (the lighter inside of a bin's wall) is that panel's face, not a piece of its own: it
  // goes with the panel it covers and breaks with it, never stays standing as a plate once the wall is gone
  for (const p of pieces.slice()) {
    if (glassy(p) || pieces.length < 2) continue
    const thin = thinnestOf(p.box)
    if (thin > SKIN_MAX) continue
    const host = pieces.find((q) => q !== p && !glassy(q) && thinnestOf(q.box) > thin && boxGap(p.box, q.box) <= SKIN_GAP && coverOf(p.box, q.box) >= SKIN_COVER)
    if (!host) continue
    merge(host, p)
    pieces = pieces.filter((q) => q !== p)
  }
  // 0b. collars: a ring drawn round a stretch of a member, within its height (the bands on a pole's shaft), is cast with that stretch: one piece with it, never a ring
  // left on the stub round what goes over at a cut below it; so is a foot or a cap cast on an end of it (the flared base of a pole), which is the member's own
  // concrete round its own bars, worn by the rounds as the member is, never a block of its own the rounds tunnel through
  for (const p of pieces.slice()) {
    if (p.indices.length !== 1 || statics[p.indices[0]].member !== undefined) continue
    const host = pieces.find((q) => q !== p && q.indices.some((i) => statics[i].member !== undefined) && castWith?.(q.box, p.box))
    if (!host) continue
    merge(host, p)
    pieces = pieces.filter((q) => q !== p)
  }
  // 1. specks (screws, hinges, handles): smaller than 2 cm in every direction
  for (const p of pieces.slice()) if (size(p) < 0.02 && pieces.length > 1 && !glassy(p)) absorb(p)
  // 2. cap the count
  while (pieces.length > max) {
    const cand = pieces.filter((p) => !glassy(p) || pieces.filter(glassy).length > 3)
    const small = (cand.length ? cand : pieces).reduce((/** @type {Cluster} */ m, /** @type {Cluster} */ p) => (boxVolume(p.box) < boxVolume(m.box) ? p : m))
    if (!absorb(small)) break
  }
  return pieces.sort((/** @type {Cluster} */ a, /** @type {Cluster} */ b) => boxVolume(b.box) - boxVolume(a.box))
}

/**
 * @param {Motion} motion
 * @param {number} ry
 * @param {InteractablesThree} GT
 * @returns {PartPose}
 */
function partMotionPose(motion, ry, GT) {
  const pose = GT.poseOf(motion, 1)
  const [x, y, z, w] = pose.quaternion
  const p = pose.position
  const px = p[0] * Math.cos(ry) + p[2] * Math.sin(ry)
  const pz = -p[0] * Math.sin(ry) + p[2] * Math.cos(ry)
  // a turn about one of the part's axes (every hinge, knob and rocker of the catalog) is that one angle: Euler XYZ of a door past 90 degrees
  // would be (180, 82, 180) degrees, the same turn at the end but not one to mix angle by angle
  const along = [x, y, z].map((c) => Math.abs(c) > 1e-9)
  if (along.filter(Boolean).length <= 1) {
    const turn = /** @type {Triple} */ ([x, y, z].map((c) => (Math.abs(c) > 1e-9 ? 2 * Math.atan2(c, w) : 0)))
    return { position: [round(px), round(p[1]), round(pz)], rotation: [round(turn[0]), round(turn[1]), round(turn[2])] }
  }
  // quaternion -> Euler XYZ (the order of three's default Euler)
  const m13 = 2 * (x * z + w * y)
  const ey = Math.asin(Math.max(-1, Math.min(1, m13)))
  const ex = Math.abs(m13) < 0.9999999 ? Math.atan2(-2 * (y * z - w * x), 1 - 2 * (x * x + y * y)) : Math.atan2(2 * (y * z + w * x), 1 - 2 * (x * x + z * z))
  const ez = Math.abs(m13) < 0.9999999 ? Math.atan2(-2 * (x * y - w * z), 1 - 2 * (y * y + z * z)) : 0
  return { position: [round(px), round(p[1]), round(pz)], rotation: [round(ex), round(ey), round(ez)] }
}

/**
 * @param {ObjectSpec} spec
 * @param {Map<string, string>} ids
 * @param {InteractablesThree} GT
 * @param {Set<string>} present
 */
function buildAnimations(spec, ids, GT, present) {
  const movers = (spec.parts ?? []).filter((p) => p.motion.kind !== 'scale' && present.has(p.id))
  if (movers.length === 0) return []
  const info = movers.map((p) => {
    const kind = p.motion.kind
    const on = kind === 'knob' || kind === 'rocker'
    const piece = p.destruction?.piece ?? (kind === 'slide' ? 'drawer' : 'door')
    return {
      source: p.id,
      id: /** @type {string} */ (ids.get(p.id)),
      on,
      pose: partMotionPose(p.motion, p.ry ?? 0, GT),
      seconds: on ? 0.4 : kind === 'slide' ? 0.8 : 1.1,
      sound: SOUND[piece] ?? 'door',
      requires: p.requires,
    }
  })
  // a part behind another part (an inner drawer behind a door) starts when that one is half way
  const staged = (/** @type {AnimPart[]} */ list) => {
    const bySource = new Map(list.map((p) => [p.source, p]))
    /** @type {(p: AnimPart) => number} */
    const start = (p) => (p.requires && bySource.has(p.requires) ? start(/** @type {AnimPart} */ (bySource.get(p.requires))) + 0.5 : 0)
    return list.map((p) => ({ ...p, start: start(p), end: start(p) + p.seconds }))
  }
  const clip = (/** @type {string} */ id, /** @type {AnimPart[]} */ list, /** @type {boolean} */ closing, /** @type {string} */ sound) => {
    const parts = staged(list)
    const duration = Math.max(...parts.map((p) => p.end))
    const times = [...new Set([0, duration, ...parts.flatMap((p) => [p.start, p.end])])].sort((a, b) => a - b)
    const keys = times.map((t) => ({
      t: round(t, 3),
      parts: Object.fromEntries(
        parts.map((p) => {
          const f0 = Math.max(0, Math.min(1, (t - p.start) / (p.end - p.start)))
          const f = closing ? 1 - f0 : f0
          return [p.id, { position: /** @type {Triple} */ (p.pose.position.map((/** @type {number} */ v) => round(v * f))), rotation: /** @type {Triple} */ (p.pose.rotation.map((/** @type {number} */ v) => round(v * f))) }]
        }),
      ),
    }))
    return { id, duration: round(duration, 3), keys, events: [{ t: 0, type: 'sound', data: { key: `${sound}_${closing ? 'close' : 'open'}` } }] }
  }
  const clips = []
  const doors = info.filter((p) => !p.on)
  const knobs = info.filter((p) => p.on)
  if (doors.length) clips.push(clip('open_all', doors, false, 'door'), clip('close_all', doors, true, 'door'))
  if (knobs.length) clips.push(clip('on_all', knobs, false, 'switch'), clip('off_all', knobs, true, 'switch'))
  if (info.length <= 8) {
    for (const p of info) {
      clips.push(clip(`${p.on ? 'on' : 'open'}_${p.id}`, [p], false, p.sound), clip(`${p.on ? 'off' : 'close'}_${p.id}`, [p], true, p.sound))
    }
  }
  return clips
}

/**
 * @param {Household} hh
 * @param {string} type
 * @param {InteractablesThree} GT
 * @param {CastWith} [castWith] required for a piece set in the ground (a pole, a mast): without it its foot would be a block of its own
 */
function analyse(hh, type, GT, castWith) {
  const rec = createRecorder(NOOP)
  const spec = hh.build(type, { seed: 1 }, rec.api)
  const def = hh.types.find((t) => t.id === type)
  // what the type fixes where it is laid standing on the floor (a pole, a mast) is set in the ground: the pieces at its foot are anchored, the rest stands on them
  const planted = def?.fixed === true && def.y <= 0
  if (planted && !castWith) throw new Error(`${type}: a piece set in the ground is laid in stretches, and its foot, cap and collars are cast with them: pass castWithMember (game-interactables)`)
  if (planted) layInStretches(rec.statics)
  const clusters = clusterStatics(type, spec, rec.statics, castWith)

  const used = new Set()
  const unique = (/** @type {string} */ base) => {
    let id = base
    for (let n = 2; used.has(id); n++) id = `${base}_${n}`
    used.add(id)
    return id
  }
  // movable parts first so their household ids keep their names
  const partIds = new Map()
  for (const p of spec.parts ?? []) partIds.set(p.id, unique(sanitize(p.id)))

  /** @type {BodyPiece[]} */
  const pieces = []
  for (const c of clusters) {
    const dominant = Object.entries(c.area).sort((a, b) => b[1] - a[1])[0][0]
    const material = materialFor(type, spec, dominant)
    const base = dominant === 'emissive' ? 'screen' : material
    const solids = solidsOf(c.indices.map((i) => rec.statics[i]), c.box)
    pieces.push({ id: unique(base), indices: c.indices, box: c.box, vol: c.vol, material, key: dominant, mover: false, ...(solids ? { solids } : {}) })
  }
  // objects drawn only as wires (conduit runs) have no primitives: each wire is one piece, a box around its points
  if (!pieces.length) {
    for (const w of spec.wires ?? []) {
      if (!w.points || w.points.length < 2) continue
      const r = w.radius ?? 0.01
      const lo = [Infinity, Infinity, Infinity]
      const hi = [-Infinity, -Infinity, -Infinity]
      let len = 0
      w.points.forEach((/** @type {number[]} */ q, /** @type {number} */ i) => {
        for (let k = 0; k < 3; k++) {
          lo[k] = Math.min(lo[k], q[k] - r)
          hi[k] = Math.max(hi[k], q[k] + r)
        }
        if (i) len += Math.hypot(q[0] - w.points[i - 1][0], q[1] - w.points[i - 1][1], q[2] - w.points[i - 1][2])
      })
      const material = spec.destruction?.material ?? 'plastic'
      pieces.push({ id: unique(w.kind === 'conduit' ? 'conduit' : w.kind), indices: [], box: [...lo, ...hi], vol: Math.PI * r * r * len, material, key: 'plain', mover: false })
    }
  }
  /** @type {MoverPiece[]} */
  const movers = []
  for (const p of spec.parts ?? []) {
    const r = rec.parts.get(p.id)
    if (!r || r.prims.length === 0) continue
    const box = p.bounds ?? partBox(r)
    if (!box) continue
    const vol = r.prims.reduce((s, q) => s + q.vol, 0)
    const d = /** @type {Partial<PartDestruction>} */ (p.destruction ?? {})
    const solids = solidsOf(r.prims.map((q) => ({ aabb: primBoxInObject(r, q) })), box)
    movers.push({ id: /** @type {string} */ (partIds.get(p.id)), source: p, indices: [], box, vol, material: d.material ?? spec.destruction?.material ?? 'plastic', mover: true, tag: d, ...(solids ? { solids } : {}) })
  }

  const toPart = (/** @type {AnyPiece} */ pc, /** @type {PartExtra} */ extra = {}) => {
    const size = [Math.max(0.004, pc.box[3] - pc.box[0]), Math.max(0.004, pc.box[4] - pc.box[1]), Math.max(0.004, pc.box[5] - pc.box[2])]
    const c = centre(pc.box)
    const fill = Math.max(0.03, Math.min(1, pc.vol / (size[0] * size[1] * size[2])))
    const part = {
      id: pc.id,
      material: pc.material,
      shape: { kind: /** @type {const} */ ('box'), size: /** @type {Triple} */ (size.map((v) => round(v))) },
      position: /** @type {Triple} */ (c.map((v) => round(v))),
      fill: round(pc.material === 'foam' || pc.material === 'fabric' ? fill * 0.5 : fill, 3),
      tags: [type, ...(pc.tag?.piece ? [pc.tag.piece] : [])],
      ...(pc.solids ? { solids: pc.solids } : {}),
    }
    return Object.assign(part, extra)
  }
  const all = [...pieces, ...movers]
  const body = /** @type {Partial<Omit<PartDestruction, 'piece'>>} */ (spec.destruction ?? {})
  const weight = (/** @type {AnyPiece} */ pc) => {
    const [dx, dy, dz] = [pc.box[3] - pc.box[0], pc.box[4] - pc.box[1], pc.box[5] - pc.box[2]]
    const thin = THICKNESS[pc.material]
    return (thin ? Math.min(pc.vol, 2 * (dx * dy + dy * dz + dz * dx) * thin) : pc.vol) * (DENSITY[pc.material] ?? 800)
  }
  const totalWeight = all.reduce((sum, pc) => sum + weight(pc), 0) || 1
  // the real mass of the object (the pack's `massKg`): the drawing is solid blocks, so the volume alone would give a fridge of two tonnes
  const targetMass = def?.massKg
  const cage = body.reinforcement
  const parts = all.map((pc) => {
    /** @type {PartExtra} */
    const extra = {}
    if (planted && !pc.mover && pc.box[1] <= GROUND_TOUCH) extra.anchored = true
    // a reinforced concrete body (a concrete pole): each concrete piece is a column with its cage, so a hit chips the concrete off in blocks, the bars show and bend under the load
    const side = Math.min(pc.box[3] - pc.box[0], pc.box[4] - pc.box[1], pc.box[5] - pc.box[2])
    if (cage && !pc.mover && pc.material === body.material && side >= CAGE_MIN) {
      extra.reinforcement = { material: cage.material, spacing: cage.spacing, diameter: cage.diameter }
      extra.units = { size: [CAGE_UNIT, CAGE_UNIT, round(side)], bond: 'stack', mortar: pc.material }
      extra.structure = { role: 'column' }
    }
    // masonry laid in units (a brick barbecue, a fireplace): each piece of its material is laid in the body's bricks, so a hit knocks bricks out where it lands and the
    // piece breaks into bricks and rubble, not into blocks of the piece's size
    const laid = body.units
    if (laid && !pc.mover && pc.material === body.material && !extra.units) extra.units = { size: [laid.size[0], laid.size[1], laid.size[2]], bond: laid.bond, mortar: laid.mortar }
    const own = pc.mover ? pc.tag : null
    if (own?.explodes) extra.explodes = { ...own.explodes }
    if (own?.contains) extra.contains = { ...own.contains }
    if (targetMass) extra.mass = round(Math.max(0.01, (targetMass * weight(pc)) / totalWeight), 3)
    // upholstery: a foam piece is drawn as its cloth, so the cloth is a cover over the foam (`layers`): a round makes a hole in it, rounds in one place tear it and bare the foam
    if (pc.key === 'foam') extra.layers = [{ material: 'fabric', thickness: UPHOLSTERY_COVER, faces: 'all' }]
    if (pc.material === 'glass') extra.hp = 20
    if (pc.material === 'tempered_glass') extra.hp = 40
    const thin = THICKNESS[pc.material]
    if (thin) extra.thickness = Math.min(thin, Math.max(0.0005, Math.min(pc.box[3] - pc.box[0], pc.box[4] - pc.box[1], pc.box[5] - pc.box[2])))
    return toPart(pc, extra)
  })
  // the body's `explodes` / `contains` belong to the biggest body piece (the shell of the bottle)
  if (pieces.length && (body.explodes || body.contains)) {
    const shell = /** @type {(typeof parts)[number]} */ (parts.find((p) => p.id === pieces[0].id))
    if (body.explodes) shell.explodes = { ...body.explodes }
    if (body.contains) shell.contains = { ...body.contains }
  }

  // joints: touching body pieces are fixed with the body's joint; each movable part hangs on the nearest body piece with its own joint
  /** @type {{ a: string; b: string; kind: JointKind }[]} */
  const joints = []
  const degree = new Map()
  const bodyKind = /** @type {JointKind} */ (body.joint ?? 'screw')
  /** @type {{ a: BodyPiece; b: BodyPiece; gap: number }[]} */
  const edges = []
  for (let i = 0; i < pieces.length; i++)
    for (let j = i + 1; j < pieces.length; j++) {
      const gap = boxGap(pieces[i].box, pieces[j].box)
      if (gap <= 0.01) edges.push({ a: pieces[i], b: pieces[j], gap })
    }
  edges.sort((x, y) => x.gap - y.gap || Math.min(boxVolume(y.a.box), boxVolume(y.b.box)) - Math.min(boxVolume(x.a.box), boxVolume(x.b.box)))
  const uf = new Map(pieces.map((p) => [p.id, p.id]))
  /** @type {(x: string) => string} */
  const find = (x) => (uf.get(x) === x ? x : (uf.set(x, find(/** @type {string} */ (uf.get(x)))), /** @type {string} */ (uf.get(x))))
  // a foam piece lies on what it joins (a cushion on its frame) and is tied to it at most, whatever the body's joint is
  // in a reinforced body the bars hold only the concrete together: what is fixed to it (a meter box, a cross arm) is bolted on
  // a stretch of a member, with the collars cast round it (`clusterStatics`): the member of its stretch
  const memberOf = (/** @type {AnyPiece} */ pc) => pc.indices.map((i) => rec.statics[i].member).find((member) => member !== undefined)
  const kindOf = (/** @type {AnyPiece} */ a, /** @type {AnyPiece} */ b) => {
    const member = memberOf(a)
    if (member !== undefined && member === memberOf(b)) return /** @type {JointKind} */ (cage ? STRETCH_JOINT.reinforced : STRETCH_JOINT.plain)
    if (a.material.includes('glass') || b.material.includes('glass')) return 'clip'
    // a cushion lies on its frame, tied at most: foam joined to anything else holds by a tie
    if ((a.material === 'foam') !== (b.material === 'foam')) return 'tie'
    return cage && (a.material !== body.material || b.material !== body.material) ? 'bolt' : bodyKind
  }
  for (const e of edges) {
    if ((degree.get(e.a.id) ?? 0) >= 5 || (degree.get(e.b.id) ?? 0) >= 5) continue
    degree.set(e.a.id, (degree.get(e.a.id) ?? 0) + 1)
    degree.set(e.b.id, (degree.get(e.b.id) ?? 0) + 1)
    uf.set(find(e.a.id), find(e.b.id))
    joints.push({ a: e.a.id, b: e.b.id, kind: kindOf(e.a, e.b) })
  }
  // keep the body in one piece: link separate components through their closest pair
  for (;;) {
    const roots = [...new Set(pieces.map((p) => find(p.id)))]
    if (roots.length <= 1) break
    /** @type {{ a: BodyPiece; b: BodyPiece; g: number } | null} */
    let best = null
    for (const a of pieces) for (const b of pieces) if (find(a.id) !== find(b.id)) { const g = boxGap(a.box, b.box); if (!best || g < best.g) best = { a, b, g } }
    const pair = /** @type {{ a: BodyPiece; b: BodyPiece; g: number }} */ (/** @type {unknown} */ (best))
    uf.set(find(pair.a.id), find(pair.b.id))
    joints.push({ a: pair.a.id, b: pair.b.id, kind: kindOf(pair.a, pair.b) })
  }
  const hangers = pieces.length ? pieces : []
  for (const m of movers) {
    if (!hangers.length) break
    let best = hangers[0]
    let bg = Infinity
    for (const h of hangers) {
      const g = boxGap(m.box, h.box) * 1000 - Math.log(boxVolume(h.box))
      if (g < bg) {
        bg = g
        best = h
      }
    }
    joints.push({ a: m.id, b: best.id, kind: /** @type {JointKind} */ (m.tag.joint ?? 'hinge') })
  }

  const destructible = { name: type, parts, joints, tags: ['furniture', type], ...(planted ? { fixed: true } : {}) }
  const animations = buildAnimations(spec, partIds, GT, new Set(movers.map((m) => m.source.id)))
  return { spec, pieces, movers, partIds, destructible, animations, statics: rec.statics }
}

// ---------------------------------------------------------------------------------------------------------------------------------------
// The module
// ---------------------------------------------------------------------------------------------------------------------------------------
/**
 * @param {{ GameInteractablesHousehold: HouseholdPack, GameInteractablesThree: InteractablesThree, fillContainers?: (THREE: ThreeLib, group: import('three').Group, spec: ObjectSpec, type: string) => void, createFixtureEmitters?: (spec: ObjectSpec) => import('@adatechnology/game-interactables').FixtureEmitters, createObjectControls?: typeof import('@adatechnology/game-interactables').createObjectControls, polylineLength?: typeof import('@adatechnology/game-interactables').polylineLength, wireRuns?: typeof import('@adatechnology/game-interactables').wireRuns, castWithMember: CastWith, materials?: readonly { id: string; density: number; tension?: { elasticGPa: number; ultimateMPa: number } }[], locale?: string }} options
 * `fillContainers` puts the contents of the containers of a piece of furniture in its group (the entry gives the one that draws them as real items).
 * `createFixtureEmitters` (game-interactables) makes the water of the taps, the shower and the flush run while their handles are worked; without it no water runs.
 * `createObjectControls` (game-interactables) gives each piece what its spec says it does (a TV, a tap, a washing machine, a bin): without it a piece only opens.
 * `castWithMember` (game-interactables, required) casts a collar, a foot or a cap drawn on a pole's shaft with the stretch it is on.
 * `wireRuns` (game-interactables) lays each wire fixed along the pieces on the piece under each stretch of it; without it a wire stays where it was drawn.
 * `polylineLength` (game-interactables) and `materials` (game-destruction `MATERIALS`) hang the wires strung between two points as spans of their material; without them they stay as drawn.
 */
export function createFurnitureArea({ GameInteractablesHousehold: HHP, GameInteractablesThree: GT, fillContainers, createFixtureEmitters, createObjectControls, polylineLength, wireRuns, castWithMember, materials, locale: defaultLocale = 'en' }) {
  // the water the taps, the shower and the flush run while their handles are worked (the room moves the parts; this draws the water)
  const streams = createFixtureEmitters ? createFixtureStreams({ createFixtureEmitters, createEffects: GT.createEffects }) : null
  // the wires strung between two points (a drop from the pole to the house) hang between where their ends are, and snap past their material
  const spans = polylineLength && materials ? createSpanWires({ createSpanWire: GT.createSpanWire, polylineLength, materials }) : null
  const isEn = (/** @type {string} */ l) => (l ?? defaultLocale) === 'en'
  /** @type {Partial<Record<'en' | 'pt-BR', Household>>} */
  const households = {}
  const household = (/** @type {string} */ loc) => {
    const key = isEn(loc) ? 'en' : 'pt-BR'
    return (households[key] ??= HHP.createHousehold({ locale: key, region: key === 'en' ? 'us' : 'br' }))
  }
  /** @type {Record<string, ReturnType<typeof analyse>>} */
  const analyses = {}
  const analysis = (/** @type {string} */ loc, /** @type {string} */ type) => {
    const key = `${isEn(loc) ? 'en' : 'pt-BR'}:${type}`
    return (analyses[key] ??= analyse(household(loc), type, GT, castWithMember))
  }
  /** @type {WeakMap<ThreeLib, import('@adatechnology/game-interactables-three').ThreeAdapter>} */
  const adapters = new WeakMap()
  /** @type {ThreeLib | null} the three.js the pieces were built with: their controls draw with it */
  let builtWith = null

  /**
   * The controls of a piece, from its spec: the room lends its hand and its parts by the room's ids of the parts (the destruction parts the clips move), and the
   * drawing of the state follows it every frame. A piece whose spec does nothing of its own gets none.
   * @param {string} loc
   * @param {string} type
   * @returns {TestableItem['controls']}
   */
  const controlsOf = (loc, type) => {
    const a = analysis(loc, type)
    const s = a.spec
    if (!createObjectControls || !(s.devices?.length || s.fixtures?.length || s.burners?.length || s.uses?.length || s.bowls?.length)) return undefined
    const make = createObjectControls
    const hh = household(loc)
    const roomPart = (/** @type {string} */ part) => a.partIds.get(part) ?? part
    return (root) => {
      const controls = make({ spec: s, locale: isEn(loc) ? 'en' : 'pt-BR', strings: hh.strings })
      /** @type {WeakMap<import('@adatechnology/game-contracts').ItemControlsHost, import('@adatechnology/game-contracts').ItemControlsHost>} */
      const lent = new WeakMap()
      const lend = (/** @type {import('@adatechnology/game-contracts').ItemControlsHost} */ host) => {
        let mine = lent.get(host)
        if (!mine) lent.set(host, (mine = { ...host, setPart: (part, open) => host.setPart(roomPart(part), open), partOpening: (part) => host.partOpening(roomPart(part)) }))
        return mine
      }
      const group = /** @type {import('three').Object3D} */ (root)
      // the drawing of the state goes with the piece: released the moment the room lets go of the piece, not a frame later
      const view = builtWith ? GT.createControlsView(builtWith, { spec: s, root: group, document: globalThis.document }) : null
      if (view) streams?.control({ group, state: () => controls.state(), view })
      return {
        list: (host) => controls.list(lend(host)),
        run: (id, host) => controls.run(id, lend(host)),
        update: (dt, host) => controls.update(dt, lend(host)),
        dispose: () => {
          controls.dispose()
          if (view) streams?.forget(group)
          view?.dispose()
        },
      }
    }
  }

  /**
     * @param {ThreeLib} THREE
     * @param {string} loc
     * @param {string} type
     */
  function build(THREE, loc, type) {
    const a = analysis(loc, type)
    builtWith = THREE
    let gfx = adapters.get(THREE)
    if (!gfx) adapters.set(THREE, (gfx = GT.createThreeAdapter(THREE, { document: globalThis.document })))
    const mesh = gfx.createMeshApi({ quality: 'high', shadows: true })
    const rec = createRecorder(mesh.api)
    const spec = household(loc).build(type, { seed: 1 }, rec.api)
    rec.flush(a.pieces, a.statics)
    const res = mesh.finish(spec)
    for (const l of res.lights) l.removeFromParent()
    const tagGroup = (/** @type {string} */ id, /** @type {string} */ material, /** @type {{ id: string; piece?: string; joint?: string }} */ tag) => {
      const g = res.parts[id]
      if (!g) return
      g.name = id
      g.userData.destructionMaterial = material
      g.userData.destructionPart = id
      g.userData.destructionPiece = tag.piece
      g.traverse((o) => {
        if (!(/** @type {Partial<import('three').Mesh>} */ (o)).isMesh) return
        o.name = id
        o.userData.destructionMaterial = material
        o.userData.destructionPart = id
        o.castShadow = o.userData.material !== 'glass' && o.userData.material !== 'emissive'
        o.receiveShadow = false
      })
    }
    for (const p of a.pieces) tagGroup(p.id, p.material, { id: p.id, piece: p.key })
    for (const m of a.movers) tagGroup(/** @type {string} */ (a.partIds.get(m.source.id)), m.material, { id: m.id, piece: m.tag.piece, joint: m.tag.joint })
    // the wires (a conduit run, the clothesline's cables) are the host's to draw: the kit's tubes, a wire that is a piece of its own tagged as that piece
    for (const wire of GT.wireMeshes(THREE, spec.wires)) {
      const piece = a.pieces.find((p) => p.id === wire.name)
      if (piece) {
        Object.assign(wire.userData, { destructionMaterial: piece.material, destructionPart: piece.id, destructionPiece: piece.key })
        res.group.add(wire)
        continue
      }
      // a wire that is no piece of its own is fixed along what it runs on (the riser strapped up the pole, the earth from the meter box): each stretch of it is
      // drawn with the piece under it, so it goes with that piece when the pole comes down and breaks at the seam between two, never drawn across the air from the
      // top to the stub; it takes no part in what those pieces are or meet
      const wireSpec = (spec.wires ?? []).find((w) => w.id === wire.name)
      const points = wireSpec?.points ?? []
      const top = points.reduce((/** @type {number[] | undefined} */ high, point) => (!high || point[1] > high[1] ? point : high), undefined)
      const holder = top ? fixedOn(a.pieces, top) : undefined
      const mesh = holder ? meshOf(res.parts[holder.id]) : undefined
      // a span (the drop) goes from the piece its upper end is fixed on to where its other end was strung, and hangs between them as they move
      if (mesh && wireSpec && spans?.hang(THREE, { group: res.group, holder: mesh, spec: wireSpec, drawn: wire })) continue
      const runs = wireSpec && wireRuns ? wireRuns({ points: wireSpec.points, step: WIRE_RUN_STEP, holderOf: (point) => fixedOn(a.pieces, point) }) : []
      if (!wireSpec || runs.length === 0) {
        res.group.add(wire)
        continue
      }
      /** @type {import('three').Material} */ (wire.material).dispose()
      wire.geometry.dispose()
      res.group.updateMatrixWorld(true)
      runs.forEach((run, index) => {
        const [tube] = GT.wireMeshes(THREE, [{ ...wireSpec, id: runs.length > 1 ? `${wireSpec.id}_${index}` : wireSpec.id, points: run.points }])
        if (!tube) return
        res.group.add(tube)
        const on = run.holder ? meshOf(res.parts[run.holder.id]) : undefined
        if (!on) return
        Object.assign(tube.userData, { destructionIgnore: true, destructionDebris: true })
        on.attach(tube)
      })
    }
    // household ids can be kebab-case; the groups were named by `finish` with the original id
    res.group.name = type
    res.group.userData.furnitureType = type
    fillContainers?.(THREE, res.group, spec, type)
    streams?.track(res.group, spec, res.parts)
    return res.group
  }

  /**
   * @param {string} loc
   * @param {string} type
   * @param {ReturnType<typeof analyse>} a
   * @param {ObjectSpec} [spec]
   */
  function fluidOf(loc, type, a, spec) {
    const f = FLUIDS[type]
    if (!f) return undefined
    // the water lies in the bowl the piece says it has (`basins`): its floor, its walls. A piece that says none gets the box over its basin piece
    const bowl = spec?.basins?.[0]
    if (bowl) return bowlFluid(f, bowl, a)
    const basin = a.pieces.find((/** @type {{ material: string; }} */ p) => p.material === 'ceramic') ?? a.pieces[0]
    const part = /** @type {(typeof a.destructible.parts)[number]} */ (a.destructible.parts.find((p) => p.id === basin.id))
    const top = part.position[1] + part.shape.size[1] / 2
    return {
      container: {
        capacity: f.capacity,
        liquid: 'water',
        liters: f.liters,
        temperature: 18,
        shape: { kind: /** @type {const} */ ('box'), size: /** @type {Triple} */ ([...f.size]) },
        opening: f.opening,
      },
      part: part.id,
      uses: ['pour'],
      offset: /** @type {Triple} */ ([part.position[0], round(top - f.size[1] - 0.01), part.position[2]]),
    }
  }

  /**
   * The liquid of a piece in the bowl it says (`BasinSpec`): a box as wide and deep as the bowl (an upright cylinder in a round one), from its floor, held by the piece the floor belongs to. Its level is
   * the litres over the bowl's floor area, and never more water than the bowl holds.
   * @param {FluidFixture} f
   * @param {{ from: Triple; to: Triple; shape?: 'box' | 'round' }} bowl
   * @param {ReturnType<typeof analyse>} a
   */
  function bowlFluid(f, bowl, a) {
    const size = /** @type {Triple} */ ([0, 1, 2].map((k) => round(bowl.to[k] - bowl.from[k])))
    const offset = /** @type {Triple} */ ([round((bowl.from[0] + bowl.to[0]) / 2), round(bowl.from[1]), round((bowl.from[2] + bowl.to[2]) / 2)])
    // a round bowl (a toilet's) holds the upright cylinder inside the box, so its water is a disc, never a square in a round bowl. The fluid world fills the shape in
    // proportion to `capacity`: the shape is the whole bowl, so its capacity is what the bowl holds, or the level would stand higher than the litres
    const radius = round(Math.min(size[0], size[2]) / 2)
    const isRound = bowl.shape === 'round'
    const capacity = round((isRound ? Math.PI * radius * radius * size[1] : size[0] * size[1] * size[2]) * 1000, 2)
    const inside = (/** @type {{ position: number[]; shape: { size: number[] } }} */ p) => [0, 1, 2].every((k) => Math.abs(offset[k] + (k === 1 ? 0.005 : 0) - p.position[k]) <= p.shape.size[k] / 2 + 0.01)
    const part = a.destructible.parts.find(inside) ?? a.destructible.parts[0]
    return {
      container: {
        capacity,
        liquid: 'water',
        liters: Math.min(f.liters, round(capacity * BOWL_FILL_MAX, 2)),
        temperature: 18,
        shape: isRound ? { kind: /** @type {const} */ ('cylinder'), radius, height: size[1] } : { kind: /** @type {const} */ ('box'), size },
        opening: Math.min(f.opening, radius),
      },
      part: part?.id,
      uses: ['pour'],
      offset,
    }
  }

  const area = {
    id: 'furniture_area',
    name: isEn(defaultLocale) ? 'Furniture and objects' : 'Móveis e objetos',
    ground: { surface: 'tile_floor' },
    group: isEn(defaultLocale) ? 'Furniture & objects' : 'Móveis e objetos',
    /** @param {import('@adatechnology/game-contracts').ModuleHost} host */
    attach: (host) => {
      const water = streams?.attach(host)
      const wires = spans?.attach(host)
      return () => {
        water?.()
        wires?.()
      }
    },
    /**
     * @param {string} loc
     */
    items(loc) {
      const hh = household(loc)
      return hh.types.map((t) => {
        const a = analysis(loc, t.id)
        /** @type {TestableItem} */
        const item = {
          id: t.id,
          name: t.name,
          build: (/** @type {unknown} */ THREE) => build(/** @type {ThreeLib} */ (THREE), loc, t.id),
          spec: a.destructible,
        }
        if (a.animations.length) item.animations = a.animations
        if (a.spec.seats?.length) item.seats = a.spec.seats
        const fluid = fluidOf(loc, t.id, a, a.spec)
        if (fluid) item.fluid = fluid
        if (!t.solid || t.group === 'window' || t.fixed) item.movable = false
        if (t.pushable) item.pushable = true
        if (t.sounds) item.sounds = t.sounds
        const controls = controlsOf(loc, t.id)
        if (controls) item.controls = controls
        return item
      })
    },
    scenarios: (/** @type {string} */ loc) => buildScenarios(isEn(loc) ? 'en' : 'pt-BR', (/** @type {string} */ type) => analysis(loc, type)),
  }
  return area
}
