/**
 * One arm as a chain of joints (specs/golpe-na-mira-design.md §12, the diagnosis of 2026-12-10): the arm's state is its joints, not a pose re-solved from scratch at each frame.
 * The inverse of an arm is many-valued (the forearm's twist has two ends, the elbow can go round the shoulder-to-wrist line), and re-solving each frame alone picks a branch
 * anew: the hand flipped from one end of the twist to the other between two samples. Here each step starts from the previous state and moves every joint by no more than the
 * arm turns in that time; where the asked hand cannot be had, the arm wins and the gap is reported (the residual), never hidden.
 *
 * State (`ARM_STATE_SIZE` numbers): the wrist (x, y, z), the elbow's swivel round the shoulder-to-wrist line, the forearm's twist about its own axis (unwrapped: it never jumps
 * by a turn), and the wrist's swing toward the hand's +y and +z (radians). The elbow's bend follows from the wrist's distance, and past the arm's reach the shoulder blade's
 * slide does too (`ArmChainSpec.protraction`): the shoulder the arm hangs from is a function of the wrist, so it needs no number of its own. Pose (`ARM_POSE_SIZE`): the elbow,
 * the wrist, the hand's quaternion (x, y, z, w) and the shoulder joint where the shoulder blade has slid it. Target (`ARM_TARGET_SIZE`): the wrist and the hand's quaternion. The hand's frame: x runs on from the forearm (fingers, knuckles), y is the
 * back of the hand at zero twist (opposite the elbow's hinge, or along it with `hinge: -1`), z = x × y.
 *
 * Pure and allocation-free: numbers and the caller's Float64Arrays in, the module's own scratch inside; no three.js, no closures, no state kept between calls.
 */
import type { Vec3 } from '@adatechnology/game-contracts'

export const ARM_STATE_SIZE = 7
export const ARM_TARGET_SIZE = 7
export const ARM_POSE_SIZE = 13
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
  /** The shoulder-to-wrist line of a wrist on the shoulder itself, which has none of its own (unit). */
  readonly reference: Vec3
  /** Where the elbow points at swivel 0: this direction square to the shoulder-to-wrist line, whatever the line, as the drawn arm's reach counts its own range. */
  readonly pole: Vec3
  /** 1: the back of the hand faces away from the elbow's hinge (`upper × fore`) at zero twist; -1: along it (a mirrored arm). */
  readonly hinge: 1 | -1
  /** What a radian of swivel off the previous state costs against a radian of the hand left unmatched: the arm keeps its elbow where it can. */
  readonly swivelCost: number
  /**
   * How far the shoulder blade carries the shoulder joint toward a wrist past the arm's reach (metres; absent or 0, a shoulder that does not move): protraction reaching
   * forward, elevation reaching up, retraction reaching back, all along the line from the shoulder to the wrist, by what the wrist lies past the arm with its elbow at `bendMin`.
   */
  readonly protraction?: number
}

const GRID = 16
const REFINE = 2
const BISECT = 40
const TINY = 1e-12
/** More than the rounding of an angle brought back within half a turn (radians). */
const WRAP = 1e-9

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
/** The target a pushed sample is asked (`armPushAt`). */
const PUSHED = new Float64Array(ARM_TARGET_SIZE)
/** The shoulder joint as the shoulder blade has slid it toward the wrist (`frameAt`): the elbow hangs from it. */
const SLID = new Float64Array(3)
/** What the pinned sample left of its target, and how much of the hand's turn it may leave (radians) before the arm is solved from its rest too. */
const PIN_LEFT = new Float64Array(ARM_RESIDUAL_SIZE)
const PIN_TURN = 1e-4
/** The previous state's wrist (the step may write over it). */
const FROM = new Float64Array(3)
/** The inverse at one swivel: twist, swing y, swing z, cost. */
const SOLVED = new Float64Array(4)
const POSE = new Float64Array(ARM_POSE_SIZE)
/**
 * The numbers handed between the module's own functions: a double passed to a call V8 has not inlined is boxed on the heap, one read off a Float64Array is not (the hands' path
 * of game-weapons does the same). The swivel tried, the step (radians), the previous swivel, twist and swing (or the twist and swing to lay), and the cost found.
 */
const ARG = new Float64Array(14)
const SWIVEL = 0
const STEP = 1
const BEFORE = 2
const TWIST = 3
const SWING_Y = 4
const SWING_Z = 5
const COST = 6
const NEAR = 7
const FAR = 8
/** The most the shoulder blade slides (`ArmChainSpec.protraction`, 0 absent). */
const SLIDE = 9
/** Of the line `lineAt` left: how far along it the elbow is from the shoulder, and how far off it. */
const ALONG = 10
const ASIDE = 11
/** What the swivel tried costs by its own move, and the cost from which a hand is let go half laid (`solveHand`): its twist alone comes to it. */
const MOVED = 12
const MOST = 13
/** The last swivel, twist and swing turned by, each with its cosine and sine: a wrist moved with its joints kept asks the same ones again. */
const TURNED = new Float64Array(9).fill(Number.NaN)
/** What `axesOfSpec` last read, in its order: the same numbers again leave `K`, `P0` and `ARG` as they are. */
const SPEC = new Float64Array(11).fill(Number.NaN)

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

