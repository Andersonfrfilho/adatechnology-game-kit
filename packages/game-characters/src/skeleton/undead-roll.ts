import { posedOf, posesThrough, curveThrough, withAngles } from './keyed-poses'
import type { Curve } from './keyed-poses'
import { createMixablePose, liftPose, movePose } from './pose-mix'
import type { MixablePose } from './pose-mix'
import type { Skeleton } from './skeleton'
import type { UndeadRiseFrames } from './undead-ground'

/**
 * How a dead body goes down when what hit it was hard: it does not stop where it lands, it rolls on. Struck from the front it goes over backwards, over its shoulders onto its belly; from behind, head
 * over heels onto its back; from a side, or down from a flight, over and over about its own length, the way it was going. Nothing braces it: the limbs come after the trunk.
 * Struck far harder still from the front it leaves the floor, folded round the blow, comes down on its back and skids.
 * Design values, no source: made to read as a sack thrown on the floor.
 */

/** Its seat drops from under it, the arms and the head left where they were. */
const SIT = { 'pelvis.flexion': -22, 'hipL.flexion': 58, 'hipR.flexion': 74, 'hip.abduction': 8, kneeL: 62, kneeR: 84, 'ankle.dorsiflexion': 8, 'lumbar.flexion': 26, 'thoracic.flexion': 22, 'neck.flexion': 34, 'shoulderL.flexion': 62, 'shoulderR.flexion': 44, 'shoulder.abduction': 16, 'elbowL.flexion': 22, 'elbowR.flexion': 40 } as const
/** On its back and still going, the legs coming up after it. */
const TIPS = { 'pelvis.flexion': -92, 'hipL.flexion': 62, 'hipR.flexion': 78, 'hip.abduction': 10, kneeL: 40, kneeR: 66, 'ankle.dorsiflexion': -14, 'lumbar.flexion': 24, 'thoracic.flexion': 22, 'neck.flexion': 30, 'shoulderL.flexion': 58, 'shoulderR.flexion': 40, 'shoulderL.abduction': 34, 'shoulderR.abduction': 52, 'elbowL.flexion': 38, 'elbowR.flexion': 56 } as const
/** Up on its shoulders, folded, the knees over its face. */
const SHOULDERS = { 'pelvis.flexion': -158, 'hipL.flexion': 98, 'hipR.flexion': 112, 'hip.abduction': 12, kneeL: 44, kneeR: 70, 'ankle.dorsiflexion': -18, 'lumbar.flexion': 34, 'thoracic.flexion': 32, 'neck.flexion': 48, 'neck.lateralFlexion': 12, 'shoulderL.flexion': 52, 'shoulderR.flexion': 34, 'shoulderL.abduction': 48, 'shoulderR.abduction': 62, 'elbowL.flexion': 62, 'elbowR.flexion': 78 } as const
/** The knees are down beyond its head and the trunk is dragged over after them. */
const KNEELS = { 'pelvis.flexion': -222, 'hipL.flexion': 84, 'hipR.flexion': 98, 'hip.abduction': 12, kneeL: 78, kneeR: 100, 'ankle.dorsiflexion': -26, 'lumbar.flexion': 26, 'thoracic.flexion': 24, 'neck.flexion': 36, 'neck.lateralFlexion': 14, 'shoulderL.flexion': 82, 'shoulderR.flexion': 62, 'shoulderL.abduction': 40, 'shoulderR.abduction': 54, 'elbowL.flexion': 84, 'elbowR.flexion': 100 } as const
/** Its belly comes down, the legs still drawn up. */
const FLATTENS = { 'pelvis.flexion': -256, 'hipL.flexion': 34, 'hipR.flexion': 50, 'hip.abduction': 18, kneeL: 50, kneeR: 74, 'ankle.dorsiflexion': -32, 'lumbar.flexion': 8, 'thoracic.flexion': 6, 'neck.flexion': 6, 'neck.twist': 30, 'shoulderL.flexion': 92, 'shoulderR.flexion': 76, 'shoulder.abduction': 44, 'elbowL.flexion': 88, 'elbowR.flexion': 98 } as const

