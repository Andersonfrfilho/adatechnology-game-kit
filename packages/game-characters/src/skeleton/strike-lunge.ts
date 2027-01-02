import type { Side } from './joints'
import { createPosedSkeleton, poseJoints, poseSkeleton, poseSlot } from './skeleton'
import type { PosedSkeleton, Skeleton } from './skeleton'
import type { StepFrame } from './strike-step'
import { createPlantedLegs } from './strike-stoop'

/**
 * The legs and the hips behind a blow struck with both hands on something long: the foot behind passes ahead with the blow while the other one stands and turns on its ball, the pelvis goes round and
 * onto the leg that lands, and all of it comes back. It knows no weapon: who strikes says how far each part is on its way.
 */
export type LungeShares = {
  /** How much of the aim's rise the trunk and the head leave for it, 0..1. */
  readonly level?: number
  /** The pelvis: turned about the vertical (radians, positive with the body's right side ahead), taken along the way of the blow and down, metres. */
  readonly turn: number
  readonly ahead: number
  readonly drop: number
  /** The foot behind: how far it passes, metres, how much of that it has gone, 0..1, and how much of the way back. */
  readonly stride: number
  readonly out: number
  readonly back: number
  /** How much of its way to under the body the standing foot has gone, 0..1: it follows after the blow, when something moved the body. */
  readonly follow: number
  /** The foot behind has its knee on the floor: no foot steps, and the pelvis goes round and ahead over that knee, as high as the thigh has it. */
  readonly kneels?: boolean
}

/** How high a foot goes at the middle of its step, metres, and the one that only follows, a few centimetres. */
const LIFT = 0.07, LIFT_TO_FOLLOW = 0.03
/**
 * The heel comes up, radians, as the hip gets this much farther ahead of the ball of the foot than the pose has it, metres. Left to what the ankle lacks, it came up all at once: with the leg nearly
 * straight, the first of it bends the knee and the ankle then lacks more.
 */
const HEEL_UP = (30 * Math.PI) / 180, HEEL_OVER = 0.15
/** The foot that passes goes round the one that stands, and comes down to its own side, metres. */
const ROUND = 0.05, WIDE = 0.07
/** A foot nearer than this to its place does not step to it, metres. */
const NEAR = 0.015
/** The share of the turn of the hips each foot goes round with, on its ball: the one that passes lands toward what is struck. */
const PIVOT = { stands: 0.45, passes: 0.85 } as const
/** The pelvis goes down for legs that do not get to their feet by this at most, metres, found in this many halvings. */
const LOWER_MOST = 0.1
const LOWER_PASSES = 7
const LOWER_STEP = 0.02
/** Where that is not enough the standing foot is taken along, no farther than the legs ask, found in this many halvings. */
const ALONG_PASSES = 10

const smooth = (share: number): number => share * share * (3 - 2 * share)
/** It leaves the floor and comes down without a speed: the knee of a straight leg goes by the root of how high the foot is. */
const lifted = (share: number): number => Math.max(0, Math.sin(Math.PI * share)) ** 1.5

export type StrikeLunge = {
  /**
   * Lays the legs and the pelvis on `pose`, `posed` as it stands before and after; `frame`: where the body stands (its front +z turned by the yaw), `way`: the way of the blow over the floor in the
   * body's own space (a unit vector), `rear`: the foot that passes. The feet are kept where they were in the world at the first call.
   */
  lay(pose: Float64Array, posed: PosedSkeleton, frame: StepFrame, way: readonly [number, number], rear: Side, lunge: LungeShares): void
  /** The blow is over: the next one starts from where the feet are then. */
  end(): void
}

