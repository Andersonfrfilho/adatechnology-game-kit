/**
 * The hands' path of a melee blow, in the chest's frame (specs/golpe-na-mira-design.md §2.4 rev. 3, §10.2). The trunk delivers part of the stroke's turn, the wrist uncocks part,
 * and the hands sweep the rest about the arc's centre; every sample's working grip is put at the radius nearest the impact's that keeps it inside its arm's shell, and the support
 * hand slides on the haft to the place inside its own shell nearest its authored spacing. A turn no reach admits (or that brings the tool into the head or the trunk, out of the
 * view, or makes the striking part come in along the edge less than half) shortens the windup: `turnEffective` is what is left of the stroke's turn, never more than it. Told the
 * body's own arm (`HandPathInput.hold`, the trial of the arm drawn), a strike or follow-through sample's tool (the windup's end, the impact, the follow-through) must also be one that
 * arm holds, or the turn that asks it is given up the same way.
 * Pure arithmetic on Vec3 tuples, three.js-free; the table is the caller's scratch and nothing is allocated per solve.
 */
import type { ArmShell, Vec3 } from '@adatechnology/game-contracts'

import type { StrokePath } from './melee-attacks'

export interface HandPathSphere {
  readonly centre: Vec3
  readonly radius: number
}

export interface HandPathCapsule {
  readonly from: Vec3
  readonly to: Vec3
  readonly radius: number
}

/** A half-space of a view: a point is inside when `normal · point + offset ≥ 0`. */
export interface HandPathPlane {
  readonly normal: Vec3
  readonly offset: number
}

/** The stroke's turn and how it is shared (radians), all from the stroke's contract and the body: never tuned here. */
export interface HandPathTurn {
  /** The tool's whole turn at the strike's start (`StrokeShape.windUpTurn`); a thrust: the share of the working shell's range drawn back. */
  readonly windUp: number
  /** The same after the impact (`StrokeShape.followTurn`). */
  readonly follow: number
  /**
   * The trunk's turn about the arc's axis from the strike's start to the impact, read from the body's trials. It carries the chest's frame the table is solved in, so it comes on top
   * of `windUp` (measured in the view's frame: the arm's sweep and the wrist's lag) and takes none of the hands' turn; it only moves where the strike's start is (the chord's lead).
   */
  readonly trunk: number
  /** The trunk's turn about the arc's axis from the impact to the follow-through's end: like `trunk`, it carries the chest's frame and takes none of `follow` (the view's). */
  readonly trunkFollow: number
  /** Radians the tool trails the hands at the strike's start (`StrokeShape.wristLag`). */
  readonly wristLag: number
  /** The most the wrist cocks the tool in the swing's plane: the body's wrist range. */
  readonly wristRange: number
  /** The least share of `windUp` a blow still swings (`fits` is false below it). */
  readonly minTurnShare: number
}

/**
 * The body's own arm, asked of every sample (specs/golpe-na-mira-design.md §2.5: one source of truth per body). The hand is rigid to the tool, so the tool's frame (its length and its
 * edge, unit, chest-local) says the hand's; the tool turns through the blow as the stroke draws it, and each sample's is asked of the arm.
 */
export interface HandPathHold {
  /** The tool's edge at the impact, square to `impact.tool`. */
  readonly impactEdge: Vec3
  /** The edge at the hold's rest, square to `rest.tool`; null: the edge at the windup's other end. */
  readonly restEdge: Vec3 | null
  /**
   * Whether the working arm holds the tool as `sample` has it: its grip, `tool` and `edge`, chest-local at the sample's moment (`section`, `share`). The body's trial of the arm the
   * player sees; asked of every sample while the table is built, never per frame: a windup or a recovery the arm does not hold is a table that does not fit.
   */
  readonly holds: (sample: Readonly<HandPathSample>) => boolean
  /**
   * Lays `sample`'s `tool` and `edge` as the working arm holds them on its grip at its moment (the turn the body's trial gives for the one asked); false when the body does not
   * answer. Asked of a windup's or a recovery's sample the arm does not hold: their tool is the stroke's turn between two ends, which the arm may not give on the way.
   */
  readonly lay?: (sample: HandPathSample) => boolean
}

export interface HandPathInput {
  readonly path: StrokePath
  readonly working: ArmShell
  /** The support arm's shell; null: a tool in one hand. */
  readonly support: ArmShell | null
  /** Where the support hand may hold the haft, metres from the working grip toward the butt: the least, the most and the authored spacing. Null with one hand. */
  readonly slide: { readonly min: number; readonly max: number; readonly rest: number } | null
  /** From the working grip, metres: to the striking part, back to the butt; the tool's half width. */
  readonly tool: { readonly length: number; readonly butt: number; readonly halfWidth: number }
  /** The impact pose: the working grip and the tool's length axis (unit, grip → striking part). */
  readonly impact: { readonly grip: Vec3; readonly tool: Vec3 }
  /** The arc's centre (the working shoulder, or the middle of both). */
  readonly centre: Vec3
  /** The arc's axis (unit): turning about it by a positive angle winds the hands back against the sweep. */
  readonly axis: Vec3
  /** A thrust's way (unit): the striking part drives along it. */
  readonly aim: Vec3
  readonly turn: HandPathTurn
  /** What the tool must keep out of: the head (spheres), the trunk and legs (capsules). */
  readonly clearance: { readonly spheres: readonly HandPathSphere[]; readonly capsules: readonly HandPathCapsule[] }
  /** The first person's view: the hands of the windup, the strike and the follow-through stay in it. Null in the third person. */
  readonly view: readonly HandPathPlane[] | null
  /** The hold's rest as the blow starts (grip and tool axis); null: the windup starts at the stroke's start. */
  readonly rest: { readonly grip: Vec3; readonly tool: Vec3 } | null
  /**
   * The chest at the strike's start in the frame of the chest at the impact (its turn, a unit quaternion `[x, y, z, w]`, and where its origin is), from the body's trials: the trunk's
   * own motion over the strike, which carries the striking part with the hands. Absent or null, a turn of `turn.trunk` about the axis through the centre.
   */
  readonly trunkMotion?: { readonly turn: readonly [number, number, number, number]; readonly shift: Vec3 } | null
  /** The body's own arm (`HandPathHold`); absent or null: the shells alone bound the hands. */
  readonly hold?: HandPathHold | null
}

export type HandPathSection = 'windup' | 'strike' | 'follow' | 'recover'

/** One sample of the table: chest-local, the hands' turn about the axis, their radius from the centre, the wrist's cock, the support's place on the haft, the offset along the axis. */
export interface HandPathSample {
  section: HandPathSection
  /** Share of its section, 0 to 1. */
  share: number
  turn: number
  radius: number
  cock: number
  slide: number
  offset: number
  readonly grip: Vec3
  readonly support: Vec3
  readonly tool: Vec3
  /** The tool's edge here (unit, square to `tool`), when the input names the arm (`HandPathHold`). */
  readonly edge: Vec3
  /** The tool clears the head and the trunk here. */
  clear: boolean
  /** The working arm holds this sample's tool (true when the input names no arm). */
  held: boolean
}

export interface HandPath {
  readonly samples: HandPathSample[]
  /** Both arms land the impact pose (the working grip in its shell, the support on the haft in its). */
  reached: boolean
  /** `reached`, and the windup keeps at least `minTurnShare` of the stroke's turn. */
  fits: boolean
  /** Every sample's tool clears the head and the trunk. */
  clear: boolean
  /** Every sample's tool is one the working arm holds (true when the input names no arm). */
  held: boolean
  /** The stroke's turn the blow keeps in the chest's frame: wrist and hands (a thrust: the share of the draw back kept, times `windUp`). Never more than `turn.windUp`. */
  turnEffective: number
  /** The hands' turn at the strike's start, the wrist's cock there, the hands' turn at the follow-through's end (negative), the offset along the axis at the strike's start. */
  handsTurn: number
  wristCock: number
  followTurn: number
  crossing: number
  /** A thrust: metres drawn back at the strike's start and pushed on at the follow-through's end. */
  drawBack: number
  drawFollow: number
  /** The impact's radius from the centre, its offset along the axis and the unit radial the turn is measured from. */
  impactRadius: number
  impactOffset: number
  readonly radial: Vec3
}

/** Samples per section: the strike is the densest, it is the one the edge is measured over. */
export const HAND_PATH_SAMPLES = { windup: 8, strike: 12, follow: 8, recover: 8 } as const
const SECTIONS: readonly HandPathSection[] = ['windup', 'strike', 'follow', 'recover']