/** The blow is in its chest: the hips and the back are gone already, the head, the arms and the feet are not. */
const STRUCK = { 'pelvis.flexion': 6, 'hipL.flexion': 34, 'hipR.flexion': 26, 'hip.abduction': 6, kneeL: 16, kneeR: 26, 'ankle.dorsiflexion': -12, 'lumbar.flexion': 36, 'thoracic.flexion': 34, 'neck.flexion': 40, 'shoulderL.flexion': 74, 'shoulderR.flexion': 58, 'shoulder.abduction': 14, 'elbowL.flexion': 18, 'elbowR.flexion': 34 } as const
/** Off its feet, folded in two, everything that hangs from it dragged behind. */
const FLUNG = { 'pelvis.flexion': -34, 'hipL.flexion': 84, 'hipR.flexion': 70, 'hip.abduction': 10, kneeL: 18, kneeR: 34, 'ankle.dorsiflexion': -22, 'lumbar.flexion': 34, 'thoracic.flexion': 32, 'neck.flexion': 44, 'neck.lateralFlexion': 8, 'shoulderL.flexion': 98, 'shoulderR.flexion': 80, 'shoulderL.abduction': 20, 'shoulderR.abduction': 32, 'elbowL.flexion': 14, 'elbowR.flexion': 30 } as const
/** Its back and its shoulders hit, the head after them, the legs still up. */
const SLAMS = { 'pelvis.flexion': -88, 'hipL.flexion': 58, 'hipR.flexion': 44, 'hip.abduction': 14, kneeL: 30, kneeR: 50, 'ankle.dorsiflexion': -18, 'lumbar.flexion': 14, 'thoracic.flexion': 12, 'neck.flexion': 12, 'neck.lateralFlexion': 10, 'shoulderL.flexion': 66, 'shoulderR.flexion': 48, 'shoulderL.abduction': 44, 'shoulderR.abduction': 58, 'elbowL.flexion': 26, 'elbowR.flexion': 44 } as const
/** It skids: the legs fold over it before they drop. */
const SKIDS = { 'pelvis.flexion': -104, 'hipL.flexion': 76, 'hipR.flexion': 60, 'hip.abduction': 16, kneeL: 58, kneeR: 78, 'ankle.dorsiflexion': -14, 'lumbar.flexion': 16, 'thoracic.flexion': 10, 'neck.flexion': 18, 'neck.lateralFlexion': 12, 'shoulderL.flexion': 34, 'shoulderR.flexion': 22, 'shoulderL.abduction': 66, 'shoulderR.abduction': 74, 'elbowL.flexion': 34, 'elbowR.flexion': 48 } as const

/** Its knees give and it is carried over them, head first. */
const PITCH = { 'pelvis.flexion': 46, 'hipL.flexion': 62, 'hipR.flexion': 44, 'hip.abduction': 6, kneeL: 66, kneeR: 50, 'ankle.dorsiflexion': 8, 'lumbar.flexion': 24, 'thoracic.flexion': 24, 'neck.flexion': 18, 'shoulderL.flexion': 72, 'shoulderR.flexion': 46, 'shoulder.abduction': 16, 'elbowL.flexion': 30, 'elbowR.flexion': 48 } as const
const HEADLONG = { 'pelvis.flexion': 112, 'hipL.flexion': 78, 'hipR.flexion': 62, 'hip.abduction': 8, kneeL: 72, kneeR: 58, 'ankle.dorsiflexion': -18, 'lumbar.flexion': 32, 'thoracic.flexion': 30, 'thoracic.twist': -8, 'neck.flexion': 42, 'neck.lateralFlexion': -10, 'shoulderL.flexion': 104, 'shoulderR.flexion': 78, 'shoulderL.abduction': 22, 'shoulderR.abduction': 40, 'elbowL.flexion': 78, 'elbowR.flexion': 96 } as const
const DIVES = { 'pelvis.flexion': 178, 'hipL.flexion': 78, 'hipR.flexion': 90, 'hip.abduction': 9, kneeL: 80, kneeR: 98, 'ankle.dorsiflexion': -22, 'lumbar.flexion': 34, 'thoracic.flexion': 32, 'thoracic.twist': -6, 'neck.flexion': 46, 'neck.lateralFlexion': -10, 'shoulderL.flexion': 92, 'shoulderR.flexion': 66, 'shoulderL.abduction': 28, 'shoulderR.abduction': 48, 'elbowL.flexion': 98, 'elbowR.flexion': 114 } as const
const ROUND = { 'pelvis.flexion': 236, 'hipL.flexion': 84, 'hipR.flexion': 98, 'hip.abduction': 10, kneeL: 86, kneeR: 110, 'ankle.dorsiflexion': -18, 'lumbar.flexion': 36, 'thoracic.flexion': 34, 'neck.flexion': 44, 'neck.lateralFlexion': -6, 'shoulderL.flexion': 66, 'shoulderR.flexion': 38, 'shoulderL.abduction': 38, 'shoulderR.abduction': 60, 'elbowL.flexion': 74, 'elbowR.flexion': 92 } as const
const FLOPS = { 'pelvis.flexion': 284, 'hipL.flexion': 48, 'hipR.flexion': 64, 'hip.abduction': 14, kneeL: 36, kneeR: 68, 'ankle.dorsiflexion': -14, 'lumbar.flexion': 24, 'thoracic.flexion': 22, 'neck.flexion': 34, 'neck.lateralFlexion': 8, 'shoulderL.flexion': 34, 'shoulderR.flexion': 12, 'shoulderL.abduction': 44, 'shoulderR.abduction': 58, 'elbowL.flexion': 40, 'elbowR.flexion': 58 } as const

