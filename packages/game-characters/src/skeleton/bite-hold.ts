import { HAND_FRAME, applyClosure, closeOver, palmOfWrist } from './hand-grip'
import { declaredPose } from './ground/solve'
import { groundOf } from './ground/clips'
import { GROUND_PARTS, partHeights } from './ground/volume'
import { bodyShellOf, depthIn } from './interaction/shell'
import type { BodyShell } from './interaction/shell'
import { limitsOf, mixablePoseOf } from './pose-mix'
import type { MixablePose } from './pose-mix'
import { createPose, createPosedSkeleton, faceLandmarksOf, poseJoints, poseSkeleton, poseSlot } from './skeleton'
import type { PosedSkeleton, Skeleton } from './skeleton'

/**
 * A body that bites another: its mouth is brought to the skin of the part it bites, whatever the statures of the two, and its place on the floor comes from there. A biter put at a fixed distance
 * in a fixed pose had its face inside the other's. Design values, no source: made to read as a bite.
 */

export const BITE_SITES = ['neck', 'shoulder', 'forearm', 'leg'] as const
/** What one that comes from a side gets to, and one from behind; `calf`: one that crawls, from behind. */
export const SIDE_BITE_SITES = ['neck_side', 'shoulder_side', 'forearm_side'] as const
export const BACK_BITE_SITES = ['nape'] as const
export type BiteSite = (typeof BITE_SITES)[number] | (typeof SIDE_BITE_SITES)[number] | (typeof BACK_BITE_SITES)[number] | 'calf'
type Side = 'L' | 'R'
export type BiteFrom = 'front' | 'side' | 'back'
/** Radians off the way the one bitten faces, to either side, up to which a biter is before it, and from which it is behind. Design values, no source. */
const BEFORE = 0.87
const BEHIND = 2.27
/** From where a biter at (`left`, `ahead`) of the one it is after takes hold, on which side, and what it can bite from there (`isLow`: it crawls). */
export const bitesFrom = (left: number, ahead: number, isLow = false): { readonly from: BiteFrom; readonly side: Side; readonly sites: readonly BiteSite[] } => {
  const off = Math.abs(Math.atan2(left, ahead))
  const side = left >= 0 ? 'L' : 'R'
  if (isLow) return off <= Math.PI / 2 ? { from: 'front', side, sites: ['leg'] } : { from: 'back', side, sites: ['calf'] }
  if (off <= BEFORE) return { from: 'front', side, sites: BITE_SITES }
  return off < BEHIND ? { from: 'side', side, sites: SIDE_BITE_SITES } : { from: 'back', side, sites: BACK_BITE_SITES }
}
/** The part of the body a site is on: what the bite does is the same from wherever it came. */
export const bittenPartOf = (site: BiteSite): (typeof BITE_SITES)[number] => {
  if (site === 'calf') return 'leg'
  return site === 'nape' ? 'shoulder' : (site.replace('_side', '') as (typeof BITE_SITES)[number])
}
type Angles = Readonly<Record<string, number>>

