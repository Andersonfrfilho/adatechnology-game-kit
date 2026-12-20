import { compileSequence, samplePose } from './demo-sequences'
import { groundAnimationsOf, groundKeysReady, groundOf, placeGroundFrame } from './ground/clips'
import type { GroundAnimation } from './ground/clips'
import { createPose, createPosedSkeleton, poseSkeleton } from './skeleton'
import type { Skeleton } from './skeleton'

/**
 * Falls and staggers (owner, 2026-12-19), one contract for every cause that takes a body off its feet: a sweep (`sweep`, made now), a shove (`shove`: off balance backwards or to a side), a
 * knockout (`knockout`: limp, nothing breaks the fall) and a bump (`bump`: shoulder against shoulder walking or running). `fallOf` answers how a body goes down and gets up (the ground clips it
 * plays, the rate of the way down, how long it lies); `staggerOf` answers the stumble a body recovers from (a small force, a lucky sweep). A cause not made yet answers null: the caller keeps the
 * body on its feet. Plain data and the body's own ground clips (`skeleton/ground`); no drawing.
 *
 * The fall is held to motion capture (only the numbers are kept): CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu), trials 90_17 and 90_18: the pelvis under 45 % of the standing
 * height (the stature) about 0.27 s after the body leaves its feet.
 */

/** What takes a body off its feet. */
export type FallCause = 'sweep' | 'shove' | 'knockout' | 'bump'
/** The causes `fallOf` and `staggerOf` make now (the others are the contract's, still to be made: they answer null). */
export const FALL_CAUSES_MADE: readonly FallCause[] = ['sweep']

/**
 * A fall or a stagger asked for: the way the body is thrown (`direction`, x and z of the body's own frame: +x its left, +z its front; not normalised), the `cause`, and its `energy` (0 to 1: how
 * hard; a shove or a bump below a cause's threshold staggers instead of felling, when those causes are made).
 */
export type FallRequest = { readonly direction: readonly [number, number]; readonly cause: FallCause; readonly energy: number }

/** The numbers measured for a fall (CMU 90_17, 90_18): the pelvis under `pelvisBelow` of the stature `within` seconds after the body leaves its feet. */
export const FALL_MEASURED = { pelvisBelow: 0.45, within: 0.27 } as const

/** The ground clips a fall plays: down onto the floor, then up again (`skeleton/ground`: `lie_down` face first, `get_up`). The ground clips have no backward fall yet: every fall goes face first. */
export const FALL_CLIPS = { down: 'lie_down', up: 'get_up' } as const

/** Seconds a felled body lies before it gets up (declared: long enough to read as down, short enough not to stall a fight). */
export const FALL_LIE = 1.2

/**
 * How a body goes down and gets up: the clip it falls with played at `rate` (its own time over the measured fall), the seconds it lies (`lie`), the clip it gets up with at its own pace, and the
 * request it answers.
 */
export type FallPlan = { readonly down: string; readonly up: string; readonly rate: number; readonly lie: number; readonly request: FallRequest }

/**
 * The stumble a body recovers from: the leg that goes (`leg`, the body's own side), the angles laid over its pose (degrees, by `joint.axis` for the leg that goes `hit`, the other `other`, and the
 * trunk), how long it lasts, and the request it answers.
 */
export type StaggerPlan = {
  readonly leg: 'L' | 'R'
  readonly hit: Readonly<Record<string, number>>
  readonly other: Readonly<Record<string, number>>
  readonly trunk: Readonly<Record<string, number>>
  readonly seconds: number
  readonly request: FallRequest
}

/** Whether a body's fall clips are there (solved, or seeded from a worker: `groundKeysKind`): `fallOf` reads them. */
export const fallReady = (skeleton: Skeleton): boolean => groundKeysReady(skeleton, FALL_CLIPS.down) && groundKeysReady(skeleton, FALL_CLIPS.up)

