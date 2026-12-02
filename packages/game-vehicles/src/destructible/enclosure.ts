/**
 * The cabin of a vehicle as a closed space for the smoke, dust and steam of the host's effects (`EffectSink.enclose` of the contracts): a shut car
 * keeps the smoke out. It is open where it is in the real world: a door standing open, a window shattered, a door, glass or roof torn off or burnt
 * away; a bullet hole lets a little in at a rate that grows with its size, and the gaps of a shut door let a trace in.
 */
import type { Enclosure, EnclosureBox, ObjectState, Vec3 } from '@adatechnology/game-contracts'
import type { Object3D, Quaternion, Vector3 } from '../three-types'

import type { VehicleContext } from '../api'
import type { EngineBay } from '../engine-smoke'
import type { LocalBox, PartRole, VehicleModel } from './model'
import { knownRoofLine, rememberRoofLine, roofLine } from './roof-line'
import type { RoofLineBox } from './roof-line'

/** The cabin box a vehicle with an interior records (`kit.interior`), in the vehicle's own space: x along it, `z` the inner half width. */
export interface CabinBox {
  readonly x0: number
  readonly x1: number
  readonly y0: number
  readonly y1: number
  readonly z: number
}

/** What the cabin enclosure reads of a vehicle: its parts and their state (any `DestructibleImpl` of a vehicle has these). */
export interface CabinSource {
  readonly vehicle: VehicleContext
  readonly model: VehicleModel
  state(): ObjectState
}

export interface CabinEnclosureOptions {
  /** The object the destructible answers in (its `frame` option, where the host placed the vehicle): the holes of `state()` are in its space. Default `vehicle.root`. */
  readonly frame?: unknown
  /** Gaps of the shut doors and vents, share per second of the smoke pressing on the closed shell (default {@link CABIN_LEAK}). */
  readonly leak?: number
  /** How open a door or lid has to be (share of its full swing) to count as open (default 0.06: ajar). */
  readonly ajar?: number
}

/** The gaps of a shut car (door seals, the vents, the dash): about 2 % per second of what presses on it seeps in. */
export const CABIN_LEAK = 0.02
/** A bullet hole lets the smoke that presses on the patch around it through at this many per second per square metre of hole: a 9 mm hole about 0.2 a second, a slug's 0.8. */
const HOLE_RATE_PER_AREA = 3000
/** A crack in laminated glass opens this much more gap per metre of its length (share of the shut car's gaps). */
const CRACK_GAP_PER_METRE = 0.5
/** How far an opening sticks out through the shell on either side, metres (so smoke about to cross it finds it). */
const THROUGH = 0.18
/** Half size of the patch of shell around a bullet hole that it lets smoke through, metres. */
const HOLE_PATCH = 0.12
/** The full swing of a door or lid in the clips, radians (`createVehicleClips`). */
const FULL_SWING = 1.15
/** The parts that make the shell of the cabin: when one is gone, the cabin is open there. */
const SHELL_ROLES: ReadonlySet<PartRole> = new Set<PartRole>(['door', 'glass', 'roof', 'lid', 'panel', 'pillar'])
const GONE = new Set(['broken', 'melted', 'ashes'])

const HINGED: ReadonlySet<PartRole> = new Set<PartRole>(['door', 'lid'])

/**
 * The roof over a space of the vehicle (`roofLine`), read once from the body with everything shut: a lid standing open is drawn somewhere else, so
 * until all of them are shut the space is held by its box (`undefined`).
 */
function roofLineOf(source: CabinSource, space: string, box: RoofLineBox, ajar: number): readonly number[] | undefined {
  const c = source.vehicle
  const node = c.vehicle
  const known = knownRoofLine(node, space)
  if (known) return known
  if (!node?.traverse) return undefined
  for (const def of source.model.parts) if (HINGED.has(def.role) && swingOf(c, def.id) > ajar) return undefined
  const line = roofLine(node, box)
  rememberRoofLine(node, space, line)
  return line
}

/** The cabin box of a vehicle, or `null` when it has none (a bike, a vehicle with no interior). */
export function cabinBoxOf(vehicle: VehicleContext): CabinBox | null {
  const cabin = (vehicle.meta as { cabin?: CabinBox }).cabin
  if (!cabin || !(cabin.x1 > cabin.x0) || !(cabin.y1 > cabin.y0) || !(cabin.z > 0)) return null
  return cabin
}

