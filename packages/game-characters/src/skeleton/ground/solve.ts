import { centreOfMass, hullOf, outsideOf } from '../interaction/check'
import { copyJoints, createPose, createPosedSkeleton, jointsUnder, poseJoints, poseSkeleton } from '../skeleton'
import type { PosedSkeleton, Skeleton } from '../skeleton'
import { ELEMENT_STRIDE, centreInto, groundBody, lowestPointOf, lowsInto, partIndex, supportPoints } from './volume'
import type { GroundPart, GroundVolume } from './volume'

/**
 * Inverse kinematics against the floor plane (owner, 2026-12-15: "ground contacts solved by IK against the floor plane"). A posture is DATA: the angles it declares, the angles the
 * solver may move within their joint ranges, the parts that must touch the floor, the parts that must stay off it, and whether the centre of mass must stand over the support.
 * `solveGroundKey` moves the free angles of ONE body (damped least squares, Levenberg-Marquardt with a trust region, from the declared angles and a few starts around them, on the
 * forward kinematics of the pure skeleton) until its declared contacts touch and no part is under the floor: the same posture lands for a child, a tall man and an elder, each with
 * its own proportions. The result is put down by `groundBody` (the lowest point of the whole body on y = 0).
 */
export type GroundKeySpec = {
  /** Declared angles, degrees by `joint.axis` (`hipL.flexion`), or by a base joint for both sides (`hip.flexion`). An angle not named is 0. */
  readonly angles: Readonly<Record<string, number>>
  /**
   * What the solver may move: `joint.axis` of one joint (`ankleL.dorsiflexion`), a base joint moving both sides together (`ankle.dorsiflexion`: the right side is the mirror, so one
   * value is the symmetric movement), or `root.x` / `root.z` (the pelvis over the floor). Each starts at its declared value and stays inside its joint's range.
   */
  readonly free?: readonly string[]
  /** Where a free angle may go, by the name used in `free`, degrees `[min, max]` inside its joint's range: the span the posture's source measured, so the contacts cannot pull the body into another posture. */
  readonly bounds?: Readonly<Record<string, readonly [number, number]>>
  /** Degrees kept inside both ends of every joint's range, so the curve through the keys does not run past the limit between two keys that sit at it. */
  readonly margin?: number
  /** Parts that rest on the floor; an inner list is one contact made by whichever of its parts is lowest. */
  readonly touch?: readonly (GroundPart | readonly GroundPart[])[]
  /** Parts held at least `CLEAR` off the floor (the heels of a squat on the balls of the feet). */
  readonly clear?: readonly GroundPart[]
  /** The centre of mass over the support polygon of the touching parts, `BALANCE_MARGIN` inside it (a static posture). */
  readonly balance?: boolean
  /** The parts `balance` reads the support over, when not every touch part: an in-between keeps the parts of its near end on the floor while its weight moves over the parts both ends share. */
  readonly support?: readonly GroundPart[]
  /**
   * Parts placed over the floor plane: the mean centre of the elements of `parts` at `x` and `z` where given (the root's x and z are not free then: the frame is the pelvis'), and, with `height`,
   * their lowest point that high over the floor (a swinging hand, a knee lifted a few centimetres, a belly kept off the floor). A gait's planted limb moves back in this frame, a swinging one forward.
   */
  readonly place?: readonly Place[]
  /** The angles the search starts from, by the names of `free` (default: the declared angles): the declared ones keep pulling the pose, so a key solved from its neighbour's answer stays the same key. */
  readonly start?: Readonly<Record<string, number>>
  /** How hard the declared angles pull, per degree, against the contacts' per metre of 400 (default `W_DECLARED`): a gait key keeps near its posture's pose with more. */
  readonly pull?: number
  /** How close every contact and place must come for the search to stop before its polish, metres (default half of `TOUCH_BAND`): a gait's keys ask for less, so the curve through them stays within the band. */
  readonly within?: number
  /**
   * How much harder than a contact's gap a part's depth under the floor weighs (default 1). Many contacts that cannot all touch at once share what is left between them, some a little under the floor;
   * the floor then puts the deepest on it and lifts the rest by that much. A gait's keys weigh the depth more, so what is left stays above the floor where the contacts' band reads it.
   */
  readonly floor?: number
}

