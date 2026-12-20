import { createArmIk } from './arm-ik'
import type { ArmIk } from './arm-ik'
import type { Side } from './joints'
import { createPosedSkeleton, poseSkeleton } from './skeleton'
import type { PosedSkeleton, Skeleton } from './skeleton'

/**
 * The arm of a strike taken from its clip's way to an aim (any body that throws a blow: the player's and the bodies standing about, one implementation): the knuckles go where the clip has
 * them plus `weight` of the way from the clip's knuckles at the contact to the aim, never farther from the shoulder than the arm reaches, and the arm's inverse kinematics (`createArmIk`) finds
 * the arm that puts them there, the clip's fist turned onto the line it is now thrown along. Past the arm's reach the arm points there, straight, and stops short. Made once per arm.
 */

/** The solves a frame, and the miss of the knuckles (metres) that ends them sooner. */
const AIM_PASSES = 4
const AIM_TOLERANCE = 0.002

/** How far to the side of the chest's front an aim is taken (degrees, either way, in the floor plane): past it the blow goes straight ahead, never round the body. */
export const STRIKE_AIM_CONE = 60

/**
 * The aim kept inside the cone in front of the chest (`cone` degrees either side of straight ahead, the body's frame, +z forward): inside it, the aim itself; outside, the same height and
 * distance on the floor straight ahead. Written to `out`; answers whether the aim was moved.
 */
export const aimInConeOf = (aim: ArrayLike<number>, out: Float64Array, cone: number = STRIKE_AIM_CONE): boolean => {
  const x = aim[0]!
  const z = aim[2]!
  out[0] = x
  out[1] = aim[1]!
  out[2] = z
  if (Math.abs(Math.atan2(x, z)) * (180 / Math.PI) <= cone) return false
  out[0] = 0
  out[2] = Math.hypot(x, z)
  return true
}

export type StrikeArm = {
  readonly side: Side
  /** How far the knuckles go from the shoulder at most (metres): the arm straight, as the reference pose holds it, a hair short so the elbow keeps a trace of its bend. */
  readonly reach: number
  /**
   * Takes the arm of `pose` (the clip's, the body stood by `stand`) toward `aim` (the body's own frame as it stands: its root's place and turn taken off), `weight` of the way from the clip's
   * knuckles at the contact (`contactKnuckle`, the same frame) to it. Answers how far the knuckles stopped from where they were asked to go (metres): 0 within reach and range.
   */
  aim(pose: Float64Array, stand: boolean | 'airborne', aim: ArrayLike<number>, weight: number, contactKnuckle: ArrayLike<number>): number
  /** Where the knuckles are after the last `aim` (the body's frame as it stands). */
  readonly knuckle: Float64Array
  /** Forgets the last solution (a new strike). */
  reset(): void
}

