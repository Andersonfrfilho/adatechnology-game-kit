import type { LocalBox, PartDef, PartRole } from './model'

/** The wheel and what hangs on it: boxes of their own, so the space under the body between the wheels stays open. */
const WHEEL_ROLES: ReadonlySet<PartRole> = new Set<PartRole>(['rim', 'tyre', 'brakes', 'shocks'])
/** The cabin's shell: where it begins and ends along the vehicle cuts the body into the nose, the cabin and the tail. */
const CABIN_ROLES: ReadonlySet<PartRole> = new Set<PartRole>(['roof', 'pillar', 'glass'])
/** A length of body (m) longer than this is cut again: a bus is not one box over its whole length. */
const SLAB_MAX = 2
/** Lengths of body (m) shorter than this are not a slab of their own. */
const SLAB_MIN = 0.05
/** Wheels on one side this close (m) along the vehicle are one box (a tandem axle). */
const WHEEL_GAP = 0.5
/** Boxes a proxy has at most: few enough for a physics engine to take as one body's stand-in. */
export const MAX_PROXY_BOXES = 12
/** Facing faces of two boxes closer than this (m) are joined: a particle put a skin off one face (5 mm) never lands in the box across the slot. */
const SLOT = 0.02

interface Range {
  min: [number, number, number]
  max: [number, number, number]
}

const emptyRange = (): Range => ({ min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] })

const rangeOf = (box: LocalBox): Range => ({
  min: [box.center[0] - box.size[0] / 2, box.center[1] - box.size[1] / 2, box.center[2] - box.size[2] / 2],
  max: [box.center[0] + box.size[0] / 2, box.center[1] + box.size[1] / 2, box.center[2] + box.size[2] / 2],
})

const grow = (into: Range, from: Range): void => {
  for (let k = 0; k < 3; k++) {
    into.min[k] = Math.min(into.min[k]!, from.min[k]!)
    into.max[k] = Math.max(into.max[k]!, from.max[k]!)
  }
}

const isEmpty = (range: Range): boolean => !(range.max[0] >= range.min[0] && range.max[1] >= range.min[1] && range.max[2] >= range.min[2])

const boxOf = (range: Range): LocalBox => ({
  center: [(range.min[0] + range.max[0]) / 2, (range.min[1] + range.max[1]) / 2, (range.min[2] + range.max[2]) / 2],
  size: [range.max[0] - range.min[0], range.max[1] - range.min[1], range.max[2] - range.min[2]],
})

const isUsable = (box: LocalBox): boolean => box.center.every(Number.isFinite) && box.size.every((side) => Number.isFinite(side) && side >= 0)

/** The cuts along x (the vehicle's length): its ends, where the cabin begins and ends, and more cuts in any length over `SLAB_MAX`. */
function slabCuts(body: readonly Range[], cabin: Range): number[] {
  const whole = emptyRange()
  for (const range of body) grow(whole, range)
  const ends = [whole.min[0], whole.max[0]]
  if (!isEmpty(cabin)) ends.push(Math.max(whole.min[0], Math.min(whole.max[0], cabin.min[0])), Math.max(whole.min[0], Math.min(whole.max[0], cabin.max[0])))
  ends.sort((a, b) => a - b)
  const cuts: number[] = [ends[0]!]
  for (const end of ends.slice(1)) if (end - cuts[cuts.length - 1]! >= SLAB_MIN) cuts.push(end)
  if (cuts.length === 1) cuts.push(ends[ends.length - 1]!)
  const out: number[] = [cuts[0]!]
  for (let i = 1; i < cuts.length; i++) {
    const from = cuts[i - 1]!
    const length = cuts[i]! - from
    const pieces = Math.max(1, Math.ceil(length / SLAB_MAX - 1e-9))
    for (let j = 1; j <= pieces; j++) out.push(j === pieces ? cuts[i]! : from + (length * j) / pieces)
  }
  return out
}

const overlaps = (a: number, b: number, c: number, d: number, gap: number): boolean => a <= d + gap && c <= b + gap

const contains = (range: Range, x: number, y: number, z: number): boolean =>
  x >= range.min[0] && x <= range.max[0] && y >= range.min[1] && y <= range.max[1] && z >= range.min[2] && z <= range.max[2]

/** The wheels' boxes, one per group of wheels on one side that touch or stand close along the vehicle (a tandem axle is one group). */
function wheelGroups(wheels: readonly Range[]): Range[] {
  const groups: Range[] = wheels.map((range) => ({ min: [...range.min], max: [...range.max] }))
  for (let merged = true; merged; ) {
    merged = false
    for (let i = 0; i < groups.length && !merged; i++) {
      for (let j = i + 1; j < groups.length && !merged; j++) {
        const a = groups[i]!
        const b = groups[j]!
        if (!overlaps(a.min[2], a.max[2], b.min[2], b.max[2], 0) || !overlaps(a.min[0], a.max[0], b.min[0], b.max[0], WHEEL_GAP)) continue
        grow(a, b)
        groups.splice(j, 1)
        merged = true
      }
    }
  }
  return groups
}