/** How far a door or lid stands open, 0 shut to 1 at the end of its clip: the turn of its drawn hinge from rest (the room poses it by the part id). */
export function swingOf(vehicle: VehicleContext, partId: string): number {
  const pivot = vehicle.vehicle?.getObjectByName?.(partId)
  const q = pivot?.quaternion
  if (!q) return 0
  const angle = 2 * Math.acos(Math.min(1, Math.abs(q.w as number)))
  return Math.min(1, angle / FULL_SWING)
}

const overlaps = (b: LocalBox, c: CabinBox, margin: number): boolean =>
  Math.abs(b.center[0] - (c.x0 + c.x1) / 2) <= b.size[0] / 2 + (c.x1 - c.x0) / 2 + margin &&
  Math.abs(b.center[1] - (c.y0 + c.y1) / 2) <= b.size[1] / 2 + (c.y1 - c.y0) / 2 + margin &&
  Math.abs(b.center[2]) <= b.size[2] / 2 + c.z + margin

/**
 * The cabin of `source` as an `Enclosure` in world space, or `null` when there is no closed cabin (no interior, the vehicle exploded, every shell
 * part gone). Call it each frame, or when the vehicle moves or changes, and hand it to `EffectSink.enclose`.
 */
export function cabinEnclosure(source: CabinSource, options: CabinEnclosureOptions = {}): Enclosure | null {
  const c = source.vehicle
  const cabin = cabinBoxOf(c)
  const node = c.vehicle
  if (!cabin || !node?.localToWorld) return null
  const state = source.state()
  if (state.destroyed) return null
  // the vehicle's own three.js classes, whatever namespace built it
  const V3 = node.position.constructor as new (x?: number, y?: number, z?: number) => Vector3
  const Quat = node.quaternion.constructor as new () => Quaternion
  const mid: Vec3 = [(cabin.x0 + cabin.x1) / 2, (cabin.y0 + cabin.y1) / 2, 0]
  const half: Vec3 = [(cabin.x1 - cabin.x0) / 2, (cabin.y1 - cabin.y0) / 2, cabin.z]
  const ajar = options.ajar ?? 0.06
  const byId = new Map(state.parts.map((p) => [p.id, p]))
  const mainGroup = state.groups[0] ? new Set(state.groups[0]) : null
  const openings: EnclosureBox[] = []
  let crackLength = 0
  const toCabin = (b: LocalBox): EnclosureBox => ({
    center: [b.center[0] - mid[0], b.center[1] - mid[1], b.center[2] - mid[2]],
    halfSize: [b.size[0] / 2 + THROUGH, b.size[1] / 2 + THROUGH, b.size[2] / 2 + THROUGH],
  })
  // the holes of state() are in the frame's space: back to the vehicle's own
  node.updateWorldMatrix?.(true, false)
  const frame = (options.frame ?? c.root) as { localToWorld?: Object3D['localToWorld']; updateWorldMatrix?: Object3D['updateWorldMatrix'] } | null | undefined
  frame?.updateWorldMatrix?.(true, false)
  const inverse = node.matrixWorld.clone().invert()
  for (const def of source.model.parts) {
    if (!SHELL_ROLES.has(def.role) || !overlaps(def.box, cabin, 0.12)) continue
    const part = byId.get(def.id)
    if (!part) continue
    const gone = GONE.has(part.status) || (mainGroup !== null && !mainGroup.has(def.id))
    const swung = (def.role === 'door' || def.role === 'lid') && swingOf(c, def.id) > ajar
    if (gone || swung) {
      openings.push(toCabin(def.box))
      continue
    }
    for (const hole of part.holes) {
      if (!hole.through && def.material !== 'glass') continue
      const area = Math.PI * (hole.diameter / 2) ** 2
      const p = new V3(hole.point[0], hole.point[1], hole.point[2])
      if (frame?.localToWorld) frame.localToWorld(p)
      p.applyMatrix4(inverse)
      openings.push({
        center: [p.x - mid[0], p.y - mid[1], p.z - mid[2]],
        halfSize: [HOLE_PATCH, HOLE_PATCH, HOLE_PATCH],
        // the patch is far bigger than the hole: only a share of what crosses it passes, more for a bigger hole
        rate: Math.min(4, area * HOLE_RATE_PER_AREA),
      })
    }
    for (const crack of part.cracks) crackLength += crack.length
  }
  const center = node.localToWorld(new V3(mid[0], mid[1], mid[2]))
  const q = node.getWorldQuaternion(new Quat())
  const scale = node.getWorldScale(new V3())
  const leak = (options.leak ?? CABIN_LEAK) * (1 + crackLength * CRACK_GAP_PER_METRE)
  // the roof comes down to the windshield and the rear glass: the air of the cabin ends under them, not at the top of its box
  const roof = roofLineOf(source, 'cabin', { x0: cabin.x0, x1: cabin.x1, floor: cabin.y0, top: cabin.y1, z: cabin.z }, ajar)
  return {
    center: [center.x, center.y, center.z],
    halfSize: [half[0] * Math.abs(scale.x), half[1] * Math.abs(scale.y), half[2] * Math.abs(scale.z)],
    orientation: [q.x, q.y, q.z, q.w],
    ...(roof ? { ceiling: roof.map((y) => y * Math.abs(scale.y)) } : {}),
    openings: openings.map((o) => ({ ...o, center: [o.center[0] * scale.x, o.center[1] * scale.y, o.center[2] * scale.z], halfSize: [o.halfSize[0] * Math.abs(scale.x), o.halfSize[1] * Math.abs(scale.y), o.halfSize[2] * Math.abs(scale.z)] })),
    leak,
  }
}


