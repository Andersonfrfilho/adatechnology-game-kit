import type { Three, THREE_NS } from './three'

const DEGREE = Math.PI / 180

/**
 * The range of motion of a human arm, radians: the normal active ranges of the American Academy of Orthopaedic Surgeons (Greene and Heckman, "The Clinical
 * Measurement of Joint Motion", 1994). Every rig that bends an arm (first-person arms, the avatar's reach) keeps its joints inside these, and the tests measure the
 * drawn arms against them.
 */
export const ARM_JOINT_LIMITS = {
  /** The hand bends toward the palm. */
  wristFlexion: 80 * DEGREE,
  /** The hand bends toward its back. */
  wristExtension: 70 * DEGREE,
  /** The hand bends toward the thumb. */
  wristRadial: 20 * DEGREE,
  /** The hand bends toward the little finger. */
  wristUlnar: 30 * DEGREE,
  /** The elbow folds up to this angle between the upper arm and the forearm (0 is straight; it never bends the other way). */
  elbowFlexion: 150 * DEGREE,
} as const

/**
 * The angles of a wrist, radians: flexion positive toward the palm (negative is extension), deviation positive toward the little finger (negative toward the thumb). They are the swing of the
 * hand off the forearm's line split along the two axes of the wrist: the angle between the two lines times the share of each axis, so a bend in between counts on both and the edge of the range
 * is a closed curve the limit can project onto without a search.
 */
export type WristAngles = { readonly flexion: number; readonly deviation: number }

/** A forearm (elbow to wrist, any length) and the hand at its end (game-contracts `HandPose` frame), for one side. */
export type WristParams = { readonly forearm: THREE_NS.Vector3; readonly hand: THREE_NS.Quaternion; readonly side: 'R' | 'L' }

/** Scratch of the module: the limit runs every frame for both arms, and makes nothing per call (CLAUDE.md §15). */
type Scratch = { readonly local: THREE_NS.Vector3; readonly allowed: THREE_NS.Vector3; readonly actual: THREE_NS.Vector3; readonly inverse: THREE_NS.Quaternion; readonly turn: THREE_NS.Quaternion }
let scratch: Scratch | null = null
const scratchOf = (THREE: Three): Scratch =>
  (scratch ??= { local: new THREE.Vector3(), allowed: new THREE.Vector3(), actual: new THREE.Vector3(), inverse: new THREE.Quaternion(), turn: new THREE.Quaternion() })

/** The forearm's line in the hand's frame, unit length, into `out`: x toward the knuckles, y the back of the hand, z the little finger's side for either hand (a left hand's z is mirrored). */
const forearmInHand = (THREE: Three, params: WristParams, out: THREE_NS.Vector3): THREE_NS.Vector3 => {
  const { inverse } = scratchOf(THREE)
  out.copy(params.forearm).normalize().applyQuaternion(inverse.copy(params.hand).invert())
  if (params.side === 'R') out.z = -out.z
  return out
}

/**
 * The wrist's angles for a forearm and a hand. The hand frame is game-contracts `HandPose`: x from the wrist to the knuckles, y the back of the hand, z the little-finger side of a right hand; a left
 * hand is the right one mirrored, so its z is the thumb side. With a straight wrist the forearm runs along the hand's +x.
 */
/** `wristAnglesOf` written into `out` (the arm's reach asks it many times a frame, CLAUDE.md §15). */
export function wristAnglesInto(THREE: Three, params: WristParams, out: { flexion: number; deviation: number }): WristAngles {
  return anglesInto(THREE, params, out)
}

export function wristAnglesOf(THREE: Three, params: WristParams): WristAngles {
  const angles = anglesInto(THREE, params, { flexion: 0, deviation: 0 })
  return { flexion: angles.flexion, deviation: angles.deviation }
}

/** `wristAnglesOf` into `out`, for the limits that run every frame. */
const anglesInto = (THREE: Three, params: WristParams, out: { flexion: number; deviation: number }): WristAngles => {
  const local = forearmInHand(THREE, params, scratchOf(THREE).local)
  const across = Math.hypot(local.y, local.z)
  if (across < 1e-12) {
    out.flexion = local.x >= 0 ? 0 : Math.PI
    out.deviation = 0
    return out
  }
  const swing = Math.atan2(across, local.x)
  out.flexion = (swing * local.y) / across
  out.deviation = (swing * local.z) / across
  return out
}
const frameAngles = { flexion: 0, deviation: 0 }