/** Said for the victim's left side: another is its mirror. */
type Site = {
  /** How the one bitten holds itself: away from the mouth. */
  readonly victim: Angles
  /** How the biter goes to it, before its mouth is brought there. */
  readonly biter: Angles
  /** Where its hands take hold: a joint of the victim and how far from it the knuckles are (its left, up, ahead; metres). */
  readonly hands: Readonly<Record<Side, readonly [joint: string, left: number, up: number, ahead: number]>>
  /** The limb each hand closes round, between two joints of the victim and how far along; left out, the hand is only laid where `hands` says. */
  readonly rounds?: Partial<Readonly<Record<Side, readonly [from: string, to: string, share: number]>>>
  /** Where the one bitten pushes at it: a joint of the biter and how far from it the knuckles are (the biter's left, up, ahead); an arm left out keeps to its pose. */
  readonly pushes: Partial<Readonly<Record<Side, readonly [joint: string, left: number, up: number, ahead: number]>>>
  /** It has hold of what it pushes, to pull it off: the fingers shut, not the palm flat. */
  readonly takes?: boolean
  /** The biter's middle from the victim's to begin with (its left, ahead; metres). */
  readonly from: readonly [left: number, ahead: number]
}
const SITES: Readonly<Record<BiteSite, Site>> = {
  // the head thrown over the far shoulder, the throat bare: the face goes in under the ear
  neck: {
    victim: {
      'neck.lateralFlexion': -27, 'neck.twist': -16, 'head.lateralFlexion': -12, 'neck.flexion': -6, 'jaw.opening': 14, 'thoracic.lateralFlexion': -7, 'thoracic.flexion': -5, 'lumbar.flexion': -5,
      'shoulderL.flexion': 46, 'shoulderL.abduction': 26, 'elbowL.flexion': 104, 'shoulderR.flexion': 58, 'shoulderR.abduction': 10, 'elbowR.flexion': 100,
      'hipL.flexion': 14, 'kneeL.flexion': 24, 'ankleL.dorsiflexion': 10, 'hipR.flexion': 6, 'kneeR.flexion': 18, 'ankleR.dorsiflexion': 12,
    },
    biter: { 'neck.flexion': -4, 'neck.twist': 34, 'neck.lateralFlexion': 16, 'head.lateralFlexion': 10, 'head.flexion': -4 },
    hands: { R: ['shoulderL', 0.02, -0.12, -0.08], L: ['shoulderR', -0.06, -0.02, 0.05] },
    rounds: { R: ['shoulderL', 'elbowL', 0.4], L: ['shoulderR', 'elbowR', 0.35] },
    pushes: { L: ['shoulderR', -0.07, -0.05, 0.03], R: ['head', 0.1, 0.08, 0.03] },
    from: [0.24, 0.36],
  },
  // down on the slope between the neck and the arm, the chin on the chest's side of it
  shoulder: {
    victim: {
      'neck.lateralFlexion': -20, 'neck.twist': 14, 'head.lateralFlexion': -8, 'jaw.opening': 18, 'thoracic.lateralFlexion': 7, 'thoracic.twist': -8, 'lumbar.lateralFlexion': 4, 'thoracic.flexion': 4,
      'shoulderL.flexion': 14, 'shoulderL.abduction': 14, 'elbowL.flexion': 70, 'shoulderR.flexion': 64, 'shoulderR.abduction': 6, 'elbowR.flexion': 96,
      'hipL.flexion': 22, 'kneeL.flexion': 38, 'ankleL.dorsiflexion': 16, 'hipR.flexion': 10, 'kneeR.flexion': 24, 'ankleR.dorsiflexion': 14,
    },
    biter: { 'neck.flexion': 6, 'neck.twist': 10, 'neck.lateralFlexion': -8, 'head.flexion': 6 },
    hands: { R: ['elbowL', 0.05, 0.08, -0.02], L: ['shoulderR', -0.04, -0.1, 0.07] },
    rounds: { R: ['shoulderL', 'elbowL', 0.7], L: ['shoulderR', 'elbowR', 0.4] },
    pushes: { L: ['thoracic', -0.17, -0.12, 0.05], R: ['head', 0.1, 0.08, 0.03] },
    from: [0.26, 0.4],
  },
  // the arm put up to keep it off is what it gets
  forearm: {
    victim: {
      'shoulderL.flexion': 74, 'shoulderL.abduction': 4, 'shoulderL.internalRotation': 44, 'elbowL.flexion': 78, 'wristL.flexion': 14, 'shoulderR.flexion': 26, 'shoulderR.abduction': 30, 'elbowR.flexion': 70,
      'neck.flexion': -10, 'neck.twist': -12, 'head.flexion': -4, 'jaw.opening': 16, 'thoracic.flexion': -8, 'lumbar.flexion': -8, 'thoracic.twist': -10,
      'hipL.flexion': 20, 'kneeL.flexion': 22, 'ankleL.dorsiflexion': 2, 'hipR.flexion': -6, 'kneeR.flexion': 22, 'ankleR.dorsiflexion': 18,
    },
    biter: { 'neck.flexion': -10, 'head.flexion': 2 },
    hands: { R: ['elbowL', 0.02, -0.05, 0.05], L: ['wristL', -0.02, -0.04, 0.04] },
    rounds: { R: ['shoulderL', 'elbowL', 0.7], L: ['elbowL', 'wristL', 0.98] },
    pushes: { R: ['shoulderL', 0, -0.05, 0.09] },
    from: [0.02, 0.62],
  },
  // down at its feet, both arms round the leg: the one bitten bends over it, its weight on the other
  leg: {
    victim: {
      'hipL.flexion': 34, 'kneeL.flexion': 26, 'ankleL.dorsiflexion': -4, 'hipR.flexion': 24, 'kneeR.flexion': 34, 'ankleR.dorsiflexion': 14, 'lumbar.flexion': 20, 'thoracic.flexion': 18, 'thoracic.twist': -8,
      'neck.flexion': 8, 'head.flexion': 6, 'jaw.opening': 20, 'shoulderL.flexion': 62, 'shoulderL.abduction': 12, 'elbowL.flexion': 30, 'shoulderR.flexion': 40, 'shoulderR.abduction': 34, 'elbowR.flexion': 62,
    },
    biter: {},
    hands: { R: ['kneeL', 0.05, 0.1, 0], L: ['ankleL', -0.05, 0.1, 0.02] },
    rounds: { R: ['kneeL', 'ankleL', 0.52], L: ['kneeL', 'ankleL', 0.86] },
    pushes: { L: ['head', 0.02, 0.13, -0.02] },
    from: [0.12, 0.6],
  },
  // from its side, an arm behind its back: the head thrown over the other shoulder, the feet wide against the pull
  neck_side: {
    victim: {
      'neck.lateralFlexion': -26, 'neck.twist': -10, 'head.lateralFlexion': -12, 'jaw.opening': 18, 'thoracic.lateralFlexion': -8, 'lumbar.lateralFlexion': -5, 'thoracic.twist': 8,
      'shoulderL.flexion': 18, 'shoulderL.abduction': 30, 'elbowL.flexion': 60, 'shoulderR.flexion': 70, 'shoulderR.abduction': 0, 'shoulderR.internalRotation': 40, 'elbowR.flexion': 80,
      'hipL.flexion': 14, 'hipL.abduction': 8, 'kneeL.flexion': 24, 'ankleL.dorsiflexion': 10, 'hipR.flexion': 18, 'hipR.abduction': 14, 'kneeR.flexion': 34, 'ankleR.dorsiflexion': 16,
    },
    biter: { 'neck.flexion': -2, 'neck.lateralFlexion': 6 },
    hands: { L: ['elbowL', 0.05, 0.08, 0.05], R: ['shoulderR', 0.02, -0.08, -0.12] },
    rounds: { L: ['shoulderL', 'elbowL', 0.6] },
    pushes: { R: ['head', 0.09, 0.06, 0.05] },
    from: [0.44, 0],
  },
  // the arm pulled to it and the teeth in the round of the shoulder
  shoulder_side: {
    victim: {
      'neck.lateralFlexion': -16, 'neck.twist': 22, 'head.lateralFlexion': -8, 'neck.flexion': 4, 'jaw.opening': 20, 'thoracic.lateralFlexion': -6, 'lumbar.lateralFlexion': -6, 'thoracic.twist': 6,
      'shoulderL.flexion': 24, 'shoulderL.abduction': 48, 'elbowL.flexion': 34, 'shoulderR.flexion': 66, 'shoulderR.abduction': 0, 'shoulderR.internalRotation': 40, 'elbowR.flexion': 84,
      'hipL.flexion': 10, 'hipL.abduction': 6, 'kneeL.flexion': 22, 'ankleL.dorsiflexion': 12, 'hipR.flexion': 22, 'hipR.abduction': 16, 'kneeR.flexion': 38, 'ankleR.dorsiflexion': 16,
    },
    biter: { 'neck.flexion': 4, 'head.flexion': 4 },
    hands: { L: ['wristL', 0, 0.05, 0.05], R: ['elbowL', 0, 0.02, -0.06] },
    rounds: { L: ['elbowL', 'wristL', 0.24], R: ['shoulderL', 'elbowL', 0.78] },
    pushes: { R: ['head', 0.09, 0.08, 0.05] },
    from: [0.55, 0.06],
  },
  // the arm drawn out straight, its weight hung back against it
  forearm_side: {
    victim: {
      'shoulderL.flexion': 38, 'shoulderL.abduction': 58, 'elbowL.flexion': 24, 'wristL.flexion': 20, 'shoulderR.flexion': 40, 'shoulderR.abduction': 26, 'elbowR.flexion': 74,
      'neck.flexion': 4, 'neck.twist': 34, 'head.flexion': 4, 'jaw.opening': 18, 'thoracic.lateralFlexion': -7, 'lumbar.lateralFlexion': -7, 'thoracic.twist': 14,
      'hipL.flexion': 14, 'hipL.abduction': 12, 'kneeL.flexion': 14, 'ankleL.dorsiflexion': 0, 'hipR.flexion': 24, 'hipR.abduction': 16, 'kneeR.flexion': 46, 'ankleR.dorsiflexion': 20,
    },
    biter: { 'neck.flexion': -4, 'head.flexion': 2 },
    hands: { R: ['elbowL', 0.02, -0.05, 0.05], L: ['wristL', -0.02, -0.04, 0.04] },
    rounds: { R: ['shoulderL', 'elbowL', 0.86], L: ['elbowL', 'wristL', 0.8] },
    pushes: {},
    from: [0.72, 0.42],
  },
  // hung on its back, a hand on each arm, the mouth where the neck comes out of the shoulders: the one bitten doubles over to have it off
  nape: {
    victim: {
      'lumbar.flexion': 22, 'thoracic.flexion': 18, 'neck.flexion': 14, 'neck.lateralFlexion': -16, 'neck.twist': -10, 'head.lateralFlexion': -6, 'jaw.opening': 20, 'thoracic.twist': -5,
      'shoulderL.flexion': -22, 'shoulderL.abduction': 26, 'elbowL.flexion': 104, 'shoulderR.flexion': 66, 'shoulderR.abduction': -6, 'shoulderR.internalRotation': 50, 'elbowR.flexion': 112,
      'hipL.flexion': 40, 'kneeL.flexion': 40, 'ankleL.dorsiflexion': 16, 'hipR.flexion': 24, 'kneeR.flexion': 34, 'ankleR.dorsiflexion': 20,
    },
    biter: { 'neck.flexion': -6, 'head.flexion': 2 },
    hands: { L: ['shoulderL', 0.04, -0.06, 0.08], R: ['shoulderR', -0.04, -0.06, 0.08] },
    rounds: { L: ['shoulderL', 'elbowL', 0.4], R: ['shoulderR', 'elbowR', 0.4] },
    pushes: { R: ['wristL', 0, 0.02, 0.05] },
    takes: true,
    from: [0.12, -0.42],
  },
  // on its belly behind them: both hands round the shank, the teeth in the calf; the one bitten looks back over the shoulder at it
  calf: {
    victim: {
      'hipL.flexion': -10, 'kneeL.flexion': 26, 'ankleL.dorsiflexion': 8, 'hipR.flexion': 26, 'kneeR.flexion': 34, 'ankleR.dorsiflexion': 14, 'lumbar.flexion': 10, 'thoracic.flexion': 8, 'thoracic.twist': 25, 'lumbar.twist': 5,
      'neck.twist': 40, 'neck.flexion': 12, 'head.twist': 10, 'head.flexion': 8, 'jaw.opening': 20, 'shoulderL.flexion': -10, 'shoulderL.abduction': 34, 'elbowL.flexion': 40, 'shoulderR.flexion': 40, 'shoulderR.abduction': 30, 'elbowR.flexion': 62,
    },
    biter: {},
    hands: { L: ['kneeL', 0.05, -0.1, 0], R: ['ankleL', -0.05, 0.1, -0.02] },
    rounds: { L: ['kneeL', 'ankleL', 0.52], R: ['kneeL', 'ankleL', 0.86] },
    pushes: {},
    from: [0.12, -0.6],
  },
}
const isDown = (site: BiteSite): boolean => site === 'leg' || site === 'calf'
/** Where the biter of a leg is: it drops to its knees and folds over the leg, or lies on its belly as it crawled, only its chest off the floor. */
const LOW: Readonly<Record<'kneels' | 'lies', Angles>> = {
  kneels: {
    'pelvis.flexion': 44, 'lumbar.flexion': 14, 'thoracic.flexion': 10, 'neck.flexion': -26, 'head.flexion': -12, 'jaw.opening': 30, 'hipL.flexion': 84, 'kneeL.flexion': 128, 'ankleL.dorsiflexion': -38, 'hipR.flexion': 76, 'kneeR.flexion': 120, 'ankleR.dorsiflexion': -38,
    'shoulderL.flexion': 96, 'shoulderR.flexion': 96, 'shoulderL.abduction': 24, 'shoulderR.abduction': 24, 'elbowL.flexion': 50, 'elbowR.flexion': 50, 'wristL.flexion': 24, 'wristR.flexion': 24,
  },
  lies: {
    'pelvis.flexion': 84, 'lumbar.flexion': -18, 'thoracic.flexion': -16, 'neck.flexion': -34, 'head.flexion': -14, 'jaw.opening': 30, 'hipL.flexion': 4, 'hipL.abduction': 8, 'kneeL.flexion': 8, 'ankleL.dorsiflexion': -38, 'hipR.flexion': 10, 'hipR.abduction': 14, 'kneeR.flexion': 24, 'ankleR.dorsiflexion': -38,
    'shoulderL.flexion': 130, 'shoulderR.flexion': 130, 'shoulderL.abduction': 24, 'shoulderR.abduction': 24, 'elbowL.flexion': 56, 'elbowR.flexion': 56, 'wristL.flexion': 24, 'wristR.flexion': 24,
  },
}
/** What the biter does with all of it: its weight hangs on the other, its knees giving. */
const LEANS: Angles = {
  'pelvis.flexion': 6, 'lumbar.flexion': 9, 'thoracic.flexion': 11, 'jaw.opening': 30, 'hipL.flexion': 22, 'kneeL.flexion': 30, 'ankleL.dorsiflexion': 14, 'hipR.flexion': 12, 'kneeR.flexion': 20, 'ankleR.dorsiflexion': 12,
  'shoulderL.flexion': 74, 'shoulderR.flexion': 74, 'shoulderL.abduction': 30, 'shoulderR.abduction': 30, 'elbowL.flexion': 60, 'elbowR.flexion': 60, 'wristL.flexion': 24, 'wristR.flexion': 24,
}
/** Joints that go the other way in a mirror. */
const TURNED = new Set(['lateralFlexion', 'twist'])
const mirrored = (angles: Angles, isMirrored: boolean): Angles => {
  if (!isMirrored) return angles
  return Object.fromEntries(Object.entries(angles).map(([name, value]) => {
    const [joint, axis] = name.split('.') as [string, string]
    if (/[LR]$/.test(joint)) return [`${joint.slice(0, -1)}${joint.endsWith('L') ? 'R' : 'L'}.${axis}`, value]
    return [name, TURNED.has(axis) ? -value : value]
  }))
}

