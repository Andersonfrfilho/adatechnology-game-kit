import type { LongGunDef } from '@adatechnology/game-weapons'
import type * as THREE_NS from 'three'

import type { LongGunPose } from './long-gun-stance'

/**
 * The butt stroke of a long gun as the whole body does it, seen from outside: the horizontal butt stroke and the smash of "Marine Bayonet Training" (USMC, FMFM 1-1, 1965, 303 to 305). The foot behind
 * steps ahead about 20 in while the other one is the pivot, the butt comes round in an arc about the hand on the forend with the arm of the grip almost straight, the step, the pivot and the blow
 * together. The hips start it, the chest follows and the arms come last. The moments of the blow are the contract's (`LongGunDef.butt`); the angles are this kit's, found by search on the drawn body.
 */
export interface LungeFootwork {
  /** The pelvis: radians, positive with the working side ahead; metres along the aim and down. */
  turn: number
  ahead: number
  drop: number
  /** The foot behind, metres and shares of its way out and back; and the share of the standing one's own way after it. */
  stride: number
  out: number
  back: number
  follow: number
}

/** The butt drawn back by the working hip with the muzzle over the other shoulder's line, and driven ahead with the muzzle back over that shoulder: at the height of the face, at the shoulder's own (a short arm that ends right for the one is folded into the stock in the other) and at that of the belly. */
export const LUNGE_POSES: Record<'drawn' | 'high' | 'level' | 'low', LongGunPose> = {
  drawn: { across: -0.089, up: -0.099, ahead: -0.04, yaw: 0.925, pitch: 0.91, roll: 0.837 },
  high: { across: -0.104, up: 0.05, ahead: -0.29, yaw: 2.8, pitch: -0.108, roll: 0 },
  level: { across: -0.011, up: -0.026, ahead: -0.334, yaw: 2.747, pitch: 0.121, roll: 0.056 },
  low: { across: 0.091, up: -0.215, ahead: -0.296, yaw: 2.662, pitch: 0.492, roll: 0.148 },
}
/** The butt's way off the shoulder before the gun turns, for this blow (`LONG_GUN_WHIP_CLEAR` is the other's). */
export const LUNGE_CLEAR = { across: -0.099, up: 0.145, ahead: 0.054, yaw: 0.178, pitch: 0.483, roll: 0.077, straight: 0.95, hold: 0.203 }
/** How high from the pocket the butt lands for each, metres. */
export const LUNGE_HEIGHTS = { high: 0.2, level: 0.04, low: -0.22 }

/** The turns, radians: back as the butt is drawn, and round with the blow; the pelvis and, on top of it, the chest. The pelvis goes ahead onto the leg that lands and down, metres. */
export const LUNGE = { hips: { back: 0.1, round: 1.15, ahead: 0.34, drop: 0.05 }, chest: { back: 0.16, round: 0.3, lean: 0.26 }, stride: 0.5 }
/**
 * How far ahead of where the body stood the butt lands with all of it, metres; somebody nearer is struck with less of the step and the hips, down to `least` of them, over `gives` metres.
 * `reach`: how far from the shoulder it gets, and `step` how much farther the body is taken for it; `room`: nearer than this from the shoulder to the middle of who is struck there is none for it, and the body gives ground.
 */
export const LUNGE_REACH = { full: 1.03, gives: 0.24, least: 0.25, reach: 1.02, step: 0.2, room: 1 } as const
/** The share of the bow and of the drop a blow at the height of the head goes without. */
const STANDS_UP = 0.6
/** When each part goes, as shares of the time between the butt drawn (0) and landing (1): the hips lead, the chest comes after and the arms last; negative while it is still being drawn. */
const GOES = { step: [-1.5, 0.85], hips: [-0.9, 0.8], chest: [-0.3, 1.15] } as const
/** When each comes back, as shares of the time from the butt leaving what it met (0) to the end (1): what went last leaves first. */
const COMES = { chest: [0, 0.7], hips: [0.08, 0.85], step: [0.12, 0.7], follow: [0.66, 0.96] } as const

const eased = (from: number, to: number, at: number): number => {
  const k = Math.min(1, Math.max(0, (at - from) / (to - from)))
  return k * k * (3 - 2 * k)
}
const share = (from: number, to: number, at: number): number => Math.min(1, Math.max(0, (at - from) / (to - from)))