/**
 * `below` and `above`: the lowest point of the parts no higher, or no lower, than this over the floor, metres (one-sided `height`s: a foot kept low without being put on the floor, a belly kept within a
 * band of heights over it).
 */
export type Place = { readonly parts: readonly GroundPart[]; readonly x?: number; readonly z?: number; readonly height?: number; readonly below?: number; readonly above?: number }

/** How far a cleared part stays off the floor, metres. */
export const CLEAR = 0.02
/** How far inside the support polygon the solver puts the centre of mass, metres. */
export const BALANCE_MARGIN = 0.02
/**
 * How far inside the support a balanced key must keep the centre of mass to count as met, metres: half the solver's margin. A posture with the centre of mass
 * on the edge of its feet is not held but tipping, and the blend into it leaves the support (the 6-year-old's heels-down squat stood 2.8 mm inside); such a
 * body takes the next variant (heels up) instead.
 */
export const STABLE = BALANCE_MARGIN / 2
/** The band of height a point of the body counts as touching the floor in, metres. */
export const TOUCH_BAND = 0.01

/** A solved key: every named angle (declared and free, as posed: inside the ranges), the root, and how well it met its contacts. */
export type SolvedKey = {
  readonly angles: Readonly<Record<string, number>>
  readonly root: readonly [number, number, number]
  /** The largest gap of a touch contact, metres. */
  readonly gap: number
  /** How far the centre of mass is outside the support polygon of the touching parts, metres, negative inside (0 without `balance`). */
  readonly offBalance: number
  /** The posed, grounded body. */
  readonly posed: PosedSkeleton
}

type Variable = { readonly name: string; readonly slots: readonly number[]; readonly min: number; readonly max: number; readonly declared: number }

const slotsOf = (skeleton: Skeleton, name: string): { slots: number[]; min: number; max: number; ids: string[]; axis: string } => {
  const [joint, axis] = name.split('.') as [string, string]
  const ids = skeleton.index.has(joint) ? [joint] : [`${joint}L`, `${joint}R`]
  const slots: number[] = []
  let min = -Infinity
  let max = Infinity
  for (const id of ids) {
    const i = skeleton.index.get(id)
    const k = i === undefined ? -1 : skeleton.defs[i]!.axes.findIndex((a) => a.name === axis)
    if (i === undefined || k < 0) throw new Error(`ground posture: no joint axis ${name}`)
    slots.push(skeleton.slot[i]! + k)
    min = Math.max(min, skeleton.min[i * 3 + k]!)
    max = Math.min(max, skeleton.max[i * 3 + k]!)
  }
  return { slots, min, max, ids, axis }
}

/** The free variables of a spec, and the root's height always (the solver holds the body at a height and keeps every part out of the floor; the floor puts it down after). */
const parseVariables = (skeleton: Skeleton, spec: GroundKeySpec): Variable[] =>
  [...(spec.free ?? []), 'root.y'].map((name) => {
    if (name.startsWith('root.')) return { name, slots: [name === 'root.x' ? 0 : name === 'root.y' ? 1 : 2], min: -5, max: 5, declared: 0 }
    const { slots, min, max, ids, axis } = slotsOf(skeleton, name)
    const [low, high] = spec.bounds?.[name] ?? [min, max]
    const m = spec.margin ?? 0
    return { name, slots, min: Math.max(min + m, low), max: Math.min(max - m, high), declared: spec.angles[`${ids[0]}.${axis}`] ?? spec.angles[name] ?? 0 }
  })

/** The pose of the declared angles (both `joint.axis` of a sided joint and a base name for both sides are accepted). */
export const declaredPose = (skeleton: Skeleton, angles: Readonly<Record<string, number>>): Float64Array => {
  const pose = createPose(skeleton)
  for (const [name, value] of Object.entries(angles)) for (const slot of slotsOf(skeleton, name).slots) pose[slot] = value
  return pose
}

/** `declaredPose` into `out` (a pose of this skeleton the caller keeps, rewritten whole): no allocation per call, for what is laid every frame. */
export const declaredPoseInto = (skeleton: Skeleton, angles: Readonly<Record<string, number>>, out: Float64Array): Float64Array => {
  out.fill(0)
  for (const [name, value] of Object.entries(angles)) for (const slot of slotsOf(skeleton, name).slots) out[slot] = value
  return out
}

