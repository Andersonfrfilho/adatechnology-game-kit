import type { LongGunDef } from '@adatechnology/game-weapons'
import type * as THREE_NS from 'three'

import type { LongGunPose } from './long-gun-stance'

/**
 * The butt stroke of a long gun as the whole body does it, seen from outside: the horizontal butt stroke and the smash of "Marine Bayonet Training" (USMC, FMFM 1-1, 1965, 303 to 305). The foot behind
 * steps ahead about 20 in while the other one is the pivot, the butt comes round in an arc about the hand on the forend, which draws back by its own shoulder with the elbow low and bent, the step, the
 * pivot and the blow together. The hips start it, the chest follows and the arms come last. The moments of the blow are the contract's (`LongGunDef.butt`); the angles are this kit's, found by search on the drawn body.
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
  /** The knee behind is on the floor. */
  kneels: boolean
  /** How much of the aim's rise the body and the gun leave for the blow, 0..1: how high it lands is the point's (`lungeLanding`). */
  level: number
}

/**
 * The butt drawn by the working hip with the gun aslant before the chest, the muzzle up on the other side, and driven ahead with the muzzle back over that shoulder: at the height of the face, at the
 * shoulder's own and at that of the belly.
 */
export type LungePoses = Record<'drawn' | 'high' | 'level' | 'low', LongGunPose> & {
  /**
   * What is added to where the butt lands for each radian it goes to the working side of the aim, at the height of the head (`from` and `to`, metres over the pocket): turned with the aim alone, the stock
   * went 48 mm through the head of who strikes.
   */
  readonly beside?: LongGunPose & { readonly from: number; readonly to: number }
}
export const LUNGE_POSES: LungePoses = {
  drawn: { across: 0.003, up: 0.091, ahead: -0.289, yaw: 1.742, pitch: 0.774, roll: 2.341 },
  high: { across: -0.211, up: 0.147, ahead: -0.548, yaw: 2.846, pitch: -0.156, roll: 3.96 },
  level: { across: -0.081, up: 0.187, ahead: -0.33, yaw: 2.721, pitch: 0.396, roll: 3.568 },
  low: { across: -0.195, up: 0.173, ahead: -0.324, yaw: 2.388, pitch: 0.959, roll: 1.904 },
  beside: { across: 0.626, up: 0.138, ahead: 0.801, yaw: -0.535, pitch: 1.353, roll: 0.479, from: -0.03, to: 0.08 },
}
/** The butt's way off the shoulder before the gun turns, for this blow (`VIEW_BLOW_CLEAR` is the other's). */
export const LUNGE_CLEAR = { across: 0.35, up: 0.143, ahead: 0.245, yaw: -0.117, pitch: 1.01, roll: 0.797, straight: 0.95, hold: 0.255, early: 0.905 }
/** The same with the hand round a pistol grip: its wrist stands 32 degrees more upright, and the shoulder is at the end of its turn before it gets round as far as along the wrist of a stock. */
export const LUNGE_CLEAR_UPRIGHT: typeof LUNGE_CLEAR = { across: 0.27, up: 0.165, ahead: 0.31, yaw: -0.324, pitch: 0.897, roll: 0.772, straight: 0.95, hold: 0.17, early: 0.891 }
/**
 * What is added to each for every metre what is worn on the chest stands off it (`HoldFrame.bulk`; turns in radians a metre): the working arm goes round the plate, and along the way of a bare chest a
 * woman's hand came 80 mm off the grip, on the way out and back. Found on all of the drawn bodies at once.
 */
export const LUNGE_OVER_VEST: typeof LUNGE_CLEAR = { across: -3.703, up: 0.031, ahead: 0.344, yaw: -0.407, pitch: -7.918, roll: -1.904, straight: 0.752, hold: 0.748, early: 0.166 }
export const LUNGE_OVER_VEST_UPRIGHT: typeof LUNGE_CLEAR = { across: -4.532, up: -0.523, ahead: 0.969, yaw: -2.875, pitch: 2.407, roll: -3.237, straight: 1.259, hold: 2.471, early: 0.205 }
/** What stands off the chest farther than this, metres, asks for no more: the arm is past it, and sent farther it leaps on the way back, 28 degrees in a frame. */
export const LUNGE_VEST_MOST = 0.0415
/** The same from the knee, where the shoulders go less far round and ahead. */
export const KNELT_POSES: LungePoses = {
  drawn: { across: -0.071, up: -0.006, ahead: -0.212, yaw: 1.176, pitch: 0.588, roll: 2.121 },
  high: { across: -0.075, up: 0.167, ahead: -0.405, yaw: 3.964, pitch: -0.582, roll: 2.782 },
  level: { across: 0.149, up: 0.367, ahead: -0.246, yaw: 1.791, pitch: 0.356, roll: 3.485 },
  low: { across: -0.059, up: 0.064, ahead: -0.263, yaw: 2.83, pitch: 0.958, roll: 3.658 },
}
export const KNELT_CLEAR = { across: -0.048, up: 0.071, ahead: 0.213, yaw: -0.489, pitch: -0.389, roll: 0.843, straight: 0.95, hold: 0.079, early: 0.88 }
/**
 * How the working arm holds the gun where the butt is drawn, degrees (the order of `HeldTool.led`), standing and from the knee. The same place of the gun is passed on the way out and on the way back, and
 * the hand there leaves the elbow free to be high or low: left to itself the arm came to it with the shoulder or the wrist at the end of its turn, and the elbow fell 88 mm in a frame.
 */
