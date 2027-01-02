import { knockoutRiseSecondsOf } from './clip-seconds'
import { MOTION_GROUPS, motionGroupSlotsOf } from './fall-motion'
import { declaredPose } from './ground/solve'
import { bendPose, createMixablePose, liftPose, mixablePoseOf, mixPosesByGroup, movePose } from './pose-mix'
import type { MixablePose } from './pose-mix'
import type { RiseExit } from './rise-exit'
import { slackElbows, slackHands } from './slack-arms'
import { createPose, createPosedSkeleton, poseSkeleton } from './skeleton'
import type { Skeleton } from './skeleton'
import { UNDEAD_BACK_CRACKS, UNDEAD_BACK_EXIT } from './undead-back-rise'
import { createFloorSettler } from './undead-floor'
import { settleByWeight } from './undead-weight'
import type { Carried } from './undead-weight'
import { followAtWall, wallHoldOf } from './wall-hold'
import type { WallAtHand } from './wall-hold'

/**
 * How a dead body moves when nobody is at home: it stands crooked and never quite still, its muscles fire by themselves now and then, its parts follow one another, and it gets off the floor
 * without a plan. The traits are those the makers of World War Z tell of theirs (twitchy, muscles that do not always fire right, no pain and no care for itself; docs/referencias-tecnicas.md) and
 * the slumped shoulders and tilted head of the stage; every number is a design value, no source.
 */