/** What of its lean says how tall it stands, and the shares of it tried: a tall one folds down to the other, a short one stands up to it. */
const STANCE = ['lumbar.flexion', 'thoracic.flexion', 'hipL.flexion', 'kneeL.flexion', 'ankleL.dorsiflexion', 'hipR.flexion', 'kneeR.flexion', 'ankleR.dorsiflexion']
const LEANT = [1, 0.25, 2] as const
/** A tall one bitten by a short one is dragged down by the hands that hold it: what it bends at the most, and the shares tried. */
const STOOPED: Angles = {
  'hipL.flexion': 42, 'kneeL.flexion': 48, 'ankleL.dorsiflexion': 10, 'hipR.flexion': 42, 'kneeR.flexion': 48, 'ankleR.dorsiflexion': 10, 'lumbar.flexion': 18, 'thoracic.flexion': 18,
}
/** Dragged down from a side it sinks on its knees, over to the one that has it. */
const SUNK: Angles = {
  'hipL.flexion': 44, 'kneeL.flexion': 82, 'ankleL.dorsiflexion': 30, 'hipR.flexion': 44, 'kneeR.flexion': 82, 'ankleR.dorsiflexion': 30, 'lumbar.lateralFlexion': 7, 'thoracic.lateralFlexion': 7,
}
const STOOPS = [0, 0.35, 0.7, 1] as const
const plus = (angles: Angles, more: Angles, share: number): Angles => {
  const sum: Record<string, number> = { ...angles }
  for (const [name, value] of Object.entries(more)) sum[name] = (sum[name] ?? 0) + value * share
  return sum
}

/** The mouth closed on the skin (metres of it inside), and how near a perfect bite is near enough. */
const SINKS = 0.008
const NEAR = 0.012