const COM = new Float64Array(3)
const P = new Float64Array(3)
const partsOf = (entry: GroundPart | readonly GroundPart[]): number[] => (typeof entry === 'string' ? [partIndex(entry)] : entry.map(partIndex))

/** The lowest point of the parts in `parts` of the posed body into `out`; returns its y. */
export const lowestOfParts = (volume: GroundVolume, posed: PosedSkeleton, parts: readonly number[], out: Float64Array): number => {
  let lowest = Infinity
  const s = volume.elements
  for (let e = 0; e < volume.count; e++) {
    if (!parts.includes(s[e * ELEMENT_STRIDE + 13]!)) continue
    const y = lowestPointOf(volume, posed, e, P, 0)
    if (y < lowest) {
      lowest = y
      out[0] = P[0]!
      out[1] = P[1]!
      out[2] = P[2]!
    }
  }
  return lowest
}

/** The band the solver reads the support polygon in, metres. */
const SOLVE_BAND = 0.02

/**
 * How far the posed body's centre of mass is outside the convex hull of the points of `parts` within `band` of the floor, metres (negative inside); with fewer than three points, the
 * distance to the nearest one (positive). Allocates.
 */
export const offSupport = (volume: GroundVolume, posed: PosedSkeleton, parts: readonly number[] | null, band = TOUCH_BAND): number => {
  centreOfMass(volume.skeleton, posed, COM)
  return outsideSupport(volume, posed, parts, COM[0]!, COM[2]!, band)
}

/** How far the point (x, z) on the floor lies outside the support polygon of `parts` (as `offSupport`; negative inside, the nearest support point's distance with fewer than three). */
export const outsideSupport = (volume: GroundVolume, posed: PosedSkeleton, parts: readonly number[] | null, x: number, z: number, band = TOUCH_BAND): number => {
  const points: [number, number][] = []
  supportPoints(volume, posed, parts, band, points)
  return outsidePolygon({ points, hull: hullOf(points) }, x, z)
}

/** The support points of a posed body and their hull. */
type Polygon = { readonly points: readonly (readonly [number, number])[]; readonly hull: ReturnType<typeof hullOf> }
const outsidePolygon = ({ points, hull }: Polygon, x: number, z: number): number => {
  const outside = outsideOf(hull, x, z)
  if (Number.isFinite(outside)) return outside
  let nearest = 1
  for (const [px, pz] of points) nearest = Math.min(nearest, Math.hypot(px - x, pz - z))
  return nearest
}

/** Weights of the residual: a metre of contact gap or of depth under the floor, of the centre of mass outside the support, of the root moved; a degree away from the declared angle. */
const W_CONTACT = 400
const W_BALANCE = 300
const W_DECLARED = 0.3
/** The root moves only where the balance asks; without a weight its place over the floor is free and a step along it would be unbounded. */
const W_ROOT = 0.5
/** The trust region: no angle moves more than this in one step, nor the root more than `MAX_STEP_M`. */
const MAX_STEP_DEG = 8
const MAX_STEP_M = 0.05
/** The starts around the declared angles, degrees. */
const START_SPREAD = 12

/** What moving one variable moves: its slots of the pose (but those a later variable names too, which has the last word), its joints with those under them, the elements they carry, and whether the support polygon is read from any of them. */
type Moved = { readonly slots: readonly number[]; readonly joints: Int32Array; readonly elements: Int32Array; readonly support: boolean }

/** What one key reads, made once per key. */
type Context = {
  readonly skeleton: Skeleton
  readonly volume: GroundVolume
  readonly spec: GroundKeySpec
  readonly vars: readonly Variable[]
  readonly base: Float64Array
  readonly pose: Float64Array
  readonly posed: PosedSkeleton
  /** The elements of each touch contact, and of each part held clear, in order. */
  readonly touch: readonly Int32Array[]
  readonly clear: readonly Int32Array[]
  readonly supportParts: readonly number[]
  /** The placed parts of the spec: their elements and the place (see `GroundKeySpec.place`). */
  readonly places: readonly { readonly elements: Int32Array; readonly x: number | undefined; readonly z: number | undefined; readonly height: number | undefined; readonly below: number | undefined; readonly above: number | undefined }[]
  /** The lowest y of each element at the last read. */
  readonly low: Float64Array
  /** What each variable moves (one entry per variable), and the posed body and the lowest points it is put back to between two of them. */
  readonly moved: readonly Moved[]
  readonly every: Int32Array
  readonly at: PosedSkeleton
  readonly lowAt: Float64Array
  /** The support polygon of the last read that moved it (a balanced spec's). */
  polygon: Polygon
  /** The weight on the declared angles: `W_DECLARED`, a tenth of it in the polish that lets the contacts win. */
  declared: number
  /** The band of the support polygon: `SOLVE_BAND` (smoother) in the starts, the check's `TOUCH_BAND` in the polish. */
  band: number
}