/** The least lead of the edge over the strike's chord (`edge-forward`'s measure); a sharper arc shortens its windup to it. */
export const CHORD_LEAD = 0.5
/** Radial search: the step outward from the wanted radius and the bisection that refines it (1 cm, to ~10 µm). */
const RADIUS_STEP = 0.01
const RADIUS_REFINE = 10
/** Turn bisection: 14 halvings of the budget. */
const TURN_REFINE = 14
/** Steps down from the whole a cock that fails at 0 is scanned in, for the band the wrist holds. */
const PASS_SCAN = 8
/** Offsets along the axis tried to clear the tool, metres: from 2 cm to 16 cm either side. */
const CROSSING_STEP = 0.02
const CROSSING_STEPS = 8
const EPSILON = 1e-9

/** A tuple of doubles from the start (an array of small integers is another kind to V8, and a kind more in what the arithmetic reads stops it inlining). */
const vec = (): Vec3 => {
  const out: Vec3 = [0.5, 0.5, 0.5]
  out[0] = 0
  out[1] = 0
  out[2] = 0
  return out
}

export const createHandPath = (): HandPath => {
  const samples: HandPathSample[] = []
  for (const section of SECTIONS) {
    const count = HAND_PATH_SAMPLES[section]
    for (let k = 0; k <= count; k++) {
      samples.push({ section, share: k / count, turn: 0, radius: 0, cock: 0, slide: 0, offset: 0, grip: vec(), support: vec(), tool: vec(), edge: vec(), clear: true, held: true })
    }
  }
  return {
    samples, reached: false, fits: false, clear: true, held: true, turnEffective: 0, handsTurn: 0, wristCock: 0, followTurn: 0, crossing: 0, drawBack: 0, drawFollow: 0, impactRadius: 0,
    impactOffset: 0, radial: vec(),
  }
}

// ---- tuple arithmetic (no allocation: every result goes into a given tuple) ----
// No helper takes or gives a double: a double handed to or returned from a call V8 does not inline is boxed on the heap, and which calls it inlines changes with the engine (Node 22
// inlined less of this file than Node 24, and a solve touched 3-7 KB). A factor or an angle goes in through `scalar[IN]`, a dot product or a length comes out of `scalar[OUT]`.

const scalar = new Float64Array(2)
const IN = 0
const OUT = 1

const copy = (out: Vec3, a: Readonly<Vec3>): Vec3 => {
  out[0] = a[0]
  out[1] = a[1]
  out[2] = a[2]
  return out
}
const negate = (out: Vec3, a: Readonly<Vec3>): Vec3 => {
  out[0] = -a[0]
  out[1] = -a[1]
  out[2] = -a[2]
  return out
}
/** `scalar[OUT] = a · b` */
const dot = (a: Readonly<Vec3>, b: Readonly<Vec3>): void => {
  scalar[OUT] = a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
/** `scalar[OUT] = |a|` */
const lengthOf = (a: Readonly<Vec3>): void => {
  scalar[OUT] = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2])
}
/** `out = a + b` */
const add = (out: Vec3, a: Readonly<Vec3>, b: Readonly<Vec3>): Vec3 => {
  out[0] = a[0] + b[0]
  out[1] = a[1] + b[1]
  out[2] = a[2] + b[2]
  return out
}
/** `out = a + scalar[IN]·b` */
const addScaled = (out: Vec3, a: Readonly<Vec3>, b: Readonly<Vec3>): Vec3 => {
  const k = scalar[IN]
  out[0] = a[0] + k * b[0]
  out[1] = a[1] + k * b[1]
  out[2] = a[2] + k * b[2]
  return out
}
const subtract = (out: Vec3, a: Readonly<Vec3>, b: Readonly<Vec3>): Vec3 => {
  out[0] = a[0] - b[0]
  out[1] = a[1] - b[1]
  out[2] = a[2] - b[2]
  return out
}
const cross = (out: Vec3, a: Readonly<Vec3>, b: Readonly<Vec3>): Vec3 => {
  const x = a[1] * b[2] - a[2] * b[1]
  const y = a[2] * b[0] - a[0] * b[2]
  const z = a[0] * b[1] - a[1] * b[0]
  out[0] = x
  out[1] = y
  out[2] = z
  return out
}
const normalize = (out: Vec3): Vec3 => {
  const size = Math.sqrt(out[0] * out[0] + out[1] * out[1] + out[2] * out[2])
  if (!(size > EPSILON)) return out
  out[0] = out[0] / size
  out[1] = out[1] / size
  out[2] = out[2] / size
  return out
}
/** `a` turned about the unit `axis` by `scalar[IN]` radians (Rodrigues), into `out` (which may be `a`). */
const rotate = (out: Vec3, a: Readonly<Vec3>, axis: Readonly<Vec3>): Vec3 => {
  const angle = scalar[IN]
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  const along = (axis[0] * a[0] + axis[1] * a[1] + axis[2] * a[2]) * (1 - cos)
  const x = a[1] * axis[2] - a[2] * axis[1]
  const y = a[2] * axis[0] - a[0] * axis[2]
  const z = a[0] * axis[1] - a[1] * axis[0]
  // axis × a = -(a × axis)
  const rx = a[0] * cos - x * sin + axis[0] * along
  const ry = a[1] * cos - y * sin + axis[1] * along
  const rz = a[2] * cos - z * sin + axis[2] * along
  out[0] = rx
  out[1] = ry
  out[2] = rz
  return out
}
/** Turns `a` in place by the trunk's turn (`HandPathInput.trunkMotion`): a + 2w(q × a) + 2q × (q × a). */
const turnByTrunk = (a: Vec3): Vec3 => {
  const q = body.trunkTurn
  const w = body.trunkTurnW
  const x = q[1] * a[2] - q[2] * a[1]
  const y = q[2] * a[0] - q[0] * a[2]
  const z = q[0] * a[1] - q[1] * a[0]
  const xx = q[1] * z - q[2] * y
  const yy = q[2] * x - q[0] * z
  const zz = q[0] * y - q[1] * x
  a[0] = a[0] + 2 * (w * x + xx)
  a[1] = a[1] + 2 * (w * y + yy)
  a[2] = a[2] + 2 * (w * z + zz)
  return a
}
/** The unit direction `share` of the way from unit `from` to unit `to` on the great circle, into `out`. */
const slerpDirection = (out: Vec3, from: Readonly<Vec3>, to: Readonly<Vec3>): Vec3 => {
  const share = want.share
  const cosine = Math.max(-1, Math.min(1, from[0] * to[0] + from[1] * to[1] + from[2] * to[2]))
  const angle = Math.acos(cosine)
  if (angle < 1e-6) return copy(out, to)
  const sin = Math.sin(angle)
  const a = Math.sin((1 - share) * angle) / sin
  const b = Math.sin(share * angle) / sin
  out[0] = from[0] * a + to[0] * b
  out[1] = from[1] * a + to[1] * b
  out[2] = from[2] * a + to[2] * b
  return normalize(out)
}

// ---- scratch ----
// Numbers cross the solver's calls through these fields, not as arguments or results: a double handed to or returned from a call V8 does not inline is boxed on the heap.

