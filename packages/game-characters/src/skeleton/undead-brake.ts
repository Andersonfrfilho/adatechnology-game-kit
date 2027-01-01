import { curveThrough } from './keyed-poses'
import type { MixablePose } from './pose-mix'
import type { Skeleton } from './skeleton'
import { stepMoveOf } from './step-move'
import type { StepKey, Track } from './step-move'

/**
 * A fast dead body that charged and met nobody: it cannot turn at that speed, so it goes on past and stops in two long steps, the heels dug in before it and the trunk thrown back, then the trunk falls forward over its
 * feet and it gathers itself. That while is the prey's. Design values, no source: about 2 m from 6 m/s, close to what a pair of braced legs holds.
 */
export const UNDEAD_BRAKE = { stops: 0.7, seconds: 1.35 } as const

const alongOf = curveThrough([0, 0.1, 0.2, 0.34, 0.5, 0.7, 1, 1.35], [0, 0.54, 0.99, 1.49, 1.85, 2.06, 2.12, 2.12])
/** Metres ahead of where it began to brake by `seconds`: the crowd moves it by them. */
export const undeadBrakeAt = (seconds: number): number => alongOf(Math.min(UNDEAD_BRAKE.seconds, Math.max(0, seconds)))

const HIPS: readonly (readonly [number, number])[] = [[0, 0.9], [0.15, 0.85], [0.34, 0.81], [0.5, 0.79], [0.7, 0.83], [1, 0.92], [1.35, 0.96]]
const LEFT: Track = [
  [0, -0.42, 0.16, 50], [0.08, 0.1, 0.24, 46], [0.16, 0.85, 0.22, 20], [0.25, 1.65, 0.12, -10], [0.33, 2.04, 0, -8], [0.42, 2.06, 0, 0], [1.35, 2.06, 0, 0],
]
const RIGHT: Track = [
  [0, 0.68, 0.06, -12], [0.06, 0.88, 0, -8], [0.14, 0.9, 0, 0], [0.24, 0.9, 0.01, 14], [0.32, 0.96, 0.05, 40], [0.42, 1.34, 0.13, 36], [0.54, 1.95, 0.1, 8], [0.64, 2.24, 0, 0], [1.35, 2.24, 0, 0],
]
const KEYS: readonly StepKey[] = [
  { at: 0, part: 'trunk', angles: { 'pelvis.flexion': 26, 'lumbar.flexion': 14, 'thoracic.flexion': 14, 'thoracic.twist': 20, 'thoracic.lateralFlexion': 4 } },
  { at: 0.16, part: 'trunk', angles: { 'pelvis.flexion': 2, 'lumbar.flexion': 6, 'thoracic.flexion': 10, 'thoracic.twist': 8, 'thoracic.lateralFlexion': 2 } },
  { at: 0.36, part: 'trunk', angles: { 'pelvis.flexion': -9, 'lumbar.flexion': 4, 'thoracic.flexion': 12, 'thoracic.twist': -12, 'thoracic.lateralFlexion': -5 } },
  { at: 0.64, part: 'trunk', angles: { 'pelvis.flexion': 20, 'lumbar.flexion': 24, 'thoracic.flexion': 26, 'thoracic.twist': 6, 'thoracic.lateralFlexion': 5 } },
  { at: 0.95, part: 'trunk', angles: { 'pelvis.flexion': 17, 'lumbar.flexion': 20, 'thoracic.flexion': 22, 'thoracic.twist': 10, 'thoracic.lateralFlexion': -4 } },
  { at: 1.35, part: 'trunk', angles: { 'pelvis.flexion': 8, 'lumbar.flexion': 12, 'thoracic.flexion': 14, 'thoracic.twist': 2, 'thoracic.lateralFlexion': 4 } },

  // the head is thrown forward as the body stops under it, and comes up looking for who was there
  { at: 0, part: 'head', angles: { 'neck.flexion': -24, 'neck.twist': -12, 'neck.lateralFlexion': 6, 'head.flexion': -9, 'jaw.opening': 26 } },
  { at: 0.2, part: 'head', angles: { 'neck.flexion': 12, 'neck.twist': -6, 'neck.lateralFlexion': 8, 'head.flexion': 6, 'jaw.opening': 14 } },
  { at: 0.42, part: 'head', angles: { 'neck.flexion': 6, 'neck.twist': 8, 'neck.lateralFlexion': -8, 'head.flexion': 4, 'jaw.opening': 6 } },
  { at: 0.7, part: 'head', angles: { 'neck.flexion': 10, 'neck.twist': -16, 'neck.lateralFlexion': -12, 'head.flexion': 6, 'jaw.opening': 16 } },
  { at: 1, part: 'head', angles: { 'neck.flexion': -18, 'neck.twist': 22, 'neck.lateralFlexion': 8, 'head.flexion': -8, 'jaw.opening': 24 } },
  { at: 1.35, part: 'head', angles: { 'neck.flexion': -6, 'neck.twist': 6, 'neck.lateralFlexion': 10, 'head.flexion': -4, 'jaw.opening': 10 } },

  // thrown up and out before it by the stop, the left later and lower, then they fall
  { at: 0, part: 'arms', angles: { 'shoulderL.flexion': -18, 'shoulderL.abduction': 20, 'elbowL.flexion': 46, 'wristL.flexion': 20, 'shoulderR.flexion': 46, 'shoulderR.abduction': 8, 'elbowR.flexion': 96, 'wristR.flexion': 30 } },
  { at: 0.24, part: 'arms', angles: { 'shoulderL.flexion': 24, 'shoulderL.abduction': 40, 'elbowL.flexion': 36, 'wristL.flexion': -8, 'shoulderR.flexion': 62, 'shoulderR.abduction': 38, 'elbowR.flexion': 48, 'wristR.flexion': -14 } },
  { at: 0.44, part: 'arms', angles: { 'shoulderL.flexion': 56, 'shoulderL.abduction': 44, 'elbowL.flexion': 24, 'wristL.flexion': 6, 'shoulderR.flexion': 44, 'shoulderR.abduction': 48, 'elbowR.flexion': 30, 'wristR.flexion': 12 } },
  { at: 0.74, part: 'arms', angles: { 'shoulderL.flexion': 40, 'shoulderL.abduction': 20, 'elbowL.flexion': 20, 'wristL.flexion': 34, 'shoulderR.flexion': 22, 'shoulderR.abduction': 24, 'elbowR.flexion': 26, 'wristR.flexion': 36 } },
  { at: 1.02, part: 'arms', angles: { 'shoulderL.flexion': 18, 'shoulderL.abduction': 14, 'elbowL.flexion': 32, 'wristL.flexion': 28, 'shoulderR.flexion': 30, 'shoulderR.abduction': 28, 'elbowR.flexion': 44, 'wristR.flexion': 24 } },
  { at: 1.35, part: 'arms', angles: { 'shoulderL.flexion': 14, 'shoulderL.abduction': 12, 'elbowL.flexion': 28, 'wristL.flexion': 24, 'shoulderR.flexion': 24, 'shoulderR.abduction': 14, 'elbowR.flexion': 38, 'wristR.flexion': 30 } },
]
/** The frames of it, the hips over the body's place, which `undeadBrakeAt` moves on. `isMirrored`: it digs in the other foot first, and comes into it with its left ahead. */
export const undeadBrakeOf = (skeleton: Skeleton, samplesPerSecond = 30, isMirrored = false): { readonly frames: readonly MixablePose[]; readonly duration: number } =>
  stepMoveOf(skeleton, { seconds: UNDEAD_BRAKE.seconds, alongAt: undeadBrakeAt, hips: HIPS, left: LEFT, right: RIGHT, keys: KEYS, isOnBall: true, isLooseArmed: true }, samplesPerSecond, isMirrored)