/** The gaps of a shut hood let the smoke under it through at this many per second where it presses on them: the seam along each side, and the wider one at the foot of the windshield (the cowl, where the cabin's air is taken in). */
const SEAM_RATE = 2
const COWL_RATE = 6
/** Half the width of the strip of lid over a seam that lets smoke through, metres (the gap and the smoke that curls round the hood's edge). */
const SEAM_HALF = 0.035
/** The grille and the radiator behind it: the front of the bay lets through this many per second of what presses on it. */
const GRILLE_RATE = 1.5
/** What still seeps through the bay's panels elsewhere (the wheel arches, the lamps), share per second. */
export const BAY_LEAK = 0.05

/** The engine bay of a vehicle, or `null` when it has none (no hood drawn: a bike, a bus with the engine at the back). */
export function bayBoxOf(vehicle: VehicleContext): EngineBay | null {
  const bay = (vehicle.meta as { bay?: EngineBay }).bay
  if (!bay || !(bay.x1 > bay.x0) || !(bay.top > bay.floor) || !(bay.zw > 0)) return null
  return bay
}

/**
 * The engine bay of `source` as an `Enclosure` in world space, or `null` when there is none (no bay, the vehicle exploded): what burns or boils under
 * the hood stays under it. A shut hood lets the smoke out where a real one does: along its seams with the fenders, at the cowl by the windshield and
 * through the grille. A hood standing open, torn off or burnt away leaves the whole top open, and the smoke rises straight out of the bay.
 */
export function bayEnclosure(source: CabinSource, options: CabinEnclosureOptions = {}): Enclosure | null {
  const c = source.vehicle
  const bay = bayBoxOf(c)
  const node = c.vehicle
  if (!bay || !node?.localToWorld) return null
  const state = source.state()
  if (state.destroyed) return null
  const V3 = node.position.constructor as new (x?: number, y?: number, z?: number) => Vector3
  const Quat = node.quaternion.constructor as new () => Quaternion
  const mid: Vec3 = [(bay.x0 + bay.x1) / 2, (bay.floor + bay.top) / 2, 0]
  const half: Vec3 = [(bay.x1 - bay.x0) / 2, (bay.top - bay.floor) / 2, bay.zw]
  const ajar = options.ajar ?? 0.06
  const mainGroup = state.groups[0] ? new Set(state.groups[0]) : null
  // the hood: the lid of this space. No hood part (a model with the bay open to the sky) is an open top too
  const hoods = source.model.parts.filter((def) => def.role === 'hood')
  const shut = hoods.length > 0 && hoods.every((def) => {
    const part = state.parts.find((p) => p.id === def.id)
    const gone = !part || GONE.has(part.status) || (mainGroup !== null && !mainGroup.has(def.id))
    return !gone && swingOf(c, def.id) <= ajar
  })
  const top = half[1]
  const openings: EnclosureBox[] = shut
    ? [
        // the cowl: across the whole width at the firewall
        { center: [-half[0], top, 0], halfSize: [SEAM_HALF, SEAM_HALF, half[2]], rate: COWL_RATE },
        // the seams with the two fenders
        { center: [0, top, half[2]], halfSize: [half[0], SEAM_HALF, SEAM_HALF], rate: SEAM_RATE },
        { center: [0, top, -half[2]], halfSize: [half[0], SEAM_HALF, SEAM_HALF], rate: SEAM_RATE },
        // the grille: the lower half of the front wall (over it is the nose of the hood, which is sheet: what left there came out on top of the hood)
        { center: [half[0], -half[1] / 2, 0], halfSize: [SEAM_HALF, half[1] / 2, half[2]], rate: GRILLE_RATE },
      ]
    : [{ center: [0, top, 0], halfSize: [half[0], THROUGH, half[2]] }]
  node.updateWorldMatrix?.(true, false)
  const center = node.localToWorld(new V3(mid[0], mid[1], mid[2]))
  const q = node.getWorldQuaternion(new Quat())
  const scale = node.getWorldScale(new V3())
  return {
    center: [center.x, center.y, center.z],
    halfSize: [half[0] * Math.abs(scale.x), half[1] * Math.abs(scale.y), half[2] * Math.abs(scale.z)],
    orientation: [q.x, q.y, q.z, q.w],
    openings: openings.map((o) => ({ ...o, center: [o.center[0] * scale.x, o.center[1] * scale.y, o.center[2] * scale.z], halfSize: [o.halfSize[0] * Math.abs(scale.x), o.halfSize[1] * Math.abs(scale.y), o.halfSize[2] * Math.abs(scale.z)] })),
    leak: options.leak ?? BAY_LEAK,
  }
}