const volumeOf = (range: Range): number => (range.max[0] - range.min[0]) * (range.max[1] - range.min[1]) * (range.max[2] - range.min[2])

/** At most `MAX_PROXY_BOXES`: while there are more, the two whose box together grows least are one. */
function fewest(ranges: Range[]): Range[] {
  while (ranges.length > MAX_PROXY_BOXES) {
    let best = Infinity
    let pair: [number, number] = [0, 1]
    for (let i = 0; i < ranges.length; i++) {
      for (let j = i + 1; j < ranges.length; j++) {
        const joined = emptyRange()
        grow(joined, ranges[i]!)
        grow(joined, ranges[j]!)
        const added = volumeOf(joined) - volumeOf(ranges[i]!) - volumeOf(ranges[j]!)
        if (added < best) {
          best = added
          pair = [i, j]
        }
      }
    }
    grow(ranges[pair[0]]!, ranges[pair[1]]!)
    ranges.splice(pair[1], 1)
  }
  return ranges
}

/** Closes each slot narrower than `SLOT` between two boxes facing each other (overlapping on the other two axes): the box below the slot grows across it. */
function closeSlots(ranges: Range[]): Range[] {
  for (const a of ranges) {
    for (const b of ranges) {
      if (a === b) continue
      for (let k = 0; k < 3; k++) {
        const gap = b.min[k]! - a.max[k]!
        if (!(gap > 0 && gap < SLOT)) continue
        let facing = true
        for (let other = 0; other < 3; other++) if (other !== k && !(a.min[other]! < b.max[other]! && b.min[other]! < a.max[other]!)) facing = false
        if (facing) a.max[k] = b.min[k]!
      }
    }
  }
  return ranges
}

/** Gathers what a vehicle draws (`add`, a vertex at a time) into its proxy boxes (`boxes`): see {@link vehicleProxy}. */
export interface VehicleProxyBuilder {
  /** One drawn vertex, in `c.vehicle` coordinates. */
  add(x: number, y: number, z: number): void
  /** The boxes of what was added: the lengths of body, then the groups of wheels, each one only when something was drawn in it. */
  boxes(): LocalBox[]
}

/**
 * The vehicle's proxy (`DestructibleImpl.proxy`): the body cut along its length at the ends of its cabin and every `SLAB_MAX` metres, and the wheels, a group
 * of them on one side (a tandem axle) together. The cuts and the wheels come from the boxes of the parts; each box is the box of the drawn vertices in it, so
 * it holds all that is drawn there (an antenna, a gun barrel or a rotor past the boxes of the parts too). Smoke and small debris meet these few boxes instead
 * of the drawn surface.
 */
export function vehicleProxy(parts: readonly Pick<PartDef, 'role' | 'box'>[]): VehicleProxyBuilder {
  const body: Range[] = []
  const wheels: Range[] = []
  const cabin = emptyRange()
  for (const part of parts) {
    if (!isUsable(part.box)) continue
    const range = rangeOf(part.box)
    if (WHEEL_ROLES.has(part.role)) wheels.push(range)
    else body.push(range)
    if (CABIN_ROLES.has(part.role)) grow(cabin, range)
  }
  const cuts = body.length > 0 ? slabCuts(body, cabin) : []
  const groups = wheelGroups(wheels)
  const wheelBoxes = groups.map(emptyRange)
  const slabs = cuts.slice(1).map(emptyRange)
  // a vehicle with no body part and no wheel (none in the fleet) still gets one box of all it draws
  const loose = emptyRange()
  const point: Range = { min: [0, 0, 0], max: [0, 0, 0] }
  const slabAt = (x: number): number => {
    if (slabs.length === 0) return -1
    let index = 0
    while (index < slabs.length - 1 && x > cuts[index + 1]!) index++
    return index
  }
  return {
    add(x, y, z) {
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return
      point.min[0] = point.max[0] = x
      point.min[1] = point.max[1] = y
      point.min[2] = point.max[2] = z
      for (let i = 0; i < groups.length; i++) {
        if (!contains(groups[i]!, x, y, z)) continue
        grow(wheelBoxes[i]!, point)
        return
      }
      // past the body's ends (a gun barrel, a tow bar) a vertex goes to the end slab
      const slab = slabAt(x)
      grow(slab >= 0 ? slabs[slab]! : loose, point)
    },
    boxes: () => closeSlots(fewest([...slabs, ...wheelBoxes, loose].filter((range) => !isEmpty(range)))).map(boxOf),
  }
}
