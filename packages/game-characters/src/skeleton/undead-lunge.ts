import { curveThrough } from './keyed-poses'
import type { MixablePose } from './pose-mix'
import type { Skeleton } from './skeleton'
import { stepMoveOf } from './step-move'
import type { StepKey, Track } from './step-move'

/**
 * A dead body throws itself at what is within a stride and an arm of it: it stops, sinks over its feet with the arms drawn back, shoves off the back leg and comes down on the other a long stride
 * on, both hands out before it. What it does not get hold of it falls past: the hands close on nothing, the trunk goes on down over the front leg and it takes two more steps to be under itself again.
 *
 * The length and the time of the stride are a fencer's lunge: 1.02 to 1.17 m, 0.25 to 0.6 s (Univ. Konstanz CPA 3742; PLoS ONE 0171578, table 2). What it does with the trunk and the arms is a
 * design value: a fencer brakes on the front leg, this does not.
 */

/** Seconds: it goes at `goes`, has hold of what is there from `reaches` to `misses`, and stands again at `seconds`. */
export const UNDEAD_LUNGE = { goes: 0.42, reaches: 0.6, misses: 0.92, seconds: 2.1 } as const

const alongOf = curveThrough([0, 0.3, 0.42, 0.52, 0.64, 0.78, 0.92, 1.1, 1.35, 1.65, 2.1], [0, -0.05, -0.04, 0.16, 0.56, 0.94, 1.14, 1.27, 1.38, 1.44, 1.46])
/** Metres ahead of where it stood by `seconds`, whatever its size: the crowd moves it by them. */
export const undeadLungeAt = (seconds: number): number => alongOf(Math.min(UNDEAD_LUNGE.seconds, Math.max(0, seconds)))

