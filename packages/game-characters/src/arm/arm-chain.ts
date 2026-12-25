/**
 * One arm as a chain of joints (specs/golpe-na-mira-design.md §12, the diagnosis of 2026-12-10): the arm's state is its joints, not a pose re-solved from scratch at each frame.
 * The inverse of an arm is many-valued (the forearm's twist has two ends, the elbow can go round the shoulder-to-wrist line), and re-solving each frame alone picks a branch
 * anew: the hand flipped from one end of the twist to the other between two samples. Here each step starts from the previous state and moves every joint by no more than the
 * arm turns in that time; where the asked hand cannot be had, the arm wins and the gap is reported (the residual), never hidden.
 *
 * State (`ARM_STATE_SIZE` numbers): the wrist (x, y, z), the elbow's swivel round the shoulder-to-wrist line, the forearm's twist about its own axis (unwrapped: it never jumps
 * by a turn), and the wrist's swing toward the hand's +y and +z (radians). The elbow's bend follows from the wrist's distance. Pose (`ARM_POSE_SIZE`): the elbow, the wrist and
 * the hand's quaternion (x, y, z, w). Target (`ARM_TARGET_SIZE`): the wrist and the hand's quaternion. The hand's frame: x runs on from the forearm (fingers, knuckles), y is the
 * back of the hand at zero twist (opposite the elbow's hinge, or along it with `hinge: -1`), z = x × y.
 *
 * Pure and allocation-free: numbers and the caller's Float64Arrays in, the module's own scratch inside; no three.js, no closures, no state kept between calls.
 */
import type { Vec3 } from '@adatechnology/game-contracts'

export const ARM_STATE_SIZE = 7
export const ARM_TARGET_SIZE = 7
export const ARM_POSE_SIZE = 10
/** Per step: how far the wrist is from the asked one (metres) and the hand's turn from the asked one (radians). */
export const ARM_RESIDUAL_SIZE = 2

/** How far the wrist swings (radians) toward the hand's +y, its -y, its +z and its -z: a quarter of an ellipse each. */
export interface ArmSwingLimits {
  readonly towardY: number
  readonly awayY: number
  readonly towardZ: number
  readonly awayZ: number
}

export interface ArmChainSpec {
  readonly upper: number
  readonly fore: number
  /** The elbow's least and most bend (radians, 0 straight): they bound how near and how far the wrist reaches. */
  readonly bendMin: number
  readonly bendMax: number
  /** How far the elbow goes round the shoulder-to-wrist line from its rest (radians, either way). */
  readonly swivel: number
  /** How far the forearm twists from its rest (radians, either way). */
  readonly twist: number
  readonly swing: ArmSwingLimits
  /** The most any joint turns per second (radians): swivel, twist and the wrist's swing. */
  readonly rate: number
  /** A direction the shoulder-to-wrist line never takes the opposite of (it runs into the body): the swivel is measured from the pole carried to the line by the least turn. */
  readonly reference: Vec3
  /** The elbow's direction at swivel 0 when the shoulder-to-wrist line runs along `reference`. */
  readonly pole: Vec3
  /** 1: the back of the hand faces away from the elbow's hinge (`upper × fore`) at zero twist; -1: along it (a mirrored arm). */
  readonly hinge: 1 | -1
  /** What a radian of swivel off the previous state costs against a radian of the hand left unmatched: the arm keeps its elbow where it can. */
  readonly swivelCost: number
}

const GRID = 16
const REFINE = 2
const BISECT = 40
const TINY = 1e-12