/** Rolling about its own length its arms are folded on its belly, held there by its own turning (hanging under the chest they would carry it), and the legs trail, one bent over the other. */
const WRAPPED = {
  prone: { 'shoulderL.flexion': -4, 'shoulderR.flexion': -10, 'shoulderL.abduction': 10, 'shoulderR.abduction': 16, 'shoulderL.internalRotation': 66, 'shoulderR.internalRotation': 58, 'elbowL.flexion': 44, 'elbowR.flexion': 34, 'hipL.flexion': 2, 'hipR.flexion': 6, 'kneeL.flexion': 10, 'kneeR.flexion': 24, 'neck.flexion': 0, 'neck.lateralFlexion': 0, 'neck.twist': 14 },
  side: { 'shoulderL.flexion': 6, 'shoulderR.flexion': 12, 'shoulderL.abduction': 6, 'shoulderR.abduction': 6, 'shoulderL.internalRotation': 62, 'shoulderR.internalRotation': 54, 'elbowL.flexion': 52, 'elbowR.flexion': 64, 'hipL.flexion': 24, 'hipR.flexion': 12, 'kneeL.flexion': 40, 'kneeR.flexion': 24, 'neck.flexion': 12, 'neck.lateralFlexion': 0, 'neck.twist': 0 },
  back: { 'shoulderL.flexion': 2, 'shoulderR.flexion': 6, 'shoulderL.abduction': 24, 'shoulderR.abduction': 16, 'shoulderL.internalRotation': 34, 'shoulderR.internalRotation': 10, 'elbowL.flexion': 36, 'elbowR.flexion': 48, 'hipL.flexion': 18, 'hipR.flexion': 8, 'kneeL.flexion': 34, 'kneeR.flexion': 18, 'neck.flexion': 10, 'neck.lateralFlexion': 0, 'neck.twist': 0 },
} as const

