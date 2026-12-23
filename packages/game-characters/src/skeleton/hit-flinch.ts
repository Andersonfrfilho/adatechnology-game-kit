import { mixPoses, createMixablePose } from './pose-mix'
import type { MixablePose } from './pose-mix'
import { poseSlot } from './skeleton'
import type { Skeleton } from './skeleton'

/**
 * The flinch of a body hit by a projectile (owner, 2026-12-23: "você deveria tratar o impacto do tiro no zumbi"): the part that was hit jerks the way the round goes, over whatever the body is
 * doing, and comes back. Pure data and arithmetic, no drawing: whoever simulates the body keeps its state (`FLINCH_SIZE` numbers) and writes it only when a round lands (`hitFlinch`); whoever
 * draws it reads the state at any later moment (`flinchValueAt`, `flinchPose`). Nothing runs between two hits.
 *
 * What moves the body is the body. A bullet carries a few newton-seconds (9 mm: 2.7, .50 BMG: 39, `game-weapons` calibers.json), which gives 75 kg some centimetres a second: nobody is thrown
 * or dragged by it, and nothing here moves the body's place. The jerk is the reaction of its muscles and joints, so every number of `FLINCH_RULES` is a DESIGN VALUE with no source, but for the
 * joints' ranges, which are the skeleton's (`joints.json`) and hold whatever the pose under the flinch.
 *
 * Each channel is a critically damped spring at rest that a hit gives a speed: it leaves at once, peaks `1 / rate` s later and comes back without swinging past. Hits add up as the spring does, and
 * a new one only takes what is left of the way to the channel's end, so no burst goes past 1 (`pushFlinch`).
 */

/** The channels of a flinch, in the body's frame (+x its left, +z its front): where the part is thrown, from -1 to 1. `TWIST` turns the front to the left; a `LEG` gives (0 to 1). */
export const FLINCH = { HEAD_X: 0, HEAD_Z: 1, TRUNK_X: 2, TRUNK_Z: 3, TWIST: 4, ARM_L_X: 5, ARM_L_Z: 6, ARM_R_X: 7, ARM_R_Z: 8, LEG_L: 9, LEG_R: 10 } as const
const CHANNELS = 11
/** The numbers of a flinch's state: the value and the speed (1/s) of each channel. */
export const FLINCH_SIZE = CHANNELS * 2
/** Seconds after the last hit at which a flinch is over (the slowest channel is under 1% of its peak). */
export const FLINCH_SECONDS = 1

export const FLINCH_RULES = Object.freeze({
  /** 1/s, by channel: the light head answers first, the trunk after it, the arms last. */
  rates: Object.freeze([15, 15, 11, 11, 12, 9, 9, 9, 9, 10, 10]),
  /** What a hit on one part passes on: the trunk under a head hit, the head left behind by a trunk hit, the arms left behind, and what an arm hit gives the trunk and the head. */
  trunkOfHead: 0.35,
  headOfTrunk: -0.4,
  armsOfTrunk: -0.25,
  trunkOfArm: 0.4,
  headOfArm: -0.15,
  /** A leg that gives: the trunk over its side and forward, the other arm out. */
  leanOfLeg: 0.8,
  bowOfLeg: 0.7,
  armOfLeg: 0.4,
  /** Share of an arm's way that is left across the chest: the trunk is there. */
  armAcross: 0.25,
})

/** Degrees by `joint.axis` at a channel's 1. */
const ANGLES: readonly (readonly [channel: number, joint: string, axis: string, degrees: number])[] = [
  [FLINCH.HEAD_X, 'neck', 'lateralFlexion', 22],
  [FLINCH.HEAD_X, 'head', 'lateralFlexion', 10],
  [FLINCH.HEAD_Z, 'neck', 'flexion', 25],
  [FLINCH.HEAD_Z, 'head', 'flexion', 12],
  [FLINCH.TRUNK_X, 'lumbar', 'lateralFlexion', 10],
  [FLINCH.TRUNK_X, 'thoracic', 'lateralFlexion', 12],
  [FLINCH.TRUNK_Z, 'lumbar', 'flexion', 14],
  [FLINCH.TRUNK_Z, 'thoracic', 'flexion', 12],
  [FLINCH.TWIST, 'lumbar', 'twist', 5],
  [FLINCH.TWIST, 'thoracic', 'twist', 22],
  // the eyes stay on what it was after
  [FLINCH.TWIST, 'neck', 'twist', -10],
  [FLINCH.ARM_L_X, 'shoulderL', 'abduction', 45],
  [FLINCH.ARM_L_Z, 'shoulderL', 'flexion', 45],
  [FLINCH.ARM_R_X, 'shoulderR', 'abduction', -45],
  [FLINCH.ARM_R_Z, 'shoulderR', 'flexion', 45],
  ...(['L', 'R'] as const).flatMap((side): (readonly [number, string, string, number])[] => {
    const channel = side === 'L' ? FLINCH.LEG_L : FLINCH.LEG_R
    const other = side === 'L' ? 'R' : 'L'
    return [
      [channel, `knee${side}`, 'flexion', 78],
      [channel, `hip${side}`, 'flexion', 40],
      [channel, `ankle${side}`, 'dorsiflexion', 22],
      // the weight comes down on the other knee: both give, or the body would not sink
      [channel, `knee${other}`, 'flexion', 40],
      [channel, `hip${other}`, 'flexion', 20],
      [channel, `ankle${other}`, 'dorsiflexion', 18],
    ]
  }),
]
/** Degrees an elbow folds with its arm thrown all the way. */
const ELBOW = 25