// Scratch: every vector the module needs, made once.
const K = new Float64Array(3)
const P0 = new Float64Array(3)
const D = new Float64Array(3)
const E0 = new Float64Array(3)
const N = new Float64Array(3)
const ED = new Float64Array(3)
const ELBOW = new Float64Array(3)
const FA = new Float64Array(3)
const B0 = new Float64Array(3)
const C0 = new Float64Array(3)
const HX = new Float64Array(3)
const HY = new Float64Array(3)
const HZ = new Float64Array(3)
const AX = new Float64Array(3)
const AY = new Float64Array(3)
const AZ = new Float64Array(3)
const W = new Float64Array(3)
/** The previous line and elbow, carried onto the new line. */
const LINE = new Float64Array(3)
const CARRIED = new Float64Array(3)
/** The target a step lays the arm to: the asked one, its wrist held back where the asked line would carry the elbow past its range faster than the rate. */
const ASKED = new Float64Array(ARM_TARGET_SIZE)
/** One blended sample of a pinned move (`armPinAt`), written back once whole. */
const PINNED = new Float64Array(ARM_STATE_SIZE)
/** The previous state's wrist (the step may write over it). */
const FROM = new Float64Array(3)
/** The inverse at one swivel: twist, swing y, swing z, cost. */
const SOLVED = new Float64Array(4)
const POSE = new Float64Array(ARM_POSE_SIZE)
/**
 * The numbers handed between the module's own functions: a double passed to a call V8 has not inlined is boxed on the heap, one read off a Float64Array is not (the hands' path
 * of game-weapons does the same). The swivel tried, the step (radians), the previous swivel, twist and swing (or the twist and swing to lay), and the cost found.
 */
const ARG = new Float64Array(9)
const SWIVEL = 0
const STEP = 1
const BEFORE = 2
const TWIST = 3
const SWING_Y = 4
const SWING_Z = 5
const COST = 6
const NEAR = 7
const FAR = 8

const dot3 = (a: Float64Array, b: Float64Array): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!

const cross3 = (a: Float64Array, b: Float64Array, out: Float64Array): void => {
  const x = a[1]! * b[2]! - a[2]! * b[1]!
  const y = a[2]! * b[0]! - a[0]! * b[2]!
  const z = a[0]! * b[1]! - a[1]! * b[0]!
  out[0] = x
  out[1] = y
  out[2] = z
}

const normalize3 = (out: Float64Array): void => {
  const length = Math.sqrt(out[0]! * out[0]! + out[1]! * out[1]! + out[2]! * out[2]!)
  if (length < TINY) return
  out[0] = out[0]! / length
  out[1] = out[1]! / length
  out[2] = out[2]! / length
}

const clamp = (value: number, low: number, high: number): number => (value < low ? low : value > high ? high : value)

/** The farthest and nearest the wrist reaches from the shoulder. */
const reachAt = (spec: ArmChainSpec, bend: number): number => Math.sqrt(spec.upper * spec.upper + spec.fore * spec.fore + 2 * spec.upper * spec.fore * Math.cos(bend))

/**
 * The arm's frame with the wrist at `W` and the elbow at `swivel`: the line `D`, the elbow `ELBOW`, the forearm `FA` (elbow to wrist) and its zero-twist axes `B0`, `C0`.
 * `W` is brought within reach along the line first.
 */
const frameAt = (spec: ArmChainSpec, shoulder: ArrayLike<number>): void => {
  const swivel = ARG[SWIVEL]!
  const sx = shoulder[0]!
  const sy = shoulder[1]!
  const sz = shoulder[2]!
  D[0] = W[0]! - sx
  D[1] = W[1]! - sy
  D[2] = W[2]! - sz
  let length = Math.sqrt(D[0]! * D[0]! + D[1]! * D[1]! + D[2]! * D[2]!)
  if (length < TINY) {
    D[0] = K[0]!
    D[1] = K[1]!
    D[2] = K[2]!
    length = 0
  } else normalize3(D)
  const reach = length < ARG[NEAR]! ? ARG[NEAR]! : length > ARG[FAR]! ? ARG[FAR]! : length
  W[0] = sx + D[0]! * reach
  W[1] = sy + D[1]! * reach
  W[2] = sz + D[2]! * reach
  // the pole carried from the reference to the line by the least turn: smooth everywhere but on the line opposite the reference
  const c = dot3(K, D)
  cross3(K, D, N)
  if (1 + c > TINY) {
    const along = dot3(N, P0) / (1 + c)
    cross3(N, P0, E0)
    E0[0] = c * P0[0]! + E0[0]! + N[0]! * along
    E0[1] = c * P0[1]! + E0[1]! + N[1]! * along
    E0[2] = c * P0[2]! + E0[2]! + N[2]! * along
  } else {
    E0[0] = P0[0]!
    E0[1] = P0[1]!
    E0[2] = P0[2]!
  }
  const off = dot3(E0, D)
  E0[0] = E0[0]! - D[0]! * off
  E0[1] = E0[1]! - D[1]! * off
  E0[2] = E0[2]! - D[2]! * off
  normalize3(E0)
  cross3(D, E0, N)
  const cos = Math.cos(swivel)
  const sin = Math.sin(swivel)
  ED[0] = E0[0]! * cos + N[0]! * sin
  ED[1] = E0[1]! * cos + N[1]! * sin
  ED[2] = E0[2]! * cos + N[2]! * sin
  const u = spec.upper
  const a = (u * u - spec.fore * spec.fore + reach * reach) / (2 * reach)
  const r = Math.sqrt(Math.max(0, u * u - a * a))
  ELBOW[0] = sx + D[0]! * a + ED[0]! * r
  ELBOW[1] = sy + D[1]! * a + ED[1]! * r
  ELBOW[2] = sz + D[2]! * a + ED[2]! * r
  FA[0] = (W[0]! - ELBOW[0]!) / spec.fore
  FA[1] = (W[1]! - ELBOW[1]!) / spec.fore
  FA[2] = (W[2]! - ELBOW[2]!) / spec.fore
  normalize3(FA)
  // the hinge (upper × fore) is ED × D whenever the elbow is bent: the limit holds it for a straight arm too
  cross3(ED, D, B0)
  const sign = -spec.hinge
  B0[0] = B0[0]! * sign
  B0[1] = B0[1]! * sign
  B0[2] = B0[2]! * sign
  cross3(FA, B0, C0)
}