const frame = { radial: vec(), radius: 0.5, offset: 0.5, rawImpact: vec() }
const s = {
  direction: vec(), base: vec(), tool: vec(), grip: vec(), toJoint: vec(), butt: vec(), tip: vec(), closest: vec(), segment: vec(), other: vec(), across: vec(), chord: vec(),
  start: vec(), impact: vec(), lerp: vec(), gap: vec(), away: vec(),
}
/** What a sample is asked: the hands' turn, the wrist's cock, the offset along the axis, the radius wanted along the line and the least one, the share of its section; `ceiling`: the most cock a strike sample keeps. */
const want = { turn: 0.5, cock: 0.5, offset: 0.5, radius: 0.5, least: 0.5, share: 0.5, heldCock: 0.5, ceiling: 0.5 }
/** The last radial fit: the radius, the support's place on the haft; `probe`: a radius tried and the support's place found for it (NaN: none). */
const fit = { radius: 0.5, slide: 0.5 }
const probe = { radius: 0.5, slide: 0.5 }
/** The working shell's allowed radii along a line: up to two intervals, and the one nearest a wanted radius. */
const allowed = { count: 0, low0: 0.5, high0: 0.5, low1: 0.5, high1: 0.5, nearest: 0.5 }
/** The schedule being tried: the hands' turn at the strike's start, the wrist's cock, the axis offset, a follow's turn or a thrust's draw; `value` the bisection's candidate. */
const schedule = { handsTurn: 0.5, cock: 0.5, crossing: 0.5, value: 0.5, found: 0.5 }
/** The hand's least distance (m) from its shoulder a windup or recovery sample is carried to (0: no floor); set while one is solved. */
const between = { floor: 0 }
const solving = { input: null as HandPathInput | null, path: null as HandPath | null }
const noRest = { grip: vec(), tool: vec() }
/** The most clearance shapes and view planes a solve takes. */
export const HAND_PATH_SHAPES = 8
/** The input's vectors, copied once per solve into the solver's own tuples. */
const body = {
  working: vec(), support: vec(), centre: vec(), axis: vec(), aim: vec(), grip: vec(), tool: vec(), hasRest: false, rest: { grip: vec(), tool: vec() },
  hasTrunkMotion: false, trunkTurn: vec(), trunkTurnW: 1, trunkShift: vec(),
  sphereCount: 0, sphereCentre: Array.from({ length: HAND_PATH_SHAPES }, vec), sphereRadius: new Float64Array(HAND_PATH_SHAPES),
  capsuleCount: 0, capsuleFrom: Array.from({ length: HAND_PATH_SHAPES }, vec), capsuleTo: Array.from({ length: HAND_PATH_SHAPES }, vec), capsuleRadius: new Float64Array(HAND_PATH_SHAPES),
  planeCount: 0, planeNormal: Array.from({ length: HAND_PATH_SHAPES }, vec), planeOffset: new Float64Array(HAND_PATH_SHAPES),
}

const readBody = (input: HandPathInput): void => {
  const { spheres, capsules } = input.clearance
  const planes = input.view ?? NO_PLANES
  if (spheres.length > HAND_PATH_SHAPES || capsules.length > HAND_PATH_SHAPES || planes.length > HAND_PATH_SHAPES) {
    throw new RangeError(`a hand path takes at most ${HAND_PATH_SHAPES} spheres, capsules and view planes`)
  }
  copy(body.working, input.working.joint)
  if (input.support) copy(body.support, input.support.joint)
  copy(body.centre, input.centre)
  copy(body.axis, input.axis)
  copy(body.aim, input.aim)
  copy(body.grip, input.impact.grip)
  copy(body.tool, input.impact.tool)
  body.hasRest = input.rest !== null
  const motion = input.trunkMotion ?? null
  body.hasTrunkMotion = motion !== null
  if (motion) {
    body.trunkTurn[0] = motion.turn[0]
    body.trunkTurn[1] = motion.turn[1]
    body.trunkTurn[2] = motion.turn[2]
    body.trunkTurnW = motion.turn[3]
    copy(body.trunkShift, motion.shift)
  }
  if (input.rest) {
    copy(body.rest.grip, input.rest.grip)
    copy(body.rest.tool, input.rest.tool)
  }
  body.sphereCount = spheres.length
  for (let i = 0; i < spheres.length; i++) {
    copy(body.sphereCentre[i]!, spheres[i]!.centre)
    body.sphereRadius[i] = spheres[i]!.radius
  }
  body.capsuleCount = capsules.length
  for (let i = 0; i < capsules.length; i++) {
    copy(body.capsuleFrom[i]!, capsules[i]!.from)
    copy(body.capsuleTo[i]!, capsules[i]!.to)
    body.capsuleRadius[i] = capsules[i]!.radius
  }
  body.planeCount = planes.length
  for (let i = 0; i < planes.length; i++) {
    copy(body.planeNormal[i]!, planes[i]!.normal)
    body.planeOffset[i] = planes[i]!.offset
  }
}
const NO_PLANES: readonly HandPathPlane[] = []

// ---- the support's place on the haft and the working radius ----

/** Puts into `probe.slide` the support's place on the haft (σ) nearest its authored spacing that puts the support grip in its shell, for the working grip and tool axis; NaN when none. */
const slideFor = (input: HandPathInput, grip: Readonly<Vec3>, tool: Readonly<Vec3>): boolean => {
  const shell = input.support
  const slide = input.slide
  probe.slide = 0
  if (!shell || !slide) return true
  subtract(s.toJoint, grip, body.support)
  dot(s.toJoint, tool)
  const b = scalar[OUT]
  dot(s.toJoint, s.toJoint)
  const c = scalar[OUT]
  probe.slide = Number.NaN
  const outer = b * b - c + shell.far * shell.far
  if (outer < 0) return false
  const reach = Math.sqrt(outer)
  const low = Math.max(slide.min, b - reach)
  const high = Math.min(slide.max, b + reach)
  if (low > high) return false
  const inner = b * b - c + shell.near * shell.near
  if (inner <= 0) {
    probe.slide = Math.max(low, Math.min(high, slide.rest))
    return true
  }
  // the haft runs through the elbow's fold: the part inside the near sphere is not held
  const hole = Math.sqrt(inner)
  const beforeHigh = Math.min(high, b - hole)
  const afterLow = Math.max(low, b + hole)
  const first = low <= beforeHigh ? Math.max(low, Math.min(beforeHigh, slide.rest)) : Number.NaN
  const second = afterLow <= high ? Math.max(afterLow, Math.min(high, slide.rest)) : Number.NaN
  if (Number.isNaN(first)) probe.slide = second
  else if (Number.isNaN(second)) probe.slide = first
  else probe.slide = Math.abs(first - slide.rest) <= Math.abs(second - slide.rest) ? first : second
  return !Number.isNaN(probe.slide)
}

/** The radii `r ≥ want.least` along `base + r·direction` the working shell admits, into `allowed`, and the one nearest `want.radius`; false when none. */
const allowedRadii = (input: HandPathInput, base: Readonly<Vec3>, direction: Readonly<Vec3>): boolean => {
  const shell = input.working
  subtract(s.toJoint, base, body.working)
  dot(s.toJoint, direction)
  const b = scalar[OUT]
  dot(s.toJoint, s.toJoint)
  const c = scalar[OUT]
  allowed.count = 0
  const outer = b * b - c + shell.far * shell.far
  if (outer < 0) return false
  const reach = Math.sqrt(outer)
  const low = Math.max(want.least, -b - reach)
  const high = -b + reach
  if (low > high) return false
  const inner = b * b - c + shell.near * shell.near
  if (inner <= 0) {
    allowed.count = 1
    allowed.low0 = low
    allowed.high0 = high
  } else {
    const hole = Math.sqrt(inner)
    if (low <= Math.min(high, -b - hole)) {
      allowed.low0 = low
      allowed.high0 = Math.min(high, -b - hole)
      allowed.count = 1
    }
    if (Math.max(low, -b + hole) <= high) {
      if (allowed.count === 0) {
        allowed.low0 = Math.max(low, -b + hole)
        allowed.high0 = high
      } else {
        allowed.low1 = Math.max(low, -b + hole)
        allowed.high1 = high
      }
      allowed.count++
    }
  }
  if (allowed.count === 0) return false
  const first = Math.max(allowed.low0, Math.min(allowed.high0, want.radius))
  const second = allowed.count > 1 ? Math.max(allowed.low1, Math.min(allowed.high1, want.radius)) : first
  allowed.nearest = Math.abs(first - want.radius) <= Math.abs(second - want.radius) ? first : second
  return true
}

/** Whether `probe.radius` is admitted by the working shell and the support hand holds the haft there (its place into `probe.slide`). */
const probeHolds = (input: HandPathInput, base: Readonly<Vec3>, direction: Readonly<Vec3>, tool: Readonly<Vec3>): boolean => {
  const radius = probe.radius
  const admitted = (allowed.count > 0 && radius >= allowed.low0 && radius <= allowed.high0) || (allowed.count > 1 && radius >= allowed.low1 && radius <= allowed.high1)
  if (!admitted) return false
  scalar[IN] = radius
  return slideFor(input, addScaled(s.grip, base, direction), tool)
}

/**
 * The radius along `base + r·direction` nearest `want.radius` that puts the working grip in its shell and lets the support hand hold the haft in its own (a step outward, then a
 * bisection to the boundary): into `fit`; false when none.
 */
