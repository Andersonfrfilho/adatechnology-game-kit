import { curveThrough, posedOf, posesThrough } from './keyed-poses'
import type { MixablePose } from './pose-mix'
import { liftPose, movePose } from './pose-mix'
import type { Skeleton } from './skeleton'
import { evenFrames } from './undead-weight'
import { keepOffWall } from './wall-clearance'

/**
 * Over a low wall the others lie heaped at: it does not jump it, it runs up over them on all fours: both hands on the top, a foot up on it, the hands down on the ones beyond, and on, on all fours still. Design values.
 * `from`: metres before the wall's middle it begins at; `high`: the wall the frames are made for.
 */
export const UNDEAD_OVER_HEAP = { seconds: 0.9, from: 1.3, to: 1.25, high: 0.9 } as const
/** `along`: metres past the wall's middle, `hips`: metres over the floor (of a body whose hips stand at `STANDS`). */
const KEYS = [
  { at: 0, along: -1.3, hips: 0.8, angles: { 'pelvis.flexion': 44, 'lumbar.flexion': 12, 'thoracic.flexion': 12, 'thoracic.twist': 8, 'pelvis.lateralFlexion': 3, 'neck.flexion': -26, 'neck.lateralFlexion': 5, 'head.flexion': -8, 'jaw.opening': 26, 'shoulderL.flexion': 112, 'shoulderL.abduction': 16, 'elbowL.flexion': 22, 'wristL.flexion': -10, 'shoulderR.flexion': 58, 'shoulderR.abduction': 24, 'elbowR.flexion': 40, 'hipL.flexion': 14, 'hipL.abduction': 6, 'kneeL.flexion': 26, 'ankleL.dorsiflexion': -18, 'hipR.flexion': 84, 'hipR.abduction': 8, 'kneeR.flexion': 74, 'ankleR.dorsiflexion': 10 } },
  { at: 0.2, along: -0.66, hips: 0.93, angles: { 'pelvis.flexion': 50, 'lumbar.flexion': 10, 'thoracic.flexion': 8, 'thoracic.twist': -8, 'pelvis.lateralFlexion': -4, 'neck.flexion': -28, 'neck.lateralFlexion': -6, 'head.flexion': -8, 'jaw.opening': 30, 'shoulderL.flexion': 104, 'shoulderL.abduction': 18, 'elbowL.flexion': 26, 'wristL.flexion': -50, 'shoulderR.flexion': 126, 'shoulderR.abduction': 20, 'elbowR.flexion': 14, 'wristR.flexion': -44, 'hipL.flexion': 104, 'hipL.abduction': 12, 'kneeL.flexion': 98, 'ankleL.dorsiflexion': 10, 'hipR.flexion': 20, 'hipR.abduction': 6, 'kneeR.flexion': 18, 'ankleR.dorsiflexion': -24 } },
  { at: 0.38, along: -0.2, hips: 1.2, angles: { 'pelvis.flexion': 68, 'lumbar.flexion': 14, 'thoracic.flexion': 12, 'thoracic.twist': 10, 'pelvis.lateralFlexion': 5, 'neck.flexion': -34, 'neck.lateralFlexion': 6, 'head.flexion': -10, 'jaw.opening': 32, 'shoulderL.flexion': 64, 'shoulderL.abduction': 20, 'elbowL.flexion': 24, 'wristL.flexion': -50, 'shoulderR.flexion': 92, 'shoulderR.abduction': 18, 'elbowR.flexion': 12, 'wristR.flexion': -50, 'hipL.flexion': 96, 'hipL.abduction': 12, 'kneeL.flexion': 112, 'ankleL.dorsiflexion': 8, 'hipR.flexion': 122, 'hipR.abduction': 16, 'kneeR.flexion': 128, 'ankleR.dorsiflexion': 12 } },
  { at: 0.54, along: 0.26, hips: 1.2, angles: { 'pelvis.flexion': 88, 'lumbar.flexion': 16, 'thoracic.flexion': 12, 'thoracic.twist': -10, 'pelvis.lateralFlexion': -5, 'neck.flexion': -38, 'neck.lateralFlexion': -8, 'head.flexion': -10, 'jaw.opening': 34, 'shoulderL.flexion': 128, 'shoulderL.abduction': 18, 'elbowL.flexion': 14, 'wristL.flexion': -44, 'shoulderR.flexion': 96, 'shoulderR.abduction': 22, 'elbowR.flexion': 18, 'wristR.flexion': -40, 'hipL.flexion': 112, 'hipL.abduction': 18, 'kneeL.flexion': 134, 'ankleL.dorsiflexion': 10, 'hipR.flexion': 128, 'hipR.abduction': 16, 'kneeR.flexion': 138, 'ankleR.dorsiflexion': 10 } },
  { at: 0.7, along: 0.74, hips: 0.96, angles: { 'pelvis.flexion': 86, 'lumbar.flexion': 14, 'thoracic.flexion': 10, 'thoracic.twist': 10, 'pelvis.lateralFlexion': 4, 'neck.flexion': -36, 'neck.lateralFlexion': 8, 'head.flexion': -10, 'jaw.opening': 32, 'shoulderL.flexion': 74, 'shoulderL.abduction': 18, 'elbowL.flexion': 18, 'wristL.flexion': -44, 'shoulderR.flexion': 122, 'shoulderR.abduction': 20, 'elbowR.flexion': 20, 'wristR.flexion': -44, 'hipL.flexion': 118, 'hipL.abduction': 14, 'kneeL.flexion': 106, 'ankleL.dorsiflexion': 14, 'hipR.flexion': 98, 'hipR.abduction': 14, 'kneeR.flexion': 118 } },
  { at: 0.9, along: 1.25, hips: 0.76, angles: { 'pelvis.flexion': 70, 'lumbar.flexion': 14, 'thoracic.flexion': 12, 'thoracic.twist': -10, 'pelvis.lateralFlexion': -5, 'neck.flexion': -30, 'neck.lateralFlexion': -8, 'head.flexion': -10, 'jaw.opening': 30, 'shoulderL.flexion': 118, 'shoulderL.abduction': 18, 'elbowL.flexion': 20, 'wristL.flexion': -44, 'shoulderR.flexion': 60, 'shoulderR.abduction': 20, 'elbowR.flexion': 22, 'wristR.flexion': -30, 'hipL.flexion': 58, 'hipL.abduction': 8, 'kneeL.flexion': 56, 'ankleL.dorsiflexion': -10, 'hipR.flexion': 112, 'hipR.abduction': 12, 'kneeR.flexion': 92, 'ankleR.dorsiflexion': 14 } },
] as const
const STANDS = 0.95
const TIMES = KEYS.map(({ at }) => at)
/** Metres past the wall's middle after so many seconds. */
export const undeadOverHeapAt = curveThrough(TIMES, KEYS.map(({ along }) => along))
const upAt = curveThrough(TIMES, [0, 0.45, 1, 1, 0.45, 0])
/** The share of the wall's height that is under it. */
export const undeadOverHeapTopAt = (seconds: number): number => Math.min(1, Math.max(0, upAt(seconds)))
const mirrored = (angles: Readonly<Record<string, number>>): Readonly<Record<string, number>> =>
  Object.fromEntries(Object.entries(angles).map(([slot, value]) => {
    const [joint, axis] = slot.split('.') as [string, string]
    const pair = joint.endsWith('L') ? `${joint.slice(0, -1)}R` : joint.endsWith('R') ? `${joint.slice(0, -1)}L` : joint
    return [`${pair}.${axis}`, pair === joint && (axis === 'twist' || axis === 'lateralFlexion') ? -value : value]
  }))

