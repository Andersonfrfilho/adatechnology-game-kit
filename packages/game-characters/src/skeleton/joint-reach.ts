import { bodyAnimationsOf } from './animation-catalogue'
import { compileSequence, sampleSequence, standOf } from './demo-sequences'
import { createPose, createPosedSkeleton, poseSkeleton } from './skeleton'
import type { Skeleton } from './skeleton'

/** Most samples of one sequence read for the reach (a long sweep is read at a coarser step than a stride). */
const MAX_SAMPLES = 120
/** At least this many samples a second of a sequence, so a fast cycle (the run, 0.7 s) is read finer than the stride. */
const SAMPLES_PER_SECOND = 60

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
    const samples = Math.min(MAX_SAMPLES, Math.ceil(sequence.duration * SAMPLES_PER_SECOND))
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

/** How far any joint or segment end of the skeleton is from its vertical axis at rest, metres: the reach a body has before every animation is read. */
export function restReachOf(skeleton: Skeleton): number {
  const rest = createPosedSkeleton(skeleton)
  poseSkeleton(skeleton, createPose(skeleton), rest)
  let reach = 0
  for (let i = 0; i < skeleton.count; i++) reach = Math.max(reach, Math.hypot(rest.position[i * 3]!, rest.position[i * 3 + 2]!), Math.hypot(rest.end[i * 3]!, rest.end[i * 3 + 2]!))
  return reach
}