const fitRadius = (input: HandPathInput, base: Readonly<Vec3>, direction: Readonly<Vec3>, tool: Readonly<Vec3>): boolean => {
  if (!allowedRadii(input, base, direction)) return false
  const start = allowed.nearest
  probe.radius = start
  if (probeHolds(input, base, direction, tool)) {
    fit.radius = start
    fit.slide = probe.slide
    return true
  }
  const span = Math.max(allowed.high0 - allowed.low0, allowed.count > 1 ? allowed.high1 - allowed.low0 : 0)
  for (let step = RADIUS_STEP; step <= span + RADIUS_STEP; step += RADIUS_STEP) {
    for (let side = 0; side < 2; side++) {
      const sign = side === 0 ? 1 : -1
      probe.radius = start + sign * step
      if (!probeHolds(input, base, direction, tool)) continue
      // refine toward the wanted side: between the last radius that failed and this one
      let good = probe.radius
      let bad = good - sign * RADIUS_STEP
      for (let i = 0; i < RADIUS_REFINE; i++) {
        probe.radius = (good + bad) / 2
        if (probeHolds(input, base, direction, tool)) good = probe.radius
        else bad = probe.radius
      }
      probe.radius = good
      probeHolds(input, base, direction, tool)
      fit.radius = good
      fit.slide = probe.slide
      return true
    }
  }
  return false
}

// ---- clearance and view ----

/** Squared distance from `point` to the segment `from`–`to`, into `probe.radius`. */
const segmentPointSquared = (from: Readonly<Vec3>, to: Readonly<Vec3>, point: Readonly<Vec3>): void => {
  subtract(s.segment, to, from)
  subtract(s.other, point, from)
  dot(s.segment, s.segment)
  const span = scalar[OUT]
  dot(s.other, s.segment)
  scalar[IN] = span > EPSILON ? Math.max(0, Math.min(1, scalar[OUT] / span)) : 0
  addScaled(s.closest, from, s.segment)
  subtract(s.other, point, s.closest)
  dot(s.other, s.other)
  probe.radius = scalar[OUT]
}

/** Squared distance between the segments `a0`–`a1` and `b0`–`b1` (Ericson, Real-Time Collision Detection 5.1.9), into `probe.radius`. */
const segmentSegmentSquared = (a0: Readonly<Vec3>, a1: Readonly<Vec3>, b0: Readonly<Vec3>, b1: Readonly<Vec3>): void => {
  const d1x = a1[0] - a0[0], d1y = a1[1] - a0[1], d1z = a1[2] - a0[2]
  const d2x = b1[0] - b0[0], d2y = b1[1] - b0[1], d2z = b1[2] - b0[2]
  const rx = a0[0] - b0[0], ry = a0[1] - b0[1], rz = a0[2] - b0[2]
  const a = d1x * d1x + d1y * d1y + d1z * d1z
  const e = d2x * d2x + d2y * d2y + d2z * d2z
  const f = d2x * rx + d2y * ry + d2z * rz
  const c = d1x * rx + d1y * ry + d1z * rz
  const b = d1x * d2x + d1y * d2y + d1z * d2z
  const denominator = a * e - b * b
  let first = denominator > EPSILON ? Math.max(0, Math.min(1, (b * f - c * e) / denominator)) : 0
  let second = e > EPSILON ? (b * first + f) / e : 0
  if (second < 0) {
    second = 0
    first = a > EPSILON ? Math.max(0, Math.min(1, -c / a)) : 0
  } else if (second > 1) {
    second = 1
    first = a > EPSILON ? Math.max(0, Math.min(1, (b - c) / a)) : 0
  }
  const x = rx + d1x * first - d2x * second
  const y = ry + d1y * first - d2y * second
  const z = rz + d1z * first - d2z * second
  probe.radius = x * x + y * y + z * z
  s.gap[0] = x
  s.gap[1] = y
  s.gap[2] = z
}

/** Whether the tool held at `grip` along `tool` clears every shape. */
const clearOf = (input: HandPathInput, grip: Readonly<Vec3>, tool: Readonly<Vec3>): boolean => {
  const { length, butt, halfWidth } = input.tool
  scalar[IN] = -butt
  addScaled(s.butt, grip, tool)
  scalar[IN] = length
  addScaled(s.tip, grip, tool)
  for (let i = 0; i < body.sphereCount; i++) {
    const keep = body.sphereRadius[i]! + halfWidth
    segmentPointSquared(s.butt, s.tip, body.sphereCentre[i]!)
    if (probe.radius < keep * keep) return false
  }
  for (let i = 0; i < body.capsuleCount; i++) {
    const keep = body.capsuleRadius[i]! + halfWidth
    segmentSegmentSquared(s.butt, s.tip, body.capsuleFrom[i]!, body.capsuleTo[i]!)
    if (probe.radius < keep * keep) return false
  }
  return true
}

/**
 * The way out of the body for the tool held at `grip` along `tool` (unit, into `s.away`): from the nearest point of the shape it goes deepest into toward the tool's nearest point,
 * the shape's own outward normal there, not the line from the shoulder (which has no way where the grip passes by the joint). False when it clears every shape or no way is defined.
 */
const awayFromBody = (input: HandPathInput, grip: Readonly<Vec3>, tool: Readonly<Vec3>): boolean => {
  const { length, butt, halfWidth } = input.tool
  scalar[IN] = -butt
  addScaled(s.butt, grip, tool)
  scalar[IN] = length
  addScaled(s.tip, grip, tool)
  let deepest = 0
  for (let i = 0; i < body.sphereCount; i++) {
    segmentPointSquared(s.butt, s.tip, body.sphereCentre[i]!)
    const depth = body.sphereRadius[i]! + halfWidth - Math.sqrt(probe.radius)
    if (depth <= deepest) continue
    deepest = depth
    negate(s.away, s.other)
  }
  for (let i = 0; i < body.capsuleCount; i++) {
    segmentSegmentSquared(s.butt, s.tip, body.capsuleFrom[i]!, body.capsuleTo[i]!)
    const depth = body.capsuleRadius[i]! + halfWidth - Math.sqrt(probe.radius)
    if (depth <= deepest) continue
    deepest = depth
    copy(s.away, s.gap)
  }
  if (deepest <= 0) return false
  lengthOf(s.away)
  if (scalar[OUT] < EPSILON) return false
  normalize(s.away)
  return true
}

const inView = (point: Readonly<Vec3>): boolean => {
  for (let i = 0; i < body.planeCount; i++) {
    dot(body.planeNormal[i]!, point)
    if (scalar[OUT] + body.planeOffset[i]! < 0) return false
  }
  return true
}

// ---- the working arm: the tool's frame through the blow, asked of the body ----

/** A quaternion `[x, y, z, w]` of doubles. */
type Quat = [number, number, number, number]
const quat = (): Quat => {
  const out: Quat = [0.5, 0.5, 0.5, 0.5]
  out[0] = 0
  out[1] = 0
  out[2] = 0
  out[3] = 1
  return out
}
/** The arm the input names, copied once per solve: the tool's edge at the impact and at the rest, and the body's trial. */
const arm = { on: false, impactEdge: vec(), hasRest: false, restEdge: vec(), holds: null as HandPathHold['holds'] | null, lay: null as HandPathHold['lay'] | null }
const w = { across: vec(), side: vec(), length: vec(), edge: vec(), from: quat(), to: quat(), part: quat() }
const X_AXIS = vec()
X_AXIS[0] = 1
const Y_AXIS = vec()
Y_AXIS[1] = 1

const readArm = (input: HandPathInput): void => {
  const hold = input.hold ?? null
  arm.on = hold !== null
  arm.holds = hold ? hold.holds : null
  arm.lay = hold?.lay ?? null
  if (!hold) return
  copy(arm.impactEdge, hold.impactEdge)
  arm.hasRest = hold.restEdge !== null
  if (hold.restEdge) copy(arm.restEdge, hold.restEdge)
}

