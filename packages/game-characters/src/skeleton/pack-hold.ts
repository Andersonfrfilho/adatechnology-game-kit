import { biteHoldOf } from './bite-hold'
import type { BiteHold, BiteSite } from './bite-hold'
import { declaredPose } from './ground/solve'
import type { Skeleton } from './skeleton'

/**
 * A pack that has hold of one still on its feet. Each more that comes changes how the one held stands: two have an arm each and pull it open, the third hangs on its back, the fourth has a leg and
 * takes it down. The first is at its left arm; `BiteHold` of each is in the victim's frame. Design values, no source: made to read as a body pulled apart.
 */
type Side = 'L' | 'R'
type Angles = Readonly<Record<string, number>>

export type PackSeat = { readonly site: BiteSite; readonly side: Side; /** Where whoever takes it comes to (the victim's left, ahead; metres). */ readonly from: readonly [left: number, ahead: number] }
export const PACK_SEATS: readonly PackSeat[] = [
  { site: 'forearm', side: 'L', from: [0.72, 0.42] },
  { site: 'forearm', side: 'R', from: [-0.72, 0.42] },
  { site: 'nape', side: 'R', from: [-0.12, -0.42] },
  { site: 'leg', side: 'L', from: [0.14, 0.62] },
]

/** Both arms drawn out by the ones that have them, the weight back on the heels. */
const TWO: Angles = {
  'shoulderL.abduction': 58, 'shoulderL.flexion': 34, 'elbowL.flexion': 26, 'wristL.flexion': 24, 'shoulderR.abduction': 66, 'shoulderR.flexion': 26, 'elbowR.flexion': 34, 'wristR.flexion': 18,
  'lumbar.flexion': -6, 'lumbar.lateralFlexion': 4, 'thoracic.flexion': -8, 'thoracic.twist': 6, 'neck.flexion': 4, 'neck.twist': 26, 'head.flexion': 4, 'jaw.opening': 20,
  'hipL.flexion': 20, 'hipL.abduction': 10, 'kneeL.flexion': 28, 'ankleL.dorsiflexion': 8, 'hipR.flexion': 6, 'hipR.abduction': 12, 'kneeR.flexion': 26, 'ankleR.dorsiflexion': 18,
}
/** Bent back over the one behind, the face to the sky. */
const THREE: Angles = {
  ...TWO, 'lumbar.flexion': -12, 'thoracic.flexion': -14, 'thoracic.twist': -4, 'neck.flexion': -20, 'neck.twist': 12, 'neck.lateralFlexion': 20, 'head.flexion': -14, 'head.lateralFlexion': 8, 'jaw.opening': 28,
  'hipL.flexion': 22, 'kneeL.flexion': 40, 'ankleL.dorsiflexion': 16, 'hipR.flexion': 10, 'kneeR.flexion': 36, 'ankleR.dorsiflexion': 22,
}
/** Its leg taken from under it: it sinks between them. */
const FOUR: Angles = {
  ...THREE, 'shoulderL.abduction': 74, 'shoulderR.abduction': 82, 'elbowL.flexion': 18, 'elbowR.flexion': 24, 'lumbar.flexion': 2, 'thoracic.flexion': -6, 'thoracic.lateralFlexion': 7, 'jaw.opening': 32,
  'hipL.flexion': 40, 'kneeL.flexion': 40, 'ankleL.dorsiflexion': 0, 'hipR.flexion': 34, 'kneeR.flexion': 66, 'ankleR.dorsiflexion': 28,
}
const STAGES = [TWO, THREE, FOUR] as const

/** How one that `count` of them have hold of stands (two or more). */
export const packPoseOf = (victim: Skeleton, count: number): Float64Array => declaredPose(victim, STAGES[Math.min(STAGES.length, Math.max(2, count) - 1) - 1]!)

/** How `biter` has its mouth on the victim from its `seat` (of `PACK_SEATS`) while `count` of them hold it. As dear as `biteHoldOf`: once for a pair, a seat and a count. */
export const packHoldOf = (biter: Skeleton, victim: Skeleton, seat: number, count: number, pose = packPoseOf(victim, count)): BiteHold => {
  const { site, side, from } = PACK_SEATS[seat]!
  return biteHoldOf(biter, victim, site, side, false, { pose, from })
}