export const LUNGE_ARMS = { standing: [74, 0, 52, 108, 32, -10, 2], knelt: [36, 52, 38, 138, 34, -10, -18] } as const
/**
 * How much of the way to that posture the arm is led in a frame, at the most; on the way out from and by which share of it (`from`, `full`), and on the way back by which share of that it is led in full, and
 * from and by which it is let go again (`by`, `until`, `gone`).
 */
export const LUNGE_LEADS = { most: 0.12, from: 0.2, full: 0.7, by: 0.25, until: 0.5, gone: 0.65 } as const

/** How high from the pocket the butt lands for each, metres. */
export const LUNGE_HEIGHTS = { high: 0.32, level: 0.04, low: -0.31 }

/** The turns, radians: back as the butt is drawn, and round with the blow; the pelvis and, on top of it, the chest. The pelvis goes ahead onto the leg that lands and down, metres. */
export const LUNGE = { hips: { back: 0, round: 0.95, ahead: 0.467, drop: 0.04 }, chest: { back: 0.12, round: 0.32, lean: 0.41 }, sinks: 0.2, stride: 0.5, slides: -0.025, rolls: 1.4 }
/**
 * How far ahead of where the body stood the butt lands with all of it, metres; somebody nearer is struck with less of the step and the hips, down to `least` of them, over `gives` metres.
 * `reach`: how far from the shoulder it gets, and `step` how much farther the body is taken for it; `room`: nearer than this from the shoulder to the middle of who is struck there is none for it, and the body gives ground.
 */
export const LUNGE_REACH = { full: 1.03, gives: 0.24, least: 0.25, reach: 1.02, step: 0.2, room: 1 } as const
/** The share of the bow and of the drop a blow at the height of the head goes without. */
const STANDS_UP = 0.6
/** When each part goes, as shares of the time between the butt drawn (0) and landing (1): the hips lead, the chest comes after and the arms last; negative while it is still being drawn. */
const GOES = { step: [-1.5, 0.85], hips: [-1.35, 0.6], chest: [-0.17, 1.07] } as const
/** When each comes back, as shares of the time from the butt leaving what it met (0) to the end (1): what went last leaves first. */
const COMES = { chest: [0, 0.7], hips: [0.08, 0.85], step: [0.12, 0.7], follow: [0.66, 0.96], aside: 0.4 } as const

const eased = (from: number, to: number, at: number): number => {
  const k = Math.min(1, Math.max(0, (at - from) / (to - from)))
  return k * k * (3 - 2 * k)
}
const share = (from: number, to: number, at: number): number => Math.min(1, Math.max(0, (at - from) / (to - from)))

/** What the legs, the hips and the trunk do `time` seconds into the blow. `weight`: how much of it is left when it is given up. */
export const lungeAt = ({ raised, lands, off, seconds }: LongGunDef['butt'], time: number, weight: number, /** How much of the step and of the way ahead there is room for, 0..1. */ room: number, /** How high it lands (`lungeLanding`). */ height: number, /** How far under the lowest of its poses the point is, metres: the pelvis goes down by as much, `LUNGE.sinks` at the most. */ under: number, /** How far to the working side of the aim it goes, radians: the body turns to it. */ aside: number, feet: LungeFootwork, trunk: { lean: number; turn: number }): void => {
  const goes = (time - raised) / (lands - raised), comes = (time - off) / (seconds - off)
  const { hips, chest } = LUNGE
  // a blow up at the head is not bowed under
  const bows = 1 - STANDS_UP * height
  const hipsBack = eased(0, raised * 0.7, time), hipsRound = eased(GOES.hips[0], GOES.hips[1], goes), hipsHome = (1 - eased(COMES.hips[0], COMES.hips[1], comes)) * weight
  // on the way back from the working side it turns as for a blow ahead: short of it by what it was turned to that side, the stock came back 15 mm into the chest
  const turnedTo = aside > 0 ? aside * (1 - eased(0, COMES.aside, comes)) : aside
  feet.turn = (-hips.back * hipsBack * (1 - hipsRound) + (hips.round - turnedTo) * hipsRound) * hipsHome
  feet.ahead = hips.ahead * room * hipsRound * hipsHome
  // under the belly the arms have no pose to reach with: the knees take the body down to it (without it a point at the height of the thigh was 108 mm short)
  feet.drop = (hips.drop * bows * Math.max(hipsBack * 0.6, hipsRound) + Math.min(LUNGE.sinks, under) * hipsRound) * hipsHome
  // the foot goes farther than the weight: with little room it still comes down ahead of the body
  feet.stride = (LUNGE.stride * (1 + room)) / 2
  feet.out = share(GOES.step[0], GOES.step[1], goes)
  feet.back = Math.max(share(COMES.step[0], COMES.step[1], comes), feet.out > 0 ? 1 - weight : 0)
  feet.follow = share(COMES.follow[0], COMES.follow[1], comes)
  const chestBack = eased(raised * 0.1, raised * 0.95, time), chestRound = eased(GOES.chest[0], GOES.chest[1], goes), chestHome = (1 - eased(COMES.chest[0], COMES.chest[1], comes)) * weight
  trunk.lean = chest.lean * bows * chestRound * chestHome
  trunk.turn = (-chest.back * chestBack * (1 - chestRound) + chest.round * chestRound) * chestHome
  // the aim is left over the way to the impact (from the middle of the draw back) and taken back with the hips: on the legs of the gun's own way, shorter, an aim 75 degrees down came and went in a few frames (an aim up: `createLongGunHandling`)
  feet.level = eased(raised / 2, lands, time) * hipsHome
}