/** The turn of the frame whose columns are `x`, `y` and `x × y`, into `out` (Shepperd). */
const quatOfFrame = (out: Quat, x: Readonly<Vec3>, y: Readonly<Vec3>): Quat => {
  cross(w.across, x, y)
  const m00 = x[0], m01 = y[0], m02 = w.across[0]
  const m10 = x[1], m11 = y[1], m12 = w.across[1]
  const m20 = x[2], m21 = y[2], m22 = w.across[2]
  const trace = m00 + m11 + m22
  if (trace > 0) {
    const k = 0.5 / Math.sqrt(trace + 1)
    out[3] = 0.25 / k
    out[0] = (m21 - m12) * k
    out[1] = (m02 - m20) * k
    out[2] = (m10 - m01) * k
  } else if (m00 > m11 && m00 > m22) {
    const k = 2 * Math.sqrt(1 + m00 - m11 - m22)
    out[3] = (m21 - m12) / k
    out[0] = 0.25 * k
    out[1] = (m01 + m10) / k
    out[2] = (m02 + m20) / k
  } else if (m11 > m22) {
    const k = 2 * Math.sqrt(1 + m11 - m00 - m22)
    out[3] = (m02 - m20) / k
    out[0] = (m01 + m10) / k
    out[1] = 0.25 * k
    out[2] = (m12 + m21) / k
  } else {
    const k = 2 * Math.sqrt(1 + m22 - m00 - m11)
    out[3] = (m10 - m01) / k
    out[0] = (m02 + m20) / k
    out[1] = (m12 + m21) / k
    out[2] = 0.25 * k
  }
  return out
}
/** `a` turned by the unit quaternion `q`, into `out`: a + 2w(q × a) + 2q × (q × a). */
const turnBy = (out: Vec3, q: Readonly<Quat>, a: Readonly<Vec3>): Vec3 => {
  const x = q[1] * a[2] - q[2] * a[1]
  const y = q[2] * a[0] - q[0] * a[2]
  const z = q[0] * a[1] - q[1] * a[0]
  const xx = q[1] * z - q[2] * y
  const yy = q[2] * x - q[0] * z
  const zz = q[0] * y - q[1] * x
  const rx = a[0] + 2 * (q[3] * x + xx)
  const ry = a[1] + 2 * (q[3] * y + yy)
  const rz = a[2] + 2 * (q[3] * z + zz)
  out[0] = rx
  out[1] = ry
  out[2] = rz
  return out
}
/** `want.share` of the way from `from` to `to` on the shorter arc, into `out`. */
const slerpQuat = (out: Quat, from: Readonly<Quat>, to: Readonly<Quat>): Quat => {
  const share = want.share
  let cosine = from[0] * to[0] + from[1] * to[1] + from[2] * to[2] + from[3] * to[3]
  const sign = cosine < 0 ? -1 : 1
  cosine *= sign
  let a = 1 - share
  let b = share * sign
  if (cosine < 1 - 1e-9) {
    const angle = Math.acos(Math.min(1, cosine))
    const sin = Math.sin(angle)
    a = Math.sin((1 - share) * angle) / sin
    b = (Math.sin(share * angle) / sin) * sign
  }
  out[0] = from[0] * a + to[0] * b
  out[1] = from[1] * a + to[1] * b
  out[2] = from[2] * a + to[2] * b
  out[3] = from[3] * a + to[3] * b
  const size = Math.hypot(out[0], out[1], out[2], out[3])
  out[0] /= size
  out[1] /= size
  out[2] /= size
  out[3] /= size
  return out
}

/** The edge of an arc's sample: the impact's turned with the tool about the axis by `want.turn + want.cock`, into the sample. */
const edgeOfArc = (sample: HandPathSample): void => {
  scalar[IN] = want.turn + want.cock
  rotate(sample.edge, arm.impactEdge, body.axis)
}

/**
 * The edge of a windup or recovery sample `want.share` of the way between two tools, the way the stroke draws it: the tools' turns slerped, then turned the least so the tool's
 * length lies on the sample's (`s.tool`). Into the sample.
 */
const edgeBetween = (sample: HandPathSample, from: BetweenEnd, to: BetweenEnd): void => {
  quatOfFrame(w.from, from.tool, from.edge)
  quatOfFrame(w.to, to.tool, to.edge)
  slerpQuat(w.part, w.from, w.to)
  turnBy(w.length, w.part, X_AXIS)
  turnBy(w.edge, w.part, Y_AXIS)
  cross(w.side, w.length, s.tool)
  lengthOf(w.side)
  const sin = scalar[OUT]
  if (sin > 1e-12) {
    normalize(w.side)
    dot(w.length, s.tool)
    scalar[IN] = Math.atan2(sin, scalar[OUT])
    rotate(w.edge, w.edge, w.side)
  }
  copy(sample.edge, w.edge)
}

/** Marks whether the working arm holds the sample's tool (always, with no arm named): the body's trial. */
const checkHeld = (sample: HandPathSample): boolean => {
  sample.held = arm.holds === null || arm.holds(sample)
  return sample.held
}

// ---- the samples ----

/** Writes a solved sample: what it was asked (`want`), the fit, and its points from the line (`s.base` + r·`s.direction`) and the tool's axis (`s.tool`). */
const store = (sample: HandPathSample, input: HandPathInput): void => {
  sample.turn = want.turn
  sample.cock = want.cock
  sample.offset = want.offset
  sample.radius = fit.radius
  sample.slide = fit.slide
  scalar[IN] = fit.radius
  addScaled(sample.grip, s.base, s.direction)
  copy(sample.tool, s.tool)
  scalar[IN] = -fit.slide
  addScaled(sample.support, sample.grip, sample.tool)
  sample.clear = clearOf(input, sample.grip, sample.tool)
}

/**
 * Writes a sample no reach admits where it was asked (the grip nearest its shell on the line, the support at its rest), not held: every sample of a solve is written by it. Left as
 * an earlier solve had it, a table that did not fit drew what the solve before it had (another distance's follow-through), so the same table drew differently after other probes.
 */
const storeUnreached = (sample: HandPathSample, input: HandPathInput): void => {
  fit.radius = allowedRadii(input, s.base, s.direction) ? allowed.nearest : want.radius
  fit.slide = input.slide?.rest ?? 0
  store(sample, input)
  if (arm.on && input.path !== 'thrust') edgeOfArc(sample)
  else copy(sample.edge, arm.impactEdge)
  sample.held = false
}

/** Solves an arc's sample at `want` (turn, cock, offset); a tool unclear of the body gives the wrist's cock back first. False when no reach admits it. */
const solveArcSample = (input: HandPathInput, sample: HandPathSample): boolean => {
  const cock = want.cock
  want.radius = frame.radius
  want.least = 0
  // the first cock tried that the arm holds (`want.heldCock`), should none of them clear the body; a fourth try lays it
  let heldTry = -1
  for (let tries = 0; tries < 4; tries++) {
    if (tries === 3 && heldTry < 0) return false
    want.cock = tries === 0 ? cock : tries === 1 ? cock / 2 : tries === 2 ? 0 : want.heldCock
    scalar[IN] = want.turn
    rotate(s.direction, frame.radial, body.axis)
    scalar[IN] = want.offset
    addScaled(s.base, body.centre, body.axis)
    scalar[IN] = want.turn + want.cock
    rotate(s.tool, body.tool, body.axis)
    if (!fitRadius(input, s.base, s.direction, s.tool)) {
      storeUnreached(sample, input)
      return false
    }
    store(sample, input)
    if (arm.on) edgeOfArc(sample)
    if (!checkHeld(sample)) continue
    if (tries === 3 || sample.clear || want.cock === 0) return true
    if (heldTry < 0) {
      heldTry = tries
      want.heldCock = want.cock
    }
  }
  return false
}

/** Solves a thrust's sample drawn back `want.radius` metres along the aim (negative: pushed on past the impact); its draw is kept in `radius`. */
const solveThrustSample = (input: HandPathInput, sample: HandPathSample): boolean => {
  copy(s.base, body.grip)
  negate(s.direction, body.aim)
  copy(s.tool, body.tool)
  want.turn = 0
  want.cock = 0
  want.offset = 0
  want.least = -Infinity
  if (!fitRadius(input, s.base, s.direction, s.tool)) {
    storeUnreached(sample, input)
    return false
  }
  store(sample, input)
  copy(sample.edge, arm.impactEdge)
  return checkHeld(sample)
}

const sectionStart = (section: HandPathSection): number => {
  let index = 0
  for (const each of SECTIONS) {
    if (each === section) return index
    index += HAND_PATH_SAMPLES[each] + 1
  }
  return index
}
const START = { windup: sectionStart('windup'), strike: sectionStart('strike'), follow: sectionStart('follow'), recover: sectionStart('recover') } as const

/** Whether the striking part comes into the impact with its edge leading by at least `CHORD_LEAD` over the strike's chord, the trunk's turn counted about the axis. */
const chordLeads = (input: HandPathInput, path: HandPath): boolean => {
  const first = path.samples[START.strike]!
  const length = input.tool.length
  scalar[IN] = length
  addScaled(s.impact, body.grip, body.tool)
  addScaled(s.start, first.grip, first.tool)
  // the trunk was where its trials have it at the strike's start; told nothing, wound back by its own turn about the axis through the centre
  if (body.hasTrunkMotion) {
    turnByTrunk(s.start)
    add(s.start, s.start, body.trunkShift)
  } else {
    subtract(s.start, s.start, body.centre)
    scalar[IN] = input.turn.trunk
    rotate(s.start, s.start, body.axis)
    add(s.start, s.start, body.centre)
  }
  subtract(s.chord, s.impact, s.start)
  lengthOf(s.chord)
  if (scalar[OUT] < 1e-6) return true
  normalize(s.chord)
  // the edge leads the way the striking part moves at the impact: the turn running down, across the tool
  subtract(s.other, s.impact, body.centre)
  cross(s.across, s.other, body.axis)
  dot(s.across, body.tool)
  scalar[IN] = -scalar[OUT]
  addScaled(s.across, s.across, body.tool)
  lengthOf(s.across)
  if (scalar[OUT] < 1e-6) return true
  normalize(s.across)
  dot(s.across, s.chord)
  return scalar[OUT] >= CHORD_LEAD
}

