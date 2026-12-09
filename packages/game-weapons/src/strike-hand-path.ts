/**
 * The hands' path of a melee blow, in the chest's frame (specs/golpe-na-mira-design.md §2.4 rev. 3, §10.2). The trunk delivers part of the stroke's turn, the wrist uncocks part,
 * and the hands sweep the rest about the arc's centre; every sample's working grip is put at the radius nearest the impact's that keeps it inside its arm's shell, and the support
 * hand slides on the haft to the place inside its own shell nearest its authored spacing. A turn no reach admits (or that brings the tool into the head or the trunk, out of the
 * view, or makes the striking part come in along the edge less than half) shortens the windup: `turnEffective` is what is left of the stroke's turn, never more than it. Told the
 * working arm's bones (`HandPathInput.wrist`), a sample's hand must also be one that arm holds (some swivel of its elbow keeps the wrist's bend and the forearm's turn in range), or
 * the turn that asks it is given up the same way.
 * Pure arithmetic on Vec3 tuples, three.js-free; the table is the caller's scratch and nothing is allocated per solve.
 */
import { HAND_FIST, HAND_PALM } from '@adatechnology/game-contracts'
import type { ArmBones, ArmShell, Vec3 } from '@adatechnology/game-contracts'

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
  /** The trunk's turn about the arc's axis from the strike's start to the impact, read from the body's trials. */
  readonly trunk: number
  /** The trunk's turn about the arc's axis from the impact to the follow-through's end. */
  readonly trunkFollow: number
  /** Radians the tool trails the hands at the strike's start (`StrokeShape.wristLag`). */
  readonly wristLag: number
  /** The most the wrist cocks the tool in the swing's plane: the body's wrist range. */
  readonly wristRange: number
  /** The least share of `windUp` a blow still swings (`fits` is false below it). */
  readonly minTurnShare: number
}

/** A hand's frame (`HandPose` axes, unit, chest-local): `fingers` from the wrist to the knuckles, `back` the back of the hand. */
export interface HandPathHand {
  readonly fingers: Vec3
  readonly back: Vec3
}

/** The working arm and its hand at the impact and at the rest: the hand turns with the tool through the blow, so every sample's hand is known and checked against the arm. */
export interface HandPathWrist {
  readonly bones: ArmBones
  /** The working hand's side: a left hand is the right one mirrored (its z is the thumb's side). */
  readonly side: 'R' | 'L'
  /** The hand on the grip at the impact, as the tool is held there. */
  readonly impact: HandPathHand
  /** The hand at the hold's rest; null: the windup starts at the strike's start. */
  readonly rest: HandPathHand | null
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
  /** The working arm and hand (`HandPathWrist`); absent or null: the shells alone bound the hands. */
  readonly wrist?: HandPathWrist | null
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
  /** The working hand's frame here (`HandPathHand`), when the input names the arm. */
  readonly fingers: Vec3
  readonly back: Vec3
  /** The tool clears the head and the trunk here. */
  clear: boolean
  /** The working arm holds this sample's hand (true when the input names no arm). */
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
  /** Every sample's hand is one the working arm holds (true when the input names no arm). */
  held: boolean
  /** The stroke's turn the blow keeps: trunk, wrist and hands (a thrust: the share of the draw back kept, times `windUp`). Never more than `turn.windUp`. */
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
      samples.push({ section, share: k / count, turn: 0, radius: 0, cock: 0, slide: 0, offset: 0, grip: vec(), support: vec(), tool: vec(), fingers: vec(), back: vec(), clear: true, held: true })
    }
  }
  return {
    samples, reached: false, fits: false, clear: true, held: true, turnEffective: 0, handsTurn: 0, wristCock: 0, followTurn: 0, crossing: 0, drawBack: 0, drawFollow: 0, impactRadius: 0,
    impactOffset: 0, radial: vec(),
  }
}

// ---- tuple arithmetic (no allocation: every result goes into a given tuple) ----