/**
 * On the knee no foot steps: the pelvis goes ahead and round over the knee by these shares of its standing way (`hips`), and the trunk takes the turn it cannot (`turns`), is kept from bowing as it does
 * standing (`bows`, radians a metre of that way) and is drawn farther back (`back`).
 */
export const KNELT = { hips: { ahead: 0, turn: 0.25 }, turns: 1.348, bows: -0.699, back: 0.8 }
/** The farthest to either side it goes from there, radians: past it the trunk has no turn left and the butt ends short of who is struck, rather than the support hand off the gun. */
export const KNELT_ASIDE = 0.4
/** A blow struck from the knee: what the legs and the trunk do standing (`lungeAt`), made what they do there. */
export const kneltLunge = (feet: LungeFootwork, trunk: { lean: number; turn: number }): void => {
  trunk.turn += Math.min(0, trunk.turn) * KNELT.back + feet.turn * KNELT.turns
  trunk.lean += feet.ahead * KNELT.bows
  feet.turn *= KNELT.hips.turn
  feet.ahead *= KNELT.hips.ahead
  feet.drop = feet.stride = feet.out = feet.back = feet.follow = 0
}

/** The pose of `poses` the butt lands in for a point `up` metres over the pocket, turned `aside` to the working side (radians), into `into`; how high that is, 0 (the belly) to 1 (the head). */
export const lungeLanding = ({ high, level, low, beside }: LungePoses, up: number, aside: number, into: { -readonly [K in keyof LongGunPose]: LongGunPose[K] }, H: Readonly<typeof LUNGE_HEIGHTS> = LUNGE_HEIGHTS): number => {
  const over = share(H.level, H.high, up), under = share(H.low, H.level, up)
  const past = beside ? Math.max(0, aside) * share(beside.from, beside.to, up) : 0
  for (const key of ['across', 'up', 'ahead', 'yaw', 'pitch', 'roll'] as const) into[key] = (up < H.level ? low[key] + (level[key] - low[key]) * under : level[key] + (high[key] - level[key]) * over) + (beside?.[key] ?? 0) * past
  into.yaw -= aside
  return share(H.low, H.high, up)
}

/** How much the working arm is led `time` seconds into the blow to how it holds the gun drawn (`LUNGE_ARMS`): on the way there and, once the butt has left what it met, on the way back by it. */
export const lungeLeads = ({ raised, off, seconds }: LongGunDef['butt'], time: number): number => {
  const { most, from, full, by, until, gone } = LUNGE_LEADS, comes = (time - off) / (seconds - off)
  return most * (time < raised ? eased(raised * from, raised * full, time) : eased(0, by, comes) * (1 - eased(until, gone, comes)))
}

/** How much of the step there is room for with the point struck `ahead` metres in front of where the body stands. */
export const lungeRoom = (ahead: number): number => Math.max(LUNGE_REACH.least, Math.min(1, 1 - ((LUNGE_REACH.full - ahead) / LUNGE_REACH.gives) * (1 - LUNGE_REACH.least)))

/** Half the height (its corners are round) and half the width of a butt plate, metres. */
const PLATE = { high: 0.05, wide: 0.018 } as const

/** Closer to square than this (the sine of its slant) a plate lands more and more with its middle. */
const SQUARE = 0.3

/** Where the edge of the butt plate that touches first along `way` is from its middle, metres, with the gun turned by `turned` (its length along x, up along y), into `into`. */
export const createPlateEdge = (THREE: typeof THREE_NS): ((turned: THREE_NS.Quaternion, way: THREE_NS.Vector3, into: THREE_NS.Vector3) => THREE_NS.Vector3) => {
  const high = new THREE.Vector3(), wide = new THREE.Vector3()
  const led = (axis: THREE_NS.Vector3, way: THREE_NS.Vector3): number => Math.max(-1, Math.min(1, axis.dot(way) / SQUARE))
  return (turned, way, into) => {
    high.set(0, 1, 0).applyQuaternion(turned)
    wide.set(0, 0, 1).applyQuaternion(turned)
    return into.copy(high.multiplyScalar(PLATE.high * led(high, way))).add(wide.multiplyScalar(PLATE.wide * led(wide, way)))
  }
}