/**
 * The strike's schedule: the hands' turn is fastest at the impact; the wrist's cock and the axis offset are gone there with no speed. The cock never comes back once the wrist gave
 * it up: `want.ceiling` is the cock the sample before kept. Each sample taken alone, one the arm held only with half its cock between two that kept it all flicked the tool 16 degrees back
 * and forth across the strike's start, and which sample that was turned on a millimetre of the decision.
 */
const strikeWant = (k: number): void => {
  const share = k / HAND_PATH_SAMPLES.strike
  const ease = (1 - share) * (1 - share)
  want.turn = schedule.handsTurn * (1 - share * share)
  want.cock = Math.min(schedule.cock * ease, want.ceiling)
  want.offset = frame.offset + schedule.crossing * ease
}

/**
 * Solves the strike samples of an arc on `schedule`; false when a sample fails a reach or the view, or the chord does not lead. A search stops at the first that fails; `whole`
 * (the schedule drawn) solves them all.
 */
const strikeArc = (input: HandPathInput, path: HandPath, whole = false): boolean => {
  const count = HAND_PATH_SAMPLES.strike
  want.ceiling = Infinity
  let passed = true
  for (let k = 0; k <= count; k++) {
    const sample = path.samples[START.strike + k]!
    strikeWant(k)
    if (!solveArcSample(input, sample) || !inView(sample.grip)) {
      if (!whole) return false
      passed = false
    }
    want.ceiling = sample.cock
  }
  return chordLeads(input, path) && passed
}

/** How many strike samples of an arc on `schedule` leave the tool unclear (all of them when one has no reach). */
const unclearStrikeSamples = (input: HandPathInput, path: HandPath): number => {
  const count = HAND_PATH_SAMPLES.strike
  let unclear = 0
  want.ceiling = Infinity
  for (let k = 0; k < count; k++) {
    const sample = path.samples[START.strike + k]!
    strikeWant(k)
    if (!solveArcSample(input, sample)) return count
    if (!sample.clear) unclear++
    want.ceiling = sample.cock
  }
  return unclear
}

/** Sets `schedule.crossing` to the axis offset (one value per blow) that clears the most strike samples, the least of those. */
const chooseCrossing = (input: HandPathInput, path: HandPath): void => {
  schedule.crossing = 0
  let best = 0
  let fewest = unclearStrikeSamples(input, path)
  for (let step = 1; step <= CROSSING_STEPS && fewest > 0; step++) {
    for (let side = 0; side < 2; side++) {
      schedule.crossing = (side === 0 ? 1 : -1) * step * CROSSING_STEP
      const unclear = unclearStrikeSamples(input, path)
      if (unclear < fewest) {
        fewest = unclear
        best = schedule.crossing
      }
    }
  }
  schedule.crossing = best
}

const strikeThrust = (input: HandPathInput, path: HandPath, whole = false): boolean => {
  const count = HAND_PATH_SAMPLES.strike
  let passed = true
  for (let k = 0; k <= count; k++) {
    const share = k / count
    const sample = path.samples[START.strike + k]!
    want.radius = schedule.handsTurn * (1 - share * share)
    if (!solveThrustSample(input, sample) || !sample.clear || !inView(sample.grip)) {
      if (!whole) return false
      passed = false
    }
  }
  return passed
}

/** The follow-through: fastest at the impact, at rest at its end; the turn (or a thrust's push) is `schedule.value`. A search stops at the first sample that fails; `whole` solves them all. */
const followSection = (input: HandPathInput, path: HandPath, whole = false): boolean => {
  const count = HAND_PATH_SAMPLES.follow
  const thrust = input.path === 'thrust'
  let passed = true
  for (let k = 0; k <= count; k++) {
    const share = k / count
    const sample = path.samples[START.follow + k]!
    const ease = 1 - (1 - share) * (1 - share)
    if (thrust) want.radius = -schedule.value * ease
    else {
      want.turn = -schedule.value * ease
      want.cock = 0
      want.offset = frame.offset
    }
    if (!(thrust ? solveThrustSample(input, sample) : solveArcSample(input, sample)) || (k > 0 && !sample.clear) || !inView(sample.grip)) {
      if (!whole) return false
      passed = false
    }
  }
  return passed
}

const TRY_TURN = 0
const TRY_COCK = 1
const TRY_DRAW = 2
const TRY_FOLLOW = 3

/** Tries `schedule.value` in the role `mode` names. */
const tryValue = (mode: number): boolean => {
  const input = solving.input!
  const path = solving.path!
  if (mode === TRY_TURN) {
    schedule.handsTurn = schedule.value
    return strikeArc(input, path)
  }
  if (mode === TRY_COCK) {
    schedule.handsTurn = 0
    schedule.cock = schedule.value
    return strikeArc(input, path)
  }
  if (mode === TRY_DRAW) {
    schedule.handsTurn = schedule.value
    return strikeThrust(input, path)
  }
  return followSection(input, path)
}


/**
 * Sets `schedule.found` to the largest value in `[0, schedule.found]` that passes in the role `mode` names: the whole, else a bisection from 0. When 0 fails too, a cock is
 * bisected from the largest of `PASS_SCAN` steps down from the whole that passes (a wrist holds a cock only past some least one); anything else is 0.
 */
const largestPassing = (mode: number): void => {
  const most = schedule.found
  schedule.value = most
  if (tryValue(mode)) return
  let low = 0
  let high = most
  schedule.value = 0
  if (!tryValue(mode)) {
    if (mode !== TRY_COCK) {
      schedule.found = 0
      return
    }
    let k = 1
    for (; k < PASS_SCAN; k++) {
      schedule.value = most * (1 - k / PASS_SCAN)
      if (tryValue(mode)) break
    }
    if (k === PASS_SCAN) {
      schedule.found = 0
      return
    }
    low = most * (1 - k / PASS_SCAN)
    high = most * (1 - (k - 1) / PASS_SCAN)
  }
  for (let i = 0; i < TURN_REFINE; i++) {
    schedule.value = (low + high) / 2
    if (tryValue(mode)) low = schedule.value
    else high = schedule.value
  }
  schedule.found = low
}

// ---- windup and recovery ----

/** The arc parameters of a sample placed in Cartesian terms (a windup or a recovery): its turn about the axis from the radial, its radius in the arc's plane, its offset along the axis. */
const describeOnArc = (input: HandPathInput, sample: HandPathSample): void => {
  subtract(s.other, sample.grip, body.centre)
  dot(s.other, body.axis)
  sample.offset = scalar[OUT]
  scalar[IN] = -sample.offset
  addScaled(s.other, s.other, body.axis)
  lengthOf(s.other)
  sample.radius = scalar[OUT]
  cross(s.across, frame.radial, s.other)
  dot(s.across, body.axis)
  const along = scalar[OUT]
  dot(frame.radial, s.other)
  sample.turn = Math.atan2(along, scalar[OUT])
  sample.cock = 0
}

/**
 * Carries a sample's grip out of the body with its tool as it is, a step at a time along the way out of the shape it goes deepest into (`awayFromBody`), each step put back in the
 * working shell with the support on the haft. A step no place admits is tried longer before the next way is asked (at most `BETWEEN_OUT_STEPS` tries in all).
 */