type Angles = Readonly<Record<string, number>>
const TURN = Math.PI * 2
/** Seconds a crowd gives a rise. */
export const UNDEAD_RISE_SECONDS = knockoutRiseSecondsOf()
const RISE_SECONDS = UNDEAD_RISE_SECONDS
const RAD = Math.PI / 180
const smooth = (t: number): number => t * t * (3 - 2 * t)
const clamp01 = (t: number): number => Math.min(1, Math.max(0, t))
/** A stable number from 0 to 1 of `seed` and `salt`. */
const drawOf = (seed: number, salt: number): number => {
  let h = Math.imul((Math.floor(seed) ^ Math.imul(salt + 1, 0x9e3779b1)) >>> 0, 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

// ---- standing

/** The ways a dead body stands: weight on one leg, a shoulder down, the head hung to a side. Each has its mirror. */
const STANCES: readonly Angles[] = [
  { 'pelvis.flexion': 5, 'pelvis.lateralFlexion': 5, 'lumbar.flexion': 12, 'lumbar.lateralFlexion': -7, 'thoracic.flexion': 18, 'thoracic.lateralFlexion': 7, 'neck.flexion': 6, 'neck.lateralFlexion': 16, 'head.lateralFlexion': 8, 'neck.twist': -8, 'jaw.opening': 9,
    'shoulderL.flexion': 14, 'shoulderR.flexion': 5, 'shoulderL.abduction': 9, 'shoulderR.abduction': 13, 'elbowL.flexion': 24, 'elbowR.flexion': 9, 'wristL.flexion': 34, 'wristR.flexion': 18,
    'hipL.flexion': 9, 'hipR.flexion': 17, 'kneeL.flexion': 6, 'kneeR.flexion': 27, 'ankleL.dorsiflexion': 2, 'ankleR.dorsiflexion': 14, 'hipL.abduction': 4, 'hipR.abduction': 9, 'hipL.internalRotation': -10, 'hipR.internalRotation': 20 },
  { 'pelvis.flexion': 12, 'pelvis.twist': 9, 'lumbar.flexion': 20, 'lumbar.lateralFlexion': 5, 'thoracic.flexion': 22, 'thoracic.twist': -14, 'neck.flexion': -14, 'neck.lateralFlexion': -13, 'head.flexion': -5, 'jaw.opening': 13,
    'shoulderL.flexion': 36, 'shoulderR.flexion': 22, 'shoulderL.abduction': 10, 'shoulderR.abduction': 8, 'elbowL.flexion': 12, 'elbowR.flexion': 38, 'wristL.flexion': 40, 'wristR.flexion': 26,
    'hipL.flexion': 26, 'hipR.flexion': 14, 'kneeL.flexion': 24, 'kneeR.flexion': 14, 'ankleL.dorsiflexion': 10, 'ankleR.dorsiflexion': 12, 'hipL.abduction': 7, 'hipR.abduction': 6, 'hipL.internalRotation': 17, 'hipR.internalRotation': 12 },
  { 'pelvis.flexion': 2, 'pelvis.lateralFlexion': -4, 'lumbar.flexion': 4, 'lumbar.lateralFlexion': 9, 'thoracic.flexion': 11, 'thoracic.lateralFlexion': 6, 'thoracic.twist': 8, 'neck.flexion': 22, 'neck.lateralFlexion': 9, 'head.flexion': 7, 'jaw.opening': 5,
    'shoulderL.flexion': 4, 'shoulderR.flexion': 12, 'shoulderL.abduction': 14, 'shoulderR.abduction': 7, 'elbowL.flexion': 7, 'elbowR.flexion': 15, 'wristL.flexion': 14, 'wristR.flexion': 38,
    'hipL.flexion': 12, 'hipR.flexion': 5, 'kneeL.flexion': 19, 'kneeR.flexion': 5, 'ankleL.dorsiflexion': 9, 'ankleR.dorsiflexion': 2, 'hipL.abduction': 7, 'hipR.abduction': 3, 'hipL.internalRotation': -22, 'hipR.internalRotation': 11 },
  // its weight on one leg, the knee of the other fallen in, the head thrown back over a shoulder, the hands hooked by its thighs
  { 'pelvis.flexion': -2, 'pelvis.lateralFlexion': 7, 'lumbar.flexion': -9, 'lumbar.lateralFlexion': -11, 'thoracic.flexion': -4, 'thoracic.lateralFlexion': 6, 'thoracic.twist': 7, 'neck.flexion': -24, 'neck.lateralFlexion': 17, 'neck.twist': -10, 'head.flexion': -9, 'head.lateralFlexion': 7, 'jaw.opening': 17,
    'shoulderL.flexion': 12, 'shoulderR.flexion': 3, 'shoulderL.abduction': 11, 'shoulderR.abduction': 17, 'elbowL.flexion': 34, 'elbowR.flexion': 26, 'wristL.flexion': 30, 'wristR.flexion': 42,
    'hipL.flexion': 2, 'hipR.flexion': 20, 'kneeL.flexion': 14, 'kneeR.flexion': 36, 'hipL.abduction': 2, 'hipR.abduction': 12, 'hipL.internalRotation': 8, 'hipR.internalRotation': 27 },
  // hung from its own shoulders: the head on the chest, the arms dead weight before it
  { 'pelvis.flexion': 9, 'pelvis.lateralFlexion': -3, 'lumbar.flexion': 18, 'lumbar.lateralFlexion': 6, 'thoracic.flexion': 24, 'thoracic.twist': 6, 'neck.flexion': 38, 'neck.lateralFlexion': -9, 'head.flexion': 14, 'head.lateralFlexion': -6, 'jaw.opening': 11,
    'shoulderL.flexion': 32, 'shoulderR.flexion': 44, 'shoulderL.abduction': 7, 'shoulderR.abduction': 12, 'elbowL.flexion': 14, 'elbowR.flexion': 27, 'wristL.flexion': 26, 'wristR.flexion': 44,
    'hipL.flexion': 25, 'hipR.flexion': 14, 'kneeL.flexion': 30, 'kneeR.flexion': 16, 'hipL.abduction': 5, 'hipR.abduction': 8, 'hipL.internalRotation': 19, 'hipR.internalRotation': 5 },
  // it howls: the head back, the jaw as far down as it goes, an arm out for what it wants and the other forgotten
  { 'pelvis.flexion': 4, 'pelvis.twist': -7, 'lumbar.flexion': -5, 'lumbar.lateralFlexion': 5, 'thoracic.flexion': 3, 'thoracic.lateralFlexion': -7, 'thoracic.twist': 13, 'neck.flexion': -27, 'neck.lateralFlexion': -8, 'head.flexion': -11, 'jaw.opening': 30,
    'shoulderL.flexion': 9, 'shoulderR.flexion': 71, 'shoulderL.abduction': 19, 'shoulderR.abduction': 21, 'elbowL.flexion': 20, 'elbowR.flexion': 36, 'wristL.flexion': 35, 'wristR.flexion': 40,
    'hipL.flexion': 18, 'hipR.flexion': 7, 'kneeL.flexion': 26, 'kneeR.flexion': 15, 'hipL.abduction': 9, 'hipR.abduction': 4, 'hipL.internalRotation': 22, 'hipR.internalRotation': -8 },
  // the neck no longer holds the head: it lies on a shoulder, and the whole of it leans the other way
  { 'pelvis.flexion': 3, 'pelvis.lateralFlexion': -6, 'lumbar.flexion': 6, 'lumbar.lateralFlexion': 12, 'thoracic.flexion': 9, 'thoracic.lateralFlexion': 5, 'thoracic.twist': -9, 'neck.flexion': 11, 'neck.lateralFlexion': -30, 'neck.twist': 9, 'head.flexion': 4, 'head.lateralFlexion': -14, 'jaw.opening': 14,
    'shoulderL.flexion': 6, 'shoulderR.flexion': 18, 'shoulderL.abduction': 16, 'shoulderR.abduction': 6, 'elbowL.flexion': 22, 'elbowR.flexion': 41, 'wristL.flexion': 22, 'wristR.flexion': 50,
    'hipL.flexion': 10, 'hipR.flexion': 22, 'kneeL.flexion': 14, 'kneeR.flexion': 33, 'hipL.abduction': 8, 'hipR.abduction': 3, 'hipL.internalRotation': -6, 'hipR.internalRotation': 24 },
]
/**
 * The way a twisted body stands (`UNDEAD_TWISTED`): sunk between its own knees, which fell in against each other, the feet left wide of them and turned in, the arms held off the trunk on limp
 * wrists, the chest thrown back. And its mirror.
 */
const TWISTED_STANCE: Angles = { 'pelvis.flexion': 14, 'pelvis.lateralFlexion': 4, 'lumbar.flexion': -8, 'lumbar.lateralFlexion': 6, 'thoracic.flexion': -4, 'thoracic.lateralFlexion': -9, 'thoracic.twist': 9, 'neck.flexion': 12, 'neck.lateralFlexion': -15, 'head.lateralFlexion': -8, 'jaw.opening': 12,
  'shoulderL.flexion': 18, 'shoulderR.flexion': 34, 'shoulderL.abduction': 44, 'shoulderR.abduction': 30, 'elbowL.flexion': 36, 'elbowR.flexion': 74, 'wristL.flexion': 36, 'wristR.flexion': 48,
  'hipL.flexion': 42, 'hipR.flexion': 34, 'kneeL.flexion': 52, 'kneeR.flexion': 40, 'hipL.abduction': 1, 'hipR.abduction': 4, 'hipL.internalRotation': 36, 'hipR.internalRotation': 30 }
/** What an axis is on the other side of the body: these turn over with it. */
const isSided = (axis: string): boolean => axis === 'lateralFlexion' || axis === 'twist'
const mirrorOf = (angles: Angles): Angles => {
  const out: Record<string, number> = {}
  for (const [name, value] of Object.entries(angles)) {
    const [joint, axis] = name.split('.') as [string, string]
    if (/[LR]$/.test(joint)) out[`${joint.slice(0, -1)}${joint.endsWith('L') ? 'R' : 'L'}.${axis}`] = value
    else out[name] = isSided(axis) ? -value : value
  }
  return out
}
const LEGS = ['L', 'R'] as const
type Vector = readonly [x: number, y: number, z: number]
/** `v` turned by the quaternion at `at` of `q`. */
const turned = (q: ArrayLike<number>, at: number, [x, y, z]: Vector): Vector => {
  const [a, b, c, w] = [q[at]!, q[at + 1]!, q[at + 2]!, q[at + 3]!]
  const [tx, ty, tz] = [2 * (b * z - c * y), 2 * (c * x - a * z), 2 * (a * y - b * x)]
  return [x + w * tx + b * tz - c * ty, y + w * ty + c * tx - a * tz, z + w * tz + a * ty - b * tx]
}
/** The world's up in the frame of the joint at `at` of `q`. */
const upOf = (q: ArrayLike<number>, at: number): Vector => turned([-q[at]!, -q[at + 1]!, -q[at + 2]!, q[at + 3]!], 0, [0, 1, 0])
/** Degrees a slack knee never straightens past: nobody locks it. */
const SLACK_KNEE = 14
/** How far its left and right fingers are closed in each stance (`slackHands`): no two hands alike, some clawed. */
const CLAWS = [[1.1, 1.6], [1.5, 1.05], [1, 1.35], [1.5, 1.7], [0.95, 1.3], [1.2, 1.45], [1.35, 1]] as const
const TWISTED_CLAW = [1.75, 1.3] as const
/** Stood on both its feet, flat, on slack knees: the leg that would hang comes down to the floor as far as its knee lets it, and for the rest the other one gives. */
const standingOf = (skeleton: Skeleton, angles: Angles, claw: readonly [left: number, right: number]): MixablePose => {
  const posed = createPosedSkeleton(skeleton)
  const soled: Record<string, number> = { ...angles }
  const pose = (): void => {
    const declared = declaredPose(skeleton, soled)
    slackElbows(skeleton, declared)
    slackHands(skeleton, declared, claw[0], claw[1])
    poseSkeleton(skeleton, declared, posed, true)
  }
  poseSkeleton(skeleton, createPose(skeleton), posed, true)
  const level = LEGS.map((side) => upOf(posed.orientation, skeleton.index.get(`ankle${side}`)! * 4))
  /** How far the sole of a foot tips, to the front and to a side. */
  const tipOf = (side: 'L' | 'R'): readonly [number, number] => {
    const [x, , z] = turned(posed.orientation, skeleton.index.get(`ankle${side}`)! * 4, level[LEGS.indexOf(side)]!)
    return [z, x]
  }
  const bent = (side: 'L' | 'R', hip: number, knee: number): void => {
    const [bend, roll] = [`ankle${side}.dorsiflexion`, `ankle${side}.inversion`]
    soled[`hip${side}.flexion`] = hip
    soled[`knee${side}.flexion`] = knee
    soled[bend] = (angles['pelvis.flexion'] ?? 0) - hip + knee
    soled[roll] = 0
    pose()
    // a thigh turned in tips the shin sideways: the ankle gives both ways until the sole lies flat, or as far as it goes
    for (let round = 0; round < 4; round++) {
      const [front, across] = tipOf(side)
      const [kept, keptRoll] = [soled[bend]!, soled[roll]!]
      soled[bend] = kept - 1
      pose()
      const [f1, a1] = tipOf(side)
      soled[bend] = kept
      soled[roll] = keptRoll + 1
      pose()
      const [f2, a2] = tipOf(side)
      const [ff, af, fr, ar] = [front - f1, across - a1, f2 - front, a2 - across]
      const det = ff * ar - fr * af
      if (Math.abs(det) > 1e-7) {
        soled[bend] = Math.min(20, Math.max(-50, kept - (front * ar - fr * across) / det))
        soled[roll] = Math.min(35, Math.max(-20, keptRoll - (ff * across - af * front) / det))
      } else soled[roll] = keptRoll
      pose()
    }
  }
  const heightOf = (side: 'L' | 'R'): number => posed.position[skeleton.index.get(`ankle${side}`)! * 3 + 1]!
  const [hips, knees] = (['hip', 'knee'] as const).map((joint) => LEGS.map((side) => angles[`${joint}${side}.flexion`] ?? 0)) as [number[], number[]]
  LEGS.forEach((_, n) => {
    const more = Math.max(0, SLACK_KNEE - knees[n]!)
    knees[n]! += more
    hips[n]! += more / 2
  })
  LEGS.forEach((side, n) => bent(side, hips[n]!, knees[n]!))
  const up = heightOf('L') > heightOf('R') ? 0 : 1
  const [short, long] = [LEGS[up]!, LEGS[1 - up]!]
  const nearest = (bend: (share: number) => void): void => {
    let [low, high] = [0, 1]
    for (let round = 0; round < 14; round++) {
      const share = (low + high) / 2
      bend(share)
      if (heightOf(short) > heightOf(long)) low = share
      else high = share
    }
  }
  const over = knees[up]! - SLACK_KNEE
  nearest((share) => bent(short, hips[up]! - (share * over) / 2, knees[up]! - share * over))
  if (heightOf(short) - heightOf(long) > 0.004) nearest((share) => bent(long, hips[1 - up]! + share * 24, knees[1 - up]! + share * 48))
  return mixablePoseOf(skeleton, posed)
}
/** The stances of a body, each and its mirror: a body keeps one for life. */
export const undeadStancesOf = (skeleton: Skeleton): readonly MixablePose[] => STANCES.flatMap((angles, n) => [standingOf(skeleton, angles, CLAWS[n]!), standingOf(skeleton, mirrorOf(angles), [CLAWS[n]![1], CLAWS[n]![0]])])
/** How many ways of standing there are: the crooked (`undeadStancesOf`) and, after them, the twisted (`undeadTwistedStancesOf`). */
export const UNDEAD_STANCE_COUNTS = { crooked: STANCES.length * 2, twisted: 2 } as const
/** The two stances of a twisted body. */
export const undeadTwistedStancesOf = (skeleton: Skeleton): readonly MixablePose[] => [standingOf(skeleton, TWISTED_STANCE, TWISTED_CLAW), standingOf(skeleton, mirrorOf(TWISTED_STANCE), [TWISTED_CLAW[1], TWISTED_CLAW[0]])]
/**
 * Some of the dead are twisted: they stand on knees fallen in, get up through a seat between their own heels and jerk `jerks` times as hard as the others; some have a foot broken round
 * (`UNDEAD_BROKEN_FOOT`). Shares of the bodies; design values, no source.
 */
export const UNDEAD_TWISTED = { share: 0.35, jerks: 1.5 } as const
/** A foot broken off its shin's way: the share of the bodies that have one, and how many degrees it is turned, out more often than in. */
export const UNDEAD_BROKEN_FOOT = { share: 0.3, least: 72, most: 95, inward: 0.35 } as const
/** Radians the left and the right foot of body `seed` are broken round (0: whole), about its shin; more than 0 turns the toes to its left. */
export const brokenFeetOf = (seed: number): readonly [left: number, right: number] => {
  if (drawOf(seed, 110) >= UNDEAD_BROKEN_FOOT.share) return WHOLE_FEET
  const isLeft = drawOf(seed, 111) < 0.5
  const degrees = UNDEAD_BROKEN_FOOT.least + (UNDEAD_BROKEN_FOOT.most - UNDEAD_BROKEN_FOOT.least) * drawOf(seed, 112)
  const turn = degrees * RAD * (drawOf(seed, 113) < UNDEAD_BROKEN_FOOT.inward ? -1 : 1)
  return isLeft ? [turn, 0] : [0, -turn]
}
const WHOLE_FEET = [0, 0] as const
/** Metres over the floor the joint of the toes keeps when the foot is broken round. */
const TOES_CLEAR = 0.02
/** Turns the foot of `side` of a posed body by `turn` radians (less, where the floor stops it) about the upright of its own sole: an injury and no angle of the ankle, which does not go there; a flat sole stays flat. */
export const breakFoot = (skeleton: Skeleton, pose: MixablePose, side: 'L' | 'R', turn: number): void => {
  const { position, orientation } = pose
  const [ankle, toes] = [skeleton.index.get(`ankle${side}`)!, skeleton.index.get(`toes${side}`)!]
  const [x, y, z] = turned(orientation, ankle * 4, SOLE_UP)
  const at = (n: 0 | 1 | 2): number => position[ankle * 3 + n]!
  const arm: Vector = [position[toes * 3]! - at(0), position[toes * 3 + 1]! - at(1), position[toes * 3 + 2]! - at(2)]
  const byOf = (angle: number): readonly [number, number, number, number] => [x * Math.sin(angle / 2), y * Math.sin(angle / 2), z * Math.sin(angle / 2), Math.cos(angle / 2)]
  const least = Math.min(TOES_CLEAR, position[toes * 3 + 1]!)
  const isClear = (share: number): boolean => at(1) + turned(byOf(turn * share), 0, arm)[1] >= least - 1e-9
  let share = 1
  if (!isClear(1)) {
    let [low, high] = [0, 1]
    for (let round = 0; round < 8; round++) {
      share = (low + high) / 2
      if (isClear(share)) low = share
      else high = share
    }
    share = low
  }
  const by = byOf(turn * share)
  const reach = turned(by, 0, arm)
  for (const n of [0, 1, 2] as const) position[toes * 3 + n] = at(n) + reach[n]
  for (const joint of [ankle, toes]) {
    const o = joint * 4
    const [a, b, c, d] = [orientation[o]!, orientation[o + 1]!, orientation[o + 2]!, orientation[o + 3]!]
    orientation[o] = by[3] * a + by[0] * d + by[1] * c - by[2] * b
    orientation[o + 1] = by[3] * b - by[0] * c + by[1] * d + by[2] * a
    orientation[o + 2] = by[3] * c + by[0] * b - by[1] * a + by[2] * d
    orientation[o + 3] = by[3] * d - by[0] * a - by[1] * b - by[2] * c
  }
}
const SOLE_UP: Vector = [0, 1, 0]

/** What never stops: how far each axis wanders (degrees), how late after the trunk (seconds). A side of a pair wanders by itself. */
const WANDER: readonly (readonly [name: string, degrees: number, late: number])[] = [
  ['lumbar.lateralFlexion', 2.6, 0.1], ['lumbar.flexion', 2, 0.1], ['thoracic.flexion', 2.6, 0.18], ['thoracic.twist', 3.4, 0.2], ['neck.flexion', 4, 0.32], ['neck.lateralFlexion', 5, 0.36], ['neck.twist', 7, 0.3],
  ['head.lateralFlexion', 3.4, 0.46], ['jaw.opening', 5, 0.5], ['shoulderL.flexion', 4.5, 0.34], ['shoulderR.flexion', 4.5, 0.4], ['shoulderL.abduction', 2, 0.3], ['shoulderR.abduction', 2, 0.36],
  ['elbowL.flexion', 6, 0.5], ['elbowR.flexion', 6, 0.56], ['wristL.flexion', 9, 0.66], ['wristR.flexion', 9, 0.7],
]
/** The muscles that fire by themselves: one of these at a time, `SPASM.every` seconds apart. */
const SPASMS: readonly Angles[] = [
  { 'neck.lateralFlexion': 15, 'neck.twist': 13, 'head.lateralFlexion': 8, 'jaw.opening': 10 },
  { 'neck.flexion': -14, 'head.flexion': -9, 'thoracic.flexion': -6, 'jaw.opening': 14 },
  { 'shoulderL.flexion': 17, 'shoulderL.abduction': 7, 'elbowL.flexion': 30, 'wristL.flexion': -26, 'thoracic.twist': -6 },
  { 'shoulderR.flexion': 14, 'elbowR.flexion': 34, 'wristR.flexion': -24, 'thoracic.lateralFlexion': 5 },
  { 'thoracic.twist': 11, 'lumbar.lateralFlexion': 6, 'neck.twist': -9, 'shoulderL.flexion': 7 },
]
const SPASM = { every: 3.4, spread: 0.6, attack: 0.18, decay: 0.3, ring: 4.5 } as const
/** Degrees the whole body leans over its feet, to the front and to a side. */
const LEAN = { front: 1.7, side: 1.3 } as const

/** Three slow swings whose periods never meet again: -1 to 1, its own for each `salt`. */
const wander = (seconds: number, seed: number, salt: number): number => {
  const pace = 0.85 + 0.3 * drawOf(seed, 90)
  const at = seconds * pace
  return (
    0.5 * Math.sin((at / 4.3 + drawOf(seed, salt)) * TURN) + 0.32 * Math.sin((at / 2.71 + drawOf(seed, salt + 30)) * TURN) + 0.18 * Math.sin((at / 1.37 + drawOf(seed, salt + 60)) * TURN)
  )
}

/**
 * The neck that does not hold the head: as the trunk comes up the head is thrown back over a shoulder (`first` seconds), then it falls from one of the four diagonals to another, always across to
 * the other side, one every `every` seconds: slow and without a jerk. It steadies late, and then goes on as it does all its life (`HANGS`). Seconds, degrees.
 */
const LOLL = { first: 1.5, every: 1.25, front: 20, back: 40, side: 26, twist: 13, chest: 0.6, hold: 3.2, steady: 2.6 } as const
/**
 * The head of a body on its feet, walking or not: too heavy for the neck, which goes on trying to stand it up. It goes over to a diagonal, is brought up slowly, passes the middle and goes over to
 * another across it; it is never still. Each has its own way of it (drawn by its seed): how far (share of `LOLL`) and how long from one to the next (seconds). `slows`: how much of its speed is
 * gone at the middle, where the neck all but holds it. `own`: the share of the tilt and the turn of its way of walking that is left: added to all of it the head would only ever hang to that side.
 */
const HANGS = { far: [0.75, 1.1], every: [1.7, 2.8], slows: 0.055, own: { neck: 0.2, flexion: 0.6 } } as const
const between = ([from, to]: readonly [number, number], share: number): number => from + (to - from) * share
/** Share of the rise at which the head starts to go. */
const LOLL_FROM = 0.72
/** Seconds after it started to go past which the head no longer rolls. */
export const UNDEAD_LOLL_SECONDS = 12
const LOLL_AXES = ['neck.flexion', 'neck.lateralFlexion', 'neck.twist', 'head.flexion', 'head.lateralFlexion', 'thoracic.flexion'] as const
/** How many of them are the neck's and the head's. */
const NECK_AXES = 5
/** The diagonal of fall `n`: bit 0 the side, bit 1 to the back. The first is to the back. Each goes across to the other side, and two in a row to the same side are one to the front and one to the back: in any four it has been to all of them. */
const diagonalOf = (seed: number, n: number): number => {
  const first = drawOf(seed, 100) < 0.5 ? 0 : 1
  const side = (first + n) % 2
  const four = Math.floor(n / 4)
  // of its two to this side in these four, whether the first is the one to the back
  const opens = (n < 4 && n % 2 === 0) || drawOf(seed + four * 6151 + (n % 2) * 389, 101) < 0.5
  const isFirst = n % 4 < 2
  return side + (opens === isFirst ? 2 : 0)
}
/** What the head's roll adds at `since` seconds of it, into `delta` (`slots`: those of `LOLL_AXES`). No allocation. */
const addLoll = (delta: Float64Array, slots: readonly number[], since: number, seed: number, weight: number, slows = 0): void => {
  const fall = since < LOLL.first ? since / LOLL.first : 1 + (since - LOLL.first) / LOLL.every
  const n = Math.floor(fall)
  const t = fall - n
  // slow through the middle: there the neck has it
  const w = smooth(t) - slows * Math.sin(4 * Math.PI * t) * Math.sin(Math.PI * t)
  for (let end = 0; end < 2; end++) {
    if (n + end === 0) continue
    const at = diagonalOf(seed, n + end - 1)
    const share = (end === 0 ? 1 - w : w) * weight * (0.8 + 0.2 * drawOf(seed + (n + end) * 6151, 102))
    const flex = at & 2 ? -LOLL.back : LOLL.front
    const side = at & 1 ? 1 : -1
    delta[slots[0]!]! += flex * share
    delta[slots[1]!]! += LOLL.side * side * share
    delta[slots[2]!]! += LOLL.twist * side * share
    delta[slots[3]!]! += flex * 0.4 * share
    delta[slots[4]!]! += LOLL.side * 0.4 * side * share
    // thrown back, the weight of it pulls the chest along
    if (at & 2) delta[slots[5]!]! += flex * LOLL.chest * share
  }
}
/** The roll fades as the neck takes the weight again. */
const lollShareOf = (since: number): number => Math.exp(-(Math.max(0, since - LOLL.hold) ** 2) / (2 * LOLL.steady ** 2))

export type UndeadLife = (from: MixablePose, seconds: number, seed: number, share: number, leans: number, risen: number, rise: number, out: MixablePose) => void
/**
 * What a dead body on its feet does on top of its clip, `seconds` into its life: it wanders, it leans over its feet (`leans`: 0 in a gait, whose feet hold the floor) and a muscle fires by itself.
 * `share`: how much of it shows. `risen`: seconds since it was back on its feet (less than 0 while it still rises), and `rise` which of its rises that was: its head
 * rolls on the neck, and never quite stops (`HANGS`).
 * No allocation per call.
 */
export const createUndeadLife = (skeleton: Skeleton): UndeadLife => {
  const slotsOf = (angles: Angles): readonly (readonly [number, number])[] => {
    const pose = declaredPose(skeleton, angles)
    return [...pose.keys()].filter((k) => pose[k] !== 0).map((k) => [k, pose[k]!] as const)
  }
  const wanders = WANDER.map(([name, degrees, late], salt) => ({ slot: slotsOf({ [name]: 1 })[0]![0], degrees, late, salt }))
  const spasms = SPASMS.map(slotsOf)
  const ankles = slotsOf({ 'ankleL.dorsiflexion': 1, 'ankleR.dorsiflexion': 1 }).map(([slot]) => slot)
  const lolls = LOLL_AXES.map((name) => slotsOf({ [name]: 1 })[0]![0])
  const delta = createPose(skeleton)
  return (from, seconds, seed, share, leans, risen, rise, out) => {
    delta.fill(0)
    for (const { slot, degrees, late, salt } of wanders) delta[slot] = degrees * share * wander(seconds - late, seed, salt)
    // each stretch of time has one spasm, somewhere in it
    const at = seconds / SPASM.every + drawOf(seed, 91)
    const stretch = Math.floor(at)
    const fired = (at - stretch - SPASM.spread * drawOf(seed + stretch * 7919, 92)) * SPASM.every
    if (fired > 0 && fired < 1.4) {
      const force = (0.45 + 0.55 * drawOf(seed + stretch * 7919, 93)) * share
      const pull = fired < SPASM.attack ? smooth(fired / SPASM.attack) : Math.exp(-(fired - SPASM.attack) / SPASM.decay) * Math.cos((fired - SPASM.attack) * SPASM.ring)
      for (const [slot, degrees] of spasms[Math.floor(drawOf(seed + stretch * 7919, 94) * spasms.length)]!) delta[slot] = delta[slot]! + degrees * force * pull
    }
    const since = risen + (1 - LOLL_FROM) * RISE_SECONDS
    const risesOf = since > 0 && since < UNDEAD_LOLL_SECONDS ? lollShareOf(since) : 0
    if (risesOf > 0) addLoll(delta, lolls, since, seed + rise * 977, risesOf)
    if (since > 0 && share > 0) {
      const weight = Math.min(1, share) * (1 - risesOf)
      for (let n = 0; n < NECK_AXES; n++) {
        const slot = lolls[n]!
        delta[slot]! -= from.angles[slot]! * weight * (1 - (n === 0 || n === 3 ? HANGS.own.flexion : HANGS.own.neck))
      }
      addLoll(delta, lolls, LOLL.first + (seconds / between(HANGS.every, drawOf(seed, 95))) * LOLL.every, seed, between(HANGS.far, drawOf(seed, 97)) * weight, HANGS.slows)
    }
    const front = LEAN.front * leans * wander(seconds, seed, 25)
    const side = LEAN.side * leans * wander(seconds, seed, 26)
    for (const slot of ankles) delta[slot] = delta[slot]! + front
    bendPose(skeleton, from, delta, front * RAD, side * RAD, out)
  }
}

// ---- a change of what it does

/** When each part of the body starts to change and how long it takes, seconds: the hips and the legs lead, the arms hang on and come last. */
const FOLLOW: Readonly<Record<(typeof MOTION_GROUPS)[number], readonly [from: number, lasts: number]>> = { pelvis: [0, 0.3], legs: [0, 0.26], trunk: [0.05, 0.36], head: [0.15, 0.42], arms: [0.1, 0.52] }
/** The same for one that takes hold of something to go up by: the hands are there first, and have its weight by the time it hangs by them (`UNDEAD_HAUL.grips`). */
const GRIPS: typeof FOLLOW = { arms: [0, 0.22], trunk: [0, 0.24], pelvis: [0, 0.24], legs: [0, 0.3], head: [0.06, 0.34] }
/** Seconds a change lasts, all of its parts. */
export const UNDEAD_FOLLOW_SECONDS = Math.max(...Object.values(FOLLOW).map(([from, lasts]) => from + lasts))
/** Metres the lower of its ankles is over the floor from which something else starts to carry it (a wall, its hands), and from which that is all that does: no stride has both so high. */
const CARRIED = [0.22, 0.4] as const
/** How high the lower of its feet is, metres. */
const feetOver = (skeleton: Skeleton, { position }: MixablePose): number => Math.min(position[skeleton.index.get('ankleL')! * 3 + 1]!, position[skeleton.index.get('ankleR')! * 3 + 1]!)
const WEIGHTS = new Float64Array(MOTION_GROUPS.length)
const HIPS = MOTION_GROUPS.indexOf('pelvis')
/**
 * `out` the body `seconds` into the change from `was` to `next`, its parts one after another. On the floor it is as high as its lowest point has it; off it, lying on a wall or hung by its hands,
 * its hips go from where the one has them to where the other does: a hand that hangs to the floor does not carry it. `wall`: the one it does it at, from where it is now: its limbs stay out of it, and its hands take
 * hold of the top of it or let go of it (`followAtWall`).
 */
export const undeadFollow = (skeleton: Skeleton, was: MixablePose, next: MixablePose, seconds: number, out: MixablePose, wall?: WallAtHand): void => {
  const parts = wall?.hands === 'take' ? GRIPS : FOLLOW
  MOTION_GROUPS.forEach((group, n) => {
    const [from, lasts] = parts[group]
    WEIGHTS[n] = smooth(clamp01((seconds - from) / lasts))
  })
  if (wall?.since !== undefined) wallHoldOf(skeleton).keep(wall.starts ? was : out)
  mixPosesByGroup(skeleton, was, next, WEIGHTS, out)
  const share = WEIGHTS[HIPS]!
  const feet = feetOver(skeleton, was) * (1 - share) + feetOver(skeleton, next) * share
  const carried = smooth(clamp01((feet - CARRIED[0]) / (CARRIED[1] - CARRIED[0])))
  if (carried > 0) {
    const high = was.position[1]! + (next.position[1]! - was.position[1]!) * share
    liftPose(out, out.position[1]! + (high - out.position[1]!) * carried)
  }
  if (wall) followAtWall(skeleton, was, next, seconds, out, wall)
}

// ---- off the floor

type RiseKey = { readonly at: number; readonly angles: Angles | 'prone' | 'stand'; readonly hold: 'belly' | 'knees' | 'floor' | 'none'; readonly ease: 'smooth' | 'lurch'; /** Its arms given way: as it lay. */ readonly arms?: 'prone' }
/**
 * From face down (shares of the time): one arm pushes and gives way, both push, the head hanging; the hips are hauled up over slack legs, the hands dragged after them; it hangs there;
 * the trunk comes up in two jerks, a shoulder first, the head last. `hold`: it lies on its hips and its thighs (`belly`, `settleByWeight`), its knees are down under them (`knees`), or both ends of
 * the body are on the floor, whatever tilt of the hips that takes (`createFloorSettler`).
 */
const RISE_KEYS: readonly RiseKey[] = [
  { at: 0, angles: 'prone', hold: 'belly', ease: 'smooth' },
  { at: 0.13, hold: 'belly', ease: 'lurch', angles: { 'pelvis.flexion': 84, 'lumbar.flexion': -20, 'thoracic.flexion': -16, 'thoracic.twist': 15, 'lumbar.twist': 6, 'neck.flexion': 18, 'neck.lateralFlexion': 12, 'jaw.opening': 12, 'shoulderL.flexion': 62, 'shoulderR.flexion': 38, 'shoulderL.abduction': 24, 'shoulderR.abduction': 48, 'elbowL.flexion': 50, 'elbowR.flexion': 108, 'wristL.flexion': -50, 'wristR.flexion': -30, 'kneeR.flexion': 8, 'ankleL.dorsiflexion': -30, 'ankleR.dorsiflexion': -24 } },
  { at: 0.2, hold: 'belly', ease: 'smooth', arms: 'prone', angles: { 'pelvis.flexion': 88, 'lumbar.flexion': -3, 'thoracic.flexion': 0, 'thoracic.twist': -7, 'neck.flexion': 14, 'neck.lateralFlexion': -12, 'jaw.opening': 6, 'hipR.flexion': 14, 'hipR.abduction': 14, 'kneeR.flexion': 26, 'ankleL.dorsiflexion': -30, 'ankleR.dorsiflexion': -10 } },
  { at: 0.37, hold: 'knees', ease: 'lurch', angles: { 'pelvis.flexion': 74, 'lumbar.flexion': -6, 'thoracic.flexion': 6, 'thoracic.twist': 6, 'neck.flexion': 27, 'neck.lateralFlexion': 9, 'head.flexion': 8, 'jaw.opening': 10, 'shoulderL.flexion': 80, 'shoulderR.flexion': 72, 'shoulderL.abduction': 13, 'shoulderR.abduction': 17, 'elbowL.flexion': 9, 'elbowR.flexion': 26, 'wristL.flexion': -62, 'wristR.flexion': -52, 'hipL.flexion': 12, 'hipR.flexion': 34, 'hipR.abduction': 10, 'kneeL.flexion': 9, 'kneeR.flexion': 42, 'ankleL.dorsiflexion': -4, 'ankleR.dorsiflexion': 8 } },
  { at: 0.56, hold: 'floor', ease: 'smooth', angles: { 'pelvis.flexion': 96, 'lumbar.flexion': 16, 'thoracic.flexion': 8, 'thoracic.lateralFlexion': 5, 'neck.flexion': 6, 'neck.lateralFlexion': -12, 'head.flexion': 4, 'jaw.opening': 8, 'shoulderL.flexion': 146, 'shoulderR.flexion': 128, 'shoulderL.abduction': 12, 'shoulderR.abduction': 16, 'elbowL.flexion': 8, 'elbowR.flexion': 20, 'wristL.flexion': -44, 'wristR.flexion': -40, 'hipL.flexion': 86, 'hipR.flexion': 100, 'hipL.abduction': 6, 'hipR.abduction': 11, 'kneeL.flexion': 26, 'kneeR.flexion': 46, 'ankleL.dorsiflexion': 18, 'ankleR.dorsiflexion': 24, 'hipL.internalRotation': 10, 'hipR.internalRotation': 18 } },
  { at: 0.7, hold: 'none', ease: 'smooth', angles: { 'pelvis.flexion': 56, 'pelvis.lateralFlexion': 4, 'lumbar.flexion': 34, 'thoracic.flexion': 28, 'thoracic.lateralFlexion': -5, 'neck.flexion': 24, 'neck.lateralFlexion': 7, 'head.flexion': 6, 'jaw.opening': 12, 'shoulderL.flexion': 92, 'shoulderR.flexion': 104, 'shoulderL.abduction': 11, 'shoulderR.abduction': 7, 'elbowL.flexion': 16, 'elbowR.flexion': 8, 'wristL.flexion': 22, 'wristR.flexion': 30, 'hipL.flexion': 73, 'hipR.flexion': 79, 'hipL.abduction': 6, 'hipR.abduction': 10, 'kneeL.flexion': 34, 'kneeR.flexion': 44, 'ankleL.dorsiflexion': 17, 'ankleR.dorsiflexion': 21, 'hipL.internalRotation': 12, 'hipR.internalRotation': 18 } },
  { at: 0.84, hold: 'none', ease: 'lurch', angles: { 'pelvis.flexion': 24, 'pelvis.lateralFlexion': -4, 'lumbar.flexion': 26, 'lumbar.lateralFlexion': 9, 'thoracic.flexion': 27, 'thoracic.lateralFlexion': 7, 'thoracic.twist': 12, 'neck.flexion': -6, 'neck.lateralFlexion': 6, 'head.flexion': -2, 'jaw.opening': 20, 'shoulderL.flexion': 30, 'shoulderR.flexion': 56, 'shoulderL.abduction': 16, 'shoulderR.abduction': 8, 'elbowL.flexion': 30, 'elbowR.flexion': 14, 'wristL.flexion': 30, 'wristR.flexion': 38, 'hipL.flexion': 39, 'hipR.flexion': 45, 'hipL.abduction': 7, 'hipR.abduction': 9, 'kneeL.flexion': 28, 'kneeR.flexion': 40, 'ankleL.dorsiflexion': 13, 'ankleR.dorsiflexion': 19, 'hipL.internalRotation': -6, 'hipR.internalRotation': 18 } },
  { at: 1, angles: 'stand', hold: 'none', ease: 'lurch' },
]
/**
 * The way up of a twisted body: from face down it drags its knees in under it, sinks back until it sits between its own heels, the shins splayed, and hangs there; the chest is thrown back; then
 * the legs unfold under it with the knees against each other.
 */
const FOLD_KEYS: readonly RiseKey[] = [
  ...RISE_KEYS.slice(0, 2),
  { at: 0.38, hold: 'knees', ease: 'smooth', angles: { 'pelvis.flexion': 82, 'lumbar.flexion': 18, 'thoracic.flexion': 14, 'thoracic.twist': -9, 'neck.flexion': 16, 'neck.lateralFlexion': -14, 'jaw.opening': 10, 'shoulderL.flexion': 142, 'shoulderR.flexion': 124, 'shoulderL.abduction': 18, 'shoulderR.abduction': 26, 'elbowL.flexion': 18, 'elbowR.flexion': 44, 'wristL.flexion': -30, 'wristR.flexion': -36, 'hipL.flexion': 112, 'hipR.flexion': 94, 'kneeL.flexion': 124, 'kneeR.flexion': 108, 'hipL.abduction': 8, 'hipR.abduction': 14, 'hipL.internalRotation': 22, 'hipR.internalRotation': 28, 'ankleL.dorsiflexion': -44, 'ankleR.dorsiflexion': -40 } },
  { at: 0.46, hold: 'floor', ease: 'smooth', angles: { 'pelvis.flexion': 50, 'lumbar.flexion': 26, 'thoracic.flexion': 26, 'thoracic.twist': -4, 'neck.flexion': 26, 'neck.lateralFlexion': -4, 'head.flexion': 6, 'jaw.opening': 10, 'shoulderL.flexion': 66, 'shoulderR.flexion': 44, 'shoulderL.abduction': 24, 'shoulderR.abduction': 30, 'elbowL.flexion': 74, 'elbowR.flexion': 86, 'wristL.flexion': 24, 'wristR.flexion': 30, 'hipL.flexion': 95, 'hipR.flexion': 88, 'kneeL.flexion': 130, 'kneeR.flexion': 126, 'hipL.abduction': 9, 'hipR.abduction': 13, 'hipL.internalRotation': 36, 'hipR.internalRotation': 38, 'ankleL.dorsiflexion': -46, 'ankleR.dorsiflexion': -44 } },
  { at: 0.54, hold: 'none', ease: 'smooth', angles: { 'pelvis.flexion': 22, 'lumbar.flexion': 26, 'thoracic.flexion': 32, 'thoracic.lateralFlexion': 6, 'neck.flexion': 34, 'neck.lateralFlexion': 12, 'head.flexion': 10, 'jaw.opening': 9, 'shoulderL.flexion': 34, 'shoulderR.flexion': 22, 'shoulderL.abduction': 14, 'shoulderR.abduction': 20, 'elbowL.flexion': 58, 'elbowR.flexion': 68, 'wristL.flexion': 38, 'wristR.flexion': 46, 'hipL.flexion': 77, 'hipR.flexion': 74, 'kneeL.flexion': 134, 'kneeR.flexion': 132, 'hipL.abduction': 9, 'hipR.abduction': 12, 'hipL.internalRotation': 44, 'hipR.internalRotation': 44, 'ankleL.dorsiflexion': -46, 'ankleR.dorsiflexion': -46 } },
  { at: 0.71, hold: 'none', ease: 'smooth', angles: { 'pelvis.flexion': 6, 'lumbar.flexion': -24, 'lumbar.lateralFlexion': 9, 'thoracic.flexion': -20, 'thoracic.lateralFlexion': 12, 'neck.flexion': -36, 'neck.lateralFlexion': -20, 'head.flexion': -12, 'jaw.opening': 30, 'shoulderL.flexion': -8, 'shoulderR.flexion': 12, 'shoulderL.abduction': 32, 'shoulderR.abduction': 24, 'elbowL.flexion': 30, 'elbowR.flexion': 52, 'wristL.flexion': 54, 'wristR.flexion': 58, 'hipL.flexion': 61, 'hipR.flexion': 60, 'kneeL.flexion': 134, 'kneeR.flexion': 133, 'hipL.abduction': 9, 'hipR.abduction': 10, 'hipL.internalRotation': 45, 'hipR.internalRotation': 45, 'ankleL.dorsiflexion': -46, 'ankleR.dorsiflexion': -46 } },
  { at: 0.86, hold: 'none', ease: 'smooth', angles: { 'pelvis.flexion': 46, 'lumbar.flexion': 16, 'thoracic.flexion': 14, 'thoracic.twist': 10, 'neck.flexion': 4, 'neck.lateralFlexion': -10, 'jaw.opening': 14, 'shoulderL.flexion': 48, 'shoulderR.flexion': 66, 'shoulderL.abduction': 34, 'shoulderR.abduction': 26, 'elbowL.flexion': 28, 'elbowR.flexion': 50, 'wristL.flexion': 50, 'wristR.flexion': 60, 'hipL.flexion': 112, 'hipR.flexion': 98, 'kneeL.flexion': 112, 'kneeR.flexion': 96, 'hipL.abduction': 3, 'hipR.abduction': 6, 'hipL.internalRotation': 38, 'hipR.internalRotation': 34, 'ankleL.dorsiflexion': 18, 'ankleR.dorsiflexion': 16, 'toesL.extension': 22, 'toesR.extension': 22 } },
  { at: 1, angles: 'stand', hold: 'none', ease: 'smooth' },
]
/** Seconds the way up that fails adds to the whole: up to where its legs give, down on its face, and a while there. */
export const UNDEAD_RELAPSE_SECONDS = 3.8
/** The way up that fails, shares of `UNDEAD_RELAPSE_SECONDS`: hauled up as far as hanging over its legs, a knee gives, it is down on its chest and lies there; what follows is a whole way up. */
const RELAPSE_KEYS: readonly RiseKey[] = [
  ...RISE_KEYS.slice(0, 5).map((key) => ({ ...key, at: key.at * 1.05 })),
  { at: 0.73, hold: 'floor', ease: 'smooth', angles: { 'pelvis.flexion': 78, 'pelvis.lateralFlexion': 8, 'lumbar.flexion': 10, 'lumbar.lateralFlexion': -9, 'thoracic.flexion': 10, 'thoracic.twist': -14, 'neck.flexion': 22, 'neck.lateralFlexion': 20, 'jaw.opening': 16, 'shoulderL.flexion': 128, 'shoulderR.flexion': 96, 'shoulderL.abduction': 22, 'shoulderR.abduction': 38, 'elbowL.flexion': 52, 'elbowR.flexion': 88, 'wristL.flexion': -34, 'wristR.flexion': 18, 'hipL.flexion': 58, 'hipR.flexion': 40, 'hipL.abduction': 10, 'hipR.abduction': 16, 'kneeL.flexion': 74, 'kneeR.flexion': 62, 'hipR.internalRotation': 24, 'ankleL.dorsiflexion': -12, 'ankleR.dorsiflexion': -24 } },
  { at: 0.86, angles: 'prone', hold: 'belly', ease: 'lurch' },
  { at: 1, angles: 'prone', hold: 'belly', ease: 'smooth' },
]
/** How late each part is in a move of the rise, share of the move: the head and the arms are dragged along. */
const DRAG: Readonly<Record<string, number>> = { pelvis: 0, legs: 0.05, trunk: 0.1, head: 0.3, arms: 0.16 }
/** The share of the whole rise it takes to roll onto its belly: from its back over a side, and from a side. */
export const UNDEAD_ROLL = { back: 0.32, side: 0.2 } as const
/** Metres the hips go as the body rolls a quarter turn. */
const ROLL_WAY = 0.2
/** A body starts late and all at once, and runs past where it was going before it settles. */
const lurch = (t: number): number => {
  const u = clamp01((t - 0.12) / 0.7)
  return smooth(u) + 0.07 * Math.sin(Math.PI * clamp01((t - 0.62) / 0.38)) * (t > 0.62 ? 1 : 0)
}

/** How the floor carries it at the share `s` of `keys`; null: on its feet. */
const carriedOf = (keys: readonly RiseKey[], s: number): Carried | null => {
  let n = 0
  while (n < keys.length - 2 && s >= keys[n + 1]!.at) n++
  const [a, b] = [keys[n]!, keys[n + 1]!]
  const w = smooth(clamp01((s - a.at) / (b.at - a.at)))
  const shareOf = (...holds: readonly RiseKey['hold'][]): number => (holds.includes(a.hold) ? 1 - w : 0) + (holds.includes(b.hold) ? w : 0)
  // the hips leave the floor at the start of the haul, the knees and the hands drag on under them
  const u = (s - a.at) / (b.at - a.at)
  const lies = a.hold === b.hold ? shareOf('belly') : a.hold === 'belly' ? 1 - smooth(clamp01(u * 3)) : b.hold === 'belly' ? smooth(clamp01(u * 3 - 2)) : 0
  const legs = shareOf('belly', 'knees')
  return legs > 0 ? { lies, pushes: 1, legs, arms: legs } : null
}

export type UndeadRise = { readonly frames: readonly MixablePose[]; readonly exit: RiseExit; readonly belly: RiseExit; readonly bellySeconds: number; /** Metres this body was moved to end at `exit`. */ readonly off: number }
export type UndeadLying = { readonly back: MixablePose; readonly left: MixablePose; readonly right: MixablePose; readonly prone: MixablePose }

/** The way the body lies on the floor: from its hips to its neck, as a yaw. */
const headWayOf = (skeleton: Skeleton, pose: MixablePose): number => {
  const neck = skeleton.index.get('neck')! * 3
  return Math.atan2(pose.position[neck]! - pose.position[0]!, pose.position[neck + 2]! - pose.position[2]!)
}
const copyOf = (pose: MixablePose): MixablePose => ({ position: Float64Array.from(pose.position), orientation: Float64Array.from(pose.orientation), angles: Float64Array.from(pose.angles), low: pose.low })
/** `pose` turned to lie the way `way` goes, its hips at `(x, z)`. */
const laidAt = (skeleton: Skeleton, pose: MixablePose, way: number, x: number, z: number): MixablePose => {
  const out = copyOf(pose)
  movePose(skeleton, out, 0, 0, 0, way - headWayOf(skeleton, pose))
  movePose(skeleton, out, x - out.position[0]!, 0, z - out.position[2]!, 0)
  return out
}

/** The frames from face down to its feet, facing +z, the toes where they lay, the hips of the first at the origin. */
const offTheBelly = (skeleton: Skeleton, prone: MixablePose, standing: MixablePose, count: number, keys: readonly RiseKey[]): readonly MixablePose[] => {
  const groups = motionGroupSlotsOf(skeleton)
  const pitch = declaredPose(skeleton, { 'pelvis.flexion': 1 }).findIndex((value) => value !== 0)
  const posed = createPosedSkeleton(skeleton)
  const pose = createPose(skeleton)
  const slackOf = (declared: Float64Array, hold: RiseKey['hold']): Float64Array => {
    slackElbows(skeleton, declared)
    // a hand on the floor opens on it
    const claw = hold !== 'none' ? 0.6 : 1.2
    slackHands(skeleton, declared, claw, claw * 0.85)
    return declared
  }
  const angles = keys.map((key) => (key.angles === 'prone' ? Float64Array.from(prone.angles) : key.angles === 'stand' ? Float64Array.from(standing.angles) : slackOf(declaredPose(skeleton, key.angles), key.hold)))
  const arms = MOTION_GROUPS.indexOf('arms')
  keys.forEach((key, n) => key.arms && angles[n]!.forEach((_, slot) => groups[slot] === arms && (angles[n]![slot] = prone.angles[slot]!)))
  // the lying body is turned as a whole: here it lies face down, its head to the front
  angles[0]!.fill(0, 0, 3)
  angles[0]![pitch] = 90
  const settledPitch = createFloorSettler(skeleton, pitch)
  const frames: MixablePose[] = []
  let anchor: readonly [number, number] | null = null
  for (let k = 0; k < count; k++) {
    const s = k / (count - 1)
    let n = 0
    while (n < keys.length - 2 && s >= keys[n + 1]!.at) n++
    const [a, b] = [keys[n]!, keys[n + 1]!]
    const t = (s - a.at) / (b.at - a.at)
    const weights = MOTION_GROUPS.map((group) => {
      const u = clamp01((t - DRAG[group]! * 0.6) / (1 - DRAG[group]!))
      return b.ease === 'lurch' ? lurch(u) : smooth(u)
    })
    for (let slot = 0; slot < pose.length; slot++) pose[slot] = angles[n]![slot]! + (angles[n + 1]![slot]! - angles[n]![slot]!) * weights[groups[slot]!]!
    const held = (a.hold !== 'none' ? 1 - smooth(clamp01(t * 1.6)) : 0) + (b.hold !== 'none' ? smooth(clamp01(t * 1.6)) : 0)
    if (held > 0) {
      const free = pose[pitch]!
      pose[pitch] = free + (settledPitch(pose) - free) * Math.min(1, held)
    }
    poseSkeleton(skeleton, pose, posed, false)
    const frame = mixablePoseOf(skeleton, posed)
    // on the floor, the toes where they lay
    const toes = (axis: 0 | 2): number => (frame.position[skeleton.index.get('toesL')! * 3 + axis]! + frame.position[skeleton.index.get('toesR')! * 3 + axis]!) / 2
    anchor ??= [toes(0) - frame.position[0]!, toes(2) - frame.position[2]!]
    movePose(skeleton, frame, anchor[0] - toes(0), -frame.low, anchor[1] - toes(2), 0)
    frames.push(frame)
  }
  return frames
}

/**
 * The ways up: hauled up over slack legs; folded, through a seat between its own heels (it stands twisted from then on); a try that fails and then a hauled one; and, only from its back, folded
 * backwards (`undeadBackRiseOf`). A crowd draws one each time a body gets up, by these numbers.
 */
export const UNDEAD_RISE_WAYS = ['hauled', 'folded', 'relapse', 'backwards'] as const
export type UndeadRiseWay = (typeof UNDEAD_RISE_WAYS)[number]
/** Seconds a way up lasts. */
export const undeadRiseSecondsOf = (way: UndeadRiseWay): number => RISE_SECONDS + (way === 'relapse' ? UNDEAD_RELAPSE_SECONDS : 0)

type RisePlace = { readonly exit: RiseExit; readonly belly: RiseExit; readonly bellySeconds: number; /** By their number, from 1 on: how often, how long and where they leave the body (as above when left out). */ readonly others: readonly { readonly share: number; readonly seconds: number; readonly exit?: RiseExit }[] }
const FOLDED_WAY = { share: 0.3, seconds: undeadRiseSecondsOf('folded') } as const
const RELAPSE_WAY = { share: 0.22, seconds: undeadRiseSecondsOf('relapse') } as const
/** Where each way up leaves the hips and where they lie once it is on its belly, for whoever keeps the body's place (the frames end there for every body). */
export const UNDEAD_RISES: Readonly<Record<'back' | 'left' | 'right' | 'front', RisePlace>> = {
  back: { exit: { x: 0.27, z: 0.96, turn: Math.PI }, belly: { x: 0.4, z: -0.13, turn: Math.PI }, bellySeconds: UNDEAD_ROLL.back * RISE_SECONDS, others: [{ ...FOLDED_WAY, share: 0.24 }, { ...RELAPSE_WAY, share: 0.18 }, { share: 0.3, seconds: undeadRiseSecondsOf('backwards'), exit: UNDEAD_BACK_EXIT }] },
  left: { exit: { x: -1.02, z: -0.05, turn: Math.PI / 2 }, belly: { x: 0.07, z: 0.08, turn: Math.PI / 2 }, bellySeconds: UNDEAD_ROLL.side * RISE_SECONDS, others: [FOLDED_WAY, RELAPSE_WAY] },
  right: { exit: { x: 1.02, z: 0.2, turn: -Math.PI / 2 }, belly: { x: -0.07, z: 0.08, turn: -Math.PI / 2 }, bellySeconds: UNDEAD_ROLL.side * RISE_SECONDS, others: [FOLDED_WAY, RELAPSE_WAY] },
  front: { exit: { x: 0.13, z: -0.13, turn: 0 }, belly: { x: 0, z: 0, turn: 0 }, bellySeconds: 0, others: [FOLDED_WAY, RELAPSE_WAY] },
}
/** The share of a `relapse` at which it is down again, from each side. */
export const undeadRelapseDownAt = (side: 'back' | 'left' | 'right' | 'front'): number => {
  const whole = undeadRiseSecondsOf('relapse')
  const rolled = side === 'front' ? 0 : (side === 'back' ? UNDEAD_ROLL.back : UNDEAD_ROLL.side) * (whole - UNDEAD_RELAPSE_SECONDS)
  return (rolled + 0.83 * UNDEAD_RELAPSE_SECONDS) / whole
}
/** The joints that crack on a way up, by its share of it and how hard (0 to 1). */
export const undeadCracksOf = (way: UndeadRiseWay): readonly (readonly [at: number, force: number])[] => CRACKS[way]
const CRACKS: Readonly<Record<UndeadRiseWay, readonly (readonly [at: number, force: number])[]>> = {
  hauled: [[0.45, 0.3], [0.82, 0.4], [0.93, 0.35]],
  folded: [[0.5, 0.55], [0.6, 0.6], [0.66, 0.45], [0.8, 0.6], [0.92, 0.5]],
  relapse: [[0.2, 0.3], [0.36, 0.6], [0.9, 0.4]],
  backwards: UNDEAD_BACK_CRACKS,
}

/**
 * The way up of a dead body from each side it lies on (`lying`: the last frame of each fall, in the fall's own frame), in `count` frames, to `standing`; and where each leaves it. It rolls onto
 * its belly as a weight does, the hips first and the limbs thrown after them; `way`: how it goes on from there; `count` covers it all, the failed attempt of `relapse` too.
 */
export const undeadRisesOf = (skeleton: Skeleton, lying: UndeadLying, standing: MixablePose, count: number, way: Exclude<UndeadRiseWay, 'backwards'> = 'hauled'): Readonly<Record<'back' | 'left' | 'right' | 'front', UndeadRise>> => {
  const weights = new Float64Array(MOTION_GROUPS.length)
  const rollTo = (a: MixablePose, b: MixablePose, t: number): MixablePose => {
    MOTION_GROUPS.forEach((group, n) => (weights[n] = smooth(clamp01((t - DRAG[group]! * 0.8) / (1 - DRAG[group]!)))))
    const out = createMixablePose(skeleton)
    mixPosesByGroup(skeleton, a, b, weights, out)
    return out
  }
  const riseFrom = (side: 'back' | 'left' | 'right' | 'front'): UndeadRise => {
    const first = lying[side === 'front' ? 'prone' : side]
    const heading = headWayOf(skeleton, first)
    const [x, z] = [first.position[0]!, first.position[2]!]
    // rolling over its left shoulder a body on its back goes to its own left: seen from its head's way, to the right of it
    const over = side === 'right' ? -1 : 1
    const [sideX, sideZ] = [-Math.cos(heading) * over, Math.sin(heading) * over]
    const quarters = side === 'back' ? 2 : side === 'front' ? 0 : 1
    const rolling = side === 'back' ? UNDEAD_ROLL.back : side === 'front' ? 0 : UNDEAD_ROLL.side
    const relapsed = way === 'relapse' ? Math.round((UNDEAD_RELAPSE_SECONDS / undeadRiseSecondsOf('relapse')) * (count - 1)) : 0
    const rolled = Math.round(rolling * (count - relapsed - 1))
    const upward = [...(relapsed > 0 ? offTheBelly(skeleton, lying.prone, standing, relapsed, RELAPSE_KEYS) : []), ...offTheBelly(skeleton, lying.prone, standing, count - rolled - relapsed, way === 'folded' ? FOLD_KEYS : RISE_KEYS)]
    const belly = upward.map((frame) => {
      movePose(skeleton, frame, 0, 0, 0, heading)
      movePose(skeleton, frame, x + sideX * ROLL_WAY * quarters, 0, z + sideZ * ROLL_WAY * quarters, 0)
      return frame
    })
    const onSide = laidAt(skeleton, lying.left, heading, x + sideX * ROLL_WAY, z + sideZ * ROLL_WAY)
    const roll = Array.from({ length: rolled }, (_, k) => {
      const t = k / rolled
      if (quarters === 1) return rollTo(first, belly[0]!, t ** 1.3)
      // it hangs on its side for a moment and falls over it
      return t < 0.45 ? rollTo(first, onSide, t / 0.45) : rollTo(onSide, belly[0]!, ((t - 0.45) / 0.55) ** 1.3)
    })
    const frames = [...roll, ...belly]
    const keysOf = (from: number, length: number, keys: readonly RiseKey[]) => ({ from, length, keys })
    const parts = [...(relapsed > 0 ? [keysOf(rolled, relapsed, RELAPSE_KEYS)] : []), keysOf(rolled + relapsed, belly.length - relapsed, way === 'folded' ? FOLD_KEYS : RISE_KEYS)]
    settleByWeight(skeleton, frames, (k) => {
      // it starts as the fall left it
      const since = smooth(clamp01(k / 8))
      if (k < rolled) return { lies: since, pushes: smooth(clamp01((k / rolled - 0.8) / 0.2)), legs: since, arms: since }
      const part = parts.find(({ from, length }) => k < from + length)!
      const carried = carriedOf(part.keys, (k - part.from) / (part.length - 1))
      return carried && rolled === 0 && k < 8 ? { ...carried, lies: carried.lies * since, legs: carried.legs * since, arms: carried.arms * since } : carried
    })
    const last = frames[frames.length - 1]!
    const said = UNDEAD_RISES[side]
    // bodies differ by some centimetres: each ends where the crowd stands it, the difference gone into the roll and the first push
    const [dx, dz] = [said.exit.x - last.position[0]!, said.exit.z - last.position[2]!]
    const drift = Math.max(rolled, Math.round(count * 0.2))
    frames.forEach((frame, k) => movePose(skeleton, frame, dx * Math.min(1, k / drift), 0, dz * Math.min(1, k / drift), 0))
    return { frames, exit: said.exit, belly: said.belly, bellySeconds: said.bellySeconds, off: Math.hypot(dx, dz) }
  }
  return { back: riseFrom('back'), left: riseFrom('left'), right: riseFrom('right'), front: riseFrom('front') }
}