/** The hand's axes `AX`, `AY`, `AZ` on the frame `frameAt` left, twisted by `ARG[TWIST]` and swung by `ARG[SWING_Y]`, `ARG[SWING_Z]`. */
const handAt = (): void => {
  const twist = ARG[TWIST]!
  const swingY = ARG[SWING_Y]!
  const swingZ = ARG[SWING_Z]!
  const ct = Math.cos(twist)
  const st = Math.sin(twist)
  // the twisted forearm's axes: AY = B0 turned toward C0, AZ = C0 turned away from B0
  for (let i = 0; i < 3; i++) {
    AX[i] = FA[i]!
    AY[i] = B0[i]! * ct + C0[i]! * st
    AZ[i] = C0[i]! * ct - B0[i]! * st
  }
  const angle = Math.sqrt(swingY * swingY + swingZ * swingZ)
  if (angle < TINY) return
  // the swing turns about AZ·y − AY·z (square to the forearm) by its length: x leans toward y·AY + z·AZ
  for (let i = 0; i < 3; i++) N[i] = (AZ[i]! * swingY - AY[i]! * swingZ) / angle
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  turnInto(AX, cos, sin)
  turnInto(AY, cos, sin)
  turnInto(AZ, cos, sin)
}

/** Rodrigues about the unit `N`, in place. */
const turnInto = (v: Float64Array, cos: number, sin: number): void => {
  const along = dot3(N, v) * (1 - cos)
  const x = v[0]! * cos + (N[1]! * v[2]! - N[2]! * v[1]!) * sin + N[0]! * along
  const y = v[1]! * cos + (N[2]! * v[0]! - N[0]! * v[2]!) * sin + N[1]! * along
  const z = v[2]! * cos + (N[0]! * v[1]! - N[1]! * v[0]!) * sin + N[2]! * along
  v[0] = x
  v[1] = y
  v[2] = z
}

/** The quaternion of the axes `AX`, `AY`, `AZ` (columns) into `out` at `at`. */
const quaternionInto = (out: Float64Array, at: number): void => {
  const m00 = AX[0]!
  const m11 = AY[1]!
  const m22 = AZ[2]!
  const trace = m00 + m11 + m22
  let x: number
  let y: number
  let z: number
  let w: number
  if (trace > 0) {
    const s = 0.5 / Math.sqrt(trace + 1)
    w = 0.25 / s
    x = (AY[2]! - AZ[1]!) * s
    y = (AZ[0]! - AX[2]!) * s
    z = (AX[1]! - AY[0]!) * s
  } else if (m00 > m11 && m00 > m22) {
    const s = 2 * Math.sqrt(1 + m00 - m11 - m22)
    w = (AY[2]! - AZ[1]!) / s
    x = 0.25 * s
    y = (AY[0]! + AX[1]!) / s
    z = (AZ[0]! + AX[2]!) / s
  } else if (m11 > m22) {
    const s = 2 * Math.sqrt(1 + m11 - m00 - m22)
    w = (AZ[0]! - AX[2]!) / s
    x = (AY[0]! + AX[1]!) / s
    y = 0.25 * s
    z = (AZ[1]! + AY[2]!) / s
  } else {
    const s = 2 * Math.sqrt(1 + m22 - m00 - m11)
    w = (AX[1]! - AY[0]!) / s
    x = (AZ[0]! + AX[2]!) / s
    y = (AZ[1]! + AY[2]!) / s
    z = 0.25 * s
  }
  const length = Math.sqrt(x * x + y * y + z * z + w * w)
  out[at] = x / length
  out[at + 1] = y / length
  out[at + 2] = z / length
  out[at + 3] = w / length
}