const carryOut = (input: HandPathInput, sample: HandPathSample): void => {
  copy(s.tool, sample.tool)
  want.least = 0
  let reach = 1
  for (let tries = 0; tries < BETWEEN_OUT_STEPS && !sample.clear; tries++) {
    if (!awayFromBody(input, sample.grip, sample.tool)) return
    copy(s.base, sample.grip)
    copy(s.direction, s.away)
    want.radius = reach * RADIUS_STEP * 2
    // a step that leaves the grip where it stood (a grip on the elbow's fold, its way out running into the fold) is no step: tried longer, it clears the fold
    if (!fitRadius(input, s.base, s.direction, s.tool) || fit.radius < EPSILON) {
      reach++
      continue
    }
    reach = 1
    const keptSlide = sample.slide
    copy(s.lerp, sample.grip)
    store(sample, input)
    // a windup or recovery sample is not carried to a hand nearer its shoulder than the elbow's bend there allows: it keeps the last place it cleared less of (`between.floor`)
    if (between.floor > 0) {
      lengthOf(subtract(s.gap, sample.grip, body.working))
      if (scalar[OUT] < between.floor) {
        copy(sample.grip, s.lerp)
        sample.slide = keptSlide
        scalar[IN] = -keptSlide
        addScaled(sample.support, sample.grip, sample.tool)
        sample.clear = clearOf(input, sample.grip, sample.tool)
        return
      }
    }
  }
}
/** Lays `sample` as the working arm holds it (`HandPathHold.lay`) until the arm gives back the tool it is asked (at most `LAY_SETTLE` times); whether it was laid. */
const layHeld = (input: HandPathInput, sample: HandPathSample): boolean => {
  let laid = false
  for (let settle = 0; !checkHeld(sample) && arm.lay && settle < LAY_SETTLE; settle++) {
    if (!arm.lay(sample)) break
    laid = true
    scalar[IN] = -sample.slide
    addScaled(sample.support, sample.grip, sample.tool)
    sample.clear = clearOf(input, sample.grip, sample.tool)
  }
  return laid
}
/** An end of a windup or a recovery: the working grip, the tool's length and its edge. */
type BetweenEnd = { readonly grip: Readonly<Vec3>; readonly tool: Readonly<Vec3>; readonly edge: Readonly<Vec3> }
const restEnd = { grip: vec(), tool: vec(), edge: vec() }
/** Times a windup or recovery sample the arm does not hold is laid as it holds it and asked again (the impact's hold settles the same way). */
const LAY_SETTLE = 3
/** Steps (2 cm each) a windup or recovery sample is carried out from its shoulder to clear the body. */
const BETWEEN_OUT_STEPS = 20

// ---- windup and recovery: one path round the shoulder ----
// The path is built whole and sampled after: an arc round the working shoulder between the two poses, one detour round the body, then equal steps.

/** Points of the longest windup or recovery. */
const PATH_POINTS = Math.max(HAND_PATH_SAMPLES.windup, HAND_PATH_SAMPLES.recover) + 1
/** Samples either side of the span the body is crossed in that the detour takes to fall to nothing (smoothstep). */
const DETOUR_FALL = 3
/** The detour's growth when a sample still crosses the body, and how often it is tried. */
const DETOUR_GROWTH = 1.25
const DETOUR_TRIES = 6
/** Two directions from the shoulder this near to opposite (cosine) turn by the outside and the front of the body. */
const OPPOSITE = -0.98
/** The path: the points on the arc and on the detoured path (grip, tool, the length run so far); the directions of its ends and the way between opposites. */
const lay = {
  arc: Array.from({ length: PATH_POINTS }, vec), grip: Array.from({ length: PATH_POINTS }, vec), tool: Array.from({ length: PATH_POINTS }, vec), length: new Float64Array(PATH_POINTS), fromDir: vec(), toDir: vec(), via: vec(), detour: vec(), opposite: false, fromRadius: 0.5, toRadius: 0.5, gain: 1, peak: 0.5,
}
/** A sample set down only to be measured (where the body sends it, whether it clears). */
const trial: HandPathSample = {
  section: 'windup', share: 0, turn: 0, radius: 0, cock: 0, slide: 0, offset: 0, grip: vec(), support: vec(), tool: vec(), edge: vec(), clear: true, held: true,
}

/** Sets `sample` at `point` pulled back along its line from the shoulder into the working shell with the support on the haft, its tool as given; the sample's own place is not read. */
const placeSample = (input: HandPathInput, sample: HandPathSample, point: Readonly<Vec3>, tool: Readonly<Vec3>): void => {
  subtract(s.direction, point, body.working)
  lengthOf(s.direction)
  want.radius = scalar[OUT]
  normalize(s.direction)
  copy(s.base, body.working)
  copy(s.tool, tool)
  want.turn = 0
  want.cock = 0
  want.offset = 0
  want.least = 0
  if (!fitRadius(input, s.base, s.direction, s.tool)) {
    fit.radius = allowedRadii(input, s.base, s.direction) ? allowed.nearest : want.radius
    fit.slide = input.slide?.rest ?? 0
  }
  store(sample, input)
}

/** Point `k` of `count` on the arc round the working shoulder: the direction turns the short way between the ends' (by the outside and the front when they are opposite), the radius runs linearly. */
const arcPoint = (k: number, count: number, from: BetweenEnd, to: BetweenEnd): void => {
  const share = k / count
  if (lay.opposite) {
    want.share = share <= 0.5 ? share * 2 : share * 2 - 1
    if (share <= 0.5) slerpDirection(s.direction, lay.fromDir, lay.via)
    else slerpDirection(s.direction, lay.via, lay.toDir)
  } else {
    want.share = share
    slerpDirection(s.direction, lay.fromDir, lay.toDir)
  }
  scalar[IN] = Math.max(lay.fromRadius + (lay.toRadius - lay.fromRadius) * share, between.floor)
  addScaled(lay.arc[k]!, body.working, s.direction)
  want.share = share
  slerpDirection(lay.tool[k]!, from.tool, to.tool)
}

/** The weight of the detour at sample `k` when the body is crossed from `first` to `last`: one between, falling to nothing by smoothstep either side and at the path's two ends. */
const detourWeight = (k: number, count: number, first: number, last: number): number => {
  if (k <= 0 || k >= count) return 0
  const away = k < first ? first - k : k > last ? k - last : 0
  const t = Math.max(0, 1 - away / DETOUR_FALL)
  return t * t * (3 - 2 * t)
}

/**
 * The windup or recovery between `from` and `to` as one path: the grips on an arc round the working shoulder; where that crosses the body, ONE detour (the deepest one the old way out
 * would give, with a smooth window of samples) added; the polyline then sampled at equal steps. The strike's start and the follow-through's end (and the rest) are the path's ends.
 */
const layBetween = (input: HandPathInput, path: HandPath, section: 'windup' | 'recover', from: BetweenEnd, to: BetweenEnd): void => {
  const count = HAND_PATH_SAMPLES[section]
  const start = START[section]
  // the arc
  subtract(lay.fromDir, from.grip, body.working)
  lengthOf(lay.fromDir)
  lay.fromRadius = scalar[OUT]
  normalize(lay.fromDir)
  subtract(lay.toDir, to.grip, body.working)
  lengthOf(lay.toDir)
  lay.toRadius = scalar[OUT]
  normalize(lay.toDir)
  between.floor = 0.62 * Math.min(lay.fromRadius, lay.toRadius)
  dot(lay.fromDir, lay.toDir)
  lay.opposite = scalar[OUT] < OPPOSITE
  if (lay.opposite) {
    // the way round the body: out to the working side and to the front, never behind
    subtract(s.other, body.working, body.support)
    normalize(s.other)
    add(lay.via, body.aim, s.other)
    normalize(lay.via)
  }
  for (let k = 0; k <= count; k++) arcPoint(k, count, from, to)
  // the body: where the arc crosses it, the way out the sample would take; the deepest, over the span it is needed in
  copy(lay.grip[0]!, from.grip)
  copy(lay.grip[count]!, to.grip)
  let first = count + 1
  let last = -1
  lay.peak = 0
  for (let k = 1; k < count; k++) {
    placeSample(input, trial, lay.arc[k]!, lay.tool[k]!)
    copy(lay.arc[k]!, trial.grip)
    if (trial.clear) continue
    carryOut(input, trial)
    subtract(s.gap, trial.grip, lay.arc[k]!)
    lengthOf(s.gap)
    if (scalar[OUT] < EPSILON) continue
    first = Math.min(first, k)
    last = k
    if (scalar[OUT] > lay.peak) {
      lay.peak = scalar[OUT]
      copy(lay.detour, s.gap)
    }
  }
  lay.gain = 1
  for (let tries = 0; tries <= DETOUR_TRIES; tries++) {
    let clear = true
    for (let k = 1; k < count; k++) {
      scalar[IN] = lay.peak > 0 ? lay.gain * detourWeight(k, count, first, last) : 0
      addScaled(s.lerp, lay.arc[k]!, lay.detour)
      placeSample(input, trial, s.lerp, lay.tool[k]!)
      copy(lay.grip[k]!, trial.grip)
      clear = clear && trial.clear
    }
    if (clear) break
    lay.gain *= DETOUR_GROWTH
  }
  // equal steps
  lay.length[0] = 0
  for (let k = 1; k <= count; k++) {
    lengthOf(subtract(s.gap, lay.grip[k]!, lay.grip[k - 1]!))
    lay.length[k] = lay.length[k - 1]! + scalar[OUT]
  }
  const total = lay.length[count]!
  let at = 0
  for (let k = 0; k <= count; k++) {
    const sample = path.samples[start + k]!
    const along = (total * k) / count
    while (at < count - 1 && lay.length[at + 1]! < along) at++
    const span = lay.length[at + 1]! - lay.length[at]!
    const part = span > EPSILON ? Math.max(0, Math.min(1, (along - lay.length[at]!) / span)) : 0
    subtract(s.other, lay.grip[at + 1]!, lay.grip[at]!)
    scalar[IN] = part
    addScaled(s.lerp, lay.grip[at]!, s.other)
    want.share = part
    slerpDirection(s.tool, lay.tool[at]!, lay.tool[at + 1]!)
    placeSample(input, sample, s.lerp, s.tool)
    want.share = k / count
    // the windup's and the recovery's tools are the stroke's turn between its ends, asked of the arm as the strike's are; a turn the arm does not give on the way is laid as it holds the tool
    if (arm.on) edgeBetween(sample, from, to)
    if (layHeld(input, sample) && !sample.clear) {
      carryOut(input, sample)
      layHeld(input, sample)
    }
    describeOnArc(input, sample)
  }
  between.floor = 0
}

