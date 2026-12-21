import { stepKnock } from '@adatechnology/game-contracts'
import type { Knock } from '@adatechnology/game-contracts'

import { compileSequence, samplePose } from '../skeleton/demo-sequences'
import type { CompiledSequence } from '../skeleton/demo-sequences'
import type { FallPlan } from '../skeleton/falls'
import { groundAnimationsOf, groundOf, placeGroundFrame } from '../skeleton/ground/clips'
import type { GroundAnimation } from '../skeleton/ground/clips'
import { createPose, createPosedSkeleton, poseSkeleton } from '../skeleton/skeleton'
import type { PosedSkeleton, Skeleton } from '../skeleton/skeleton'
import { placeTurned } from './active-fall'

/**
 * The fall of a body left out of the physics (prototype `poc/queda-fisica`: only the bodies nearest the camera are dolls): the ground clips of `fallOf` played where the body stands, down at the
 * plan's rate, lying `plan.lie` seconds, then up. A blast's knock (`knockOf`) carries the body over the floor as the kit moves a knocked body (`stepKnock`: flying, landing, sliding). No physics.
 */

export type ClipFallState = 'falling' | 'lying' | 'rising' | 'standing'

export type ClipFall = {
  readonly state: ClipFallState
  /** Where the body is now (x, z), moved by the knock. */
  readonly at: readonly [number, number]
  /** Before each fixed step (`h` seconds). */
  beforeStep(h: number): void
  pose(out: PosedSkeleton): void
}

const COMPILED = new WeakMap<Skeleton, Map<string, { readonly animation: GroundAnimation; readonly compiled: CompiledSequence }>>()
/** A ground clip of a body compiled once (its keys must be there: solved, or seeded by a worker, `fallReady`). */
const clipOf = (skeleton: Skeleton, id: string): { readonly animation: GroundAnimation; readonly compiled: CompiledSequence } => {
  let clips = COMPILED.get(skeleton)
  if (!clips) COMPILED.set(skeleton, (clips = new Map()))
  let clip = clips.get(id)
  if (!clip) {
    const animation = groundAnimationsOf(skeleton).find((a) => a.id === id)
    if (!animation) throw new Error(`clip fall: no ground clip ${id}`)
    clip = { animation, compiled: compileSequence(skeleton, animation) }
    clips.set(id, clip)
  }
  return clip
}

/**
 * `plan` played for a body standing at `at` facing `heading` (radians about +y); `knock` carries it, `stays` keeps it down (dead or out). `blocked` says whether a body
 * at (x, z) would be inside something solid (the host asks its physics): a knock that would carry it in stops where it was, and slides no more.
 */
export const createClipFall = (params: {
  readonly skeleton: Skeleton
  readonly at: readonly [number, number]
  readonly heading: number
  readonly plan: FallPlan
  readonly knock?: Knock
  readonly stays?: boolean
  readonly blocked?: (x: number, z: number) => boolean
}): ClipFall => {
  const { skeleton, heading, plan, knock } = params
  const down = clipOf(skeleton, plan.down)
  const up = clipOf(skeleton, plan.up)
  const pose = createPose(skeleton)
  const local = createPosedSkeleton(skeleton)
  const volume = groundOf(skeleton).volume
  const where = { x: params.at[0], y: 0, z: params.at[1] }
  const at: [number, number] = [where.x, where.z]
  let state: ClipFallState = 'falling'
  let t = 0
  return {
    get state() {
      return state
    },
    at,
    beforeStep(h) {
      t += h
      if (knock) {
        const x = where.x
        const z = where.z
        stepKnock(knock, where, h, () => 0, !params.stays)
        if ((where.x !== x || where.z !== z) && params.blocked?.(where.x, where.z)) {
          where.x = x
          where.z = z
          knock.velocity[0] = 0
          knock.velocity[2] = 0
        }
        at[0] = where.x
        at[1] = where.z
      }
      if (state === 'falling' && t * plan.rate >= down.animation.duration) {
        state = 'lying'
        t = 0
      } else if (state === 'lying' && t >= plan.lie && !params.stays) {
        state = 'rising'
        t = 0
      } else if (state === 'rising' && t >= up.animation.duration) state = 'standing'
    },
    pose(out) {
      const clip = state === 'falling' || state === 'lying' ? down : up
      const time = state === 'falling' ? t * plan.rate : state === 'lying' ? down.animation.duration : state === 'rising' ? t : up.animation.duration
      const u = Math.min(time, clip.animation.duration - 1e-6)
      samplePose(clip.compiled, u, pose)
      poseSkeleton(skeleton, pose, local, false)
      placeGroundFrame(volume, clip.animation, u, local)
      placeTurned(local, skeleton.count, heading, [0, 0, 0], at, out)
    },
  }
}