/** The frames of it, the hips over the body's place, which `undeadOverHeapAt` moves on. `standing`: how it stands. `isMirrored`: the other arm and leg first. */
export const undeadOverHeapOf = (skeleton: Skeleton, standing: MixablePose, samples: number, isMirrored = false): { readonly frames: readonly MixablePose[]; readonly duration: number } => {
  const secondsAt = (k: number): number => (k / (samples - 1)) * UNDEAD_OVER_HEAP.seconds
  const root = skeleton.index.get('pelvis')! * 3
  const poseAt = posesThrough(skeleton, TIMES, KEYS.map(({ angles }) => posedOf(skeleton, isMirrored ? mirrored(angles) : angles)))
  // what its own legs and arms give over or under a body of that height goes with its size, the wall does not
  const size = standing.position[root + 1]! / STANDS
  const hipsAt = curveThrough(TIMES, KEYS.map(({ hips }, n) => {
    const under = [0, 0.45, 1, 1, 0.45, 0][n]! * UNDEAD_OVER_HEAP.high
    return Math.max(under, 0) + (hips - under) * size
  }))
  const frames = Array.from({ length: samples }, (_, k) => {
    const out = poseAt(secondsAt(k), hipsAt(secondsAt(k)))
    liftPose(out, hipsAt(secondsAt(k)))
    movePose(skeleton, out, -out.position[root]!, 0, -out.position[root + 2]!, 0)
    return out
  })
  keepOffWall(skeleton, frames, (k) => ({ along: undeadOverHeapAt(secondsAt(k)), half: 0.11, height: UNDEAD_OVER_HEAP.high }))
  evenFrames(skeleton, frames, 3)
  return { frames, duration: UNDEAD_OVER_HEAP.seconds }
}