/** The asked hand's axes `HX`, `HY`, `HZ` from the quaternion at `at`. */
const axesOf = (q: Float64Array, at: number): void => {
  const x = q[at]!
  const y = q[at + 1]!
  const z = q[at + 2]!
  const w = q[at + 3]!
  HX[0] = 1 - 2 * (y * y + z * z)
  HX[1] = 2 * (x * y + z * w)
  HX[2] = 2 * (x * z - y * w)
  HY[0] = 2 * (x * y - z * w)
  HY[1] = 1 - 2 * (x * x + z * z)
  HY[2] = 2 * (y * z + x * w)
  HZ[0] = 2 * (x * z + y * w)
  HZ[1] = 2 * (y * z - x * w)
  HZ[2] = 1 - 2 * (x * x + y * y)
}

/** The angle between two quaternions (radians), from the part of their quotient off the identity: exact near zero, where an arccosine is not. */
export const turnBetween = (a: ArrayLike<number>, aAt: number, b: ArrayLike<number>, bAt: number): number => {
  const ax = a[aAt]!
  const ay = a[aAt + 1]!
  const az = a[aAt + 2]!
  const aw = a[aAt + 3]!
  const bx = b[bAt]!
  const by = b[bAt + 1]!
  const bz = b[bAt + 2]!
  const bw = b[bAt + 3]!
  // conj(b) · a
  const w = bw * aw + bx * ax + by * ay + bz * az
  const x = bw * ax - bx * aw - by * az + bz * ay
  const y = bw * ay - by * aw - bz * ax + bx * az
  const z = bw * az - bz * aw - bx * ay + by * ax
  return 2 * Math.atan2(Math.sqrt(x * x + y * y + z * z), Math.abs(w))
}

/** The reference and the pole square to it into `K`, `P0`; the wrist's nearest and farthest reach into `ARG`. */
const axesOfSpec = (spec: ArmChainSpec): void => {
  K[0] = spec.reference[0]
  K[1] = spec.reference[1]
  K[2] = spec.reference[2]
  normalize3(K)
  const along = spec.pole[0] * K[0]! + spec.pole[1] * K[1]! + spec.pole[2] * K[2]!
  P0[0] = spec.pole[0] - K[0]! * along
  P0[1] = spec.pole[1] - K[1]! * along
  P0[2] = spec.pole[2] - K[2]! * along
  normalize3(P0)
  ARG[NEAR] = reachAt(spec, spec.bendMax)
  ARG[FAR] = reachAt(spec, spec.bendMin)
}

/**
 * The inverse on the frame `frameAt` left, from the previous twist and swing (`ARG`) within the step: twist unwrapped against the previous one, then within its limit and the
 * step; the swing that lays the fingers along the asked ones with that twist, within the ellipse and the step. Into `SOLVED`: twist, swing y, swing z and the angle left unmatched.
 */
