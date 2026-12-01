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

/** The angles of a wrist, radians: flexion positive toward the palm (negative is extension), deviation positive toward the little finger (negative toward the thumb). */
export type WristAngles = { readonly flexion: number; readonly deviation: number }

/** A forearm (elbow to wrist, any length) and the hand at its end (game-contracts `HandPose` frame), for one side. */
export type WristParams = { readonly forearm: THREE_NS.Vector3; readonly hand: THREE_NS.Quaternion; readonly side: 'R' | 'L' }

/**
 * The wrist's angles for a forearm and a hand. The hand frame is game-contracts `HandPose`: x from the wrist to the knuckles, y the back of the hand, z the little-finger side of a right hand; a left
 * hand is the right one mirrored, so its z is the thumb side. With a straight wrist the forearm runs along the hand's +x.
 */
export function wristAnglesOf(THREE: Three, params: WristParams): WristAngles {
  const local = new THREE.Vector3().copy(params.forearm).applyQuaternion(new THREE.Quaternion().copy(params.hand).invert())
  const ulnar = params.side === 'R' ? -local.z : local.z
  return { flexion: Math.atan2(local.y, local.x), deviation: Math.atan2(ulnar, local.x) }
}

/** How far a wrist is toward the edge of its range: 1 on the edge of the ellipse the four limits make, less inside, more outside. */
export function wristReachOf(angles: WristAngles): number {
  const { wristFlexion, wristExtension, wristRadial, wristUlnar } = ARM_JOINT_LIMITS
  const flexion = angles.flexion / (angles.flexion >= 0 ? wristFlexion : wristExtension)
  const deviation = angles.deviation / (angles.deviation >= 0 ? wristUlnar : wristRadial)
  return Math.hypot(flexion, deviation)
}

/** Points tried on the edge of the wrist's range when looking for the allowed forearm nearest to a wanted one. */
const EDGE_STEPS = 72

/**
 * The direction nearest to the forearm that the wrist allows for the hand, unit length, in the forearm's space, into `out`: the forearm itself when the wrist is inside its range, else the
 * point of the edge of the range (the ellipse the four limits make) whose forearm makes the smallest angle with it.
 */
export function wristAllowedForearm(THREE: Three, params: WristParams, out: THREE_NS.Vector3): THREE_NS.Vector3 {
  const wanted = new THREE.Vector3().copy(params.forearm).normalize()
  if (wristReachOf(wristAnglesOf(THREE, params)) <= 1) return out.copy(wanted)
  const local = wanted.applyQuaternion(new THREE.Quaternion().copy(params.hand).invert())
  const { wristFlexion, wristExtension, wristRadial, wristUlnar } = ARM_JOINT_LIMITS
  const zSign = params.side === 'R' ? -1 : 1
  const candidate = new THREE.Vector3()
  let best = -Infinity
  for (let step = 0; step < EDGE_STEPS; step++) {
    const turn = (step / EDGE_STEPS) * Math.PI * 2
    const cos = Math.cos(turn)
    const sin = Math.sin(turn)
    const flexion = cos * (cos >= 0 ? wristFlexion : wristExtension)
    const deviation = sin * (sin >= 0 ? wristUlnar : wristRadial)
    candidate.set(1, Math.tan(flexion), zSign * Math.tan(deviation)).normalize()
    const dot = candidate.dot(local)
    if (dot > best) {
      best = dot
      out.copy(candidate)
    }
  }
  return out.applyQuaternion(params.hand)
}

/**
 * The hand turned the least so that the forearm is inside the wrist's range: a hand the arm cannot follow bends at the wrist only as far as a wrist does, and the rest of the turn is given up. Returns
 * `out` (the hand unchanged when the wrist is inside its range).
 */
export function limitHandToForearm(THREE: Three, params: WristParams, out: THREE_NS.Quaternion): THREE_NS.Quaternion {
  out.copy(params.hand)
  const allowed = wristAllowedForearm(THREE, params, new THREE.Vector3())
  const actual = new THREE.Vector3().copy(params.forearm).normalize()
  if (allowed.dot(actual) > 1 - 1e-9) return out
  // in the hand's space, the turn that takes the allowed line onto the real forearm: applied to the hand, it leaves the real forearm where the allowed line was
  const inverse = new THREE.Quaternion().copy(params.hand).invert()
  return out.multiply(new THREE.Quaternion().setFromUnitVectors(allowed.applyQuaternion(inverse), actual.applyQuaternion(inverse)))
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