/** The lowest y of these elements at the last read. */
const lowestAmong = (low: Float64Array, elements: Int32Array): number => {
  let lowest = Infinity
  for (let k = 0; k < elements.length; k++) if (low[elements[k]!]! < lowest) lowest = low[elements[k]!]!
  return lowest
}

/** The row of element `e`: how deep it is under the floor (0 over it). */
const depthRow = (c: Context, e: number): number => Math.min(0, c.low[e]!) * W_CONTACT * (c.spec.floor ?? 1)

/** Poses the body at the variables `x` and writes the residual; returns the cost (the sum of squares). */
const read = (c: Context, x: Float64Array, out: Float64Array): number => {
  c.pose.set(c.base)
  for (let k = 0; k < c.vars.length; k++) for (const slot of c.vars[k]!.slots) c.pose[slot] = x[k]!
  poseSkeleton(c.skeleton, c.pose, c.posed, false)
  lowsInto(c.volume, c.posed, null, c.low)
  // no part under the floor: every element below it adds its depth
  for (let e = 0; e < c.volume.count; e++) out[e] = depthRow(c, e)
  const r = readRest(c, x, out, null)
  let cost = 0
  for (let i = 0; i < r; i++) cost += out[i]! * out[i]!
  return cost
}

/** Writes the rows of the residual after the elements' from the body posed at `x` (`moved`: what moved since the support polygon was read); returns the count of rows. */
const readRest = (c: Context, x: Float64Array, out: Float64Array, moved: Moved | null): number => {
  let r = c.volume.count
  for (const elements of c.touch) out[r++] = lowestAmong(c.low, elements) * W_CONTACT
  for (const elements of c.clear) out[r++] = Math.max(0, CLEAR - lowestAmong(c.low, elements)) * W_CONTACT
  if (c.spec.balance) {
    centreOfMass(c.skeleton, c.posed, COM)
    if (!moved || moved.support) {
      const points: [number, number][] = []
      supportPoints(c.volume, c.posed, c.supportParts, c.band, points, c.low)
      c.polygon = { points, hull: hullOf(points) }
    }
    out[r++] = Math.max(0, outsidePolygon(c.polygon, COM[0]!, COM[2]!) + BALANCE_MARGIN) * W_BALANCE
  }
  for (let k = 0; k < c.vars.length; k++) {
    const v = c.vars[k]!
    out[r++] = v.slots[0] === 1 ? 0 : v.slots[0]! < 3 ? (x[k]! - v.declared) * W_ROOT : (x[k]! - v.declared) * c.declared
  }
  for (const place of c.places) {
    let x = 0
    let z = 0
    let lowest = Infinity
    for (let k = 0; k < place.elements.length; k++) {
      const e = place.elements[k]!
      centreInto(c.volume, c.posed, e, P, 0)
      x += P[0]!
      z += P[2]!
      if (c.low[e]! < lowest) lowest = c.low[e]!
    }
    if (place.x !== undefined) out[r++] = (x / place.elements.length - place.x) * W_CONTACT
    if (place.z !== undefined) out[r++] = (z / place.elements.length - place.z) * W_CONTACT
    if (place.height !== undefined) out[r++] = (lowest - place.height) * W_CONTACT
    if (place.below !== undefined) out[r++] = Math.max(0, lowest - place.below) * W_CONTACT
    if (place.above !== undefined) out[r++] = Math.min(0, lowest - place.above) * W_CONTACT
  }
  return r
}

/** The residual rows the places of a spec add. */
const placeRows = (spec: GroundKeySpec): number =>
  (spec.place ?? []).reduce((sum, place) => sum + (place.x === undefined ? 0 : 1) + (place.z === undefined ? 0 : 1) + (place.height === undefined ? 0 : 1) + (place.below === undefined ? 0 : 1) + (place.above === undefined ? 0 : 1), 0)