/** The point of the skin a bite is at, of the posed victim, and the way out of it: `out` 0 to 2 and 3 to 5. */
const siteOn = (skeleton: Skeleton, posed: PosedSkeleton, shell: BodyShell, site: BiteSite, side: Side, isLying: boolean, out: Float64Array): void => {
  const at = (name: string, n: number): number => posed.position[skeleton.index.get(name)! * 3 + n]!
  const s = side === 'L' ? 1 : -1
  const [a, b, share, way] = site === 'neck' ? ['neck', 'head', 0.55, [s * 0.86, 0.1, 0.5]] as const
    : site === 'shoulder' ? ['neck', `shoulder${side}`, 0.6, [s * 0.18, 0.86, 0.48]] as const
    : site === 'nape' ? ['neck', `shoulder${side}`, 0.4, [s * 0.2, 0.62, -0.75]] as const
    : site === 'neck_side' ? ['neck', 'head', 0.5, [s, 0.1, 0.12]] as const
    : site === 'shoulder_side' ? [`shoulder${side}`, `elbow${side}`, 0.14, [s * 0.5, 0.84, 0.1]] as const
    : site === 'calf' ? [`knee${side}`, `ankle${side}`, 0.36, [s * 0.2, 0.05, -0.97]] as const
    : site === 'leg' ? [`knee${side}`, `ankle${side}`, isLying ? 0.5 : 0.3, [s * 0.62, 0.05, 0.78]] as const
    : [`elbow${side}`, `wrist${side}`, 0.52, [0, 0.45, 0.89]] as const
  const length = Math.hypot(...way)
  // out of the middle of the part until it is out of the skin
  const middle = [0, 1, 2].map((n) => at(a, n) + (at(b, n) - at(a, n)) * share)
  let far = 0.02
  while (far < 0.2 && depthIn(shell, posed, middle[0]! + (way[0] / length) * far, middle[1]! + (way[1] / length) * far, middle[2]! + (way[2] / length) * far) > 0) far += 0.003
  for (let n = 0; n < 3; n++) {
    out[n] = middle[n]! + (way[n]! / length) * (far - SINKS)
    out[n + 3] = way[n]! / length
  }
}

export type BiteHold = {
  readonly site: BiteSite
  readonly side: Side
  /** Whether the biter is down on the floor, and whether it lies there. */
  readonly isLow: boolean
  readonly isLying: boolean
  /** The biter's place in the victim's frame (its left, ahead; metres) and its yaw there: it looks at the victim's place. */
  readonly left: number
  readonly ahead: number
  readonly yaw: number
  readonly biter: Float64Array
  readonly victim: Float64Array
  /** The point of the skin bitten, in the victim's frame. */
  readonly at: readonly [number, number, number]
  /** The way out of the skin there. */
  readonly out: readonly [number, number, number]
  /** Metres from the mouth to that point, and how deep the two heads are in each other. */
  readonly misses: number
  readonly heads: number
  /** How far each hand that closes round a limb is from where it holds it (metres). */
  readonly grips: readonly number[]
  /** The hands of the biter that are closed on a limb: they stay on it whatever its body does (`biteFramesOf`). */
  readonly holds: readonly Side[]
  /** What is left of each pushing hand's way to its place (metres and more for what it goes through). */
  readonly pushes: readonly number[]
}

/** What the mouth's place is found by, each with its first stride (degrees). */
const TRUNK: readonly (readonly [string, number])[] = [
  ['lumbar.flexion', 8], ['thoracic.flexion', 8], ['thoracic.lateralFlexion', 6], ['neck.flexion', 8], ['neck.twist', 10], ['neck.lateralFlexion', 8], ['head.flexion', 6], ['kneeL.flexion', 10],
]
const ARM: readonly (readonly [string, number])[] = [['shoulder.flexion', 20], ['shoulder.abduction', 16], ['shoulder.internalRotation', 20], ['elbow.flexion', 20]]
/** What turns the palm to what it takes hold of, over the arm. */
const HOLDS: readonly (readonly [string, number])[] = [...ARM, ['forearm.pronation', 25], ['wrist.flexion', 14], ['wrist.radialDeviation', 8]]
/** Where the forearm's turn is looked for from: the way there is not downhill from every side. */
const TURNS = [-55, 0, 55] as const
/** And with the elbow out or in, when none of them got there: its own head is in the way. */
const WAYS = [0, 40, -40].flatMap((open) => TURNS.map((turn) => [turn, open] as const))
/** The flesh of the palm between the middle of the hand and what it holds, and what the forearm keeps off it (metres). */
const PALM = 0.014
const FOREARM = 0.035
/** How round the part of a limb at `share` between two joints is, from the sections its skin is drawn through (metres). */
const limbRadiusOf = ({ measures }: Skeleton, from: string, share: number): number => {
  const { sections } = measures
  const limb = /^shoulder/.test(from) ? sections.upperArm : /^elbow/.test(from) ? sections.forearm : sections.shank
  const round = (one: { readonly breadth: number; readonly depth: number }): number => (one.breadth + one.depth) / 4
  const u = (share - limb.proximal.at) / (limb.distal.at - limb.proximal.at)
  return round(limb.proximal) + (round(limb.distal) - round(limb.proximal)) * Math.min(1, Math.max(0, u))
}
/** Points of the biter's head tried against the victim's, in the half axes of its own. */
const SKULL = [[0, 0.1, 0.9], [0, 0.7, 0.7], [0.9, 0.2, 0.2], [-0.9, 0.2, 0.2], [0.7, 0.5, 0.5], [-0.7, 0.5, 0.5], [0.6, -0.3, 0.6], [-0.6, -0.3, 0.6], [0, 1, 0]] as const

/** The middle of the lips from the head joint, in the head's own frame (m). */
export const mouthPointOf = ({ measures }: Skeleton): readonly [number, number, number] => {
  const { subnasale } = faceLandmarksOf(measures)
  return [0, subnasale[0] - measures.sections.head.face.upperLip, subnasale[1]]
}

/**
 * How `biter` has its mouth on the `site` of `victim`, on its `side`, both on their feet on the same floor; for a leg it goes down on its knees, or lies as it crawled (`isLying`: it has no other place then). Some thousands of poses are tried (tens of milliseconds): ask once for a pair of bodies.
 */
export const biteHoldOf = (biter: Skeleton, victim: Skeleton, site: BiteSite, side: Side, isLying = false, pinned?: PinnedVictim): BiteHold => {
  if (isDown(site)) return attemptOf(biter, victim, site, side, 1, 0, isLying, pinned).finish()
  let best: Attempt | null = null
  for (const stoop of pinned ? [0] : STOOPS) {
    for (const lean of LEANT) {
      const tried = attemptOf(biter, victim, site, side, lean, stoop, false, pinned)
      if (!best || tried.misses + tried.heads < best.misses + best.heads) best = tried
      if (best.misses < NEAR && best.heads < NEAR) return best.finish()
    }
  }
  return best!.finish()
}

/** One that is held by others too: how it stands is theirs, and it has no hand left to push with. `from`: where the biter begins (its left, ahead; metres). */
export type PinnedVictim = { readonly pose: Float64Array; readonly from: readonly [left: number, ahead: number] }

