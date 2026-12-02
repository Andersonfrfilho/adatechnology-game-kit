/**
 * A piece in a hand is a body like any other, pulled toward the hand by the hand's own strength: each step it is given the speed that brings it to where the hand holds
 * it, as far as `newtons` (with its weight to hold up) can change its speed in that step. What it meets answers to its real mass: a can taken from a shelf stops at the
 * shelf above, it does not throw the cabinet across the room, and a chair under a wardrobe does not lift the wardrobe faster than the arms could.
 */
import type { Quat, Vec3 } from '@adatechnology/game-destruction'

/** The most a hand pulls or lifts with (N): about 60 kg held up, the room's `maxCarry`. */
export const HOLD_NEWTONS = 600
/**
 * How fast (m/s²) a hand speeds up what it holds, besides holding its weight: a can moves in the hand as briskly as an arm swings, and pushes on what it meets with no
 * more than that can take (a 1.2 kg can, about 35 N: it does not shove a 50 kg pantry off its feet); a heavy thing takes the hand's whole strength.
 */
export const HOLD_ACCELERATION = 2 * 9.81

/** The force (N) a hand moves a held thing of `mass` kg with: its weight and `HOLD_ACCELERATION` on top, never more than the hand has (`newtons`). */
export const holdForceOf = (params: { readonly mass: number; readonly gravity: number; readonly newtons: number }): number =>
  Math.min(params.newtons, params.mass * (params.gravity + HOLD_ACCELERATION))

export type HoldDriveParams = {
  /** The body now: centre (x, y, z) then rotation (x, y, z, w), as `PhysicsWorld.readPose` writes it. */
  readonly pose: ArrayLike<number>
  /** The body's speeds now: linear (x, y, z) then angular (x, y, z), as `readVelocity` writes them. */
  readonly velocity: ArrayLike<number>
  /** Where the hand holds its centre, and how it holds it turned. */
  readonly target: Vec3
  readonly targetRotation: Quat
  /** The fixed step (s). */
  readonly step: number
  readonly mass: number
  /** Its half size along its longest side (m): the arm the hand turns it by. */
  readonly reach: number
  readonly gravity: number
  readonly newtons: number
}

export type HoldDrive = { readonly linear: Vec3; readonly angular: Vec3 }

/** Scales `change` down to `most` long at most. */
const capped = (change: Vec3, most: number): Vec3 => {
  const length = Math.hypot(change[0], change[1], change[2])
  if (length <= most || length === 0) return change
  const k = most / length
  return [change[0] * k, change[1] * k, change[2] * k]
}

/** The turn (axis times angle, rad) from rotation `from` to `to`, the short way round. */
export const turnBetween = (from: Quat, to: Quat): Vec3 => {
  // to * from⁻¹
  const [ax, ay, az, aw] = to
  const bx = -from[0], by = -from[1], bz = -from[2], bw = from[3]
  let x = aw * bx + ax * bw + ay * bz - az * by
  let y = aw * by - ax * bz + ay * bw + az * bx
  let z = aw * bz + ax * by - ay * bx + az * bw
  let w = aw * bw - ax * bx - ay * by - az * bz
  if (w < 0) [x, y, z, w] = [-x, -y, -z, -w]
  const s = Math.hypot(x, y, z)
  if (s < 1e-9) return [0, 0, 0]
  const angle = 2 * Math.atan2(s, w)
  return [(x / s) * angle, (y / s) * angle, (z / s) * angle]
}

/** The speeds to give the held body for this step: what reaches the hand in one step, changed by no more than the hand's strength can change them. */
export function holdDrive(params: HoldDriveParams): HoldDrive {
  const { pose, velocity, step, gravity } = params
  const mass = Math.max(params.mass, 1e-3)
  const most = (params.newtons / mass) * step
  // the hand's push this step: the speed that reaches the target, less the speed it has, plus the fall gravity adds in the step (the hand holds that up too)
  const wanted: Vec3 = [(params.target[0] - pose[0]!) / step - velocity[0]!, (params.target[1] - pose[1]!) / step - velocity[1]! + gravity * step, (params.target[2] - pose[2]!) / step - velocity[2]!]
  const push = capped(wanted, most)
  const turn = turnBetween([pose[3]!, pose[4]!, pose[5]!, pose[6]!], params.targetRotation)
  const twist = capped([turn[0] / step - velocity[3]!, turn[1] / step - velocity[4]!, turn[2] / step - velocity[5]!], (params.newtons / (mass * Math.max(params.reach, 0.05))) * step)
  return {
    linear: [velocity[0]! + push[0], velocity[1]! + push[1], velocity[2]! + push[2]],
    angular: [velocity[3]! + twist[0], velocity[4]! + twist[1], velocity[5]! + twist[2]],
  }
}