const set = (out: Vec3, x: number, y: number, z: number): Vec3 => {
  out[0] = x
  out[1] = y
  out[2] = z
  return out
}
const copy = (out: Vec3, a: Readonly<Vec3>): Vec3 => set(out, a[0], a[1], a[2])
const dot = (a: Readonly<Vec3>, b: Readonly<Vec3>): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const lengthOf = (a: Readonly<Vec3>): number => Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2])
/** `out = a + k·b` */
const addScaled = (out: Vec3, a: Readonly<Vec3>, b: Readonly<Vec3>, k: number): Vec3 => set(out, a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2])
const subtract = (out: Vec3, a: Readonly<Vec3>, b: Readonly<Vec3>): Vec3 => set(out, a[0] - b[0], a[1] - b[1], a[2] - b[2])
const cross = (out: Vec3, a: Readonly<Vec3>, b: Readonly<Vec3>): Vec3 => set(out, a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])
const normalize = (out: Vec3): Vec3 => {
  const size = lengthOf(out)
  return size > EPSILON ? set(out, out[0] / size, out[1] / size, out[2] / size) : out
}
/** `a` turned about the unit `axis` by `angle` (Rodrigues), into `out` (which may be `a`). */
const rotate = (out: Vec3, a: Readonly<Vec3>, axis: Readonly<Vec3>, angle: number): Vec3 => {
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  const along = dot(axis, a) * (1 - cos)
  const x = a[1] * axis[2] - a[2] * axis[1]
  const y = a[2] * axis[0] - a[0] * axis[2]
  const z = a[0] * axis[1] - a[1] * axis[0]
  // axis × a = -(a × axis)
  return set(out, a[0] * cos - x * sin + axis[0] * along, a[1] * cos - y * sin + axis[1] * along, a[2] * cos - z * sin + axis[2] * along)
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
  return set(a, a[0] + 2 * (w * x + xx), a[1] + 2 * (w * y + yy), a[2] + 2 * (w * z + zz))
}
/** The unit direction `share` of the way from unit `from` to unit `to` on the great circle, into `out`. */
const slerpDirection = (out: Vec3, from: Readonly<Vec3>, to: Readonly<Vec3>): Vec3 => {
  const share = want.share
  const cosine = Math.max(-1, Math.min(1, dot(from, to)))
  const angle = Math.acos(cosine)
  if (angle < 1e-6) return copy(out, to)
  const sin = Math.sin(angle)
  const a = Math.sin((1 - share) * angle) / sin
  const b = Math.sin(share * angle) / sin
  return normalize(set(out, from[0] * a + to[0] * b, from[1] * a + to[1] * b, from[2] * a + to[2] * b))
}

// ---- scratch ----
// Numbers cross the solver's calls through these fields, not as arguments or results: a double handed to or returned from a call V8 does not inline is boxed on the heap.

const frame = { radial: vec(), radius: 0.5, offset: 0.5, rawImpact: vec() }
const s = {
  direction: vec(), base: vec(), tool: vec(), grip: vec(), toJoint: vec(), butt: vec(), tip: vec(), closest: vec(), segment: vec(), other: vec(), across: vec(), chord: vec(),
  start: vec(), impact: vec(), lerp: vec(),
}
/** What a sample is asked: the hands' turn, the wrist's cock, the offset along the axis, the radius wanted along the line and the least one, the share of its section. */
const want = { turn: 0.5, cock: 0.5, offset: 0.5, radius: 0.5, least: 0.5, share: 0.5, heldCock: 0.5 }
/** The last radial fit: the radius, the support's place on the haft; `probe`: a radius tried and the support's place found for it (NaN: none). */
const fit = { radius: 0.5, slide: 0.5 }
const probe = { radius: 0.5, slide: 0.5 }
/** The working shell's allowed radii along a line: up to two intervals, and the one nearest a wanted radius. */
const allowed = { count: 0, low0: 0.5, high0: 0.5, low1: 0.5, high1: 0.5, nearest: 0.5 }
/** The schedule being tried: the hands' turn at the strike's start, the wrist's cock, the axis offset, a follow's turn or a thrust's draw; `value` the bisection's candidate. */
const schedule = { handsTurn: 0.5, cock: 0.5, crossing: 0.5, value: 0.5, found: 0.5 }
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
    set(body.trunkTurn, motion.turn[0], motion.turn[1], motion.turn[2])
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
  const b = dot(s.toJoint, tool)
  const c = dot(s.toJoint, s.toJoint)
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
  const b = dot(s.toJoint, direction)
  const c = dot(s.toJoint, s.toJoint)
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
  return admitted && slideFor(input, addScaled(s.grip, base, direction, radius), tool)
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
  const span = dot(s.segment, s.segment)
  const k = span > EPSILON ? Math.max(0, Math.min(1, dot(s.other, s.segment) / span)) : 0
  addScaled(s.closest, from, s.segment, k)
  subtract(s.other, point, s.closest)
  probe.radius = dot(s.other, s.other)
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
}