/** Solves `A d = b` for a small symmetric positive definite `A` (n x n, row-major) by Cholesky into `d`; false when `A` is not positive definite. */
const solveSpd = (A: Float64Array, b: Float64Array, n: number, d: Float64Array): boolean => {
  const L = new Float64Array(n * n)
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let sum = A[i * n + j]!
      for (let k = 0; k < j; k++) sum -= L[i * n + k]! * L[j * n + k]!
      if (i === j) {
        if (sum <= 0) return false
        L[i * n + i] = Math.sqrt(sum)
      } else L[i * n + j] = sum / L[j * n + j]!
    }
  }
  const y = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    let sum = b[i]!
    for (let k = 0; k < i; k++) sum -= L[i * n + k]! * y[k]!
    y[i] = sum / L[i * n + i]!
  }
  for (let i = n - 1; i >= 0; i--) {
    let sum = y[i]!
    for (let k = i + 1; k < n; k++) sum -= L[k * n + i]! * d[k]!
    d[i] = sum / L[i * n + i]!
  }
  return true
}

/** Levenberg-Marquardt from `x` (changed in place); returns the cost reached. */
const descend = (c: Context, x: Float64Array, iterations: number, tolerance = 1e-4): number => {
  const { vars } = c
  const n = vars.length
  const m = c.volume.count + c.touch.length + c.clear.length + (c.spec.balance ? 1 : 0) + n + placeRows(c.spec)
  const r = new Float64Array(m)
  const rStep = new Float64Array(m)
  const J = new Float64Array(m * n)
  // the rows each variable moves, in order, variable after variable: most elements are over the floor whatever moves, and a zero adds nothing to the normal equations
  const rows = new Int32Array(m * n)
  const rowCounts = new Int32Array(n)
  const trial = new Float64Array(n)
  const A = new Float64Array(n * n)
  const damped = new Float64Array(n * n)
  const g = new Float64Array(n)
  const d = new Float64Array(n)
  let cost = read(c, x, r)
  let lambda = 1e-2
  for (let it = 0; it < iterations && cost > 1e-8; it++) {
    // the Jacobian by forward differences from the residual at x (degrees: 0.05; root: 0.5 mm); the last read was of x (the descent goes on only from a step it took), so each
    // variable poses only what it moves and puts it back
    copyJoints(c.posed, c.at, c.every, 0, c.every.length)
    c.lowAt.set(c.low)
    const polygon = c.polygon
    J.fill(0)
    for (let k = 0; k < n; k++) {
      const h = vars[k]!.slots[0]! < 3 ? 5e-4 : 0.05
      const moved = c.moved[k]!
      trial.set(x)
      trial[k] = x[k]! + h
      for (const slot of moved.slots) c.pose[slot] = trial[k]!
      poseJoints(c.skeleton, c.pose, c.posed, moved.joints, 0, moved.joints.length)
      lowsInto(c.volume, c.posed, moved.elements, c.low)
      let count = 0
      const add = (i: number, value: number): void => {
        const slope = (value - r[i]!) / h
        if (slope === 0) return
        J[i * n + k] = slope
        rows[k * m + count++] = i
      }
      for (let e = 0; e < moved.elements.length; e++) add(moved.elements[e]!, depthRow(c, moved.elements[e]!))
      readRest(c, trial, rStep, moved)
      for (let i = c.volume.count; i < m; i++) add(i, rStep[i]!)
      for (const slot of moved.slots) c.pose[slot] = x[k]!
      rowCounts[k] = count
      copyJoints(c.at, c.posed, moved.joints, 0, moved.joints.length)
      for (let e = 0; e < moved.elements.length; e++) c.low[moved.elements[e]!] = c.lowAt[moved.elements[e]!]!
      c.polygon = polygon
    }
    for (let a = 0; a < n; a++) {
      const from = a * m
      const to = from + rowCounts[a]!
      let sum = 0
      for (let i = from; i < to; i++) sum += J[rows[i]! * n + a]! * r[rows[i]!]!
      g[a] = -sum
      for (let b = 0; b <= a; b++) {
        let s = 0
        for (let i = from; i < to; i++) s += J[rows[i]! * n + a]! * J[rows[i]! * n + b]!
        A[a * n + b] = s
        A[b * n + a] = s
      }
    }
    let improved = false
    for (let attempt = 0; attempt < 8 && !improved; attempt++) {
      damped.set(A)
      for (let a = 0; a < n; a++) damped[a * n + a] = A[a * n + a]! * (1 + lambda) + 1e-9
      if (!solveSpd(damped, g, n, d)) {
        lambda *= 10
        continue
      }
      let scale = 1
      for (let k = 0; k < n; k++) scale = Math.min(scale, (vars[k]!.slots[0]! < 3 ? MAX_STEP_M : MAX_STEP_DEG) / Math.max(1e-12, Math.abs(d[k]!)))
      for (let k = 0; k < n; k++) trial[k] = Math.min(vars[k]!.max, Math.max(vars[k]!.min, x[k]! + d[k]! * scale))
      const next = read(c, trial, rStep)
      if (next < cost) {
        // converged: the step no longer buys `tolerance` of the cost
        if (cost - next < cost * tolerance) it = iterations
        x.set(trial)
        r.set(rStep)
        cost = next
        lambda = Math.max(1e-6, lambda / 3)
        improved = true
      } else lambda *= 10
    }
    if (!improved) break
  }
  return cost
}