const solveHand = (spec: ArmChainSpec): void => {
  const twistBefore = ARG[TWIST]!
  const swingYBefore = ARG[SWING_Y]!
  const swingZBefore = ARG[SWING_Z]!
  const step = ARG[STEP]!
  // the asked hand in the forearm's zero-twist axes; its twist about the forearm (swing–twist), from the matrix
  const m00 = dot3(FA, HX)
  const m11 = dot3(B0, HY)
  const m22 = dot3(C0, HZ)
  const raw = 2 * Math.atan2(dot3(C0, HY) - dot3(B0, HZ), 1 + m00 + m11 + m22)
  // unwrapped against the twist before: the nearest turn of the asked one, never the far end of the forearm
  const off = raw - twistBefore
  const asked = twistBefore + Math.atan2(Math.sin(off), Math.cos(off))
  const least = Math.max(-spec.twist, twistBefore - step)
  const most = Math.min(spec.twist, twistBefore + step)
  const twist = asked < least ? least : asked > most ? most : asked
  const xb = dot3(B0, HX)
  const xc = dot3(C0, HX)
  const ct = Math.cos(twist)
  const st = Math.sin(twist)
  const by = xb * ct + xc * st
  const bz = -xb * st + xc * ct
  const across = Math.sqrt(by * by + bz * bz)
  const angle = Math.atan2(across, m00)
  let swingY = across < TINY ? by : (by * angle) / across
  let swingZ = across < TINY ? bz : (bz * angle) / across
  const askedY = swingY
  const askedZ = swingZ
  const limitY = swingY >= 0 ? spec.swing.towardY : spec.swing.awayY
  const limitZ = swingZ >= 0 ? spec.swing.towardZ : spec.swing.awayZ
  const size = Math.sqrt((swingY / limitY) ** 2 + (swingZ / limitZ) ** 2)
  if (size > 1) {
    swingY /= size
    swingZ /= size
  }
  const moved = Math.sqrt((swingY - swingYBefore) ** 2 + (swingZ - swingZBefore) ** 2)
  if (moved > step) {
    swingY = swingYBefore + ((swingY - swingYBefore) * step) / moved
    swingZ = swingZBefore + ((swingZ - swingZBefore) * step) / moved
  }
  SOLVED[0] = twist
  SOLVED[1] = swingY
  SOLVED[2] = swingZ
  SOLVED[3] = Math.abs(asked - twist) + Math.sqrt((askedY - swingY) ** 2 + (askedZ - swingZ) ** 2)
}

/** The pose of `state` (at `stateAt`) into `pose` (at `poseAt`): the elbow, the wrist and the hand's quaternion. */
export const armForward = (spec: ArmChainSpec, shoulder: ArrayLike<number>, state: Float64Array, stateAt: number, pose: Float64Array, poseAt: number): void => {
  axesOfSpec(spec)
  W[0] = state[stateAt]!
  W[1] = state[stateAt + 1]!
  W[2] = state[stateAt + 2]!
  ARG[SWIVEL] = state[stateAt + 3]!
  frameAt(spec, shoulder)
  ARG[TWIST] = state[stateAt + 4]!
  ARG[SWING_Y] = state[stateAt + 5]!
  ARG[SWING_Z] = state[stateAt + 6]!
  handAt()
  pose[poseAt] = ELBOW[0]!
  pose[poseAt + 1] = ELBOW[1]!
  pose[poseAt + 2] = ELBOW[2]!
  pose[poseAt + 3] = W[0]!
  pose[poseAt + 4] = W[1]!
  pose[poseAt + 5] = W[2]!
  quaternionInto(pose, poseAt + 6)
}

/**
 * The previous elbow carried onto the asked wrist's line by the least turn, as a swivel on that line (unwrapped against the previous one): the elbow that has not gone round the
 * line at all, into `ARG[BEFORE]`. The swivel's reference turns with the line in its own way; measured from here, the step bounds how far the elbow really goes round.
 */
const carriedSwivel = (spec: ArmChainSpec, shoulder: ArrayLike<number>, prev: Float64Array, prevAt: number, target: Float64Array, targetAt: number): void => {
  const swivel = prev[prevAt + 3]!
  W[0] = prev[prevAt]!
  W[1] = prev[prevAt + 1]!
  W[2] = prev[prevAt + 2]!
  ARG[SWIVEL] = swivel
  frameAt(spec, shoulder)
  for (let i = 0; i < 3; i++) {
    LINE[i] = D[i]!
    CARRIED[i] = ED[i]!
  }
  W[0] = target[targetAt]!
  W[1] = target[targetAt + 1]!
  W[2] = target[targetAt + 2]!
  ARG[SWIVEL] = 0
  frameAt(spec, shoulder)
  const c = dot3(LINE, D)
  if (1 + c <= TINY) {
    ARG[BEFORE] = swivel
    return
  }
  cross3(LINE, D, AX)
  const along = dot3(AX, CARRIED) / (1 + c)
  cross3(AX, CARRIED, AY)
  for (let i = 0; i < 3; i++) CARRIED[i] = c * CARRIED[i]! + AY[i]! + AX[i]! * along
  const carried = Math.atan2(dot3(CARRIED, N), dot3(CARRIED, E0))
  const off = carried - swivel
  ARG[BEFORE] = swivel + Math.atan2(Math.sin(off), Math.cos(off))
}