/** Whether the tool held at `grip` along `tool` clears every shape. */
const clearOf = (input: HandPathInput, grip: Readonly<Vec3>, tool: Readonly<Vec3>): boolean => {
  const { length, butt, halfWidth } = input.tool
  addScaled(s.butt, grip, tool, -butt)
  addScaled(s.tip, grip, tool, length)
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

const inView = (point: Readonly<Vec3>): boolean => {
  for (let i = 0; i < body.planeCount; i++) if (dot(body.planeNormal[i]!, point) + body.planeOffset[i]! < 0) return false
  return true
}

// ---- the working arm and its hand ----

/** Steps of the elbow's swivel tried for a hand (radians between them): its circle from one end of its range to the other. */
const SWIVEL_STEP = 0.05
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
/** The arm the input names, copied once per solve: its bones, the hand at the impact and the rest, the tool's length in the hand's frame. */
const arm = {
  on: false, mirrored: false, upper: 0.5, fore: 0.5, least: 0.5, most: 0.5, swivel: 0.5, flexion: 0.5, extension: 0.5, radial: 0.5, ulnar: 0.5, twist: 0.5, pole: vec(),
  impactFingers: vec(), impactBack: vec(), hasRest: false, restFingers: vec(), restBack: vec(), toolX: 0.5, toolY: 0.5, toolZ: 0.5,
}
const w = {
  across: vec(), wrist: vec(), line: vec(), side: vec(), base: vec(), elbow: vec(), forearm: vec(), along: vec(), fold: vec(), x: vec(), z: vec(), gx: vec(), gy: vec(), gz: vec(),
  turned: vec(), fingers: vec(), back: vec(), from: quat(), to: quat(), part: quat(), local: quat(),
}
const NO_REST: HandPathHand = { fingers: [1, 0, 0], back: [0, 1, 0] }

const readArm = (input: HandPathInput): void => {
  const wrist = input.wrist ?? null
  arm.on = wrist !== null
  if (!wrist) return
  const { bones } = wrist
  arm.mirrored = wrist.side === 'R'
  arm.upper = bones.upper
  arm.fore = bones.fore
  arm.least = bones.least
  arm.most = bones.most
  arm.swivel = bones.swivel
  arm.flexion = bones.flexion
  arm.extension = bones.extension
  arm.radial = bones.radial
  arm.ulnar = bones.ulnar
  arm.twist = bones.twist
  normalize(copy(arm.pole, bones.pole))
  copy(arm.impactFingers, wrist.impact.fingers)
  copy(arm.impactBack, wrist.impact.back)
  arm.hasRest = wrist.rest !== null
  const rest = wrist.rest ?? NO_REST
  copy(arm.restFingers, rest.fingers)
  copy(arm.restBack, rest.back)
  // the tool's length in the hand's frame: the hand is rigid to the tool through the blow
  cross(w.across, arm.impactFingers, arm.impactBack)
  arm.toolX = dot(body.tool, arm.impactFingers)
  arm.toolY = dot(body.tool, arm.impactBack)
  arm.toolZ = dot(body.tool, w.across)
}

/** The turn of the frame whose columns are `x`, `y` and `x × y`, into `out` (Shepperd). */
const quatOfFrame = (out: Quat, x: Readonly<Vec3>, y: Readonly<Vec3>): Quat => {
  cross(w.across, x, y)
  return quatOfColumns(out, x[0], y[0], w.across[0], x[1], y[1], w.across[1], x[2], y[2], w.across[2])
}
const quatOfColumns = (out: Quat, m00: number, m01: number, m02: number, m10: number, m11: number, m12: number, m20: number, m21: number, m22: number): Quat => {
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
  return set(out, a[0] + 2 * (q[3] * x + xx), a[1] + 2 * (q[3] * y + yy), a[2] + 2 * (q[3] * z + zz))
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

/** The hand of an arc's sample: the impact's turned with the tool about the axis by `want.turn + want.cock`, into the sample. */
const handOfArc = (sample: HandPathSample): void => {
  rotate(sample.fingers, arm.impactFingers, body.axis, want.turn + want.cock)
  rotate(sample.back, arm.impactBack, body.axis, want.turn + want.cock)
}

/**
 * The hand of a windup or recovery sample `want.share` of the way between two hands, the way the stroke draws it: the hands' turns slerped, then turned the least so the tool's
 * length lies on the sample's (`s.tool`). Into the sample.
 */
const handBetween = (sample: HandPathSample, fromFingers: Readonly<Vec3>, fromBack: Readonly<Vec3>, toFingers: Readonly<Vec3>, toBack: Readonly<Vec3>): void => {
  quatOfFrame(w.from, fromFingers, fromBack)
  quatOfFrame(w.to, toFingers, toBack)
  slerpQuat(w.part, w.from, w.to)
  turnBy(w.fingers, w.part, set(w.turned, 1, 0, 0))
  turnBy(w.back, w.part, set(w.turned, 0, 1, 0))
  cross(w.across, w.fingers, w.back)
  set(w.turned, arm.toolX * w.fingers[0] + arm.toolY * w.back[0] + arm.toolZ * w.across[0], arm.toolX * w.fingers[1] + arm.toolY * w.back[1] + arm.toolZ * w.across[1], arm.toolX * w.fingers[2] + arm.toolY * w.back[2] + arm.toolZ * w.across[2])
  normalize(w.turned)
  cross(w.side, w.turned, s.tool)
  const sin = lengthOf(w.side)
  const angle = Math.atan2(sin, dot(w.turned, s.tool))
  if (sin > 1e-12) {
    normalize(w.side)
    rotate(w.fingers, w.fingers, w.side, angle)
    rotate(w.back, w.back, w.side, angle)
  }
  copy(sample.fingers, w.fingers)
  copy(sample.back, w.back)
}

/** Whether the wrist is inside its range with the forearm along the unit `forearm` (elbow to wrist) and the hand `fingers`, `back` (z mirrored for a right hand). */
const wristBends = (forearm: Readonly<Vec3>, fingers: Readonly<Vec3>, back: Readonly<Vec3>): boolean => {
  const x = dot(forearm, fingers)
  const y = dot(forearm, back)
  cross(w.z, fingers, back)
  const z = arm.mirrored ? -dot(forearm, w.z) : dot(forearm, w.z)
  const across = Math.hypot(y, z)
  if (across < 1e-12) return x > 0
  const swing = Math.atan2(across, x)
  const flexion = (swing * y) / across
  const deviation = (swing * z) / across
  return Math.hypot(flexion / (flexion >= 0 ? arm.flexion : arm.extension), deviation / (deviation >= 0 ? arm.ulnar : arm.radial)) <= 1 + 1e-9
}

/**
 * Whether the forearm's turn about its own line is inside its range: the hand group's turn (the body's hand bone, `HAND_GROUP_BASIS` of game-characters-three: its y up the fingers'
 * way backwards, its x out of the back of a left hand and out of the palm of a right one) in the forearm bone's frame (x across the elbow's fold, y from the wrist to the elbow),
 * its twist about that y.
 */
const forearmTurns = (fingers: Readonly<Vec3>, back: Readonly<Vec3>): boolean => {
  // the forearm bone: x = (−upper arm) × fold, y = −forearm, z = x × y
  subtract(w.along, w.elbow, body.working)
  normalize(w.along)
  addScaled(w.fold, w.forearm, w.along, -dot(w.forearm, w.along))
  if (lengthOf(w.fold) < 1e-9) return true
  normalize(w.fold)
  cross(w.x, w.fold, w.along)
  set(w.side, -w.forearm[0], -w.forearm[1], -w.forearm[2])
  cross(w.z, w.x, w.side)
  // the hand group: y = −fingers, x = ∓back, z = ∓(fingers × back) (a right hand's signs negative)
  const sign = arm.mirrored ? -1 : 1
  cross(w.across, fingers, back)
  set(w.gx, sign * back[0], sign * back[1], sign * back[2])
  set(w.gy, -fingers[0], -fingers[1], -fingers[2])
  set(w.gz, sign * w.across[0], sign * w.across[1], sign * w.across[2])
  quatOfColumns(
    w.local,
    dot(w.x, w.gx), dot(w.x, w.gy), dot(w.x, w.gz),
    dot(w.side, w.gx), dot(w.side, w.gy), dot(w.side, w.gz),
    dot(w.z, w.gx), dot(w.z, w.gy), dot(w.z, w.gz),
  )
  let twist = 2 * Math.atan2(w.local[1], w.local[3])
  if (twist > Math.PI) twist -= 2 * Math.PI
  else if (twist <= -Math.PI) twist += 2 * Math.PI
  return Math.abs(twist) <= arm.twist + 1e-9
}

/**
 * Whether the working arm holds a hand on `grip` turned `fingers`, `back` (chest-local): its palm where the fist closes on the grip, its wrist behind the palm, and some swivel of
 * the elbow round the line from the shoulder to that wrist that keeps the wrist's bend and the forearm's turn in their ranges. The distance to the wrist is kept in the arm's
 * reach as the arm keeps it (`ArmBones.least`, `most`).
 */
const armHolds = (grip: Readonly<Vec3>, fingers: Readonly<Vec3>, back: Readonly<Vec3>): boolean => {
  // the middle of the palm is the fist's hollow back along the fingers and up toward the back of the hand; the wrist behind it
  addScaled(w.wrist, grip, fingers, -HAND_FIST.along - HAND_PALM.fromWrist)
  addScaled(w.wrist, w.wrist, back, HAND_FIST.depth)
  subtract(w.line, w.wrist, body.working)
  const distance = Math.max(arm.least, Math.min(arm.most, lengthOf(w.line)))
  normalize(w.line)
  addScaled(w.wrist, body.working, w.line, distance)
  const upper = arm.upper
  const cosine = Math.max(-1, Math.min(1, (upper * upper + distance * distance - arm.fore * arm.fore) / (2 * upper * distance)))
  const sine = Math.sqrt(1 - cosine * cosine)
  addScaled(w.base, arm.pole, w.line, -dot(arm.pole, w.line))
  if (lengthOf(w.base) < 1e-9) return true
  normalize(w.base)
  const steps = Math.round(arm.swivel / SWIVEL_STEP)
  for (let k = 0; k <= 2 * steps; k++) {
    // from the pole's side outward, both ways
    const turn = ((k + 1) >> 1) * (k & 1 ? 1 : -1) * SWIVEL_STEP
    rotate(w.side, w.base, w.line, turn)
    addScaled(w.elbow, body.working, w.line, upper * cosine)
    addScaled(w.elbow, w.elbow, w.side, upper * sine)
    normalize(subtract(w.forearm, w.wrist, w.elbow))
    if (wristBends(w.forearm, fingers, back) && forearmTurns(fingers, back)) return true
  }
  return false
}

/** Marks whether the working arm holds the sample's hand (always, with no arm named). */
const checkHeld = (sample: HandPathSample): boolean => {
  sample.held = !arm.on || armHolds(sample.grip, sample.fingers, sample.back)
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
  addScaled(sample.grip, s.base, s.direction, fit.radius)
  copy(sample.tool, s.tool)
  addScaled(sample.support, sample.grip, sample.tool, -fit.slide)
  sample.clear = clearOf(input, sample.grip, sample.tool)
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
    rotate(s.direction, frame.radial, body.axis, want.turn)
    addScaled(s.base, body.centre, body.axis, want.offset)
    rotate(s.tool, body.tool, body.axis, want.turn + want.cock)
    if (!fitRadius(input, s.base, s.direction, s.tool)) return false
    store(sample, input)
    if (arm.on) handOfArc(sample)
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
  set(s.direction, -body.aim[0], -body.aim[1], -body.aim[2])
  copy(s.tool, body.tool)
  want.turn = 0
  want.cock = 0
  want.offset = 0
  want.least = -Infinity
  if (!fitRadius(input, s.base, s.direction, s.tool)) return false
  store(sample, input)
  copy(sample.fingers, arm.impactFingers)
  copy(sample.back, arm.impactBack)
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
  addScaled(s.impact, body.grip, body.tool, length)
  addScaled(s.start, first.grip, first.tool, length)
  // the trunk was where its trials have it at the strike's start; told nothing, wound back by its own turn about the axis through the centre
  if (body.hasTrunkMotion) {
    turnByTrunk(s.start)
    addScaled(s.start, s.start, body.trunkShift, 1)
  } else {
    subtract(s.start, s.start, body.centre)
    rotate(s.start, s.start, body.axis, input.turn.trunk)
    addScaled(s.start, s.start, body.centre, 1)
  }
  subtract(s.chord, s.impact, s.start)
  if (lengthOf(s.chord) < 1e-6) return true
  normalize(s.chord)
  // the edge leads the way the striking part moves at the impact: the turn running down, across the tool
  subtract(s.other, s.impact, body.centre)
  cross(s.across, s.other, body.axis)
  addScaled(s.across, s.across, body.tool, -dot(s.across, body.tool))
  if (lengthOf(s.across) < 1e-6) return true
  normalize(s.across)
  return dot(s.across, s.chord) >= CHORD_LEAD
}

/** The strike's schedule: the hands' turn is fastest at the impact; the wrist's cock and the axis offset are gone there with no speed. */
const strikeWant = (share: number): void => {
  const ease = (1 - share) * (1 - share)
  want.turn = schedule.handsTurn * (1 - share * share)
  want.cock = schedule.cock * ease
  want.offset = frame.offset + schedule.crossing * ease
}

/** Solves the strike samples of an arc on `schedule`; false when a sample fails a reach or the view, or the chord does not lead. */
const strikeArc = (input: HandPathInput, path: HandPath): boolean => {
  const count = HAND_PATH_SAMPLES.strike
  for (let k = 0; k <= count; k++) {
    const sample = path.samples[START.strike + k]!
    strikeWant(k / count)
    if (!solveArcSample(input, sample) || !inView(sample.grip)) return false
  }
  return chordLeads(input, path)
}

/** How many strike samples of an arc on `schedule` leave the tool unclear (all of them when one has no reach). */
const unclearStrikeSamples = (input: HandPathInput, path: HandPath): number => {
  const count = HAND_PATH_SAMPLES.strike
  let unclear = 0
  for (let k = 0; k < count; k++) {
    const sample = path.samples[START.strike + k]!
    strikeWant(k / count)
    if (!solveArcSample(input, sample)) return count
    if (!sample.clear) unclear++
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

const strikeThrust = (input: HandPathInput, path: HandPath): boolean => {
  const count = HAND_PATH_SAMPLES.strike
  for (let k = 0; k <= count; k++) {
    const share = k / count
    const sample = path.samples[START.strike + k]!
    want.radius = schedule.handsTurn * (1 - share * share)
    if (!solveThrustSample(input, sample) || !sample.clear || !inView(sample.grip)) return false
  }
  return true
}

/** The follow-through: fastest at the impact, at rest at its end; the turn (or a thrust's push) is `schedule.value`. */
const followSection = (input: HandPathInput, path: HandPath): boolean => {
  const count = HAND_PATH_SAMPLES.follow
  const thrust = input.path === 'thrust'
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
    if (!(thrust ? solveThrustSample(input, sample) : solveArcSample(input, sample))) return false
    if ((k > 0 && !sample.clear) || !inView(sample.grip)) return false
  }
  return true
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
    return strikeArc(input, path) && betweenHeld(input, path, 'windup')
  }
  if (mode === TRY_COCK) {
    schedule.handsTurn = 0
    schedule.cock = schedule.value
    return strikeArc(input, path) && betweenHeld(input, path, 'windup')
  }
  if (mode === TRY_DRAW) {
    schedule.handsTurn = schedule.value
    return strikeThrust(input, path) && betweenHeld(input, path, 'windup')
  }
  return followSection(input, path) && betweenHeld(input, path, 'recover')
}

/** Whether the arm holds every hand of the windup (or the recovery) to the samples just solved (always, with no arm named). */
const betweenHeld = (input: HandPathInput, path: HandPath, section: 'windup' | 'recover'): boolean => {
  if (!arm.on) return true
  fillBetween(input, path, section)
  const start = START[section]
  for (let k = 0; k <= HAND_PATH_SAMPLES[section]; k++) if (!path.samples[start + k]!.held) return false
  return true
}

/** Sets `schedule.found` to the largest value in `[0, schedule.found]` that passes in the role `mode` names (0 when not even 0 does): the whole, else a bisection. */
const largestPassing = (mode: number): void => {
  const most = schedule.found
  schedule.value = most
  if (tryValue(mode)) return
  schedule.value = 0
  if (!tryValue(mode)) {
    schedule.found = 0
    return
  }
  let low = 0
  let high = most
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
  sample.offset = dot(s.other, body.axis)
  addScaled(s.other, s.other, body.axis, -sample.offset)
  sample.radius = lengthOf(s.other)
  cross(s.across, frame.radial, s.other)
  sample.turn = Math.atan2(dot(s.across, body.axis), dot(frame.radial, s.other))
  sample.cock = 0
}

/**
 * A windup or recovery sample `want.share` of the way between two poses: the grip on the chord between them, put in the working shell along the line from its shoulder (nearest
 * the chord's point) with the support on the haft; the tool turning on the great circle between the two axes. A tool that would cross the body is carried farther out along that
 * line, as far as the arm reaches.
 */
const solveBetween = (input: HandPathInput, sample: HandPathSample, from: BetweenEnd, to: BetweenEnd): void => {
  const fromGrip = from.grip
  const fromTool = from.tool
  const toGrip = to.grip
  const toTool = to.tool
  addScaled(s.lerp, fromGrip, subtract(s.other, toGrip, fromGrip), want.share)
  slerpDirection(s.tool, fromTool, toTool)
  copy(s.base, body.working)
  subtract(s.direction, s.lerp, s.base)
  const chord = lengthOf(s.direction)
  normalize(s.direction)
  want.turn = 0
  want.cock = 0
  want.offset = 0
  want.least = 0
  for (let out = 0; out <= BETWEEN_OUT_STEPS; out++) {
    want.radius = chord + out * RADIUS_STEP * 2
    if (out > 0 && want.radius > input.working.far + RADIUS_STEP * 2) break
    if (!fitRadius(input, s.base, s.direction, s.tool)) {
      // no place on the way holds the support: the working grip stays on the chord, nearest its shell
      fit.radius = allowedRadii(input, s.base, s.direction) ? allowed.nearest : want.radius
      fit.slide = input.slide?.rest ?? 0
    }
    store(sample, input)
    if (arm.on) handBetween(sample, from.fingers, from.back, to.fingers, to.back)
    checkHeld(sample)
    if (sample.clear && sample.held) break
  }
  describeOnArc(input, sample)
}
/** An end of a windup or a recovery: the working grip, the tool's length, the hand. */
type BetweenEnd = { readonly grip: Readonly<Vec3>; readonly tool: Readonly<Vec3>; readonly fingers: Readonly<Vec3>; readonly back: Readonly<Vec3> }
const restEnd = { grip: vec(), tool: vec(), fingers: vec(), back: vec() }
/** Steps (2 cm each) a windup or recovery sample is carried out from its shoulder to clear the body. */
const BETWEEN_OUT_STEPS = 20

const fillBetween = (input: HandPathInput, path: HandPath, section: 'windup' | 'recover'): void => {
  const count = HAND_PATH_SAMPLES[section]
  const start = START[section]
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
  copy(restEnd.fingers, arm.hasRest ? arm.restFingers : end.fingers)
  copy(restEnd.back, arm.hasRest ? arm.restBack : end.back)
  for (let k = 0; k <= count; k++) {
    want.share = k / count
    const sample = path.samples[start + k]!
    if (section === 'windup') solveBetween(input, sample, restEnd, strikeStart)
    else solveBetween(input, sample, followEnd, restEnd)
  }
}

// ---- the solve ----

/** The impact's frame: its radial (unit, in the arc's plane), its radius and its offset along the axis; whether both arms land it. */
const readImpact = (input: HandPathInput, path: HandPath): boolean => {
  subtract(frame.rawImpact, body.grip, body.centre)
  frame.offset = dot(frame.rawImpact, body.axis)
  addScaled(frame.radial, frame.rawImpact, body.axis, -frame.offset)
  frame.radius = lengthOf(frame.radial)
  normalize(frame.radial)
  copy(path.radial, frame.radial)
  path.impactRadius = frame.radius
  path.impactOffset = frame.offset
  const toWorking = lengthOf(subtract(s.other, body.grip, body.working))
  if (toWorking < input.working.near - EXACT_SHELL || toWorking > input.working.far + EXACT_SHELL) return false
  return slideFor(input, body.grip, body.tool)
}
/** An impact grip this far (m) outside its shell is still on it: the decision's own arithmetic. */
const EXACT_SHELL = 1e-9

const solveArc = (input: HandPathInput, path: HandPath): void => {
  const { windUp, trunk, wristLag, wristRange, follow, trunkFollow } = input.turn
  const cock = Math.min(wristLag, wristRange, Math.max(0, windUp - trunk))
  const handsTurn = Math.max(0, windUp - trunk - cock)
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
    }
    turned = 0
  }
  schedule.handsTurn = turned
  schedule.cock = cocked
  strikeArc(input, path)
  path.handsTurn = turned
  path.wristCock = cocked
  path.crossing = schedule.crossing
  path.turnEffective = Math.min(windUp, trunk + cocked + turned)
  schedule.found = Math.max(0, follow - trunkFollow)
  largestPassing(TRY_FOLLOW)
  path.followTurn = schedule.found
  schedule.value = schedule.found
  followSection(input, path)
}

const solveThrust = (input: HandPathInput, path: HandPath): void => {
  const range = input.working.far - input.working.near
  const draw = input.turn.windUp * range
  schedule.found = draw
  largestPassing(TRY_DRAW)
  path.drawBack = schedule.found
  schedule.handsTurn = schedule.found
  strikeThrust(input, path)
  path.handsTurn = 0
  path.wristCock = 0
  path.crossing = 0
  path.turnEffective = draw > 0 ? input.turn.windUp * Math.min(1, path.drawBack / draw) : 0
  schedule.found = input.turn.follow * range
  largestPassing(TRY_FOLLOW)
  path.drawFollow = schedule.found
  schedule.value = schedule.found
  followSection(input, path)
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
  addScaled(impact.support, impact.grip, impact.tool, -impact.slide)
  impact.clear = clearOf(input, impact.grip, impact.tool)
  copy(impact.fingers, arm.impactFingers)
  copy(impact.back, arm.impactBack)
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