/** What a biter that is down rests on: not its hands, which are on the leg. */
const ARMS = /^(upperArm|elbow|forearm|hand|fingers)/
const RESTS = GROUND_PARTS.flatMap((part, n) => (ARMS.test(part) ? [] : [n]))
/** The middle of an arm lying on the floor is this high (m). */
const OVER_FLOOR = 0.045
const HEIGHTS = new Float64Array(GROUND_PARTS.length)
/** Poses a biter in its own frame, on its soles; one that is down (`isLow`), on whatever of its trunk and legs is lowest. */
const placed = (skeleton: Skeleton, angles: Float64Array, posed: PosedSkeleton, isLow: boolean): void => {
  poseSkeleton(skeleton, angles, posed, !isLow)
  if (!isLow) return
  partHeights(groundOf(skeleton).volume, posed, HEIGHTS)
  const low = RESTS.reduce((least, n) => Math.min(least, HEIGHTS[n]!), Infinity)
  for (let n = 1; n < posed.position.length; n += 3) {
    posed.position[n] = posed.position[n]! - low
    posed.end[n] = posed.end[n]! - low
  }
}

/** The fingers of a hand shut on a wrist (degrees). */
const CLASPED = [['MCP', 55], ['PIP', 60], ['DIP', 30]] as const
/** Metres the biter goes from where it came (`gone`) before it is no longer on that side of them. */
const STRAYS = 0.3