/** The cost of the elbow at `ARG[SWIVEL]` for the asked hand, into `ARG[COST]`: what the hand leaves unmatched, and the swivel's move off the previous state. */
const costAt = (spec: ArmChainSpec, shoulder: ArrayLike<number>, target: Float64Array, targetAt: number): void => {
  W[0] = target[targetAt]!
  W[1] = target[targetAt + 1]!
  W[2] = target[targetAt + 2]!
  frameAt(spec, shoulder)
  solveHand(spec)
  ARG[COST] = SOLVED[3]! + spec.swivelCost * Math.abs(ARG[SWIVEL]! - ARG[BEFORE]!)
}

/**
 * The asked wrist held back on its way from the previous one, into `ASKED`, as far on as the asked line still carries the previous elbow to no more than a step past its range;
 * the carried swivel into `ARG[BEFORE]`. The line swept across the body turns the elbow round it with it: asked in one step, the elbow would land past its range by more than the
 * rate can bring back, and the limit then set it there in one jump. The arm wins: the wrist goes as far as the elbow can follow and the gap is the residual.
 */
const holdWrist = (spec: ArmChainSpec, shoulder: ArrayLike<number>, prev: Float64Array, prevAt: number, step: number): void => {
  for (let i = 0; i < 3; i++) FROM[i] = prev[prevAt + i]!
  const askedX = ASKED[0]!
  const askedY = ASKED[1]!
  const askedZ = ASKED[2]!
  let near = 0
  let far = 1
  for (let i = 0; i < BISECT; i++) {
    const share = (near + far) / 2
    ASKED[0] = FROM[0]! + (askedX - FROM[0]!) * share
    ASKED[1] = FROM[1]! + (askedY - FROM[1]!) * share
    ASKED[2] = FROM[2]! + (askedZ - FROM[2]!) * share
    carriedSwivel(spec, shoulder, prev, prevAt, ASKED, 0)
    if (Math.abs(ARG[BEFORE]!) > spec.swivel + step) far = share
    else near = share
  }
  ASKED[0] = FROM[0]! + (askedX - FROM[0]!) * near
  ASKED[1] = FROM[1]! + (askedY - FROM[1]!) * near
  ASKED[2] = FROM[2]! + (askedZ - FROM[2]!) * near
  carriedSwivel(spec, shoulder, prev, prevAt, ASKED, 0)
}

/**
 * One step of the arm toward `target` (at `targetAt`) from `prev` (at `prevAt`), `dt` seconds on, into `out` (at `outAt`; it may be `prev`): no joint moves by more than
 * `rate × dt` (`dt` Infinity: a first solve, every joint free within its limits). The wrist goes where it is asked within reach, held back where the line it asks would carry the
 * elbow past its range faster than the rate (`holdWrist`); the elbow's swivel is searched within the step for
 * the hand the arm can lay nearest the asked one, then the twist and the swing are laid. `residual` (at `residualAt`), when given: the wrist's and the hand's gap left.
 */