const fillBetween = (input: HandPathInput, path: HandPath, section: 'windup' | 'recover'): void => {
  const strikeStart = path.samples[START.strike]!
  const followEnd = path.samples[START.follow + HAND_PATH_SAMPLES.follow]!
  const end = section === 'windup' ? strikeStart : followEnd
  const rest = body.hasRest ? body.rest : noRest
  if (!body.hasRest) {
    copy(noRest.grip, end.grip)
    copy(noRest.tool, end.tool)
  }
  copy(restEnd.grip, rest.grip)
  copy(restEnd.tool, rest.tool)
  // with no edge at the rest, the other end's, laid square to the rest's tool
  copy(restEnd.edge, arm.hasRest ? arm.restEdge : end.edge)
  if (!arm.hasRest) {
    dot(restEnd.edge, restEnd.tool)
    scalar[IN] = -scalar[OUT]
    addScaled(restEnd.edge, restEnd.edge, restEnd.tool)
  }
  lengthOf(restEnd.edge)
  if (scalar[OUT] < 1e-9) copy(restEnd.edge, end.edge)
  normalize(restEnd.edge)
  if (section === 'windup') layBetween(input, path, section, restEnd, strikeStart)
  else layBetween(input, path, section, followEnd, restEnd)
}

// ---- the solve ----

/** The impact's frame: its radial (unit, in the arc's plane), its radius and its offset along the axis; whether both arms land it. */
const readImpact = (input: HandPathInput, path: HandPath): boolean => {
  subtract(frame.rawImpact, body.grip, body.centre)
  dot(frame.rawImpact, body.axis)
  frame.offset = scalar[OUT]
  scalar[IN] = -frame.offset
  addScaled(frame.radial, frame.rawImpact, body.axis)
  lengthOf(frame.radial)
  frame.radius = scalar[OUT]
  normalize(frame.radial)
  copy(path.radial, frame.radial)
  path.impactRadius = frame.radius
  path.impactOffset = frame.offset
  lengthOf(subtract(s.other, body.grip, body.working))
  const toWorking = scalar[OUT]
  if (toWorking < input.working.near - EXACT_SHELL || toWorking > input.working.far + EXACT_SHELL) return false
  return slideFor(input, body.grip, body.tool)
}
/** An impact grip this far (m) outside its shell is still on it: the decision's own arithmetic. */
const EXACT_SHELL = 1e-9

const solveArc = (input: HandPathInput, path: HandPath): void => {
  const { windUp, wristLag, wristRange, follow } = input.turn
  // the stroke's turn is the view's (the arm's sweep and the wrist's lag): the trunk, which carries the chest's frame, adds to it in the world and takes none of the hands'
  const cock = Math.min(wristLag, wristRange, windUp)
  const handsTurn = Math.max(0, windUp - cock)
  schedule.handsTurn = handsTurn
  schedule.cock = cock
  chooseCrossing(input, path)
  schedule.found = handsTurn
  largestPassing(TRY_TURN)
  let turned = schedule.found
  let cocked = cock
  if (turned === 0) {
    schedule.handsTurn = 0
    schedule.value = 0
    schedule.cock = cock
    if (!strikeArc(input, path)) {
      schedule.found = cock
      largestPassing(TRY_COCK)
      cocked = schedule.found
      // the turn the wrist could not cock is the hands' to make, with the cock it holds
      if (cocked > 0) {
        schedule.cock = cocked
        schedule.found = Math.max(0, windUp - cocked)
        largestPassing(TRY_TURN)
        turned = schedule.found
      }
    }
  }
  schedule.handsTurn = turned
  schedule.cock = cocked
  strikeArc(input, path, true)
  path.handsTurn = turned
  path.wristCock = cocked
  path.crossing = schedule.crossing
  path.turnEffective = Math.min(windUp, cocked + turned)
  schedule.found = Math.max(0, follow)
  largestPassing(TRY_FOLLOW)
  path.followTurn = schedule.found
  schedule.value = schedule.found
  followSection(input, path, true)
}

const solveThrust = (input: HandPathInput, path: HandPath): void => {
  const range = input.working.far - input.working.near
  const draw = input.turn.windUp * range
  schedule.found = draw
  largestPassing(TRY_DRAW)
  path.drawBack = schedule.found
  schedule.handsTurn = schedule.found
  strikeThrust(input, path, true)
  path.handsTurn = 0
  path.wristCock = 0
  path.crossing = 0
  path.turnEffective = draw > 0 ? input.turn.windUp * Math.min(1, path.drawBack / draw) : 0
  schedule.found = input.turn.follow * range
  largestPassing(TRY_FOLLOW)
  path.drawFollow = schedule.found
  schedule.value = schedule.found
  followSection(input, path, true)
}

/** Puts the impact sample on the decided pose, whatever the samples before it settled to. */
const placeImpact = (input: HandPathInput, path: HandPath): void => {
  const impact = path.samples[START.strike + HAND_PATH_SAMPLES.strike]!
  copy(impact.grip, body.grip)
  copy(impact.tool, body.tool)
  impact.turn = 0
  impact.cock = 0
  impact.offset = frame.offset
  impact.radius = input.path === 'thrust' ? 0 : frame.radius
  impact.slide = slideFor(input, body.grip, body.tool) ? probe.slide : (input.slide?.rest ?? 0)
  scalar[IN] = -impact.slide
  addScaled(impact.support, impact.grip, impact.tool)
  impact.clear = clearOf(input, impact.grip, impact.tool)
  copy(impact.edge, arm.impactEdge)
  checkHeld(impact)
}

/** Solves the hands' path of a blow into `path` (the caller's scratch, from `createHandPath`). */
export const solveHandPath = (input: HandPathInput, path: HandPath): HandPath => {
  readBody(input)
  readArm(input)
  path.reached = readImpact(input, path)
  path.drawBack = 0
  path.drawFollow = 0
  path.followTurn = 0
  solving.input = input
  solving.path = path
  if (input.path === 'thrust') solveThrust(input, path)
  else solveArc(input, path)
  placeImpact(input, path)
  fillBetween(input, path, 'windup')
  fillBetween(input, path, 'recover')
  let clear = true
  let held = true
  for (const sample of path.samples) {
    clear = clear && sample.clear
    held = held && sample.held
  }
  path.clear = clear
  path.held = held
  path.fits = path.reached && held && path.turnEffective >= input.turn.minTurnShare * input.turn.windUp - EXACT_SHELL
  solving.input = null
  solving.path = null
  return path
}

/** The points of a sample: its working grip, its support grip and the tool's axis, into `out`. */
export const handPathPointsInto = <T extends { readonly grip: Vec3; readonly support: Vec3; readonly tool: Vec3 }>(sample: Readonly<HandPathSample>, out: T): T => {
  copy(out.grip, sample.grip)
  copy(out.support, sample.support)
  copy(out.tool, sample.tool)
  return out
}

/** Where a section's samples start in `HandPath.samples`. */
export const handPathSectionStart = (section: HandPathSection): number => START[section]