type Slots = { readonly slot: Int32Array; readonly elbowL: number; readonly elbowR: number; readonly to: MixablePose }
const SLOTS = new WeakMap<Skeleton, Slots>()
const slotsOf = (skeleton: Skeleton): Slots => {
  let slots = SLOTS.get(skeleton)
  if (!slots)
    SLOTS.set(
      skeleton,
      (slots = {
        slot: Int32Array.from(ANGLES, ([, joint, axis]) => {
          const slot = poseSlot(skeleton, joint, axis)
          if (slot < 0) throw new Error(`hit-flinch: no ${joint}.${axis}`)
          return slot
        }),
        elbowL: poseSlot(skeleton, 'elbowL', 'flexion'),
        elbowR: poseSlot(skeleton, 'elbowR', 'flexion'),
        to: createMixablePose(skeleton),
      }),
    )
  return slots
}

type State = { [index: number]: number }

/** Channel `channel` of the flinch at `at` in `state`, `seconds` after it was last written. */
export const flinchValueAt = (state: ArrayLike<number>, at: number, channel: number, seconds: number): number => {
  const value = state[at + channel * 2]!
  const speed = state[at + channel * 2 + 1]!
  if (value === 0 && speed === 0) return 0
  const rate = FLINCH_RULES.rates[channel]!
  return (value + (speed + rate * value) * seconds) * Math.exp(-rate * seconds)
}

/** Writes into `out` (at `outAt`) the flinch at `at` in `state` as it is `seconds` later: from there it goes on the same. */
export const settleFlinch = (state: ArrayLike<number>, at: number, seconds: number, out: State, outAt: number): void => {
  for (let channel = 0; channel < CHANNELS; channel++) {
    const value = state[at + channel * 2]!
    const speed = state[at + channel * 2 + 1]!
    const rate = FLINCH_RULES.rates[channel]!
    const fade = seconds >= FLINCH_SECONDS ? 0 : Math.exp(-rate * seconds)
    const pull = speed + rate * value
    out[outAt + channel * 2] = (value + pull * seconds) * fade
    out[outAt + channel * 2 + 1] = (speed - rate * pull * seconds) * fade
  }
}

/** How far a channel goes from here on if nothing else hits it. */
const peakOf = (value: number, speed: number, rate: number): number => {
  const pull = speed + rate * value
  const turn = pull === 0 ? 0 : speed / (rate * pull)
  return Math.max(Math.abs(value), turn > 0 ? Math.abs((value + pull * turn) * Math.exp(-rate * turn)) : 0)
}

/**
 * Throws a channel `share` of its way (-1 to 1), at `at` in `state` as it is now. From rest it peaks there; on the way it gets that share of what is left to the end, so a peak is never past 1
 * (the peak of two springs added is at most their peaks added).
 */
export const pushFlinch = (state: State, at: number, channel: number, share: number): void => {
  const rate = FLINCH_RULES.rates[channel]!
  const k = at + channel * 2
  const left = Math.max(0, 1 - peakOf(state[k]!, state[k + 1]!, rate))
  state[k + 1]! += Math.max(-1, Math.min(1, share)) * left * rate * Math.E
}

/** A hit as the body feels it. */
export type FlinchHit = {
  /** What it hit: 0 the head, 1 the trunk, 2 and 3 the left and the right arm, 4 and 5 the left and the right leg. */
  readonly region: 0 | 1 | 2 | 3 | 4 | 5
  /** The way the round goes, over the floor, in the body's frame (+x its left, +z its front); shorter than 1 for a round that comes down. */
  readonly x: number
  readonly z: number
  /** How far off the body's middle it passes and to which side it turns it: -1 to 1, positive its front to the left. */
  readonly twist: number
  /** How hard, 0 to 1 (`flinchShareOf`). */
  readonly share: number
}