export const armStep = (
  spec: ArmChainSpec,
  shoulder: ArrayLike<number>,
  prev: Float64Array,
  prevAt: number,
  target: Float64Array,
  targetAt: number,
  dt: number,
  out: Float64Array,
  outAt: number,
  residual: Float64Array | null,
  residualAt: number,
): void => {
  axesOfSpec(spec)
  axesOf(target, targetAt + 3)
  const step = spec.rate * dt
  for (let i = 0; i < ARM_TARGET_SIZE; i++) ASKED[i] = target[targetAt + i]!
  carriedSwivel(spec, shoulder, prev, prevAt, ASKED, 0)
  if (Math.abs(ARG[BEFORE]!) > spec.swivel + step) holdWrist(spec, shoulder, prev, prevAt, step)
  const before = ARG[BEFORE]!
  ARG[STEP] = step
  ARG[TWIST] = prev[prevAt + 4]!
  ARG[SWING_Y] = prev[prevAt + 5]!
  ARG[SWING_Z] = prev[prevAt + 6]!
  let low = Math.max(-spec.swivel, before - step)
  let high = Math.min(spec.swivel, before + step)
  // an elbow still past its range by more than the step (a state handed in past it) comes back toward it by the step, never set on it in one jump
  if (low > high) {
    low = before > spec.swivel ? before - step : before + step
    high = low
  }
  let best = clamp(before, low, high)
  ARG[SWIVEL] = best
  costAt(spec, shoulder, ASKED, 0)
  let bestCost = ARG[COST]!
  let spacing = (high - low) / GRID
  for (let i = 0; i <= GRID && spacing > 0; i++) {
    ARG[SWIVEL] = low + spacing * i
    costAt(spec, shoulder, ASKED, 0)
    if (ARG[COST]! < bestCost) {
      bestCost = ARG[COST]!
      best = ARG[SWIVEL]!
    }
  }
  for (let round = 0; round < REFINE && spacing > 0; round++) {
    const centre = best
    spacing /= 4
    for (let i = -4; i <= 4; i++) {
      const swivel = centre + spacing * i
      if (i === 0 || swivel < low || swivel > high) continue
      ARG[SWIVEL] = swivel
      costAt(spec, shoulder, ASKED, 0)
      if (ARG[COST]! < bestCost) {
        bestCost = ARG[COST]!
        best = swivel
      }
    }
  }
  // the grid's best leaves the hand a little off where an elbow a spacing away lays it whole: the edge between them, bisected, lays it whole
  ARG[SWIVEL] = best
  costAt(spec, shoulder, ASKED, 0)
  if (SOLVED[3]! > 0 && spacing > 0) {
    for (let side = -1; side <= 1; side += 2) {
      let whole = best + spacing * side
      if (whole < low || whole > high) continue
      ARG[SWIVEL] = whole
      costAt(spec, shoulder, ASKED, 0)
      if (SOLVED[3]! > 0) continue
      let off = best
      for (let i = 0; i < BISECT; i++) {
        ARG[SWIVEL] = (off + whole) / 2
        costAt(spec, shoulder, ASKED, 0)
        if (SOLVED[3]! > 0) off = ARG[SWIVEL]!
        else whole = ARG[SWIVEL]!
      }
      const edge = spec.swivelCost * Math.abs(whole - before)
      if (edge < bestCost) {
        bestCost = edge
        best = whole
      }
    }
  }
  // lay the arm at the swivel found (the scratch holds the last one tried)
  W[0] = ASKED[0]!
  W[1] = ASKED[1]!
  W[2] = ASKED[2]!
  ARG[SWIVEL] = best
  frameAt(spec, shoulder)
  solveHand(spec)
  out[outAt] = W[0]!
  out[outAt + 1] = W[1]!
  out[outAt + 2] = W[2]!
  out[outAt + 3] = best
  out[outAt + 4] = SOLVED[0]!
  out[outAt + 5] = SOLVED[1]!
  out[outAt + 6] = SOLVED[2]!
  if (!residual) return
  residual[residualAt] = Math.sqrt((target[targetAt]! - W[0]!) ** 2 + (target[targetAt + 1]! - W[1]!) ** 2 + (target[targetAt + 2]! - W[2]!) ** 2)
  ARG[TWIST] = SOLVED[0]!
  ARG[SWING_Y] = SOLVED[1]!
  ARG[SWING_Z] = SOLVED[2]!
  handAt()
  quaternionInto(POSE, 0)
  residual[residualAt + 1] = turnBetween(POSE, 0, target, targetAt + 3)
}

/**
 * The arm through a whole move: `count` targets (`ARM_TARGET_SIZE` apart) at `times` (seconds), from `seed` (a state the arm is in at `times[0]`, the rest it starts from):
 * each state steps from the one before within the joints' rate, into `states` (`ARM_STATE_SIZE` apart); `residuals` (`ARM_RESIDUAL_SIZE` apart), when given, what each left.
 */