/** How far the wrist is from the shoulder with the elbow bent by `bend` (radians): the arm's farthest at `bendMin`, its nearest at `bendMax`. */
export const armReachOf = (spec: ArmChainSpec, bend: number): number => Math.sqrt(spec.upper * spec.upper + spec.fore * spec.fore + 2 * spec.upper * spec.fore * Math.cos(bend))

/**
 * The part of the arm's frame (`frameAt`) no swivel changes, so a search of the swivel asks it once: the line `D` of the wrist at `W`, the shoulder slid toward the wrist `SLID`,
 * the elbow's zero `E0` and the axis square to both `N`, and where on the line the elbow is (`ARG`). `W` is brought within reach along the line first: the arm's own reach (the elbow at `bendMin`) and then the shoulder blade's slide, which
 * takes up what the wrist lies past the arm, up to `protraction`, as the drawn arm's reach slides it (game-characters-three `arm-reach` `protract`, `ArmShell.far`).
 */
const lineAt = (spec: ArmChainSpec, shoulder: ArrayLike<number>): void => {
  D[0] = W[0]! - shoulder[0]!
  D[1] = W[1]! - shoulder[1]!
  D[2] = W[2]! - shoulder[2]!
  let length = Math.sqrt(D[0]! * D[0]! + D[1]! * D[1]! + D[2]! * D[2]!)
  if (length < TINY) {
    D[0] = K[0]!
    D[1] = K[1]!
    D[2] = K[2]!
    length = 0
  } else normalize3(D)
  // written out, not `clamp`: a double handed back by a call V8 has not inlined is boxed on the heap
  const past = length - ARG[FAR]!
  const slide = past <= 0 ? 0 : past < ARG[SLIDE]! ? past : ARG[SLIDE]!
  const sx = shoulder[0]! + D[0]! * slide
  const sy = shoulder[1]! + D[1]! * slide
  const sz = shoulder[2]! + D[2]! * slide
  SLID[0] = sx
  SLID[1] = sy
  SLID[2] = sz
  length -= slide
  const reach = length < ARG[NEAR]! ? ARG[NEAR]! : length > ARG[FAR]! ? ARG[FAR]! : length
  W[0] = sx + D[0]! * reach
  W[1] = sy + D[1]! * reach
  W[2] = sz + D[2]! * reach
  // the elbow's zero is the body's pole square to the line, whatever the line: the one the drawn arm's reach counts its range from
  for (let i = 0; i < 3; i++) E0[i] = P0[i]!
  const off = dot3(E0, D)
  E0[0] = E0[0]! - D[0]! * off
  E0[1] = E0[1]! - D[1]! * off
  E0[2] = E0[2]! - D[2]! * off
  normalize3(E0)
  cross3(D, E0, N)
  const u = spec.upper
  const a = (u * u - spec.fore * spec.fore + reach * reach) / (2 * reach)
  ARG[ALONG] = a
  ARG[ASIDE] = Math.sqrt(Math.max(0, u * u - a * a))
}

/** The elbow's way off the line (`ED`, unit) at `ARG[SWIVEL]`, on the line `lineAt` left. */
const elbowWay = (): void => {
  const swivel = ARG[SWIVEL]!
  if (swivel !== TURNED[0]) {
    TURNED[0] = swivel
    TURNED[1] = Math.cos(swivel)
    TURNED[2] = Math.sin(swivel)
  }
  const cos = TURNED[1]!
  const sin = TURNED[2]!
  ED[0] = E0[0]! * cos + N[0]! * sin
  ED[1] = E0[1]! * cos + N[1]! * sin
  ED[2] = E0[2]! * cos + N[2]! * sin
}

