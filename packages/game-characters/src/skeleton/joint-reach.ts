import { bodyAnimationsOf } from './animation-catalogue'
import { compileSequence, sampleSequence, standOf } from './demo-sequences'
import { createPose, createPosedSkeleton, poseSkeleton } from './skeleton'
import type { Skeleton } from './skeleton'

/** Most samples of one sequence read for the reach (a long sweep is read at a coarser step than a stride). */
export const REACH_MAX_SAMPLES = 120
/** At least this many samples a second of a sequence, so a fast cycle (the run, 0.7 s) is read finer than the stride. */
export const REACH_SAMPLES_PER_SECOND = 60

/**
 * How far from its own vertical axis any joint or segment end of the body goes over every animation of the catalogue (`bodyAnimationsOf`: the demo sequences, the ported clips and the
 * sweep of every joint), metres, read by posing the skeleton through the sequences. Radial, so it holds for any yaw the bodies turn to. It compiles and poses every animation:
 * 2 to 3 s a body on the main thread, so a page asks for it as `characters.joint-reach` (see `jointReachKind`).
 */
export function jointReachOf(skeleton: Skeleton): number {
  const posed = createPosedSkeleton(skeleton)
  const pose = createPose(skeleton)
  let reach = 0
  for (const sequence of bodyAnimationsOf(skeleton)) {
    const compiled = compileSequence(skeleton, sequence)
    const samples = Math.min(REACH_MAX_SAMPLES, Math.ceil(sequence.duration * REACH_SAMPLES_PER_SECOND))
    for (let k = 0; k <= samples; k++) {
      sampleSequence(compiled, (k / samples) * sequence.duration, pose)
      poseSkeleton(skeleton, pose, posed, standOf(sequence))
      for (let i = 0; i < skeleton.count; i++) {
        reach = Math.max(reach, Math.hypot(posed.position[i * 3]!, posed.position[i * 3 + 2]!), Math.hypot(posed.end[i * 3]!, posed.end[i * 3 + 2]!))
      }
    }
  }
  return reach
}

/** `provisionalReachOf` in metres: the part every body reaches whatever its height, and the part per metre of stature. */
const PROVISIONAL_REACH_BASE = 1.15
const PROVISIONAL_REACH_PER_STATURE = 0.72

/**
 * A reach that covers `jointReachOf` without reading any animation, metres, by stature: what a page spaces bodies by until the real one comes back. The reach grows about
 * 0.71 m per metre of stature over 1.12 m (measured over the mannequin grid, every age preset and statures from 0.9 to 2.1 m): this bound stands 1 to 3 % above it.
 */
export function provisionalReachOf(skeleton: Skeleton): number {
  return PROVISIONAL_REACH_BASE + PROVISIONAL_REACH_PER_STATURE * skeleton.measures.stature
}

/** How far any joint or segment end of the skeleton is from its vertical axis at rest, metres. */
export function restReachOf(skeleton: Skeleton): number {
  const rest = createPosedSkeleton(skeleton)
  poseSkeleton(skeleton, createPose(skeleton), rest)
  let reach = 0
  for (let i = 0; i < skeleton.count; i++) reach = Math.max(reach, Math.hypot(rest.position[i * 3]!, rest.position[i * 3 + 2]!), Math.hypot(rest.end[i * 3]!, rest.end[i * 3 + 2]!))
  return reach
}