type Attempt = { readonly misses: number; readonly heads: number; readonly finish: () => BiteHold }
const attemptOf = (biter: Skeleton, victim: Skeleton, site: BiteSite, side: Side, lean: number, stoop: number, isLying = false, pinned?: PinnedVictim): Attempt => {
  const spec = SITES[site]
  const isMirrored = side === 'R'
  const isLow = isDown(site)
  const taken = pinned ? Float64Array.from(pinned.pose) : declaredPose(victim, mirrored(plus(spec.victim, /_side$/.test(site) ? SUNK : STOOPED, stoop), isMirrored))
  const held = createPosedSkeleton(victim)
  poseSkeleton(victim, taken, held, true)
  const shell = bodyShellOf(victim)
  const goal = new Float64Array(6)
  siteOn(victim, held, shell, site, side, isLying, goal)

  const angles = declaredPose(biter, mirrored(isLow ? LOW[isLying ? 'lies' : 'kneels'] : { ...LEANS, ...Object.fromEntries(STANCE.map((name) => [name, LEANS[name]! * lean])), ...spec.biter }, isMirrored))
  const first = Float64Array.from(angles)
  const { min, max } = limitsOf(biter)
  const posed = createPosedSkeleton(biter)
  const head = biter.index.get('head')!
  const own = bodyShellOf(biter).head
  const reference = [0, 1, 2].map((n) => biter.reference[head * 3 + n]!)
  const mouth = mouthPointOf(biter)
  const place = pinned ? { left: pinned.from[0], ahead: pinned.from[1] } : { left: spec.from[0] * (isMirrored ? -1 : 1), ahead: spec.from[1] }
  const P = new Float64Array(3)
  /** A point of the biter (`v`, posed in its own frame) seen from the victim. */
  const seen = (x: number, y: number, z: number): void => {
    const far = Math.hypot(place.left, place.ahead) || 1
    const [s, c] = [-place.left / far, -place.ahead / far]
    P[0] = place.left + c * x + s * z
    P[1] = y
    P[2] = place.ahead - s * x + c * z
  }
  const ofHead = (x: number, y: number, z: number): void => {
    const o = head * 4
    const [qx, qy, qz, qw] = [posed.orientation[o]!, posed.orientation[o + 1]!, posed.orientation[o + 2]!, posed.orientation[o + 3]!]
    const [tx, ty, tz] = [2 * (qy * z - qz * y), 2 * (qz * x - qx * z), 2 * (qx * y - qy * x)]
    seen(posed.position[head * 3]! + x + qw * tx + qy * tz - qz * ty, posed.position[head * 3 + 1]! + y + qw * ty + qz * tx - qx * tz, posed.position[head * 3 + 2]! + z + qw * tz + qx * ty - qy * tx)
  }
  const joint = (name: string): void => {
    const at = biter.index.get(name)! * 3
    seen(posed.position[at]!, posed.position[at + 1]!, posed.position[at + 2]!)
  }
  const build = (): void => placed(biter, angles, posed, isLow)
  const missOf = (): number => {
    ofHead(mouth[0], mouth[1], mouth[2])
    return Math.hypot(P[0]! - goal[0]!, P[1]! - goal[1]!, P[2]! - goal[2]!)
  }
  const headsOf = (): number => {
    let deepest = 0
    for (const [x, y, z] of SKULL) {
      ofHead(own[1]! - reference[0]! + x * own[4]!, own[2]! - reference[1]! + y * own[5]!, own[3]! - reference[2]! + z * own[6]!)
      deepest = Math.max(deepest, depthIn(shell, held, P[0]!, P[1]!, P[2]!, { head: true, torso: true }))
    }
    return deepest
  }
  const strayOf = (slots: readonly number[]): number => slots.reduce((sum, slot) => sum + ((angles[slot]! - first[slot]!) / 60) ** 2, 0)
  /** Comes down `costOf` by the joints at `slots` (and its place), a stride of each at a time. */
  const settle = (slots: readonly number[], strides: readonly number[], costOf: () => number, isPlaced: boolean, rounds: number): void => {
    build()
    let best = costOf()
    for (let round = 0, scale = 1; round < rounds; round++) {
      let isBetter = false
      slots.forEach((slot, n) => {
        for (const way of [1, -1]) {
          const was = angles[slot]!
          angles[slot] = Math.min(max[slot]!, Math.max(min[slot]!, was + way * scale * strides[n]!))
          build()
          const cost = costOf()
          if (cost < best - 1e-7) {
            best = cost
            isBetter = true
            break
          }
          angles[slot] = was
        }
      })
      build()
      if (isPlaced) {
        for (const key of ['left', 'ahead'] as const) {
          for (const way of [1, -1]) {
            const was = place[key]
            place[key] = was + way * scale * 0.05
            const cost = costOf()
            if (cost < best - 1e-7) {
              best = cost
              isBetter = true
              break
            }
            place[key] = was
          }
        }
      }
      if (!isBetter) scale /= 2
      if (scale < 0.02) break
    }
  }
  const slotOf = (name: string): number => poseSlot(biter, ...(name.split('.') as [string, string]))
  const moves = isLow ? [...TRUNK.filter(([name]) => name !== 'kneeL.flexion'), ['pelvis.flexion', 8] as const] : TRUNK
  const trunk = moves.map(([name]) => slotOf(name))
  const chestIn = (): number => {
    if (isLow) return 0
    seen(posed.position[biter.index.get('thoracic')! * 3]!, posed.position[biter.index.get('thoracic')! * 3 + 1]!, posed.position[biter.index.get('thoracic')! * 3 + 2]!)
    return Math.max(0, 0.3 - Math.hypot(P[0]! - held.position[victim.index.get('thoracic')! * 3]!, P[2]! - held.position[victim.index.get('thoracic')! * 3 + 2]!))
  }
  // one dragged down bends away from where it stood, and the biter goes with the part it is after
  if (stoop > 0 && !pinned) {
    const upright = createPosedSkeleton(victim)
    poseSkeleton(victim, declaredPose(victim, mirrored(spec.victim, isMirrored)), upright, true)
    const stood = new Float64Array(6)
    siteOn(victim, upright, shell, site, side, isLying, stood)
    place.left += goal[0]! - stood[0]!
    place.ahead += goal[2]! - stood[2]!
  }
  const came = { ...place }
  const gone = (): number => Math.max(0, Math.hypot(place.left - came.left, place.ahead - came.ahead) - STRAYS)
  settle(trunk, moves.map(([, stride]) => stride), () => 6 * missOf() + 6 * gone() + 9 * headsOf() + 3 * chestIn() + 0.05 * strayOf(trunk), true, 40)
  const [misses, heads] = [missOf(), headsOf()]
  /** The hand `hand` closed round a limb of the victim: across it, the palm on it and the fingers as far as they go. How far the palm is from where it holds (metres). */
  const gripRound = (hand: Side, [from, to, share]: readonly [string, string, number], blockedOf: () => number): number => {
    const other = (name: string): string => (isMirrored ? name.replace(/[LR]$/, (one) => (one === 'L' ? 'R' : 'L')) : name)
    const [a, b] = [victim.index.get(other(from))! * 3, victim.index.get(other(to))! * 3]
    // the limb as the biter has it, in its own frame
    const far = Math.hypot(place.left, place.ahead) || 1
    const [s, c] = [-place.left / far, -place.ahead / far]
    const own3 = (at: number): readonly [number, number, number] => {
      const [dx, dz] = [held.position[at]! - place.left, held.position[at + 2]! - place.ahead]
      return [c * dx - s * dz, held.position[at + 1]!, s * dx + c * dz]
    }
    const [top, end] = [own3(a), own3(b)]
    const long = Math.hypot(end[0] - top[0], end[1] - top[1], end[2] - top[2])
    const axis = [0, 1, 2].map((n) => (end[n]! - top[n]!) / long) as [number, number, number]
    const on = [0, 1, 2].map((n) => top[n]! + (end[n]! - top[n]!) * share) as [number, number, number]
    const radius = limbRadiusOf(victim, from, share)
    const [wrist, elbow] = [biter.index.get(`wrist${hand}`)!, biter.index.get(`elbow${hand}`)! * 3]
    const palm = palmOfWrist(biter, hand)
    const frame = HAND_FRAME[hand]
    const turned = ([x, y, z]: readonly [number, number, number]): [number, number, number] => {
      const [qx, qy, qz, qw] = [0, 1, 2, 3].map((n) => posed.orientation[wrist * 4 + n]!) as [number, number, number, number]
      const [tx, ty, tz] = [2 * (qy * z - qz * y), 2 * (qz * x - qx * z), 2 * (qx * y - qy * x)]
      return [x + qw * tx + qy * tz - qz * ty, y + qw * ty + qz * tx - qx * tz, z + qw * tz + qx * ty - qy * tx]
    }
    const middleOf = (x: readonly number[]): [number, number, number] => [0, 1, 2].map((n) => posed.position[wrist * 3 + n]! + x[n]! * palm) as [number, number, number]
    /** How far inside the limb the point `share` of the way up the forearm is. */
    const throughIt = (up: number): number => {
      const at = [0, 1, 2].map((n) => posed.position[wrist * 3 + n]! + (posed.position[elbow + n]! - posed.position[wrist * 3 + n]!) * up)
      const along = Math.min(long, Math.max(0, axis.reduce((sum, one, n) => sum + one * (at[n]! - top[n]!), 0)))
      return Math.max(0, radius + FOREARM - Math.hypot(...axis.map((one, n) => at[n]! - top[n]! - one * along)))
    }
    const missOfPalm = (): number => {
      const [x, y] = [turned(frame.x), turned(frame.y)]
      const middle = middleOf(x)
      return Math.hypot(...[0, 1, 2].map((n) => middle[n]! - y[n]! * (radius + PALM) - on[n]!))
    }
    const slots = HOLDS.map(([joined]) => slotOf(joined.replace('.', `${hand}.`)))
    const costOf = (): number => {
      const x = turned(frame.x)
      const askew = x[0] * axis[0] + x[1] * axis[1] + x[2] * axis[2]
      return 5 * missOfPalm() + 0.12 * askew * askew + 5 * (throughIt(0.35) + throughIt(0.7)) + 8 * blockedOf() + 0.012 * strayOf(slots)
    }
    const begun = slots.map((slot) => angles[slot]!)
    let best = Infinity
    let kept = begun
    let gap = Infinity
    for (const [turn, open] of WAYS) {
      if (open !== 0 && gap < PALM) break
      slots.forEach((slot, n) => { angles[slot] = begun[n]! })
      angles[slots[1]!] = Math.min(max[slots[1]!]!, Math.max(min[slots[1]!]!, begun[1]! + open))
      const forearm = slots[ARM.length]!
      angles[forearm] = Math.min(max[forearm]!, Math.max(min[forearm]!, first[forearm]! + turn))
      settle(slots, HOLDS.map(([, stride]) => stride), costOf, false, 30)
      build()
      const cost = costOf()
      if (cost >= best) continue
      best = cost
      gap = missOfPalm()
      kept = slots.map((slot) => angles[slot]!)
    }
    slots.forEach((slot, n) => { angles[slot] = kept[n]! })
    build()
    // the limb in the frame of the hand, from the middle of its palm: the fingers close until they are on it
    const axes = [turned(frame.x), turned(frame.y), turned(frame.z)] as const
    const middle = middleOf(axes[0])
    const inHand = (at: readonly [number, number, number]): [number, number, number] => axes.map((one) => one.reduce((sum, value, n) => sum + value * (at[n]! - middle[n]!), 0)) as [number, number, number]
    applyClosure(closeOver(biter, hand, [{ a: inHand(top), b: inHand(end), radius }]), angles)
    return missOfPalm()
  }
  const finish = (): BiteHold => {
  const pushes: number[] = []
  const rounds: (() => number)[] = []
  const biterShell = bodyShellOf(biter)
  // then each hand to what it holds, round the outside of the body and not through it
  for (const hand of ['L', 'R'] as const) {
    const [name, left, up, ahead] = spec.hands[isMirrored ? (hand === 'L' ? 'R' : 'L') : hand]
    const on = isMirrored ? name.replace(/[LR]$/, (s) => (s === 'L' ? 'R' : 'L')) : name
    const at = victim.index.get(on)! * 3
    const [gx, gy, gz] = [held.position[at]! + left * (isMirrored ? -1 : 1), held.position[at + 1]! + up, held.position[at + 2]! + ahead]
    const slots = ARM.map(([joined]) => slotOf(joined.replace('.', `${hand}.`)))
    const depthOf = (a: string, b: string, share: number): number => {
      const [i, j] = [biter.index.get(a)! * 3, biter.index.get(b)! * 3]
      const mix = (n: number): number => posed.position[i + n]! + (posed.position[j + n]! - posed.position[i + n]!) * share
      seen(mix(0), mix(1), mix(2))
      return depthIn(shell, held, P[0]!, P[1]!, P[2]!, { torso: true, head: true }, 0.035)
    }
    const bodyIn = (): number => depthOf(`elbow${hand}`, `wrist${hand}`, 0) + depthOf(`elbow${hand}`, `wrist${hand}`, 0.5) + depthOf(`elbow${hand}`, `wrist${hand}`, 1) + depthOf(`shoulder${hand}`, `elbow${hand}`, 0.6)
    // down there the floor is in the way of its arms
    const floorIn = (): number => (isLow ? ['elbow', 'wrist', 'middleMCP', 'middleDIP'].reduce((sum, one) => sum + Math.max(0, OVER_FLOOR - posed.position[biter.index.get(one + hand)! * 3 + 1]!), 0) : 0)
    settle(slots, ARM.map(([, stride]) => stride), () => {
      const inside = bodyIn()
      joint(`middleMCP${hand}`)
      return 3 * Math.hypot(P[0]! - gx, P[1]! - gy, P[2]! - gz) + 8 * (inside + floorIn()) + 0.03 * strayOf(slots)
    }, false, 26)
    const round = spec.rounds?.[isMirrored ? (hand === 'L' ? 'R' : 'L') : hand]
    if (round) rounds.push(() => {
      const ownHead = (): number => ['elbow', 'wrist', 'middleMCP'].reduce((sum, one) => {
        const at = biter.index.get(one + hand)! * 3
        return sum + depthIn(biterShell, posed, posed.position[at]!, posed.position[at + 1]!, posed.position[at + 2]!, { head: true }, one === 'elbow' ? 0.04 : 0.025)
      }, 0)
      return gripRound(hand, round, () => bodyIn() + floorIn() + ownHead())
    })
  }
  build()
  // and the hands of the one bitten on the biter: pushing at its chest and its face
  const far = Math.hypot(place.left, place.ahead) || 1
  const [s, c] = [-place.left / far, -place.ahead / far]
  /** How deep a point of the victim is in the biter. */
  const depthInBiter = (x: number, y: number, z: number): number => {
    const [dx, dz] = [x - place.left, z - place.ahead]
    return depthIn(biterShell, posed, c * dx - s * dz, y, s * dx + c * dz, { torso: true, head: true }, 0.035)
  }
  const limits = limitsOf(victim)
  const start = Float64Array.from(taken)
  for (const hand of ['L', 'R'] as const) {
    const push = spec.pushes[isMirrored ? (hand === 'L' ? 'R' : 'L') : hand]
    if (!push || pinned) continue
    const [name, left, up, ahead] = push
    joint(isMirrored ? name.replace(/[LR]$/, (one) => (one === 'L' ? 'R' : 'L')) : name)
    const aside = left * (isMirrored ? -1 : 1)
    const [gx, gy, gz] = [P[0]! + c * aside + s * ahead, P[1]! + up, P[2]! - s * aside + c * ahead]
    const slots = ARM.map(([joined]) => poseSlot(victim, ...(joined.replace('.', `${hand}.`).split('.') as [string, string])))
    const [shoulder, elbow, wrist, knuckle] = ['shoulder', 'elbow', 'wrist', 'middleMCP'].map((one) => victim.index.get(one + hand)! * 3) as [number, number, number, number]
    const depthOf = (a: number, b: number, share: number): number => {
      const at = (n: number): number => held.position[a + n]! + (held.position[b + n]! - held.position[a + n]!) * share
      const [x, y, z] = [at(0), at(1), at(2)]
      return depthInBiter(x, y, z) + (share > 0.4 || a !== shoulder ? depthIn(shell, held, x, y, z, { torso: true, head: true }, 0.02) : 0)
    }
    const costOf = (): number => {
      poseSkeleton(victim, taken, held, true)
      const inside = depthOf(elbow, wrist, 0) + depthOf(elbow, wrist, 0.5) + depthOf(elbow, wrist, 1) + depthOf(shoulder, elbow, 0.6)
      const stray = slots.reduce((sum, slot) => sum + ((taken[slot]! - start[slot]!) / 60) ** 2, 0)
      return 3 * Math.hypot(held.position[knuckle]! - gx, held.position[knuckle + 1]! - gy, held.position[knuckle + 2]! - gz) + 8 * inside + 0.03 * stray
    }
    let best = costOf()
    for (let round = 0, scale = 1; round < 26 && scale > 0.02; round++) {
      let isBetter = false
      slots.forEach((slot, n) => {
        for (const way of [1, -1]) {
          const was = taken[slot]!
          taken[slot] = Math.min(limits.max[slot]!, Math.max(limits.min[slot]!, was + way * scale * ARM[n]![1]))
          const cost = costOf()
          if (cost < best - 1e-7) {
            best = cost
            isBetter = true
            break
          }
          taken[slot] = was
        }
      })
      if (!isBetter) scale /= 2
    }
    // the palm flat on what it pushes
    taken[poseSlot(victim, `wrist${hand}`, 'flexion')] = spec.takes ? 12 : -35
    if (spec.takes) for (const finger of ['index', 'middle', 'ring', 'little']) for (const [knuckle, bend] of CLASPED) taken[poseSlot(victim, `${finger}${knuckle}${hand}`, 'flexion')] = bend
    pushes.push(best)
  }
  // and only then the hands of the biter close: on the arms where the pushing left them
  poseSkeleton(victim, taken, held, true)
  const grips = rounds.map((grip) => grip())
  const holds = (['L', 'R'] as const).filter((hand) => spec.rounds?.[isMirrored ? (hand === 'L' ? 'R' : 'L') : hand])
  return { site, side, isLow, isLying, left: place.left, ahead: place.ahead, yaw: Math.atan2(-place.left, -place.ahead), biter: Float64Array.from(angles), victim: taken, at: [goal[0]!, goal[1]!, goal[2]!], out: [goal[3]!, goal[4]!, goal[5]!], misses, heads, pushes, grips, holds }
  }
  return { misses, heads, finish }
}