/** The elbow `ELBOW` at `ARG[SWIVEL]` on the line `lineAt` left, the forearm `FA` (elbow to wrist) and its zero-twist axes `B0`, `C0`. */
const elbowAt = (spec: ArmChainSpec): void => {
  elbowWay()
  const a = ARG[ALONG]!
  const r = ARG[ASIDE]!
  ELBOW[0] = SLID[0]! + D[0]! * a + ED[0]! * r
  ELBOW[1] = SLID[1]! + D[1]! * a + ED[1]! * r
  ELBOW[2] = SLID[2]! + D[2]! * a + ED[2]! * r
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

/** The arm's frame with the wrist at `W` and the elbow at `ARG[SWIVEL]`: the line (`lineAt`) and the elbow on it (`elbowAt`). */
const frameAt = (spec: ArmChainSpec, shoulder: ArrayLike<number>): void => {
  lineAt(spec, shoulder)
  elbowAt(spec)
}

/** The hand's axes `AX`, `AY`, `AZ` on the frame `frameAt` left, twisted by `ARG[TWIST]` and swung by `ARG[SWING_Y]`, `ARG[SWING_Z]`. */
const handAt = (): void => {
  const twist = ARG[TWIST]!
  const swingY = ARG[SWING_Y]!
  const swingZ = ARG[SWING_Z]!
  if (twist !== TURNED[3]) {
    TURNED[3] = twist
    TURNED[4] = Math.cos(twist)
    TURNED[5] = Math.sin(twist)
  }
  const ct = TURNED[4]!
  const st = TURNED[5]!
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
  if (angle !== TURNED[6]) {
    TURNED[6] = angle
    TURNED[7] = Math.cos(angle)
    TURNED[8] = Math.sin(angle)
  }
  const cos = TURNED[7]!
  const sin = TURNED[8]!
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

/** The reference and the pole (unit) into `K`, `P0`; the wrist's nearest and farthest reach into `ARG`. */
const axesOfSpec = (spec: ArmChainSpec): void => {
  const { reference, pole } = spec
  if (
    SPEC[0] === reference[0] && SPEC[1] === reference[1] && SPEC[2] === reference[2] && SPEC[3] === pole[0] && SPEC[4] === pole[1] && SPEC[5] === pole[2] &&
    SPEC[6] === spec.upper && SPEC[7] === spec.fore && SPEC[8] === spec.bendMin && SPEC[9] === spec.bendMax && SPEC[10] === (spec.protraction ?? 0)
  ) return
  for (let i = 0; i < 3; i++) {
    SPEC[i] = reference[i]!
    SPEC[3 + i] = pole[i]!
  }
  SPEC[6] = spec.upper
  SPEC[7] = spec.fore
  SPEC[8] = spec.bendMin
  SPEC[9] = spec.bendMax
  SPEC[10] = spec.protraction ?? 0
  K[0] = spec.reference[0]
  K[1] = spec.reference[1]
  K[2] = spec.reference[2]
  normalize3(K)
  for (let i = 0; i < 3; i++) P0[i] = spec.pole[i]!
  normalize3(P0)
  ARG[NEAR] = armReachOf(spec, spec.bendMax)
  ARG[FAR] = armReachOf(spec, spec.bendMin)
  ARG[SLIDE] = spec.protraction ?? 0
}

/**
 * The inverse on the frame `frameAt` left, from the previous twist and swing (`ARG`) within the step: twist unwrapped against the previous one, then within its limit and the
 * step; the swing that lays the fingers along the asked ones with that twist, within the ellipse and the step. Into `SOLVED`: twist, swing y, swing z and the angle left unmatched
 * (alone, and only what the twist leaves of it, where that already comes to `ARG[MOST]`).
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
  const least = Math.max(-spec.twist, twistBefore - step)
  const most = Math.min(spec.twist, twistBefore + step)
  // the twist's gap to within a rounding, before the asked twist is wrapped exactly: a swivel far too dear by it needs no more
  const turned = step === Infinity ? raw : off
  const near = turned > Math.PI ? turned - 2 * Math.PI : turned < -Math.PI ? turned + 2 * Math.PI : turned
  if (Math.abs(near) < Math.PI - WRAP) {
    const about = step === Infinity ? near : twistBefore + near
    const gap = (about < least ? least - about : about > most ? about - most : 0) - WRAP
    if (gap > 0 && gap + ARG[MOVED]! >= ARG[MOST]!) {
      SOLVED[3] = gap
      return
    }
  }
  // (a free step has no turn to run on from: the asked twist itself, within half a turn of the rest)
  const asked = step === Infinity ? Math.atan2(Math.sin(raw), Math.cos(raw)) : twistBefore + Math.atan2(Math.sin(off), Math.cos(off))
  const twist = asked < least ? least : asked > most ? most : asked
  // the swing only adds to what the twist leaves: a swivel that costs too much by it is not laid any further
  const left = Math.abs(asked - twist)
  if (left + ARG[MOVED]! >= ARG[MOST]!) {
    SOLVED[3] = left
    return
  }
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
  SOLVED[3] = left + Math.sqrt((askedY - swingY) ** 2 + (askedZ - swingZ) ** 2)
}

/** The pose of `state` (at `stateAt`) into `pose` (at `poseAt`): the elbow, the wrist, the hand's quaternion and the shoulder joint the shoulder blade slid. */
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
  pose[poseAt + 10] = SLID[0]!
  pose[poseAt + 11] = SLID[1]!
  pose[poseAt + 12] = SLID[2]!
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
  lineAt(spec, shoulder)
  elbowWay()
  for (let i = 0; i < 3; i++) {
    LINE[i] = D[i]!
    CARRIED[i] = ED[i]!
  }
  W[0] = target[targetAt]!
  W[1] = target[targetAt + 1]!
  W[2] = target[targetAt + 2]!
  lineAt(spec, shoulder)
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

/** The cost of the elbow at `ARG[SWIVEL]` for the asked hand on the line `lineAt` left, into `ARG[COST]`: what the hand leaves unmatched, and the swivel's move off the previous state. */
const costAt = (spec: ArmChainSpec): void => {
  elbowAt(spec)
  ARG[MOVED] = spec.swivelCost * Math.abs(ARG[SWIVEL]! - ARG[BEFORE]!)
  solveHand(spec)
  ARG[COST] = SOLVED[3]! + ARG[MOVED]!
}

/** What the elbow at `ARG[SWIVEL]` leaves of the asked hand, into `SOLVED[3]`, on the line `lineAt` left. */
const leftAt = (spec: ArmChainSpec): void => {
  elbowAt(spec)
  ARG[MOVED] = 0
  solveHand(spec)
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
  // the wrist's line is one for every swivel tried
  W[0] = ASKED[0]!
  W[1] = ASKED[1]!
  W[2] = ASKED[2]!
  lineAt(spec, shoulder)
  let best = clamp(before, low, high)
  ARG[MOST] = Infinity
  ARG[SWIVEL] = best
  costAt(spec)
  let bestCost = ARG[COST]!
  let spacing = (high - low) / GRID
  for (let i = 0; i <= GRID && spacing > 0; i++) {
    const swivel = low + spacing * i
    // the swivel's own move costs as much already: no hand laid there is cheaper
    if (spec.swivelCost * Math.abs(swivel - before) >= bestCost) continue
    ARG[SWIVEL] = swivel
    ARG[MOST] = bestCost
    costAt(spec)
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
      if (i === 0 || swivel < low || swivel > high || spec.swivelCost * Math.abs(swivel - before) >= bestCost) continue
      ARG[SWIVEL] = swivel
      ARG[MOST] = bestCost
      costAt(spec)
      if (ARG[COST]! < bestCost) {
        bestCost = ARG[COST]!
        best = swivel
      }
    }
  }
  // the grid's best leaves the hand a little off where an elbow a spacing away lays it whole: the edge between them, bisected, lays it whole
  ARG[MOST] = Infinity
  ARG[SWIVEL] = best
  costAt(spec)
  if (SOLVED[3]! > 0 && spacing > 0) {
    // here a hand is whole or it is not: anything the twist leaves says so
    ARG[MOST] = Number.MIN_VALUE
    for (let side = -1; side <= 1; side += 2) {
      let whole = best + spacing * side
      if (whole < low || whole > high) continue
      // the edge is between the two: where even the nearer of them to the swivel before costs as much, it is no better
      if ((best < before) === (whole < before) && spec.swivelCost * Math.min(Math.abs(best - before), Math.abs(whole - before)) >= bestCost) continue
      ARG[SWIVEL] = whole
      leftAt(spec)
      if (SOLVED[3]! > 0) continue
      let off = best
      for (let i = 0; i < BISECT; i++) {
        ARG[SWIVEL] = (off + whole) / 2
        leftAt(spec)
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
  ARG[MOST] = Infinity
  ARG[SWIVEL] = best
  costAt(spec)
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
 * A marched move (`states`, from `armTrack` or a march of the caller's) pinned at sample `pin` (specs/golpe-na-mira-design.md §13.3.4): `armPinMarch`, crossed (`armCrossAt`)
 * from the first sample to the pin and from the pin to the last. `residuals`, when given: what each sample after the pin and the pin itself left of its target
 * (`ARM_RESIDUAL_SIZE` apart).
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
  armPinMarch(spec, shoulder, targets, times, count, pin, states, back, residuals)
  armCrossAt(spec, shoulder, times, count, pin, states, back, 0, pin)
  armCrossAt(spec, shoulder, times, count, pin, states, back, pin, count - 1)
}

/**
 * The marches of a pinned move, two over every sample. The arm is solved free at `pin` on its target, from the branch the march reached there (the elbow and the twist nearest it;
 * from the rest where that branch leaves the hand short of its turn). Before `pin`, `states` keeps the march out of the rest and `back` is the one marched back from the pinned arm
 * (the rate is the same either way, so a backward march is a move the arm makes forward); after it, `states` steps on from the pinned arm and `back` is marched back from the arm at
 * rest on the last target. `back` is the caller's, at least `count × ARM_STATE_SIZE`. Where the two hold different branches, `armCrossAt` takes the arm from one to the other.
 */
export const armPinMarch = (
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
  const at = pin * ARM_STATE_SIZE
  armStep(spec, shoulder, states, at, targets, pin * ARM_TARGET_SIZE, Infinity, back, at, PIN_LEFT, 0)
  // keeping the branch costs the hand a little of its turn at the ends of the ranges: where it does, the arm solved from its rest (as a hold is asked of it) is the pinned one
  if (PIN_LEFT[1]! > PIN_TURN) {
    PINNED.fill(0)
    for (let i = 0; i < 3; i++) PINNED[i] = targets[pin * ARM_TARGET_SIZE + i]!
    const left = PIN_LEFT[1]!
    armStep(spec, shoulder, PINNED, 0, targets, pin * ARM_TARGET_SIZE, Infinity, PINNED, 0, PIN_LEFT, 0)
    if (PIN_LEFT[1]! < left) for (let i = 0; i < ARM_STATE_SIZE; i++) back[at + i] = PINNED[i]!
    else PIN_LEFT[1] = left
  }
  if (residuals) for (let i = 0; i < ARM_RESIDUAL_SIZE; i++) residuals[pin * ARM_RESIDUAL_SIZE + i] = PIN_LEFT[i]!
  for (let i = 0; i < ARM_STATE_SIZE; i++) states[at + i] = back[at + i]!
  for (let k = pin - 1; k >= 0; k--) armStep(spec, shoulder, back, (k + 1) * ARM_STATE_SIZE, targets, k * ARM_TARGET_SIZE, times[k + 1]! - times[k]!, back, k * ARM_STATE_SIZE, null, 0)
  for (let k = pin + 1; k < count; k++)
    armStep(spec, shoulder, states, (k - 1) * ARM_STATE_SIZE, targets, k * ARM_TARGET_SIZE, times[k]! - times[k - 1]!, states, k * ARM_STATE_SIZE, residuals, k * ARM_RESIDUAL_SIZE)
  // the way back to the rest: the arm solved free from its rest on the last target, marched back to the pin
  const last = count - 1
  if (last > pin) {
    PINNED.fill(0)
    for (let i = 0; i < 3; i++) PINNED[i] = targets[last * ARM_TARGET_SIZE + i]!
    armStep(spec, shoulder, PINNED, 0, targets, last * ARM_TARGET_SIZE, Infinity, back, last * ARM_STATE_SIZE, null, 0)
    for (let k = last - 1; k > pin; k--) armStep(spec, shoulder, back, (k + 1) * ARM_STATE_SIZE, targets, k * ARM_TARGET_SIZE, times[k + 1]! - times[k]!, back, k * ARM_STATE_SIZE, null, 0)
    for (let i = 0; i < ARM_STATE_SIZE; i++) back[at + i] = states[at + i]!
  }
}

/**
 * The marches of a pinned move (`armPinMarch`) crossed on one side of the pin, from the one in `states` to the one in `back` between the samples `from` and `to` (both at the pin or
 * before it, or both at it or after), into `states`: held to the rate from the pin outward, then from the end back in, so the pin and the end stay where they are and nothing
 * jumps beside them.
 */
export const armCrossAt = (spec: ArmChainSpec, shoulder: ArrayLike<number>, times: ArrayLike<number>, count: number, pin: number, states: Float64Array, back: Float64Array, from: number, to: number): void => {
  if (to <= pin) {
    for (let k = pin - 1; k > 0; k--) crossAt(spec, shoulder, times, states, back, k, k + 1, from, to)
    for (let k = 1; k < pin; k++) crossAt(spec, shoulder, times, states, back, k, k - 1, k + 1, k + 1)
    return
  }
  const last = count - 1
  for (let i = 0; i < ARM_STATE_SIZE; i++) states[last * ARM_STATE_SIZE + i] = back[last * ARM_STATE_SIZE + i]!
  for (let k = pin + 1; k < last; k++) crossAt(spec, shoulder, times, states, back, k, k - 1, from, to)
  for (let k = last - 1; k > pin; k--) crossAt(spec, shoulder, times, states, back, k, k + 1, k + 1, k + 1)
}

/**
 * A pinned move (`states`, from `armPinAt`) with its wrists carried by `pushes` (x, y, z per sample; none at the first, the pin or the last), the hands' turns kept: each sample
 * is asked again from its own state, so it stays on its branch, then held to the rate from the pin outward and from the two ends back in, so the pin and both ends stay where
 * they were and nothing jumps beside them. `back` is the caller's scratch, at least `count × ARM_STATE_SIZE`.
 */
export const armPushAt = (spec: ArmChainSpec, shoulder: ArrayLike<number>, pushes: ArrayLike<number>, times: ArrayLike<number>, count: number, pin: number, states: Float64Array, back: Float64Array): void => {
  const last = count - 1
  for (let k = 1; k < last; k++) {
    const at = k * ARM_STATE_SIZE
    const x = pushes[k * 3]!
    const y = pushes[k * 3 + 1]!
    const z = pushes[k * 3 + 2]!
    for (let i = 0; i < ARM_STATE_SIZE; i++) back[at + i] = states[at + i]!
    if (k === pin || (x === 0 && y === 0 && z === 0)) continue
    armForward(spec, shoulder, states, at, POSE, 0)
    PUSHED[0] = POSE[3]! + x
    PUSHED[1] = POSE[4]! + y
    PUSHED[2] = POSE[5]! + z
    for (let i = 0; i < 4; i++) PUSHED[3 + i] = POSE[6 + i]!
    armStep(spec, shoulder, states, at, PUSHED, 0, times[k]! - times[k - 1]!, back, at, null, 0)
  }
  for (let k = pin - 1; k > 0; k--) crossAt(spec, shoulder, times, states, back, k, k + 1, k, k)
  for (let k = pin + 1; k < last; k++) crossAt(spec, shoulder, times, states, back, k, k - 1, k, k)
  for (let k = 1; k < pin; k++) crossAt(spec, shoulder, times, states, back, k, k - 1, k + 1, k + 1)
  for (let k = last - 1; k > pin; k--) crossAt(spec, shoulder, times, states, back, k, k + 1, k + 1, k + 1)
}

/**
 * Sample `k` of a move crossing from the march in `states` to the one in `back` between the samples `from` and `to`, eased, into `states`; and no joint farther from the
 * sample `beside` it (already crossed, on the pin's side) than the arm turns in their time: two marches that each keep the rate can close on each other faster than it.
 */
const crossAt = (spec: ArmChainSpec, shoulder: ArrayLike<number>, times: ArrayLike<number>, states: Float64Array, back: Float64Array, k: number, beside: number, from: number, to: number): void => {
  const span = times[to]! - times[from]!
  const u = span > 0 ? clamp((times[k]! - times[from]!) / span, 0, 1) : k < to ? 0 : 1
  const share = u * u * (3 - 2 * u)
  const at = k * ARM_STATE_SIZE
  const near = beside * ARM_STATE_SIZE
  // joint by joint, the elbow's swivel too: both marches are inside its range, so is what lies between them
  for (let i = 0; i < ARM_STATE_SIZE; i++) PINNED[i] = states[at + i]! + (back[at + i]! - states[at + i]!) * share
  const step = spec.rate * Math.abs(times[k]! - times[beside]!)
  axesOfSpec(spec)
  for (let i = 0; i < 3; i++) ASKED[i] = PINNED[i]!
  carriedSwivel(spec, shoulder, states, near, ASKED, 0)
  if (Math.abs(ARG[BEFORE]!) > spec.swivel + step) holdWrist(spec, shoulder, states, near, step)
  const before = ARG[BEFORE]!
  const swingY = PINNED[5]! - states[near + 5]!
  const swingZ = PINNED[6]! - states[near + 6]!
  const moved = Math.sqrt(swingY * swingY + swingZ * swingZ)
  const kept = moved > step ? step / moved : 1
  const twist = clamp(PINNED[4]!, states[near + 4]! - step, states[near + 4]! + step)
  for (let i = 0; i < 3; i++) states[at + i] = ASKED[i]!
  states[at + 3] = clamp(clamp(PINNED[3]!, before - step, before + step), -spec.swivel, spec.swivel)
  states[at + 4] = twist
  states[at + 5] = states[near + 5]! + swingY * kept
  states[at + 6] = states[near + 6]! + swingZ * kept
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

/** How far (radians) the elbow goes round the shoulder-to-wrist line from the state `a` to `b`, as a step measures it: the elbow of `a` carried onto `b`'s line, not the swivels' difference, whose zero turns with the line. */
export const armSwivelBetween = (spec: ArmChainSpec, shoulder: ArrayLike<number>, a: Float64Array, aAt: number, b: Float64Array, bAt: number): number => {
  axesOfSpec(spec)
  carriedSwivel(spec, shoulder, a, aAt, b, bAt)
  const off = b[bAt + 3]! - ARG[BEFORE]!
  return Math.abs(Math.atan2(Math.sin(off), Math.cos(off)))
}

/** The elbows a thread tries at each sample (`armThread`), evenly over the arm's range, and the numbers of its scratch a sample takes: each one's cost and the one before it, and the line's turn. */
export const ARM_THREAD_SWIVELS = 25
export const ARM_THREAD_CELL = ARM_THREAD_SWIVELS * 2 + 1
/** What an elbow at the end of its range costs a sample, one going round as fast as the arm turns, and one going a whole step faster than that. */
const THREAD_ROUND = 0.05
const THREAD_TURN = 0.1
const THREAD_FAST = 400
/** The share of the arm's rate a thread's elbow turns at before it costs, and the samples either side its way is eased over. */
const THREAD_RATE = 0.8
const THREAD_EASE = 4
/** The pose a thread's sample is asked the cost of: the elbow, the wrist and the slid shoulder of `ARM_POSE_SIZE`, the hand's turn not laid. */
const THREADED = new Float64Array(ARM_POSE_SIZE)

/**
 * The arm laid on `target` (at `targetAt`) with its elbow at `swivel`, the hand the nearest its ranges give, into `out` (at `outAt`): how far (radians) the hand is left off the
 * asked one. With `near` (another state in `out`) the hand turns no more than `step` from that one's: an asked hand past one end of the forearm's twist is as near to the other end,
 * and laid free it went from end to end between two samples.
 */
export const armLay = (spec: ArmChainSpec, shoulder: ArrayLike<number>, target: Float64Array, targetAt: number, swivel: number, out: Float64Array, outAt: number, near = -1, step = Infinity): number => {
  axesOfSpec(spec)
  axesOf(target, targetAt + 3)
  for (let i = 0; i < 3; i++) W[i] = target[targetAt + i]!
  lineAt(spec, shoulder)
  freeHand(clamp(swivel, -spec.swivel, spec.swivel))
  if (near >= 0) {
    ARG[STEP] = step
    ARG[TWIST] = out[near + 4]!
    ARG[SWING_Y] = out[near + 5]!
    ARG[SWING_Z] = out[near + 6]!
  }
  leftAt(spec)
  for (let i = 0; i < 3; i++) out[outAt + i] = W[i]!
  out[outAt + 3] = ARG[SWIVEL]!
  for (let i = 0; i < 3; i++) out[outAt + 4 + i] = SOLVED[i]!
  return SOLVED[3]!
}
/** The next hand is solved free (`solveHand`), the elbow at `swivel`. */
const freeHand = (swivel: number): void => {
  ARG[SWIVEL] = swivel
  ARG[STEP] = Infinity
  ARG[MOST] = Infinity
  ARG[TWIST] = 0
  ARG[SWING_Y] = 0
  ARG[SWING_Z] = 0
}

/** The elbows a hold is asked with (`armEasiest`), evenly over the arm's range, each with its cosine and sine; worked out once a range. */
const EASY_SWIVELS = 13
const EASY = new Float64Array(EASY_SWIVELS * 3).fill(Number.NaN)
/** The cosine of the most the forearm twists and the sines of the wrist's sideways ends (`handShort`), with the ranges they are of. */
const ENDS = new Float64Array(6).fill(Number.NaN)
const endsOf = (spec: ArmChainSpec): void => {
  const { towardZ, awayZ } = spec.swing
  if (ENDS[3] === spec.twist && ENDS[4] === towardZ && ENDS[5] === awayZ) return
  ENDS.set([Math.cos(spec.twist), Math.sin(towardZ), Math.sin(awayZ), spec.twist, towardZ, awayZ])
}
/**
 * About how far (radians) the hand asked (`HX`, `HY`, `HZ`) is past what the forearm's twist and the wrist give on the frame `elbowAt` left, joint by joint, without laying it:
 * a handful of products where `solveHand` turns the hand. `round`: the hand turns freely about its own z (a round haft in the fist), which the wrist's bend then never lacks.
 */
const handShort = (spec: ArmChainSpec, round: boolean): number => {
  const lean = dot3(HZ, FA)
  const flat = Math.sqrt(Math.max(TINY, 1 - lean * lean))
  const turned = ENDS[0]! - dot3(HZ, C0) / flat
  const twisted = turned > 0 ? turned * 1.5 : 0
  if (round) {
    // the hand leans to the little finger's side as its z leans back along the forearm
    const aside = lean < 0 ? -lean - ENDS[1]! : lean - ENDS[2]!
    return twisted + (aside > 0 ? aside : 0)
  }
  // the wrist's whole bend against the end of its range (an ellipse of its two swings) on the way it bends
  cross3(HZ, FA, AX)
  const y = dot3(HX, AX) / flat
  const size = Math.sqrt(y * y + lean * lean)
  if (size < TINY) return twisted
  const across = y / size / (y >= 0 ? spec.swing.towardY : spec.swing.awayY)
  const aside = lean / size / (lean < 0 ? spec.swing.towardZ : spec.swing.awayZ)
  const past = Math.acos(clamp(dot3(HX, FA), -1, 1)) - 1 / Math.sqrt(across * across + aside * aside)
  return twisted + (past > 0 ? past : 0)
}
/**
 * What an arm with its hand on `target` (at `targetAt`) costs with the elbow that costs least of a few over its range, by `costOf` of its pose (the elbow, the wrist and the slid
 * shoulder of `ARM_POSE_SIZE`) and of how far the hand is past its ranges (`handShort`): the question a search asks of the other arm on the tool, at each hold it tries. `best` keeps
 * the elbow found (its first number), asked first the next time; nothing is asked past a cost of 0.
 */
export const armEasiest = (spec: ArmChainSpec, shoulder: ArrayLike<number>, target: Float64Array, targetAt: number, round: boolean, costOf: (pose: Float64Array, short: number) => number, best: Uint8Array): number => {
  if (EASY[0] !== -spec.swivel) {
    for (let j = 0; j < EASY_SWIVELS; j++) {
      const swivel = -spec.swivel + (2 * spec.swivel * j) / (EASY_SWIVELS - 1)
      EASY[j * 3] = swivel
      EASY[j * 3 + 1] = Math.cos(swivel)
      EASY[j * 3 + 2] = Math.sin(swivel)
    }
  }
  axesOfSpec(spec)
  endsOf(spec)
  axesOf(target, targetAt + 3)
  for (let i = 0; i < 3; i++) W[i] = target[targetAt + i]!
  lineAt(spec, shoulder)
  let least = Infinity
  const first = best[0]!
  for (let n = 0; n < EASY_SWIVELS && least > 0; n++) {
    const j = n === 0 ? first : n <= first ? n - 1 : n
    TURNED[0] = ARG[SWIVEL] = EASY[j * 3]!
    TURNED[1] = EASY[j * 3 + 1]!
    TURNED[2] = EASY[j * 3 + 2]!
    elbowAt(spec)
    threadedPose()
    const cost = costOf(THREADED, handShort(spec, round))
    if (cost >= least) continue
    least = cost
    best[0] = j
  }
  return least
}
/** The elbow, the wrist and the slid shoulder of the frame `elbowAt` left, into `THREADED`. */
const threadedPose = (): void => {
  for (let i = 0; i < 3; i++) {
    THREADED[i] = ELBOW[i]!
    THREADED[3 + i] = W[i]!
    THREADED[10 + i] = SLID[i]!
  }
}

/**
 * The arm through a whole move with its hand asked on every sample (a support hand on the haft the other one swings): of all the ways its elbow can go round from sample to sample
 * within the arm's rate, the one that costs least over the whole move, never a sample's own best. Solved frame by frame, the elbow kept to one side of the head until that side ran
 * out and then went round to the other in a single frame. `costOf` says what the arm costs at sample `k` posed as `pose` (the elbow, the wrist and the slid shoulder of
 * `ARM_POSE_SIZE`; no hand's turn) with its hand about `short` radians past its ranges (`handShort`, `round` as there). `start`: the swivel of the first sample where it is drawn already, which stays as it is (NaN: free). The hand is laid
 * from the sample `pin` outward, within the arm's rate. The states into `states`; `cells` is the caller's scratch, at least `count × ARM_THREAD_CELL`.
 */
export const armThread = (
  spec: ArmChainSpec,
  shoulder: ArrayLike<number>,
  targets: Float64Array,
  times: ArrayLike<number>,
  count: number,
  start: number,
  pin: number,
  round: boolean,
  costOf: (k: number, pose: Float64Array, short: number) => number,
  states: Float64Array,
  cells: Float64Array,
): void => {
  axesOfSpec(spec)
  endsOf(spec)
  const spacing = (2 * spec.swivel) / (ARM_THREAD_SWIVELS - 1)
  for (let k = 0; k < count; k++) {
    const row = k * ARM_THREAD_CELL
    const last = row - ARM_THREAD_CELL
    const target = k * ARM_TARGET_SIZE
    // how far the line's own turn from the sample before takes an elbow that does not go round it: the same for every elbow
    let carried = 0
    if (k > 0) {
      for (let i = 0; i < 3; i++) FROM[i] = targets[target - ARM_TARGET_SIZE + i]!
      carried = carriedZero(spec, shoulder, targets, target)
    }
    cells[row + ARM_THREAD_SWIVELS * 2] = carried
    const step = k > 0 ? spec.rate * Math.abs(times[k]! - times[k - 1]!) : 0
    axesOf(targets, target + 3)
    for (let i = 0; i < 3; i++) W[i] = targets[target + i]!
    lineAt(spec, shoulder)
    for (let j = 0; j < ARM_THREAD_SWIVELS; j++) {
      const swivel = -spec.swivel + spacing * j
      let least = 0
      let from = 0
      if (k > 0) {
        least = Infinity
        for (let i = 0; i < ARM_THREAD_SWIVELS; i++) {
          const turned = Math.abs(swivel - carried + spec.swivel - spacing * i) / step
          const fast = turned > THREAD_RATE ? turned - THREAD_RATE : 0
          const cost = cells[last + i]! + THREAD_TURN * turned * turned + THREAD_FAST * fast * fast
          if (cost >= least) continue
          least = cost
          from = i
        }
      } else if (!Number.isNaN(start)) least = THREAD_FAST * ((swivel - start) / spacing) ** 2
      ARG[SWIVEL] = swivel
      elbowAt(spec)
      threadedPose()
      cells[row + j] = least + THREAD_ROUND * (swivel / spec.swivel) ** 2 + costOf(k, THREADED, handShort(spec, round))
      cells[row + ARM_THREAD_SWIVELS + j] = from
    }
  }
  // back from the cheapest end, each swivel counted off the first sample's zero, the line's turns taken out: the elbow's own way
  let at = 0
  const end = (count - 1) * ARM_THREAD_CELL
  for (let j = 1; j < ARM_THREAD_SWIVELS; j++) if (cells[end + j]! < cells[end + at]!) at = j
  for (let k = count - 1; k >= 0; k--) {
    const row = k * ARM_THREAD_CELL
    const from = cells[row + ARM_THREAD_SWIVELS + at]!
    cells[row] = k === 0 && !Number.isNaN(start) ? start : -spec.swivel + spacing * at
    at = from
  }
  let zero = 0
  for (let k = 0; k < count; k++) {
    zero += cells[k * ARM_THREAD_CELL + ARM_THREAD_SWIVELS * 2]!
    cells[k * ARM_THREAD_CELL + 1] = zero
    cells[k * ARM_THREAD_CELL] = cells[k * ARM_THREAD_CELL]! - zero
  }
  const drawn = !Number.isNaN(start)
  for (let n = 0; n < count; n++) {
    // the pin, the samples before it from it back, then the ones after it
    const k = n <= pin ? pin - n : n
    if (k === 0 && drawn) continue
    // eased over the samples around it, fewer near an end, which stays
    const reach = Math.min(THREAD_EASE, k, count - 1 - k)
    let sum = 0
    let whole = 0
    for (let i = -reach; i <= reach; i++) {
      const weight = reach + 1 - Math.abs(i)
      sum += cells[(k + i) * ARM_THREAD_CELL]! * weight
      whole += weight
    }
    const swivel = sum / whole + cells[k * ARM_THREAD_CELL + 1]!
    const beside = k < pin ? k + 1 : k - 1
    if (k === pin) armLay(spec, shoulder, targets, k * ARM_TARGET_SIZE, swivel, states, k * ARM_STATE_SIZE)
    else armLay(spec, shoulder, targets, k * ARM_TARGET_SIZE, swivel, states, k * ARM_STATE_SIZE, beside * ARM_STATE_SIZE, spec.rate * Math.abs(times[k]! - times[beside]!))
  }
}
/** The swivel, on the line of the wrist at `at` of `targets`, of the elbow at zero on the line of the wrist at `FROM` carried onto it by the least turn. */
const carriedZero = (spec: ArmChainSpec, shoulder: ArrayLike<number>, targets: Float64Array, at: number): number => {
  for (let i = 0; i < 3; i++) W[i] = FROM[i]!
  lineAt(spec, shoulder)
  for (let i = 0; i < 3; i++) {
    LINE[i] = D[i]!
    CARRIED[i] = E0[i]!
  }
  for (let i = 0; i < 3; i++) W[i] = targets[at + i]!
  lineAt(spec, shoulder)
  const c = dot3(LINE, D)
  if (1 + c <= TINY) return 0
  cross3(LINE, D, AX)
  const along = dot3(AX, CARRIED) / (1 + c)
  cross3(AX, CARRIED, AY)
  for (let i = 0; i < 3; i++) CARRIED[i] = c * CARRIED[i]! + AY[i]! + AX[i]! * along
  return Math.atan2(dot3(CARRIED, N), dot3(CARRIED, E0))
}