/** The share of a full flinch a hit `strength` times a 9 mm's gives a body: half for one, nearing the whole. Design value, no source. */
export const flinchShareOf = (strength: number): number => (strength > 0 ? strength / (strength + 1) : 0)

const pushArm = (state: State, at: number, side: 'L' | 'R', x: number, z: number): void => {
  const outward = side === 'L' ? x > 0 : x < 0
  pushFlinch(state, at, side === 'L' ? FLINCH.ARM_L_X : FLINCH.ARM_R_X, outward ? x : x * FLINCH_RULES.armAcross)
  pushFlinch(state, at, side === 'L' ? FLINCH.ARM_L_Z : FLINCH.ARM_R_Z, z)
}
const pushPair = (state: State, at: number, channelX: number, x: number, z: number): void => {
  pushFlinch(state, at, channelX, x)
  pushFlinch(state, at, channelX + 1, z)
}

/** Leg `side` gives by `share`: the knee folds, the trunk goes over it and forward, the other arm out. */
export const buckleFlinch = (state: State, at: number, side: 'L' | 'R', share: number): void => {
  const rules = FLINCH_RULES
  const left = side === 'L' ? 1 : -1
  pushFlinch(state, at, side === 'L' ? FLINCH.LEG_L : FLINCH.LEG_R, Math.max(0, share))
  pushPair(state, at, FLINCH.TRUNK_X, left * rules.leanOfLeg * share, rules.bowOfLeg * share)
  pushArm(state, at, side === 'L' ? 'R' : 'L', -left * rules.armOfLeg * share, 0)
}

/** Adds a hit to the flinch at `at` in `state`, settled to the moment of the hit (`settleFlinch`). */
export const hitFlinch = (state: State, at: number, hit: FlinchHit): void => {
  const rules = FLINCH_RULES
  const x = hit.x * hit.share
  const z = hit.z * hit.share
  const twist = hit.twist * hit.share
  switch (hit.region) {
    case 0:
      pushPair(state, at, FLINCH.HEAD_X, x, z)
      pushPair(state, at, FLINCH.TRUNK_X, x * rules.trunkOfHead, z * rules.trunkOfHead)
      return
    case 1:
      pushPair(state, at, FLINCH.TRUNK_X, x, z)
      pushFlinch(state, at, FLINCH.TWIST, twist)
      pushPair(state, at, FLINCH.HEAD_X, x * rules.headOfTrunk, z * rules.headOfTrunk)
      pushArm(state, at, 'L', x * rules.armsOfTrunk, z * rules.armsOfTrunk)
      pushArm(state, at, 'R', x * rules.armsOfTrunk, z * rules.armsOfTrunk)
      return
    case 2:
    case 3:
      pushArm(state, at, hit.region === 2 ? 'L' : 'R', x, z)
      pushFlinch(state, at, FLINCH.TWIST, twist)
      pushPair(state, at, FLINCH.TRUNK_X, x * rules.trunkOfArm, z * rules.trunkOfArm)
      pushPair(state, at, FLINCH.HEAD_X, x * rules.headOfArm, z * rules.headOfArm)
      return
    default:
      buckleFlinch(state, at, hit.region === 4 ? 'L' : 'R', hit.share)
  }
}

/**
 * `out` the pose `from` with the flinch at `at` in `state` laid over its joints, `seconds` after the state was written: every angle inside its range, the bones their own length, the body as high
 * over the floor as `from` is (a leg that gives lowers the body, never its feet into the floor). No allocation after a skeleton's first call; `out` is not `from`.
 */
export const flinchPose = (skeleton: Skeleton, from: MixablePose, state: ArrayLike<number>, at: number, seconds: number, out: MixablePose): void => {
  const { slot, elbowL, elbowR, to } = slotsOf(skeleton)
  to.position.set(from.position)
  to.orientation.set(from.orientation)
  to.angles.set(from.angles)
  to.low = from.low
  const { angles } = to
  let channel = -1
  let value = 0
  for (let k = 0; k < ANGLES.length; k++) {
    const row = ANGLES[k]!
    if (row[0] !== channel) value = flinchValueAt(state, at, (channel = row[0]), seconds)
    angles[slot[k]!]! += value * row[3]
  }
  angles[elbowL]! += ELBOW * Math.min(1, Math.hypot(flinchValueAt(state, at, FLINCH.ARM_L_X, seconds), flinchValueAt(state, at, FLINCH.ARM_L_Z, seconds)))
  angles[elbowR]! += ELBOW * Math.min(1, Math.hypot(flinchValueAt(state, at, FLINCH.ARM_R_X, seconds), flinchValueAt(state, at, FLINCH.ARM_R_Z, seconds)))
  mixPoses(skeleton, from, to, 1, out)
}