/** Seconds of a bite: the while it has hold and strains to get its mouth there (over and over), the lunge to the skin, a round of the jaws on it, and the flesh torn off. */
export const BITE_SECONDS = { strain: 1.7, lunge: 0.42, chew: 0.92, tear: 0.62 } as const
const smooth = (t: number): number => {
  const u = Math.min(1, Math.max(0, t))
  return u * u * (3 - 2 * u)
}
export type BiteFrames = { readonly strain: readonly MixablePose[]; readonly lunge: readonly MixablePose[]; readonly chew: readonly MixablePose[]; readonly tear: readonly MixablePose[] }
/** Share of the trunk's sway one on the floor has. */
const LOW_TRUNK = 0.35
/** And one at their side, whose hands both have the one arm: farther back they would slip on it. */
const SIDE_TRUNK = 0.2
/** What of the hand is kept in its place: where it is and, by two of its knuckles, how it is turned. */
const KEPT = ['wrist', 'middleMCP', 'thumbMCP'] as const
/** Degrees an angle is tried by, what holds it to what it was in the hold (metres a degree), and the most it goes in one round. */
const TRIED = 0.5
const STIFF = 2e-5
const TURN_MOST = 14
const KEEP_ROUNDS = 10
/**
 * The arm of `hand` with its hand where `kept` has it, whatever the shoulder of `posed` did: the angles of the arm in `pose` take it up (a mix of two frames is made of their angles), by rounds of
 * damped least squares over the bones of the arm alone. Out of its reach, the hand comes as near as the arm goes.
 */