/**
 * Solves one posture spec for one body: from the declared angles and from starts `START_SPREAD` degrees around them (every free angle up, every one down, and alternating), the
 * lowest cost wins; a best that still misses its contacts or its balance is polished with the declared angles weighing a tenth, over the support polygon the check reads.
 * `single` starts from the declared angles only (an in-between key, declared on the way between two solved keys). Allocates (it runs when a clip is made, never per frame).
 */
export function solveGroundKey(volume: GroundVolume, spec: GroundKeySpec, iterations = 120, single = false): SolvedKey {
  const skeleton = volume.skeleton
  const vars = parseVariables(skeleton, spec)
  const base = declaredPose(skeleton, spec.angles)
  const posed = createPosedSkeleton(skeleton)
  const s = volume.elements
  const elementsWhere = (kept: (joint: number, part: number) => boolean): Int32Array => {
    const elements: number[] = []
    for (let e = 0; e < volume.count; e++) if (kept(s[e * ELEMENT_STRIDE]!, s[e * ELEMENT_STRIDE + 13]!)) elements.push(e)
    return Int32Array.from(elements)
  }
  const elementsOfParts = (parts: readonly number[]): Int32Array => elementsWhere((_, part) => parts.includes(part))
  const every = Int32Array.from({ length: skeleton.count }, (_, j) => j)
  const supportParts = spec.support ? spec.support.map(partIndex) : (spec.touch ?? []).flatMap(partsOf)
  const movedBy = (v: Variable, k: number): Moved => {
    // a place of the root moves the whole body; an angle, its joints and those under them
    const joints = v.slots[0]! < 3 ? every : jointsUnder(skeleton, v.slots.map((slot) => skeleton.slot.findIndex((first, j) => first <= slot && slot < first + skeleton.slotCount[j]!)))
    const elements = elementsWhere((joint) => joints.includes(joint))
    return { slots: v.slots.filter((slot) => !vars.some((later, l) => l > k && later.slots.includes(slot))), joints, elements, support: elements.some((e) => supportParts.includes(s[e * ELEMENT_STRIDE + 13]!)) }
  }
  const touch = (spec.touch ?? []).map(partsOf)
  const context: Context = {
    skeleton,
    volume,
    spec,
    vars,
    base,
    pose: createPose(skeleton),
    posed,
    touch: touch.map(elementsOfParts),
    clear: (spec.clear ?? []).map((part) => elementsOfParts([partIndex(part)])),
    supportParts,
    places: (spec.place ?? []).map((place) => ({ elements: elementsOfParts(place.parts.map(partIndex)), x: place.x, z: place.z, height: place.height, below: place.below, above: place.above })),
    low: new Float64Array(volume.count),
    moved: vars.map(movedBy),
    every,
    at: createPosedSkeleton(skeleton),
    lowAt: new Float64Array(volume.count),
    polygon: { points: [], hull: null },
    declared: spec.pull ?? W_DECLARED,
    band: SOLVE_BAND,
  }
  const n = vars.length
  const declared = Float64Array.from(vars.map((v) => Math.min(v.max, Math.max(v.min, spec.start?.[v.name] ?? base[v.slots[0]!] ?? 0))))
  // the root's height that puts the declared pose on the floor
  poseSkeleton(skeleton, base, posed, false)
  declared[n - 1] = groundBody(volume, posed)
  // the starts: the declared angles, then every free angle up, every one down, and alternating both ways (deterministic: the same body gets the same key)
  const patterns: readonly ((k: number) => number)[] = [() => 0, () => 1, () => -1, (k) => (k % 2 === 0 ? 1 : -1), (k) => (k % 2 === 0 ? -1 : 1)]
  const out = new Float64Array(context.volume.count + context.touch.length + context.clear.length + (spec.balance ? 1 : 0) + n + placeRows(spec))
  const contacts = volume.count + context.touch.length + context.clear.length
  // met: nothing under the floor, every contact within half the band, the balance held
  const held = (x: Float64Array): boolean => {
    read(context, x, out)
    let worst = 0
    for (let i = 0; i < contacts; i++) worst = Math.max(worst, Math.abs(out[i]!) / W_CONTACT)
    // the places: the rows after the variables' (the contacts, the balance's, then one per variable)
    const first = contacts + (spec.balance ? 1 : 0) + n
    for (let i = first; i < first + placeRows(spec); i++) worst = Math.max(worst, Math.abs(out[i]!) / W_CONTACT)
    return worst <= (spec.within ?? TOUCH_BAND / 2) && (!spec.balance || out[contacts]! === 0)
  }
  let best: Float64Array | null = null
  let bestCost = Infinity
  for (const pattern of single ? patterns.slice(0, 1) : patterns) {
    const x = Float64Array.from(declared)
    vars.forEach((v, k) => {
      if (v.slots[0]! >= 3) x[k] = Math.min(v.max, Math.max(v.min, x[k]! + pattern(k) * START_SPREAD))
    })
    const cost = descend(context, x, iterations)
    if (cost < bestCost) {
      bestCost = cost
      best = x
    }
    if (held(best!)) break
  }
  // still short: the declared angles pull against the contacts; polish the best with a tenth of their weight, so the contacts win and the declared pose only breaks ties, and
  // over the support polygon the check reads (the wider band of the starts can count a part as support that the check does not)
  if (!held(best!)) {
    context.declared = (spec.pull ?? W_DECLARED) / 10
    context.band = TOUCH_BAND
    descend(context, best!, iterations * 2, 1e-6)
  }
  read(context, best!, out)
  groundBody(volume, posed)
  // what came out: the angles as posed (inside the ranges), the root the floor gave
  const angles: Record<string, number> = {}
  for (const name of new Set([...Object.keys(spec.angles), ...(spec.free ?? [])])) {
    if (name.startsWith('root.')) continue
    const { ids, axis } = slotsOf(skeleton, name)
    for (const id of ids) {
      const i = skeleton.index.get(id)!
      const k = skeleton.defs[i]!.axes.findIndex((a) => a.name === axis)
      angles[`${id}.${axis}`] = posed.angles[skeleton.slot[i]! + k]!
    }
  }
  let gap = 0
  for (const parts of touch) gap = Math.max(gap, lowestOfParts(volume, posed, parts, P))
  const offBalance = spec.balance ? offSupport(volume, posed, context.supportParts) : 0
  return { angles, root: [posed.angles[0]!, posed.angles[1]!, posed.angles[2]!], gap, offBalance, posed }
}

/** Whether a solved key meets its contacts (every gap within `TOUCH_BAND`) and, for a balanced spec, holds the centre of mass `STABLE` inside the support. */
export const meets = (spec: GroundKeySpec, key: SolvedKey): boolean => key.gap <= TOUCH_BAND && (!spec.balance || key.offBalance <= -STABLE)

/** The variant of a posture a body takes: the first one it meets, or the one that comes closest when none does (the check then names it). */
export function solveGroundPosture(volume: GroundVolume, variants: readonly GroundKeySpec[]): SolvedKey & { readonly variant: number; readonly met: boolean } {
  let closest: (SolvedKey & { variant: number }) | null = null
  for (let v = 0; v < variants.length; v++) {
    const key = solveGroundKey(volume, variants[v]!)
    if (meets(variants[v]!, key)) return { ...key, variant: v, met: true }
    if (!closest || key.gap + Math.max(0, key.offBalance) < closest.gap + Math.max(0, closest.offBalance)) closest = { ...key, variant: v }
  }
  return { ...closest!, met: false }
}