export const armTrack = (
  spec: ArmChainSpec,
  shoulder: ArrayLike<number>,
  seed: Float64Array,
  targets: Float64Array,
  times: ArrayLike<number>,
  count: number,
  states: Float64Array,
  residuals: Float64Array | null,
): void => {
  for (let k = 0; k < count; k++) {
    const dt = k === 0 ? 0 : times[k]! - times[k - 1]!
    if (k === 0) armStep(spec, shoulder, seed, 0, targets, 0, dt, states, 0, residuals, 0)
    else armStep(spec, shoulder, states, (k - 1) * ARM_STATE_SIZE, targets, k * ARM_TARGET_SIZE, dt, states, k * ARM_STATE_SIZE, residuals, k * ARM_RESIDUAL_SIZE)
  }
}

/**
 * A marched move (`states`, from `armTrack` or a march of the caller's) pinned at sample `pin` (specs/golpe-na-mira-design.md §13.3.4): the arm is solved free at `pin` on its
 * target, from the branch the march reached there (the elbow and the twist nearest it), and that state is where the move goes through. After `pin` the arm steps on from it
 * within the rate. Before `pin` it is marched back from it (the rate is the same either way, so a backward march is a move the arm makes forward) into `back`, and each sample
 * is the arm's blend (`armBlend`) from the march out of the rest to the march back from `pin`, eased over `times[0]..times[pin]`: the first sample stays the rest's, `pin` is the
 * pinned state, nothing jumps between. `back` is the caller's scratch, at least `count × ARM_STATE_SIZE`. `residuals`, when given: what each sample after the pin and the pin
 * itself left of its target (`ARM_RESIDUAL_SIZE` apart).
 */
export const armPinAt = (
  spec: ArmChainSpec,
  shoulder: ArrayLike<number>,
  targets: Float64Array,
  times: ArrayLike<number>,
  count: number,
  pin: number,
  states: Float64Array,
  back: Float64Array,
  residuals: Float64Array | null,
): void => {
  if (pin < 0 || pin >= count) return
  const at = pin * ARM_STATE_SIZE
  armStep(spec, shoulder, states, at, targets, pin * ARM_TARGET_SIZE, Infinity, back, at, residuals, pin * ARM_RESIDUAL_SIZE)
  for (let i = 0; i < ARM_STATE_SIZE; i++) states[at + i] = back[at + i]!
  for (let k = pin - 1; k >= 0; k--) armStep(spec, shoulder, back, (k + 1) * ARM_STATE_SIZE, targets, k * ARM_TARGET_SIZE, times[k + 1]! - times[k]!, back, k * ARM_STATE_SIZE, null, 0)
  for (let k = pin + 1; k < count; k++)
    armStep(spec, shoulder, states, (k - 1) * ARM_STATE_SIZE, targets, k * ARM_TARGET_SIZE, times[k]! - times[k - 1]!, states, k * ARM_STATE_SIZE, residuals, k * ARM_RESIDUAL_SIZE)
  const span = times[pin]! - times[0]!
  for (let k = 1; k < pin; k++) {
    const u = span > 0 ? (times[k]! - times[0]!) / span : 1
    const share = u * u * (3 - 2 * u)
    // the blend writes into a sample of its own: `armBlend` reads `a` while it writes `out`
    armBlend(spec, shoulder, states, k * ARM_STATE_SIZE, back, k * ARM_STATE_SIZE, share, PINNED, 0)
    for (let i = 0; i < ARM_STATE_SIZE; i++) states[k * ARM_STATE_SIZE + i] = PINNED[i]!
  }
}

/**
 * The state `share` of the way from `a` (at `aAt`) to `b` (at `bAt`) into `out` (at `outAt`; not `a` or `b`): what a frame between two samples draws. The wrist, the twist and the
 * swing go joint by joint; the elbow goes round the line evenly, measured as the step measures it (the elbow of `a` carried onto each line), so a frame turns it by its share of
 * the step and no more.
 */
export const armBlend = (spec: ArmChainSpec, shoulder: ArrayLike<number>, a: Float64Array, aAt: number, b: Float64Array, bAt: number, share: number, out: Float64Array, outAt: number): void => {
  for (let i = 0; i < ARM_STATE_SIZE; i++) out[outAt + i] = a[aAt + i]! + (b[bAt + i]! - a[aAt + i]!) * share
  axesOfSpec(spec)
  carriedSwivel(spec, shoulder, a, aAt, b, bAt)
  const round = b[bAt + 3]! - ARG[BEFORE]!
  carriedSwivel(spec, shoulder, a, aAt, out, outAt)
  out[outAt + 3] = ARG[BEFORE]! + round * share
}