const keepHand = (skeleton: Skeleton, pose: Float64Array, posed: PosedSkeleton, kept: PosedSkeleton, hand: Side): void => {
  const under = skeleton.index.get(`shoulder${hand}`)!
  const arm: number[] = []
  for (let joint = under; joint < skeleton.count; joint++) if (joint === under || arm.includes(skeleton.parent[joint]!)) arm.push(joint)
  const points = KEPT.map((one) => skeleton.index.get(one + hand)! * 3)
  const slots = HOLDS.map(([name]) => poseSlot(skeleton, ...(name.replace('.', `${hand}.`).split('.') as [string, string])))
  const { min, max } = limitsOf(skeleton)
  const first = slots.map((slot) => pose[slot]!)
  const missOf = (): number[] => {
    poseJoints(skeleton, pose, posed, arm, 0, arm.length)
    return [...points.flatMap((at) => [0, 1, 2].map((n) => posed.position[at + n]! - kept.position[at + n]!)), ...slots.map((slot, n) => (pose[slot]! - first[n]!) * STIFF)]
  }
  const sizeOf = (miss: readonly number[]): number => miss.reduce((sum, one) => sum + one * one, 0)
  let miss = missOf()
  let damp = 1e-8
  for (let round = 0; round < KEEP_ROUNDS && sizeOf(miss) > 1e-8; round++) {
    const slopes = slots.map((slot) => {
      const was = pose[slot]!
      const way = was + TRIED > max[slot]! ? -TRIED : TRIED
      pose[slot] = was + way
      const moved = missOf()
      pose[slot] = was
      return moved.map((one, n) => (one - miss[n]!) / way)
    })
    const rows = slopes.map((a, row) => [...slopes.map((b, column) => a.reduce((sum, one, n) => sum + one * b[n]!, row === column ? damp : 0)), -a.reduce((sum, one, n) => sum + one * miss[n]!, 0)])
    const turns = solved(rows)
    const before = slots.map((slot) => pose[slot]!)
    slots.forEach((slot, n) => { pose[slot] = Math.min(max[slot]!, Math.max(min[slot]!, before[n]! + Math.min(TURN_MOST, Math.max(-TURN_MOST, turns[n]!)))) })
    const tried = missOf()
    if (sizeOf(tried) < sizeOf(miss)) {
      miss = tried
      damp /= 4
      continue
    }
    slots.forEach((slot, n) => { pose[slot] = before[n]! })
    damp *= 30
  }
  missOf()
}
/** The unknowns of a small system of equations, each row its factors and its sum (its diagonal is never zero: it is damped). */
const solved = (rows: readonly number[][]): number[] => {
  const size = rows.length
  for (let k = 0; k < size; k++) {
    for (let row = k + 1; row < size; row++) {
      const share = rows[row]![k]! / rows[k]![k]!
      for (let n = k; n <= size; n++) rows[row]![n] = rows[row]![n]! - share * rows[k]![n]!
    }
  }
  const out = new Array<number>(size).fill(0)
  for (let k = size - 1; k >= 0; k--) out[k] = (rows[k]![size]! - out.reduce((sum, one, n) => (n > k ? sum + one * rows[k]![n]! : sum), 0)) / rows[k]![k]!
  return out
}
/** The frames of the biter of `hold`, over its own place: it draws back and goes in, works its jaws with its mouth where it is, and tears its head away. */
export const biteFramesOf = (biter: Skeleton, hold: BiteHold, samplesPerSecond = 30): BiteFrames => {
  const posed = createPosedSkeleton(biter)
  const pose = createPose(biter)
  const s = hold.side === 'L' ? 1 : -1
  const slot = (name: string): number => poseSlot(biter, ...(name.split('.') as [string, string]))
  const { min, max } = limitsOf(biter)
  const kept = createPosedSkeleton(biter)
  placed(biter, Float64Array.from(hold.biter), kept, hold.isLow)
  // on the floor its trunk hangs on its arms: it has little to draw back by
  const trunk = hold.isLow ? LOW_TRUNK : /_side$/.test(hold.site) ? SIDE_TRUNK : 1
  const frameOf = (jaw: number, more: Angles): MixablePose => {
    pose.set(hold.biter)
    pose[slot('jaw.opening')] = jaw
    for (const [name, value] of Object.entries(more)) {
      const k = slot(name)
      pose[k] = Math.min(max[k]!, Math.max(min[k]!, pose[k]! + value * (/^(thoracic|lumbar)/.test(name) ? trunk : 1)))
    }
    placed(biter, pose, posed, hold.isLow)
    for (const hand of hold.holds) keepHand(biter, pose, posed, kept, hand)
    return mixablePoseOf(biter, posed)
  }
  const sample = (seconds: number, at: (t: number) => MixablePose): readonly MixablePose[] => {
    const count = Math.max(2, Math.round(seconds * samplesPerSecond))
    return Array.from({ length: count }, (_, k) => at(k / (count - 1)))
  }
  return {
    // held off: its jaws snap short of it, its head hunts for a way in and its trunk pulls on the hands, which do not let go
    strain: sample(BITE_SECONDS.strain, (t) => {
      const turn = t * Math.PI * 2
      const [pull, hunt] = [0.5 - 0.5 * Math.cos(turn * 2), Math.sin(turn)]
      const back = 0.7 - 0.3 * pull
      const snap = 0.5 + 0.5 * Math.cos(turn * 3)
      return frameOf(14 + 20 * snap, {
        'thoracic.flexion': -14 * back, 'lumbar.flexion': -8 * back, 'neck.flexion': -12 * back + 5 * pull, 'neck.twist': 9 * hunt, 'neck.lateralFlexion': 6 * Math.sin(turn + 0.9),
        'head.lateralFlexion': 5 * Math.sin(turn + 1.5), 'thoracic.twist': 4 * Math.sin(turn - 0.5), 'thoracic.lateralFlexion': 3 * hunt,
      })
    }),
    lunge: sample(BITE_SECONDS.lunge, (t) => {
      // back a little, then all at once
      const back = Math.sin(Math.PI * Math.min(1, t / 0.55)) * 0.6 + (1 - smooth(t / 0.9)) * 0.7
      return frameOf(34 - 6 * smooth(t), { 'thoracic.flexion': -14 * back, 'lumbar.flexion': -8 * back, 'neck.flexion': -12 * back, 'shoulderL.abduction': 14 * back, 'shoulderR.abduction': 14 * back })
    }),
    // shut on it, a pull to a side and the other, open and shut again
    chew: sample(BITE_SECONDS.chew, (t) => {
      const bite = 0.5 + 0.5 * Math.cos(t * Math.PI * 4)
      const pull = Math.sin(t * Math.PI * 2)
      return frameOf(5 + 23 * bite, { 'head.lateralFlexion': 5 * pull * s, 'neck.twist': 3 * Math.sin(t * Math.PI * 4), 'thoracic.twist': 2.5 * pull, 'elbowL.flexion': 5 * pull, 'elbowR.flexion': -5 * pull })
    }),
    tear: sample(BITE_SECONDS.tear, (t) => {
      const away = smooth((t - 0.12) / 0.5)
      return frameOf(28 - 25 * smooth(t / 0.16) + 10 * smooth((t - 0.75) / 0.25), { 'neck.flexion': -26 * away, 'head.flexion': -12 * away, 'neck.lateralFlexion': -16 * s * away, 'neck.twist': -14 * s * away, 'thoracic.flexion': -14 * away, 'lumbar.flexion': -6 * away })
    }),
  }
}