const RATES = new WeakMap<Skeleton, number>()
/**
 * The rate a body plays its fall clip at: the clip's time from standing to its pelvis under `FALL_MEASURED.pelvisBelow` of the stature, over `FALL_MEASURED.within`. Reads the ground clip's keys
 * (solved on first use, or seeded): ask once they are ready (`fallReady`). Kept per body.
 */
export const fallRateOf = (skeleton: Skeleton): number => {
  let rate = RATES.get(skeleton)
  if (rate === undefined) {
    const reached = pelvisBelowAt(skeleton, groundClipOf(skeleton, FALL_CLIPS.down), FALL_MEASURED.pelvisBelow * skeleton.measures.stature)
    RATES.set(skeleton, (rate = reached / FALL_MEASURED.within))
  }
  return rate
}

/** How body `skeleton` falls for `request`, or null for a cause not made yet (`FALL_CAUSES_MADE`). A sweep fells the body face first at the measured fall. */
export const fallOf = (skeleton: Skeleton, request: FallRequest): FallPlan | null => {
  if (!FALL_CAUSES_MADE.includes(request.cause)) return null
  return { down: FALL_CLIPS.down, up: FALL_CLIPS.up, rate: fallRateOf(skeleton), lie: FALL_LIE, request }
}

/**
 * The stumble of a sweep that did not fell: the swept leg carried out ahead and across, the other knee bent, the trunk back to catch the fall (degrees, declared), over 0.75 s. The leg that goes is
 * the one on the side the sweep comes from: `direction` x positive throws the body to its left, so its right leg was swept (it goes out to the left under it).
 */
const SWEEP_STAGGER = {
  hit: { 'hip.flexion': 30, 'hip.abduction': 12, 'knee.flexion': 10, 'ankle.dorsiflexion': -15 },
  other: { 'knee.flexion': 20, 'ankle.dorsiflexion': 10 },
  trunk: { 'lumbar.flexion': -8, 'thoracic.flexion': -6 },
  seconds: 0.75,
} as const

/** The stumble a body recovers from for `request` (`StaggerPlan`), or null for a cause not made yet. `leg` names the leg that goes when the caller knows it (the swept foot). */
export const staggerOf = (request: FallRequest, leg?: 'L' | 'R'): StaggerPlan | null => {
  if (!FALL_CAUSES_MADE.includes(request.cause)) return null
  return { leg: leg ?? (request.direction[0] >= 0 ? 'R' : 'L'), ...SWEEP_STAGGER, request }
}

const groundClipOf = (skeleton: Skeleton, id: string): GroundAnimation => {
  const animation = groundAnimationsOf(skeleton).find((a) => a.id === id)
  if (!animation) throw new Error(`falls: no ground clip ${id}`)
  return animation
}

/** The first time (seconds, at the clip's own pace) the pelvis of a ground clip goes under `height`, sampled at 240 a second. */
const pelvisBelowAt = (skeleton: Skeleton, animation: GroundAnimation, height: number): number => {
  const compiled = compileSequence(skeleton, animation)
  const pose = createPose(skeleton)
  const posed = createPosedSkeleton(skeleton)
  const volume = groundOf(skeleton).volume
  const pelvis = skeleton.index.get('pelvis')! * 3
  const step = 1 / 240
  for (let t = 0; t <= animation.duration; t += step) {
    samplePose(compiled, t, pose)
    poseSkeleton(skeleton, pose, posed, false)
    placeGroundFrame(volume, animation, t, posed)
    if (posed.position[pelvis + 1]! < height) return t
  }
  return animation.duration
}

/** The height of the pelvis (metres) of a ground clip at time `t` (its own pace): for tests and probes. */
export const groundPelvisHeightAt = (skeleton: Skeleton, id: string, t: number): number => {
  const animation = groundClipOf(skeleton, id)
  const pose = createPose(skeleton)
  const posed = createPosedSkeleton(skeleton)
  samplePose(compileSequence(skeleton, animation), t, pose)
  poseSkeleton(skeleton, pose, posed, false)
  placeGroundFrame(groundOf(skeleton).volume, animation, t, posed)
  return posed.position[skeleton.index.get('pelvis')! * 3 + 1]!
}