export const createStrikeLunge = (skeleton: Skeleton): StrikeLunge => {
  const joint = (id: string): number => skeleton.index.get(id)!
  const toes = [joint('toesL'), joint('toesR')] as const
  const pelvis = joint('pelvis')
  const twist = poseSlot(skeleton, 'pelvis', 'twist')
  const hips = Int32Array.of(pelvis, joint('hipL'), joint('hipR'))
  const knees = [joint('kneeL'), joint('kneeR')] as const
  const plantLegs = createPlantedLegs(skeleton)
  const base = createPosedSkeleton(skeleton)
  const now = createPosedSkeleton(skeleton)
  const raise = new Float64Array(2), pivot = new Float64Array(2)
  /** How far along the way of the blow the pose has each hip ahead of the ball of its foot, metres. */
  const over = new Float64Array(2)
  /** The place under the body of the foot that stands, in the body's own space: x and z. */
  const under = new Float64Array(2)
  /** Each foot over the floor, world: where it stood at the start, and where the one that passes came down. */
  const stood = new Float64Array(4), landed = new Float64Array(2)
  let active = false
  /** How far the pelvis went down for the legs in the frame before, metres. */
  let kept = 0
  return {
    lay(pose, posed, frame, way, rear, { turn, ahead, drop, stride, out, back, follow, kneels }) {
      const c = Math.cos(frame.yaw), s = Math.sin(frame.yaw)
      const passes = rear === 'L' ? 0 : 1
      poseSkeleton(skeleton, pose, base, false)
      for (let k = 0; k < 2; k++) {
        const at = toes[k]! * 3, hip = hips[1 + k]! * 3
        const x = base.position[at]!, z = base.position[at + 2]!
        over[k] = (base.position[hip]! - x) * way[0] + (base.position[hip + 2]! - z) * way[1]
        // its own place under the body, world
        const ownX = frame.x + x * c + z * s, ownZ = frame.z - x * s + z * c
        if (!active) {
          stood[k * 2] = ownX
          stood[k * 2 + 1] = ownZ
        }
        let toX = stood[k * 2]!, toZ = stood[k * 2 + 1]!
        if (k !== passes) {
          under[0] = x
          under[1] = z
        }
        if (k === passes) {
          const gone = smooth(out)
          // along the way of the blow, and across it to the foot's own side (the body's left is +x)
          const across = (WIDE * gone + ROUND * Math.sin(Math.PI * out)) * (passes === 0 ? 1 : -1)
          const x = way[0] * stride + way[1] * across, z = way[1] * stride - way[0] * across
          const aheadX = ownX + x * c + z * s, aheadZ = ownZ + z * c - x * s
          if (back <= 0) {
            landed[0] = toX += (aheadX - toX) * gone
            landed[1] = toZ += (aheadZ - toZ) * gone
          } else {
            toX = landed[0]! + (ownX - landed[0]!) * smooth(back)
            toZ = landed[1]! + (ownZ - landed[1]!) * smooth(back)
          }
          base.position[at + 1] = base.position[at + 1]! + lifted(back > 0 ? back : out) * LIFT
        } else if (follow > 0) {
          const far = Math.hypot(ownX - toX, ownZ - toZ)
          toX += (ownX - toX) * smooth(follow)
          toZ += (ownZ - toZ) * smooth(follow)
          if (far > NEAR) base.position[at + 1] = base.position[at + 1]! + lifted(follow) * LIFT_TO_FOLLOW
        }
        const dx = toX - frame.x, dz = toZ - frame.z
        base.position[at] = dx * c - dz * s
        base.position[at + 2] = dx * s + dz * c
      }
      active = true
      pivot[passes] = turn * PIVOT.passes
      pivot[1 - passes] = turn * PIVOT.stands
      pose[0] = pose[0]! + way[0] * ahead
      pose[2] = pose[2]! + way[1] * ahead
      pose[twist] = pose[twist]! + (turn * 180) / Math.PI
      if (kneels) {
        pivot[0] = pivot[1] = 0
        const knee = knees[passes]! * 3, hip = hips[1 + passes]! * 3
        const long = Math.hypot(base.position[knee]! - base.position[hip]!, base.position[knee + 1]! - base.position[hip + 1]!, base.position[knee + 2]! - base.position[hip + 2]!)
        poseJoints(skeleton, pose, now, hips, 0, hips.length)
        const off = Math.hypot(base.position[knee]! - now.position[hip]!, base.position[knee + 2]! - now.position[hip + 2]!)
        pose[1] = pose[1]! + base.position[knee + 1]! + Math.sqrt(Math.max(0, long * long - off * off)) - now.position[hip + 1]!
      }
      raise[0] = raise[1] = 0
      const height = pose[1]! - drop
      const lowered = (lower: number, only = -1): number => {
        pose[1] = height - lower
        poseJoints(skeleton, pose, now, hips, 0, hips.length)
        return plantLegs(pose, base, now, raise, pivot, only)
      }
      const lacks = lowered(0) > 0
      let high = lacks ? LOWER_MOST : 0
      // a hip turned far has less to give the lower the pelvis is: what all of the way does not do, some of it may
      if (lacks && !kneels && lowered(high) > 0) for (high = LOWER_STEP; high < LOWER_MOST && lowered(high) > 0;) high += LOWER_STEP
      if (high < LOWER_MOST || lowered(high) <= 0) {
        let low = high < LOWER_MOST ? Math.max(0, high - LOWER_STEP) : 0
        for (let pass = 0; pass < LOWER_PASSES && lacks; pass++) {
          const middle = (low + high) / 2
          if (lowered(middle) > 0) low = middle
          else high = middle
        }
        lowered(high)
        kept = high
      } else if (!kneels) {
        const ball = toes[1 - passes]! * 3, fromX = base.position[ball]!, fromZ = base.position[ball + 2]!
        let low = 0
        high = lowered(kept, 1 - passes) > 0 ? 1 : 0
        for (let pass = 0; pass <= ALONG_PASSES && high > 0; pass++) {
          const along = pass < ALONG_PASSES ? (low + high) / 2 : high
          base.position[ball] = fromX + (under[0]! - fromX) * along
          base.position[ball + 2] = fromZ + (under[1]! - fromZ) * along
          if (lowered(kept, 1 - passes) > 0) low = along
          else high = along
        }
        lowered(kept)
        // it stands there from now on
        stood[(1 - passes) * 2] = frame.x + base.position[ball]! * c + base.position[ball + 2]! * s
        stood[(1 - passes) * 2 + 1] = frame.z - base.position[ball]! * s + base.position[ball + 2]! * c
      } else lowered(0)
      // the height is found with the heels as low as they go; then they come up
      if (!kneels) {
        for (let k = 0; k < 2; k++) {
          const ball = toes[k]! * 3, hip = hips[1 + k]! * 3
          const ahead = (now.position[hip]! - base.position[ball]!) * way[0] + (now.position[hip + 2]! - base.position[ball + 2]!) * way[1]
          raise[k] = HEEL_UP * smooth(Math.max(0, Math.min(1, (ahead - over[k]!) / HEEL_OVER)))
        }
        plantLegs(pose, base, now, raise, pivot)
      }
      poseSkeleton(skeleton, pose, posed, false)
    },
    end() {
      active = false
      kept = 0
    },
  }
}