type Side = 'back' | 'left' | 'right' | 'front'
/** `up`: metres its lowest part is off the floor. */
type Key = { readonly at: number; readonly along: number; readonly pose: string; readonly up?: number }
type Way = Side | 'hurled'
/** `along` metres it has gone, `turn` degrees: rolling from its left (or its right) side its length stays the way it fell, across the one it stood. */
const PLANS = {
  back: {
    lies: 'prone', turn: 0, down: 0.66, ahead: -1,
    keys: [{ at: 0, along: 0, pose: 'stand' }, { at: 0.4, along: 0.24, pose: 'sit' }, { at: 0.66, along: 0.52, pose: 'tips' }, { at: 0.9, along: 0.82, pose: 'shoulders' }, { at: 1.16, along: 1.16, pose: 'kneels' }, { at: 1.42, along: 1.4, pose: 'flattens' }, { at: 1.72, along: 1.5, pose: 'prone' }, { at: 1.95, along: 1.5, pose: 'prone' }],
  },
  front: {
    lies: 'back', turn: 0, down: 0.72, ahead: 1,
    keys: [{ at: 0, along: 0, pose: 'stand' }, { at: 0.3, along: 0.2, pose: 'pitch' }, { at: 0.54, along: 0.5, pose: 'headlong' }, { at: 0.76, along: 0.84, pose: 'dives' }, { at: 1.0, along: 1.16, pose: 'round' }, { at: 1.26, along: 1.42, pose: 'flops' }, { at: 1.56, along: 1.5, pose: 'back' }, { at: 1.85, along: 1.5, pose: 'back' }],
  },
  left: {
    lies: 'back', turn: -90, down: 0.66, ahead: 1,
    keys: [{ at: 0, along: 0, pose: 'stand' }, { at: 0.36, along: 0.1, pose: 'crumples' }, { at: 0.66, along: 0.3, pose: 'left' }, { at: 0.92, along: 0.58, pose: 'on_prone' }, { at: 1.18, along: 0.88, pose: 'on_right' }, { at: 1.46, along: 1.12, pose: 'on_back' }, { at: 1.78, along: 1.18, pose: 'back' }, { at: 1.95, along: 1.18, pose: 'back' }],
  },
  right: {
    lies: 'back', turn: 90, down: 0.66, ahead: 1,
    keys: [{ at: 0, along: 0, pose: 'stand' }, { at: 0.36, along: 0.1, pose: 'crumples' }, { at: 0.66, along: 0.3, pose: 'right' }, { at: 0.92, along: 0.58, pose: 'on_prone' }, { at: 1.18, along: 0.88, pose: 'on_left' }, { at: 1.46, along: 1.12, pose: 'on_back' }, { at: 1.78, along: 1.18, pose: 'back' }, { at: 1.95, along: 1.18, pose: 'back' }],
  },
  hurled: {
    lies: 'back', turn: 0, down: 0.66, ahead: -1,
    keys: [{ at: 0, along: 0, pose: 'stand' }, { at: 0.12, along: 0.24, pose: 'struck' }, { at: 0.36, along: 1.24, pose: 'flung', up: 0.34 }, { at: 0.66, along: 2.3, pose: 'slams' }, { at: 0.9, along: 2.72, pose: 'skids' }, { at: 1.2, along: 2.94, pose: 'sprawls' }, { at: 1.5, along: 3, pose: 'back' }, { at: 1.8, along: 3, pose: 'back' }],
  },
} as const satisfies Readonly<Record<Way, { readonly lies: 'prone' | 'back'; readonly turn: number; readonly down: number; readonly ahead: 1 | -1; readonly keys: readonly Key[] }>>

export type UndeadRoll = {
  /** Seconds it takes, and the one its trunk is on the floor at: a body that comes down from a flight goes on from there. */
  readonly seconds: number
  readonly down: number
  /** Which way it rolls in its own frame: 1 the way it faces, -1 backwards. */
  readonly ahead: 1 | -1
  /** What it lies on at the end, and how far it is then turned from the way it faced (radians). */
  readonly lies: 'prone' | 'back'
  readonly turn: number
  /** Metres it has gone after so many seconds. */
  readonly alongAt: Curve
}
const rollOf = ({ lies, turn, down, ahead, keys }: (typeof PLANS)[Way]): UndeadRoll => ({
  seconds: keys[keys.length - 1]!.at, down, ahead, lies, turn: (turn * Math.PI) / 180, alongAt: curveThrough(keys.map(({ at }) => at), keys.map(({ along }) => along)),
})
/** The rolls of a hard fall, by the side it goes down to; `hurled`, off its feet onto its back by a blow from the front. */
export const UNDEAD_ROLLS: Readonly<Record<Way, UndeadRoll>> = { back: rollOf(PLANS.back), left: rollOf(PLANS.left), right: rollOf(PLANS.right), front: rollOf(PLANS.front), hurled: rollOf(PLANS.hurled) }

