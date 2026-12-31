import type { Side } from './joints'
import { solveInto } from './planted-kick'
import { createPose, createPosedSkeleton, multiply, poseJoints } from './skeleton'
import type { PosedSkeleton, Skeleton } from './skeleton'

/**
 * A leg asked for a foot it has no joints for: the closed form of `createPlantedLegs` keeps the foot's own way whatever the hip and the ankle bear, and the skeleton cuts what they do not, so the foot came to be drawn up to
 * 78 cm from its place and, as the knee swung round to the other side of it, crossed 0.43 m in one frame (measured: a jab at a body lying, the rear foot still on its way under the body). Here the joints come first: the
 * angles inside their ranges that leave the ball nearest to its place and, less, the foot nearest to its way. Damped least squares on the six angles, from those of the frame before: the leg stays on the side it is.
 */

const DEG = Math.PI / 180
/** The knee is not folded past this, degrees (`createPlantedLegs` says the same). */
export const KNEE_MAX = 131
/** What a radian of the foot off its way costs, metres of the ball off its place; and a joint past its range, metres for the whole range. CHOSEN. */
const TURN_COST = 0.06
const RANGE_COST = 2
/** How softly that cost comes in about the end of the range, a share of it: with a corner there the solve stops at it in place of going along it. */
const SOFTNESS = 0.004
const pastOf = (share: number): number => RANGE_COST * (share + Math.sqrt(share * share + SOFTNESS * SOFTNESS)) / 2
/** The steps a frame takes, and the ones with no frame before to go on from. */
const PASSES = 8
const FIRST_PASSES = 30
/** The step of the numeric slope, degrees; the damping, in the squares of metres a degree. */
const PROBE = 0.05
const DAMPING = 1e-9
const ANGLES = 6
const ROWS = 10
/** A step that does not help is tried this many times shorter, and one that gains less than this (square metres) is the last. */
const TRIES = 10
const STALLED = 1e-10

export type LegWithin = {
  /**
   * Lays the leg of `pose` inside its joints under the pelvis posed in `now`: its ball as near as it gets to where `base` has it, its foot to the way `base` has it with the heel `heel` up and turned `pivot` on
   * the ball (radians). From the frame before (`keep`), or with none from the angles `pose` has.
   */
  lay(pose: Float64Array, base: PosedSkeleton, now: PosedSkeleton, heel: number, pivot: number): void
  /** The leg of `pose` is the one drawn this frame: the next goes on from it. */
  keep(pose: Float64Array): void
  /** Nothing of the frame before holds. */
  forget(): void
}