export const createStrikeArm = (skeleton: Skeleton, side: Side): StrikeArm => {
  const posed: PosedSkeleton = createPosedSkeleton(skeleton)
  const free: PosedSkeleton = createPosedSkeleton(skeleton)
  const ik: ArmIk = createArmIk(skeleton, side)
  const knuckle = skeleton.index.get(`middleMCP${side}`)! * 3
  const wrist = skeleton.index.get(`wrist${side}`)! * 3
  const shoulder = skeleton.index.get(`shoulder${side}`)! * 3
  const r = skeleton.reference
  const reach = 0.99 * Math.hypot(r[knuckle]! - r[shoulder]!, r[knuckle + 1]! - r[shoulder + 1]!, r[knuckle + 2]! - r[shoulder + 2]!)
  const wanted = new Float64Array(3)
  const wristAt = new Float64Array(3)
  const wristTurn = new Float64Array(4)
  const at = new Float64Array(3)
  const inCone = new Float64Array(3)
  return {
    side,
    reach,
    knuckle: at,
    reset: () => ik.reset(),
    aim(pose, stand, wide, weight, contactKnuckle) {
      // an aim beside or behind the body is not followed by the arm (it would cross the body's own trunk): the blow goes straight ahead
      aimInConeOf(wide, inCone)
      const aim = inCone
      poseSkeleton(skeleton, pose, posed, stand)
      poseSkeleton(skeleton, pose, free, false)
      // the solve is the skeleton's own frame, its root where the pose puts it: the two differ by a lift
      const lift = posed.position[1]! - free.position[1]!
      const p = posed.position
      // where the clip has the knuckles now, moved by the share of the way from the clip's knuckles at the contact to the aim
      let kx = p[knuckle]! + weight * (aim[0]! - contactKnuckle[0]!)
      let ky = p[knuckle + 1]! + weight * (aim[1]! - contactKnuckle[1]!)
      let kz = p[knuckle + 2]! + weight * (aim[2]! - contactKnuckle[2]!)
      wanted[0] = kx
      wanted[1] = ky
      wanted[2] = kz
      // never past the arm's reach: an aim out of it is pointed at, the arm straight
      const ox = kx - p[shoulder]!, oy = ky - p[shoulder + 1]!, oz = kz - p[shoulder + 2]!
      const out = Math.hypot(ox, oy, oz)
      if (out > reach) {
        kx = p[shoulder]! + (ox * reach) / out
        ky = p[shoulder + 1]! + (oy * reach) / out
        kz = p[shoulder + 2]! + (oz * reach) / out
      }
      // the fist turned with the line it is thrown along: the turn that takes the clip's shoulder-to-knuckles line onto the aimed one, laid on the clip's hand (a fist aimed higher or lower
      // keeps its knuckles first; the clip's turn alone would bend the wrist past its range and the arm would stop short to spare it)
      const ux = p[knuckle]! - p[shoulder]!, uy = p[knuckle + 1]! - p[shoulder + 1]!, uz = p[knuckle + 2]! - p[shoulder + 2]!
      const vx = kx - p[shoulder]!, vy = ky - p[shoulder + 1]!, vz = kz - p[shoulder + 2]!
      const lu = Math.hypot(ux, uy, uz)
      const lv = Math.hypot(vx, vy, vz)
      // the shortest turn from u to v as a unit quaternion: (u x v, |u||v| + u.v), normalised
      let qx = uy * vz - uz * vy, qy = uz * vx - ux * vz, qz = ux * vy - uy * vx
      let qw = lu * lv + ux * vx + uy * vy + uz * vz
      const lq = Math.hypot(qx, qy, qz, qw)
      if (lq > 1e-9) {
        qx /= lq; qy /= lq; qz /= lq; qw /= lq
      } else {
        qx = 0; qy = 0; qz = 0; qw = 1
      }
      // the hand's offset from the wrist to the knuckles, turned the same way: the wrist goes where it puts the knuckles there, in the solve's frame
      const hx = p[knuckle]! - p[wrist]!, hy = p[knuckle + 1]! - p[wrist + 1]!, hz = p[knuckle + 2]! - p[wrist + 2]!
      const tx = 2 * (qy * hz - qz * hy), ty = 2 * (qz * hx - qx * hz), tz = 2 * (qx * hy - qy * hx)
      wristAt[0] = kx - (hx + qw * tx + qy * tz - qz * ty)
      wristAt[1] = ky - (hy + qw * ty + qz * tx - qx * tz) - lift
      wristAt[2] = kz - (hz + qw * tz + qx * ty - qy * tx)
      const w4 = (wrist / 3) * 4
      const cx = posed.orientation[w4]!, cy = posed.orientation[w4 + 1]!, cz = posed.orientation[w4 + 2]!, cw = posed.orientation[w4 + 3]!
      wristTurn[0] = qw * cx + qx * cw + qy * cz - qz * cy
      wristTurn[1] = qw * cy - qx * cz + qy * cw + qz * cx
      wristTurn[2] = qw * cz + qx * cy - qy * cx + qz * cw
      wristTurn[3] = qw * cw - qx * cx - qy * cy - qz * cz
      // the wrist's turn binds before its place (its ranges): where the hand then ends the knuckles miss by its turn's error, so the wrist is moved by the miss and solved again
      for (let pass = 0; pass < AIM_PASSES; pass++) {
        ik.solve(pose, wristAt, wristTurn)
        poseSkeleton(skeleton, pose, posed, stand)
        const ex = kx - posed.position[knuckle]!, ey = ky - posed.position[knuckle + 1]!, ez = kz - posed.position[knuckle + 2]!
        if (Math.hypot(ex, ey, ez) < AIM_TOLERANCE) break
        wristAt[0] = wristAt[0]! + ex
        wristAt[1] = wristAt[1]! + ey
        wristAt[2] = wristAt[2]! + ez
      }
      at[0] = posed.position[knuckle]!
      at[1] = posed.position[knuckle + 1]!
      at[2] = posed.position[knuckle + 2]!
      return Math.hypot(at[0] - wanted[0]!, at[1] - wanted[1]!, at[2] - wanted[2]!)
    },
  }
}