/** How high the hips are, of what they are standing. */
const HIPS: readonly (readonly [number, number])[] = [[0, 0.97], [0.24, 0.86], [0.42, 0.83], [0.54, 0.9], [0.68, 0.88], [0.84, 0.8], [1.02, 0.78], [1.3, 0.84], [1.65, 0.93], [2.1, 0.96]]
// the back foot is the left
const LEFT: Track = [
  [0, -0.2, 0, 0], [0.42, -0.2, 0.01, 8], [0.56, -0.18, 0.05, 36], [0.64, 0.03, 0.14, 58], [0.71, 0.3, 0.2, 54], [0.78, 0.6, 0.2, 36], [0.92, 1.08, 0.1, 8], [1.02, 1.32, 0, 0], [1.3, 1.32, 0, 0], [1.48, 1.34, 0.02, 12], [2.1, 1.36, 0, 0],
]
const RIGHT: Track = [
  [0, 0.1, 0, 0], [0.4, 0.1, 0, 0], [0.5, 0.36, 0.1, 6], [0.6, 0.84, 0.09, -8], [0.68, 1.04, 0, 0], [1.04, 1.04, 0.01, 10], [1.14, 1.12, 0.09, 26], [1.28, 1.46, 0.06, 4], [1.38, 1.58, 0, 0], [2.1, 1.58, 0, 0],
]
const KEYS: readonly StepKey[] = [
  { at: 0, part: 'trunk', angles: { 'pelvis.flexion': 8, 'lumbar.flexion': 12, 'thoracic.flexion': 14, 'thoracic.twist': 4, 'thoracic.lateralFlexion': 5 } },
  { at: 0.38, part: 'trunk', angles: { 'pelvis.flexion': 24, 'lumbar.flexion': 26, 'thoracic.flexion': 24, 'thoracic.twist': -14, 'thoracic.lateralFlexion': -4 } },
  { at: 0.58, part: 'trunk', angles: { 'pelvis.flexion': 34, 'lumbar.flexion': 6, 'thoracic.flexion': -2, 'thoracic.twist': 8, 'thoracic.lateralFlexion': 3 } },
  { at: 0.76, part: 'trunk', angles: { 'pelvis.flexion': 36, 'lumbar.flexion': 10, 'thoracic.flexion': 6, 'thoracic.twist': 12, 'thoracic.lateralFlexion': 4 } },
  { at: 1.04, part: 'trunk', angles: { 'pelvis.flexion': 46, 'lumbar.flexion': 28, 'thoracic.flexion': 26, 'thoracic.twist': 16, 'thoracic.lateralFlexion': 9 } },
  { at: 1.4, part: 'trunk', angles: { 'pelvis.flexion': 24, 'lumbar.flexion': 24, 'thoracic.flexion': 26, 'thoracic.twist': -6, 'thoracic.lateralFlexion': -7 } },
  { at: 1.75, part: 'trunk', angles: { 'pelvis.flexion': 9, 'lumbar.flexion': 16, 'thoracic.flexion': 18, 'thoracic.twist': -5, 'thoracic.lateralFlexion': -3 } },
  { at: 2.1, part: 'trunk', angles: { 'pelvis.flexion': 6, 'lumbar.flexion': 12, 'thoracic.flexion': 14, 'thoracic.twist': 2, 'thoracic.lateralFlexion': 4 } },

  // its face stays on its prey, whatever the trunk does
  { at: 0, part: 'head', angles: { 'neck.flexion': 0, 'neck.twist': 6, 'neck.lateralFlexion': 12, 'head.flexion': -4, 'jaw.opening': 8 } },
  { at: 0.38, part: 'head', angles: { 'neck.flexion': -34, 'neck.twist': 10, 'neck.lateralFlexion': 14, 'head.flexion': -16, 'jaw.opening': 14 } },
  { at: 0.58, part: 'head', angles: { 'neck.flexion': -24, 'neck.twist': -4, 'neck.lateralFlexion': -4, 'head.flexion': -10, 'jaw.opening': 36 } },
  { at: 0.8, part: 'head', angles: { 'neck.flexion': -20, 'neck.twist': -6, 'neck.lateralFlexion': -8, 'head.flexion': -10, 'jaw.opening': 38 } },
  { at: 0.94, part: 'head', angles: { 'neck.flexion': -4, 'neck.twist': -6, 'neck.lateralFlexion': -8, 'head.flexion': 4, 'jaw.opening': 2 } },
  { at: 1.12, part: 'head', angles: { 'neck.flexion': 26, 'neck.twist': -10, 'neck.lateralFlexion': -14, 'head.flexion': 12, 'jaw.opening': 8 } },
  { at: 1.5, part: 'head', angles: { 'neck.flexion': 12, 'neck.twist': 14, 'neck.lateralFlexion': 12, 'head.flexion': 6, 'jaw.opening': 16 } },
  { at: 2.1, part: 'head', angles: { 'neck.flexion': 0, 'neck.twist': 4, 'neck.lateralFlexion': 10, 'head.flexion': -4, 'jaw.opening': 8 } },

  // never the two alike: the right is out first and higher
  { at: 0, part: 'arms', angles: { 'shoulderL.flexion': 14, 'shoulderL.abduction': 12, 'elbowL.flexion': 28, 'wristL.flexion': 24, 'shoulderR.flexion': 24, 'shoulderR.abduction': 14, 'elbowR.flexion': 38, 'wristR.flexion': 30 } },
  { at: 0.38, part: 'arms', angles: { 'shoulderL.flexion': -30, 'shoulderL.abduction': 30, 'elbowL.flexion': 82, 'wristL.flexion': -22, 'shoulderR.flexion': -14, 'shoulderR.abduction': 34, 'elbowR.flexion': 98, 'wristR.flexion': -30 } },
  { at: 0.5, part: 'arms', angles: { 'shoulderL.flexion': 26, 'shoulderL.abduction': 32, 'elbowL.flexion': 78, 'wristL.flexion': -30, 'shoulderR.flexion': 62, 'shoulderR.abduction': 26, 'elbowR.flexion': 66, 'wristR.flexion': -34 } },
  { at: 0.66, part: 'arms', angles: { 'shoulderL.flexion': 108, 'shoulderL.abduction': 18, 'elbowL.flexion': 26, 'wristL.flexion': -26, 'shoulderR.flexion': 126, 'shoulderR.abduction': 12, 'elbowR.flexion': 14, 'wristR.flexion': -18 } },
  { at: 0.8, part: 'arms', angles: { 'shoulderL.flexion': 112, 'shoulderL.abduction': 8, 'elbowL.flexion': 22, 'wristL.flexion': 10, 'shoulderR.flexion': 122, 'shoulderR.abduction': 4, 'elbowR.flexion': 18, 'wristR.flexion': 16 } },
  { at: 1.02, part: 'arms', angles: { 'shoulderL.flexion': 66, 'shoulderL.abduction': 4, 'elbowL.flexion': 70, 'wristL.flexion': 40, 'shoulderR.flexion': 84, 'shoulderR.abduction': 2, 'elbowR.flexion': 52, 'wristR.flexion': 44 } },
  { at: 1.32, part: 'arms', angles: { 'shoulderL.flexion': 34, 'shoulderL.abduction': 30, 'elbowL.flexion': 34, 'wristL.flexion': 20, 'shoulderR.flexion': 30, 'shoulderR.abduction': 12, 'elbowR.flexion': 24, 'wristR.flexion': 34 } },
  { at: 1.7, part: 'arms', angles: { 'shoulderL.flexion': 8, 'shoulderL.abduction': 16, 'elbowL.flexion': 22, 'wristL.flexion': 22, 'shoulderR.flexion': 30, 'shoulderR.abduction': 18, 'elbowR.flexion': 44, 'wristR.flexion': 26 } },
  { at: 2.1, part: 'arms', angles: { 'shoulderL.flexion': 14, 'shoulderL.abduction': 12, 'elbowL.flexion': 28, 'wristL.flexion': 24, 'shoulderR.flexion': 24, 'shoulderR.abduction': 14, 'elbowR.flexion': 38, 'wristR.flexion': 30 } },
]
/** The frames of it, the hips over the body's place, which `undeadLungeAt` moves on. `isMirrored`: it goes off the other leg. */
export const undeadLungeOf = (skeleton: Skeleton, samplesPerSecond = 30, isMirrored = false): { readonly frames: readonly MixablePose[]; readonly duration: number } =>
  stepMoveOf(skeleton, { seconds: UNDEAD_LUNGE.seconds, alongAt: undeadLungeAt, hips: HIPS, left: LEFT, right: RIGHT, keys: KEYS }, samplesPerSecond, isMirrored)