export const createLegWithin = (skeleton: Skeleton, side: Side): LegWithin => {
  const { slot, min, max } = skeleton
  const [hip, knee, ankle, toes] = [skeleton.index.get(`hip${side}`)!, skeleton.index.get(`knee${side}`)!, skeleton.index.get(`ankle${side}`)!, skeleton.index.get(`toes${side}`)!]
  const chain = Int32Array.of(hip, knee, ankle, toes)
  const pelvis = skeleton.parent[hip]!
  const slots = Int32Array.of(slot[hip]!, slot[hip]! + 1, slot[hip]! + 2, slot[knee]!, slot[ankle]!, slot[ankle]! + 1)
  /** The same joints with no end to them: the solve feels past a range it is at the end of (cut there, the slope would be none), and `RANGE_COST` brings it back. */
  const free: Skeleton = { ...skeleton, min: new Float64Array(min.length).fill(-Infinity), max: new Float64Array(max.length).fill(Infinity) }
  const posed = createPosedSkeleton(skeleton)
  const work = createPose(skeleton)
  const last = new Float64Array(ANGLES)
  let kept = false
  const asked = new Float64Array(4), pitch = new Float64Array(4), yaw = new Float64Array(4), level = new Float64Array(4), off = new Float64Array(4)
  const ball = new Float64Array(3)
  const found = new Float64Array(ROWS), probed = new Float64Array(ROWS), jacobian = new Float64Array(ROWS * ANGLES)
  const hessian = new Float64Array(ANGLES * ANGLES), normal = new Float64Array(ANGLES * ANGLES), downhill = new Float64Array(ANGLES), step = new Float64Array(ANGLES), from = new Float64Array(ANGLES)
  /** `off` = the turn from the foot's way in `way` to the foot of `posed`. */
  const readOff = (way: Float64Array): void => {
    for (let k = 0; k < 3; k++) pitch[k] = -way[k]!
    pitch[3] = way[3]!
    multiply(off, pitch, 0, posed.orientation, ankle * 4, 0)
    if (off[3]! < 0) for (let k = 0; k < 4; k++) off[k] = -off[k]!
  }
  const pastCone = (j: number, a: number, b: number): number => {
    const ra = a / (a >= 0 ? max[j * 3]! : min[j * 3]!), rb = b / (b >= 0 ? max[j * 3 + 1]! : min[j * 3 + 1]!)
    return Math.sqrt(ra * ra + rb * rb) - 1
  }
  /** What the angles in `work` leave, into `out`. */
  const read = (out: Float64Array): void => {
    poseJoints(free, work, posed, chain, 0, chain.length)
    for (let k = 0; k < 3; k++) out[k] = posed.position[toes * 3 + k]! - ball[k]!
    readOff(asked)
    for (let k = 0; k < 3; k++) out[3 + k] = 2 * TURN_COST * off[k]!
    const twist = work[slots[2]!]!, bend = work[slots[3]!]!
    out[6] = pastOf(pastCone(hip, work[slots[0]!]!, work[slots[1]!]!))
    out[7] = pastOf(twist / (twist >= 0 ? max[hip * 3 + 2]! : min[hip * 3 + 2]!) - 1)
    out[8] = pastOf(Math.max(bend / KNEE_MAX - 1, -bend / KNEE_MAX))
    out[9] = pastOf(pastCone(ankle, work[slots[4]!]!, work[slots[5]!]!))
  }
  const squares = (rows: Float64Array): number => {
    let sum = 0
    for (let r = 0; r < ROWS; r++) sum += rows[r]! * rows[r]!
    return sum
  }
  const solve = (passes: number): void => {
    read(found)
    let cost = squares(found)
    let damping = DAMPING
    for (let pass = 0; pass < passes; pass++) {
      for (let c = 0; c < ANGLES; c++) {
        const at = slots[c]!, was = work[at]!
        work[at] = was + PROBE
        read(probed)
        work[at] = was
        for (let r = 0; r < ROWS; r++) jacobian[r * ANGLES + c] = (probed[r]! - found[r]!) / PROBE
      }
      for (let i = 0; i < ANGLES; i++) {
        let sum = 0
        for (let r = 0; r < ROWS; r++) sum -= jacobian[r * ANGLES + i]! * found[r]!
        downhill[i] = sum
        from[i] = work[slots[i]!]!
        for (let j = 0; j < ANGLES; j++) {
          let product = 0
          for (let r = 0; r < ROWS; r++) product += jacobian[r * ANGLES + i]! * jacobian[r * ANGLES + j]!
          hessian[i * ANGLES + j] = product
        }
      }
      let gained = 0
      for (let tries = 0; tries < TRIES; tries++) {
        normal.set(hessian)
        for (let i = 0; i < ANGLES; i++) normal[i * ANGLES + i] = normal[i * ANGLES + i]! + damping
        step.set(downhill)
        solveInto(normal, step, ANGLES)
        for (let i = 0; i < ANGLES; i++) work[slots[i]!] = from[i]! + step[i]!
        read(probed)
        const now = squares(probed)
        if (now < cost) {
          gained = cost - now
          cost = now
          found.set(probed)
          damping = Math.max(DAMPING, damping / 10)
          break
        }
        for (let i = 0; i < ANGLES; i++) work[slots[i]!] = from[i]!
        damping *= 10
      }
      if (gained < STALLED) break
    }
  }
  return {
    lay(pose, base, now, heel, pivot) {
      work.set(pose)
      for (let k = 0; k < 3; k++) {
        ball[k] = base.position[toes * 3 + k]!
        posed.position[pelvis * 3 + k] = now.position[pelvis * 3 + k]!
      }
      for (let k = 0; k < 4; k++) posed.orientation[pelvis * 4 + k] = now.orientation[pelvis * 4 + k]!
      yaw[1] = Math.sin(pivot / 2)
      yaw[3] = Math.cos(pivot / 2)
      multiply(level, yaw, 0, base.orientation, ankle * 4, 0)
      pitch.fill(0)
      pitch[0] = Math.sin(heel / 2)
      pitch[3] = Math.cos(heel / 2)
      multiply(asked, level, 0, pitch, 0, 0)
      if (kept) for (let k = 0; k < ANGLES; k++) work[slots[k]!] = last[k]!
      solve(kept ? PASSES : FIRST_PASSES)
      // the toes stay as level as `base` has them: by what the foot is pitched from there
      poseJoints(skeleton, work, posed, chain, 0, chain.length)
      readOff(level)
      const lifted = (2 * Math.atan2(off[0]!, off[3]!)) / DEG
      for (let k = 0; k < ANGLES; k++) pose[slots[k]!] = posed.angles[slots[k]!]!
      pose[slot[toes]!] = Math.max(min[toes * 3]!, Math.min(max[toes * 3]!, base.angles[slot[toes]!]! + lifted))
    },
    keep(pose) {
      for (let k = 0; k < ANGLES; k++) last[k] = pose[slots[k]!]!
      kept = true
    },
    forget() {
      kept = false
    },
  }
}