export type LyingPoses = Readonly<Record<'back' | 'left' | 'right' | 'prone', MixablePose>>

/** The frames of the roll that begins to `side`, the hips over the body's place, from `standing` to the way `lying` lies, turned by the roll's `turn`. */
export const undeadRollFramesOf = (skeleton: Skeleton, standing: MixablePose, lying: LyingPoses, side: Way, samplesPerSecond: number): UndeadRiseFrames => {
  const keys: readonly Key[] = PLANS[side].keys
  const root = skeleton.index.get('pelvis')! * 3
  const turned = (pose: MixablePose, degrees: number): MixablePose => {
    const out = createMixablePose(skeleton)
    out.position.set(pose.position)
    out.orientation.set(pose.orientation)
    out.angles.set(pose.angles)
    out.low = pose.low
    movePose(skeleton, out, 0, 0, 0, (degrees * Math.PI) / 180)
    return out
  }
  const sign = side === 'right' ? -1 : 1
  const isLong = side === 'left' || side === 'right'
  const poses: Readonly<Record<string, () => MixablePose>> = {
    stand: () => standing,
    sit: () => posedOf(skeleton, SIT), tips: () => posedOf(skeleton, TIPS), shoulders: () => posedOf(skeleton, SHOULDERS), kneels: () => posedOf(skeleton, KNEELS), flattens: () => posedOf(skeleton, FLATTENS),
    struck: () => posedOf(skeleton, STRUCK), flung: () => posedOf(skeleton, FLUNG), slams: () => posedOf(skeleton, SLAMS), skids: () => posedOf(skeleton, SKIDS),
    sprawls: () => withAngles(skeleton, lying.back, { 'hipL.flexion': 40, 'hipR.flexion': 26, 'kneeL.flexion': 58, 'kneeR.flexion': 40 }),
    pitch: () => posedOf(skeleton, PITCH), headlong: () => posedOf(skeleton, HEADLONG), dives: () => posedOf(skeleton, DIVES), round: () => posedOf(skeleton, ROUND), flops: () => posedOf(skeleton, FLOPS),
    crumples: () => posedOf(skeleton, { 'pelvis.lateralFlexion': 26 * sign, 'pelvis.flexion': 8, 'hipL.flexion': 48, 'hipR.flexion': 36, kneeL: 74, kneeR: 58, 'ankle.dorsiflexion': 14, 'lumbar.lateralFlexion': 10 * sign, 'thoracic.flexion': 14, 'neck.flexion': 20, 'neck.lateralFlexion': -14 * sign, 'shoulder.flexion': 22, 'shoulder.abduction': 18, 'elbow.flexion': 34 }),
    prone: () => lying.prone,
    back: () => (isLong ? turned(lying.back, -90 * sign) : lying.back),
    left: () => withAngles(skeleton, lying.left, WRAPPED.side), right: () => withAngles(skeleton, lying.right, WRAPPED.side),
    on_prone: () => turned(withAngles(skeleton, lying.prone, WRAPPED.prone), 90 * sign),
    on_right: () => turned(withAngles(skeleton, lying.right, WRAPPED.side), 180),
    on_left: () => turned(withAngles(skeleton, lying.left, WRAPPED.side), 180),
    on_back: () => turned(withAngles(skeleton, lying.back, WRAPPED.back), -90 * sign),
  }
  const seconds = keys[keys.length - 1]!.at
  const poseAt = posesThrough(skeleton, keys.map(({ at }) => at), keys.map(({ pose }) => poses[pose]!()))
  const upAt = curveThrough(keys.map(({ at }) => at), keys.map(({ up = 0 }) => up))
  const samples = Math.ceil(seconds * samplesPerSecond) + 1
  const frames = Array.from({ length: samples }, (_, k) => {
    const at = (k / (samples - 1)) * seconds
    const out = poseAt(at, standing.position[root + 1]!)
    // rolling it never leaves the floor: whatever part of it is lowest carries it over
    liftPose(out, out.position[root + 1]! - out.low + upAt(at))
    movePose(skeleton, out, -out.position[root]!, 0, -out.position[root + 2]!, 0)
    return out
  })
  return { frames, duration: seconds }
}