/** A closed space of one vehicle (its cabin, its engine bay), kept between frames ({@link trackCabinEnclosure}, {@link trackBayEnclosure}). */
export interface TrackedCabin {
  /** The space as it is now: the same object as the last call when nothing it is made from changed. */
  current(): Enclosure | null
  /** Whether the last `current()` worked the space out anew (the vehicle moved, a door swung, a part was hit, broke or burnt). */
  readonly changed: boolean
}

/**
 * A closed space of a vehicle followed frame after frame: it is worked out again only when what it is made from changed, which is where the vehicle
 * stands (its world matrix), how far each hinged part of its shell is swung (the turn of its hinge) and the state of its parts (the destructible hands
 * the same `state()` until a hit, a fire or a blast changes it). A parked car asks for nothing.
 */
function track(source: CabinSource, options: CabinEnclosureOptions, work: (source: CabinSource, options: CabinEnclosureOptions) => Enclosure | null, hinged: (role: PartRole) => boolean): TrackedCabin {
  const node = source.vehicle.vehicle
  const frame = (options.frame ?? source.vehicle.root) as { updateWorldMatrix?: Object3D['updateWorldMatrix'] } | null | undefined
  const placed = new Float64Array(16).fill(NaN)
  // the hinges of the doors and lids of the shell (the nodes named after the parts), found once
  const hinges: Object3D[] = []
  for (const def of source.model.parts) {
    if (!hinged(def.role)) continue
    const hinge = node?.getObjectByName?.(def.id)
    if (hinge) hinges.push(hinge)
  }
  const swung = new Float64Array(hinges.length * 4).fill(NaN)
  let state: ObjectState | null = null
  let enclosure: Enclosure | null = null
  let changed = false
  /** Writes `values` over `kept` from `at` and says whether any differed. */
  const differs = (kept: Float64Array, at: number, values: ArrayLike<number>, count: number): boolean => {
    let different = false
    for (let k = 0; k < count; k++) {
      if (kept[at + k] === values[k]) continue
      kept[at + k] = values[k]!
      different = true
    }
    return different
  }
  return {
    get changed() {
      return changed
    },
    current() {
      if (!node?.updateWorldMatrix) return null
      frame?.updateWorldMatrix?.(true, false)
      node.updateWorldMatrix(true, false)
      let different = differs(placed, 0, node.matrixWorld.elements, 16)
      for (let h = 0; h < hinges.length; h++) {
        const q = hinges[h]!.quaternion
        if (swung[h * 4] !== q.x || swung[h * 4 + 1] !== q.y || swung[h * 4 + 2] !== q.z || swung[h * 4 + 3] !== q.w) {
          swung[h * 4] = q.x
          swung[h * 4 + 1] = q.y
          swung[h * 4 + 2] = q.z
          swung[h * 4 + 3] = q.w
          different = true
        }
      }
      const now = source.state()
      if (now !== state) {
        state = now
        different = true
      }
      changed = different
      if (different) enclosure = work(source, options)
      return enclosure
    },
  }
}

/** `cabinEnclosure` of a vehicle followed frame after frame: worked out again only when the vehicle moved, a door or lid of the shell swung or a part changed. */
export function trackCabinEnclosure(source: CabinSource, options: CabinEnclosureOptions = {}): TrackedCabin {
  return track(source, options, cabinEnclosure, (role) => role === 'door' || role === 'lid')
}

/** `bayEnclosure` of a vehicle followed frame after frame: worked out again only when the vehicle moved, the hood swung or a part changed. */
export function trackBayEnclosure(source: CabinSource, options: CabinEnclosureOptions = {}): TrackedCabin {
  return track(source, options, bayEnclosure, (role) => role === 'hood')
}