/** How far a wrist is toward the edge of its range: 1 on the edge of the ellipse the four limits make, less inside, more outside. */
export function wristReachOf(angles: WristAngles): number {
  const { wristFlexion, wristExtension, wristRadial, wristUlnar } = ARM_JOINT_LIMITS
  const flexion = angles.flexion / (angles.flexion >= 0 ? wristFlexion : wristExtension)
  const deviation = angles.deviation / (angles.deviation >= 0 ? wristUlnar : wristRadial)
  return Math.hypot(flexion, deviation)
}

/** Bisection steps of the nearest point on the edge: a fixed count, so the cost is the same every frame and the result moves smoothly with the forearm. */
const EDGE_ITERATIONS = 40

/**
 * The nearest point to (x, y), both ≥ 0 and outside, on the quarter ellipse of semi-axes a (along x) and b (along y): the root t of
 * (a·x/(t+a²))² + (b·y/(t+b²))² = 1 (Eberly, "Distance from a point to an ellipse"), found between 0 and hypot(a·x, b·y). Written into `edgePoint` (no array per call).
 */
const edgePoint = { x: 0, y: 0 }
const nearestOnQuarterEllipse = (a: number, b: number, x: number, y: number): void => {
  let low = 0
  let high = Math.hypot(a * x, b * y)
  for (let step = 0; step < EDGE_ITERATIONS; step++) {
    const t = (low + high) / 2
    const u = (a * x) / (t + a * a)
    const v = (b * y) / (t + b * b)
    if (u * u + v * v > 1) low = t
    else high = t
  }
  const t = (low + high) / 2
  edgePoint.x = (a * a * x) / (t + a * a)
  edgePoint.y = (b * b * y) / (t + b * b)
}

/**
 * The direction nearest to the forearm that the wrist allows for the hand, unit length, in the forearm's space, into `out`: the forearm itself when the wrist is inside its range, else the
 * nearest point of the edge of the range (the ellipse the four limits make, one quarter per pair of limits). A small turn of the forearm moves the result a small turn.
 */
export function wristAllowedForearm(THREE: Three, params: WristParams, out: THREE_NS.Vector3): THREE_NS.Vector3 {
  const angles = anglesInto(THREE, params, frameAngles)
  if (wristReachOf(angles) <= 1) return out.copy(params.forearm).normalize()
  const { wristFlexion, wristExtension, wristRadial, wristUlnar } = ARM_JOINT_LIMITS
  nearestOnQuarterEllipse(angles.flexion >= 0 ? wristFlexion : wristExtension, angles.deviation >= 0 ? wristUlnar : wristRadial, Math.abs(angles.flexion), Math.abs(angles.deviation))
  const signedFlexion = Math.sign(angles.flexion) * edgePoint.x
  const signedDeviation = Math.sign(angles.deviation) * edgePoint.y
  const swing = Math.hypot(signedFlexion, signedDeviation)
  const sideways = swing < 1e-12 ? 0 : Math.sin(swing) / swing
  out.set(Math.cos(swing), signedFlexion * sideways, signedDeviation * sideways)
  if (params.side === 'R') out.z = -out.z
  return out.applyQuaternion(params.hand)
}

/**
 * The hand turned the least so that the forearm is inside the wrist's range: a hand the arm cannot follow bends at the wrist only as far as a wrist does, and the rest of the turn is given up. Returns
 * `out` (the hand unchanged when the wrist is inside its range).
 */
export function limitHandToForearm(THREE: Three, params: WristParams, out: THREE_NS.Quaternion): THREE_NS.Quaternion {
  const { allowed, actual, inverse, turn } = scratchOf(THREE)
  wristAllowedForearm(THREE, params, allowed)
  actual.copy(params.forearm).normalize()
  out.copy(params.hand)
  if (allowed.dot(actual) > 1 - 1e-9) return out
  // in the hand's space, the turn that takes the allowed line onto the real forearm: applied to the hand, it leaves the real forearm where the allowed line was
  inverse.copy(params.hand).invert()
  return out.multiply(turn.setFromUnitVectors(allowed.applyQuaternion(inverse), actual.applyQuaternion(inverse)))
}

/** The bend of an elbow, radians: the angle between the upper arm (shoulder to elbow) and the forearm (elbow to wrist), 0 straight. */
export function elbowFlexionOf(shoulder: THREE_NS.Vector3, elbow: THREE_NS.Vector3, wrist: THREE_NS.Vector3): number {
  const ux = elbow.x - shoulder.x
  const uy = elbow.y - shoulder.y
  const uz = elbow.z - shoulder.z
  const fx = wrist.x - elbow.x
  const fy = wrist.y - elbow.y
  const fz = wrist.z - elbow.z
  const cos = (ux * fx + uy * fy + uz * fz) / (Math.hypot(ux, uy, uz) * Math.hypot(fx, fy, fz) || 1)
  return Math.acos(Math.max(-1, Math.min(1, cos)))
}