/** What the legs, the hips and the trunk do `time` seconds into the blow. `weight`: how much of it is left when it is given up. */
export const lungeAt = ({ raised, lands, off, seconds }: LongGunDef['butt'], time: number, weight: number, /** How much of the step and of the way ahead there is room for, 0..1. */ room: number, /** How high it lands (`lungeLanding`). */ height: number, /** How far to the working side of the aim it goes, radians: the body turns to it. */ aside: number, feet: LungeFootwork, trunk: { lean: number; turn: number }): void => {
  const goes = (time - raised) / (lands - raised), comes = (time - off) / (seconds - off)
  const { hips, chest } = LUNGE
  // a blow up at the head is not bowed under
  const bows = 1 - STANDS_UP * height
  const hipsBack = eased(0, raised * 0.7, time), hipsRound = eased(GOES.hips[0], GOES.hips[1], goes), hipsHome = (1 - eased(COMES.hips[0], COMES.hips[1], comes)) * weight
  feet.turn = (-hips.back * hipsBack * (1 - hipsRound) + (hips.round - aside) * hipsRound) * hipsHome
  feet.ahead = hips.ahead * room * hipsRound * hipsHome
  feet.drop = hips.drop * bows * Math.max(hipsBack * 0.6, hipsRound) * hipsHome
  // the foot goes farther than the weight: with little room it still comes down ahead of the body
  feet.stride = (LUNGE.stride * (1 + room)) / 2
  feet.out = share(GOES.step[0], GOES.step[1], goes)
  feet.back = Math.max(share(COMES.step[0], COMES.step[1], comes), feet.out > 0 ? 1 - weight : 0)
  feet.follow = share(COMES.follow[0], COMES.follow[1], comes)
  const chestBack = eased(raised * 0.1, raised * 0.95, time), chestRound = eased(GOES.chest[0], GOES.chest[1], goes), chestHome = (1 - eased(COMES.chest[0], COMES.chest[1], comes)) * weight
  trunk.lean = chest.lean * bows * chestRound * chestHome
  trunk.turn = (-chest.back * chestBack * (1 - chestRound) + chest.round * chestRound) * chestHome
}

/** The poses of a blow at their heights (`LUNGE_HEIGHTS`), and what lies between two of them for one that lands `up` metres over the pocket. */
const atHeight = (poses: Record<'high' | 'level' | 'low', LongGunPose>, key: keyof LongGunPose, up: number): number => {
  const { high, level, low } = LUNGE_HEIGHTS
  return up < level ? poses.low[key] + (poses.level[key] - poses.low[key]) * share(low, level, up) : poses.level[key] + (poses.high[key] - poses.level[key]) * share(level, high, up)
}

/** On the knee the legs hold the body up and no foot steps: the shares of the turn of the hips and of their way ahead (radians a metre) that the trunk over them takes. */
const KNELT = { turns: 0.602, bows: 0.108 } as const
/** The trunk in a blow struck from the knee, over what it does standing (`lungeAt`). */
export const kneltTrunk = (trunk: { lean: number; turn: number }, hips: LungeFootwork): void => {
  trunk.turn += hips.turn * KNELT.turns
  trunk.lean += hips.ahead * KNELT.bows
}

/** What the poses of the blow (`LUNGE_POSES`) are off by from the knee, where the shoulders go less far round and ahead. */
const KNELT_BY: Record<'drawn' | 'high' | 'level' | 'low', LongGunPose> = {
  drawn: { across: -0.061, up: 0.016, ahead: 0.091, yaw: 0.124, pitch: -0.222, roll: 0.084 },
  high: { across: 0.334, up: 0.275, ahead: 0.089, yaw: -0.682, pitch: 0.62, roll: 1.513 },
  level: { across: 0.278, up: 0.197, ahead: 0.048, yaw: -0.801, pitch: 0.363, roll: 1.66 },
  low: { across: 0.237, up: 0.136, ahead: -0.128, yaw: -0.996, pitch: -0.054, roll: 1.897 },
}
/** The pose of a blow struck from the knee, from the one struck standing: `there`, how far the gun is off the shoulder, and `strike`, from drawn to landing, 0..1; `up`: how high from the pocket it lands. */
export const kneltPose = (pose: LongGunPose, there: number, strike: number, up: number, into: { -readonly [K in keyof LongGunPose]: LongGunPose[K] }): LongGunPose => {
  for (const key of ['across', 'up', 'ahead', 'yaw', 'pitch', 'roll'] as const) into[key] = pose[key] + KNELT_BY.drawn[key] * Math.max(0, there - strike) + atHeight(KNELT_BY, key, up) * strike
  return into
}

/** The pose the butt lands in for a point `up` metres over the pocket, turned `aside` to the working side (radians), into `into`; how high that is, 0 (the belly) to 1 (the head). */
export const lungeLanding = (up: number, aside: number, into: { -readonly [K in keyof LongGunPose]: LongGunPose[K] }): number => {
  const k = share(LUNGE_HEIGHTS.low, LUNGE_HEIGHTS.high, up)
  for (const key of ['across', 'up', 'ahead', 'yaw', 'pitch', 'roll'] as const) into[key] = atHeight(LUNGE_POSES, key, up)
  into.yaw -= aside
  return k
}

/** How much of the step there is room for with the point struck `ahead` metres in front of where the body stands. */
export const lungeRoom = (ahead: number): number => Math.max(LUNGE_REACH.least, Math.min(1, 1 - ((LUNGE_REACH.full - ahead) / LUNGE_REACH.gives) * (1 - LUNGE_REACH.least)))

/** Half the height (its corners are round) and half the width of a butt plate, metres. */
const PLATE = { high: 0.05, wide: 0.018 } as const

/** How far the edge of the butt plate is ahead of its middle along `way`, metres, with the gun turned by `turned` (its length along x, up along y). */
export const createPlateLead = (THREE: typeof THREE_NS): ((turned: THREE_NS.Quaternion, way: THREE_NS.Vector3) => number) => {
  const axis = new THREE.Vector3()
  return (turned, way) => Math.abs(axis.set(0, PLATE.high, 0).applyQuaternion(turned).dot(way)) + Math.abs(axis.set(0, 0, PLATE.wide).applyQuaternion(turned).dot(way))
}
