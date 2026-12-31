import { ELEMENT_STRIDE, isOver, lowestOf } from './ground/volume'
import { groundOf } from './ground/clips'
import type { MixablePose } from './pose-mix'
import { createPosedSkeleton, jointsUnder, poseJoints, poseSlot } from './skeleton'
import type { PosedSkeleton, Skeleton } from './skeleton'

/**
 * The flinch of a body hit by a projectile (owner, 2026-12-23: "você deveria tratar o impacto do tiro no zumbi"): the part that was hit jerks the way the round goes, over whatever the body is
 * doing, and comes back. Pure data and arithmetic, no drawing: whoever simulates the body keeps its state (`FLINCH_SIZE` numbers) and writes it only when a round lands (`hitFlinch`); whoever
 * draws it reads the state at any later moment (`flinchValueAt`, `flinchPose`). Nothing runs between two hits.
 *
 * What it is NOT is the physics of the bullet. A bullet carries a few newton-seconds (9 mm: 2.7, .50 BMG: 39, `game-weapons` calibers.json), which gives 75 kg some centimetres a second: nobody is
 * thrown or dragged by it, and nothing here moves the body's place. The jerk is an exaggeration made to be read from 20 m away, so every number of `FLINCH_RULES` is a DESIGN VALUE with no source,
 * but for the joints' ranges, which are the skeleton's (`joints.json`) and hold whatever the pose under the flinch.
 *
 * Each channel is a damped motion at rest that a hit sets off, `(p0 + p1 t + p2 t^2) e^(-rate t)`. What the round hits leaves at once and peaks `1 / rate` s later (`pushFlinch`); what is dragged
 * after it, and the weight that comes down on a leg that gives, starts from rest and peaks at `2 / rate` (`dragFlinch`): 40 to 60 ms after the trunk. Hits add up, and a new one only takes what is
 * left of the way to the channel's end, so no burst goes past 1.
 */

/** The channels of a flinch, in the body's frame (+x its left, +z its front): where the part is thrown, from -1 to 1. `TWIST` turns the front to the left; a `LEG` gives (0 to 1). */
export const FLINCH = { HEAD_X: 0, HEAD_Z: 1, TRUNK_X: 2, TRUNK_Z: 3, TWIST: 4, ARM_L_X: 5, ARM_L_Z: 6, ARM_R_X: 7, ARM_R_Z: 8, LEG_L: 9, LEG_R: 10 } as const
export const FLINCH_CHANNELS = 11
/** The numbers of a flinch's state: the three of each channel's motion. */
export const FLINCH_SIZE = FLINCH_CHANNELS * 3
/** Seconds after the last hit at which a flinch is over (the slowest channel is under 1% of its peak). */
export const FLINCH_SECONDS = 1

export const FLINCH_RULES = Object.freeze({
  /** 1/s, by channel. */
  rates: Object.freeze([14, 14, 11, 11, 12, 13, 13, 13, 13, 11, 11]),
  /** A head hit: how much harder than its share the head goes (it weighs a tenth of the trunk), and what the trunk under it takes. */
  headGain: 1.6,
  trunkOfHead: 0.8,
  legsOfHead: 0.35,
  /** A trunk hit: the head and the arms left behind it, the arms out, the trunk over one side, its turn, and both legs giving under it. */
  headOfTrunk: 0.4,
  armsOfTrunk: 0.25,
  armsOut: 0.5,
  leanOfTrunk: 0.5,
  turnOfTrunk: 0.5,
  legsOfTrunk: 0.35,
  /** An arm hit: the arm out, the share of it at once, and what it gives the trunk, the head and the legs. */
  armOut: 1.1,
  armAtOnce: 0.1,
  trunkOfArm: 0.4,
  headOfArm: 0.15,
  legsOfArm: 0.2,
  /** A leg that gives: the trunk over its side and forward, the other arm out. */
  leanOfLeg: 0.8,
  bowOfLeg: 0.5,
  armOfLeg: 0.6,
  /** A body that is down curls up off the floor under it, by this share of a hit. */
  curl: 0.7,
  /** Share of an arm's way that is left across the chest: the trunk is there. */
  armAcross: 0.25,
  /** Metres the pelvis goes back for each it comes down (it sits back, or the ankle of the foot that carries it would run out of range and lift the heel). */
  sitBack: 0.6,
  /** Metres the pelvis comes down and goes to the side, and degrees it leans, at a channel's 1, on legs that keep their feet where the clip has them. */
  sink: 0.115,
  sway: 0.05,
  tilt: 9,
  /** Metres one foot is over the other when all the weight is on the lower one. */
  loadRange: 0.08,
  /** Share of the standing pelvis height under which a body is down (its legs carry nothing), and over which it stands. */
  downBelow: 0.5,
  upAbove: 0.85,
})

/** Degrees by `joint.axis` at a channel's 1. */
const ANGLES: readonly (readonly [channel: number, joint: string, axis: string, degrees: number])[] = [
  [FLINCH.HEAD_X, 'neck', 'lateralFlexion', 24],
  [FLINCH.HEAD_X, 'head', 'lateralFlexion', 12],
  [FLINCH.HEAD_Z, 'neck', 'flexion', 25],
  [FLINCH.HEAD_Z, 'head', 'flexion', 12],
  [FLINCH.TRUNK_X, 'lumbar', 'lateralFlexion', 10],
  [FLINCH.TRUNK_X, 'thoracic', 'lateralFlexion', 12],
  [FLINCH.TRUNK_Z, 'lumbar', 'flexion', 14],
  [FLINCH.TRUNK_Z, 'thoracic', 'flexion', 12],
  [FLINCH.TWIST, 'lumbar', 'twist', 5],
  [FLINCH.TWIST, 'thoracic', 'twist', 25],
  // the eyes stay on what it was after
  [FLINCH.TWIST, 'neck', 'twist', -10],
  [FLINCH.ARM_L_X, 'shoulderL', 'abduction', 50],
  [FLINCH.ARM_L_Z, 'shoulderL', 'flexion', 45],
  [FLINCH.ARM_R_X, 'shoulderR', 'abduction', -50],
  [FLINCH.ARM_R_Z, 'shoulderR', 'flexion', 45],
]
/** Degrees a straight elbow folds with its arm thrown all the way; one that is folded by `FOLDED` already folds no more. */
const ELBOW = 25
const FOLDED = 60
const elbowRoom = (degrees: number): number => ELBOW * Math.max(0, 1 - Math.abs(degrees) / FOLDED)

const DEG = Math.PI / 180
const smooth = (x: number): number => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))

/** One leg: the slots its solve moves (hip, knee and ankle), its joints from the hip down. */
type Leg = { readonly ankle: number; readonly toes: number; readonly slots: readonly number[]; readonly chain: Int32Array }
/** A part of the body the floor stops on its own: the channels that jerk it (`first` to `last`), the joints they carry and the volume's elements on those (`Int32Array`s of indices). */
type Part = { readonly first: number; readonly last: number; readonly joints: Int32Array; readonly elements: Int32Array }
const partOf = (skeleton: Skeleton, root: string, first: number, last: number): Part => {
  const { elements, count } = groundOf(skeleton).volume
  const joints = jointsUnder(skeleton, [skeleton.index.get(root)!])
  return { first, last, joints, elements: Int32Array.from({ length: count }, (_, e) => e).filter((e) => joints.includes(elements[e * ELEMENT_STRIDE]!)) }
}
type Work = { readonly slot: Int32Array; readonly elbowL: number; readonly elbowR: number; readonly pose: Float64Array; readonly posed: PosedSkeleton; readonly legs: readonly [Leg, Leg]; readonly standing: number; readonly parts: readonly Part[] }
const WORK = new WeakMap<Skeleton, Work>()
const legOf = (skeleton: Skeleton, side: 'L' | 'R'): Leg => {
  const joint = (base: string): number => skeleton.index.get(`${base}${side}`)!
  const hip = joint('hip')
  const knee = joint('knee')
  const ankle = joint('ankle')
  const toes = joint('toes')
  const slots = [hip, knee, ankle].flatMap((j) => Array.from({ length: skeleton.slotCount[j]! }, (_, k) => skeleton.slot[j]! + k))
  return { ankle, toes, slots, chain: Int32Array.of(hip, knee, ankle, toes) }
}
const workOf = (skeleton: Skeleton): Work => {
  let work = WORK.get(skeleton)
  if (!work)
    WORK.set(
      skeleton,
      (work = {
        slot: Int32Array.from(ANGLES, ([, joint, axis]) => {
          const slot = poseSlot(skeleton, joint, axis)
          if (slot < 0) throw new Error(`hit-flinch: no ${joint}.${axis}`)
          return slot
        }),
        elbowL: poseSlot(skeleton, 'elbowL', 'flexion'),
        elbowR: poseSlot(skeleton, 'elbowR', 'flexion'),
        pose: new Float64Array(skeleton.poseSize),
        posed: createPosedSkeleton(skeleton),
        legs: [legOf(skeleton, 'L'), legOf(skeleton, 'R')],
        standing: skeleton.reference[1]!,
        // in the order the floor lets them: each on top of the ones before
        parts: [partOf(skeleton, 'neck', FLINCH.HEAD_X, FLINCH.HEAD_Z), partOf(skeleton, 'lumbar', FLINCH.TRUNK_X, FLINCH.TWIST), partOf(skeleton, 'shoulderL', FLINCH.ARM_L_X, FLINCH.ARM_L_Z), partOf(skeleton, 'shoulderR', FLINCH.ARM_R_X, FLINCH.ARM_R_Z)],
      }),
    )
  return work
}

type State = { [index: number]: number }

/** Channel `channel` of the flinch at `at` in `state`, `seconds` after it was last written. */
export const flinchValueAt = (state: ArrayLike<number>, at: number, channel: number, seconds: number): number => {
  const k = at + channel * 3
  return (state[k]! + (state[k + 1]! + state[k + 2]! * seconds) * seconds) * Math.exp(-FLINCH_RULES.rates[channel]! * seconds)
}

/** Writes into `out` (at `outAt`) the flinch at `at` in `state` as it is `seconds` later: from there it goes on the same. */
export const settleFlinch = (state: ArrayLike<number>, at: number, seconds: number, out: State, outAt: number): void => {
  for (let channel = 0; channel < FLINCH_CHANNELS; channel++) {
    const k = at + channel * 3
    const p0 = state[k]!
    const p1 = state[k + 1]!
    const p2 = state[k + 2]!
    const fade = seconds >= FLINCH_SECONDS ? 0 : Math.exp(-FLINCH_RULES.rates[channel]! * seconds)
    const o = outAt + channel * 3
    out[o] = (p0 + (p1 + p2 * seconds) * seconds) * fade
    out[o + 1] = (p1 + 2 * p2 * seconds) * fade
    out[o + 2] = p2 * fade
  }
}

/** How far a channel goes from here on if nothing else hits it. */
const peakOf = (p0: number, p1: number, p2: number, rate: number): number => {
  const at = (t: number): number => (t > 0 ? Math.abs((p0 + (p1 + p2 * t) * t) * Math.exp(-rate * t)) : 0)
  // where it turns: rate p2 t^2 + (rate p1 - 2 p2) t + rate p0 - p1 = 0
  const a = rate * p2
  const b = rate * p1 - 2 * p2
  const c = rate * p0 - p1
  if (Math.abs(a) < 1e-9) return Math.max(Math.abs(p0), b === 0 ? 0 : at(-c / b))
  const root = b * b - 4 * a * c
  if (root < 0) return Math.abs(p0)
  const way = Math.sqrt(root)
  return Math.max(Math.abs(p0), at((-b + way) / (2 * a)), at((-b - way) / (2 * a)))
}

/** What a push of `share` of a channel's way takes of it, at `k` in `state`: that share of what is left to its end (the peak of two motions added is at most their peaks added). */
const roomOf = (state: State, k: number, rate: number, share: number): number => Math.max(-1, Math.min(1, share)) * Math.max(0, 1 - peakOf(state[k]!, state[k + 1]!, state[k + 2]!, rate))

/** Throws a channel `share` of its way (-1 to 1), at `at` in `state` as it is now: from rest it leaves at once and peaks there `1 / rate` s later. */
export const pushFlinch = (state: State, at: number, channel: number, share: number): void => {
  const rate = FLINCH_RULES.rates[channel]!
  const k = at + channel * 3
  state[k + 1]! += roomOf(state, k, rate, share) * rate * Math.E
}

/** Drags a channel `share` of its way: from rest it starts slowly and peaks there `2 / rate` s later (what follows the part that was hit). */
export const dragFlinch = (state: State, at: number, channel: number, share: number): void => {
  const rate = FLINCH_RULES.rates[channel]!
  const k = at + channel * 3
  state[k + 2]! += roomOf(state, k, rate, share) * ((rate * Math.E) / 2) ** 2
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
  /** The side it goes over to: 1 its left, -1 its right. */
  readonly side: number
  /** A body that is down: the way to the floor under it, in its own frame (a unit vector). Its legs carry nothing, so none gives: wherever it is hit, it curls up off the floor. */
  readonly down?: { readonly x: number; readonly z: number }
  /** It is down and pushes itself up with its hands on the floor: only its head is free to jerk. */
  readonly isBraced?: boolean
  /** A body that feels no pain: only what the round itself throws moves; no knee gives, no arm guards, nothing curls over the place (a leg hit still gives under it). */
  readonly isNumb?: boolean
  /** How hard, 0 to 1 (`flinchShareOf`). */
  readonly share: number
}

/** The share of a full flinch a hit `strength` times a 9 mm's gives a body: half for one, nearing the whole. Design value, no source. */
export const flinchShareOf = (strength: number): number => (strength > 0 ? strength / (strength + 1) : 0)

type Push = typeof pushFlinch
const throwArm = (push: Push, state: State, at: number, side: 'L' | 'R', x: number, z: number): void => {
  const outward = side === 'L' ? x > 0 : x < 0
  push(state, at, side === 'L' ? FLINCH.ARM_L_X : FLINCH.ARM_R_X, outward ? x : x * FLINCH_RULES.armAcross)
  push(state, at, side === 'L' ? FLINCH.ARM_L_Z : FLINCH.ARM_R_Z, z)
}
const throwPair = (push: Push, state: State, at: number, channelX: number, x: number, z: number): void => {
  push(state, at, channelX, x)
  push(state, at, channelX + 1, z)
}
/** The body comes down by `share` of its way on whatever foot carries it. */
const sinkFlinch = (state: State, at: number, share: number): void => {
  dragFlinch(state, at, FLINCH.LEG_L, share)
  dragFlinch(state, at, FLINCH.LEG_R, share)
}

/** Leg `side` gives by `share` while it carries the body: the body comes down on it, the trunk goes over it and forward, the other arm out. */
export const buckleFlinch = (state: State, at: number, side: 'L' | 'R', share: number): void => {
  const rules = FLINCH_RULES
  const left = side === 'L' ? 1 : -1
  dragFlinch(state, at, side === 'L' ? FLINCH.LEG_L : FLINCH.LEG_R, Math.max(0, share))
  throwPair(dragFlinch, state, at, FLINCH.TRUNK_X, left * rules.leanOfLeg * share, rules.bowOfLeg * share)
  throwArm(dragFlinch, state, at, side === 'L' ? 'R' : 'L', -left * rules.armOfLeg * share, 0)
}

/** The hit part of a numb body, whipped loose by the momentum: the head snaps, the trunk is turned on its axis, an arm is flung; the rest of the body does nothing about it. */
const hitNumb = (state: State, at: number, hit: FlinchHit): void => {
  const clamp = (v: number): number => Math.max(-1, Math.min(1, v))
  const x = hit.x * hit.share
  const z = hit.z * hit.share
  if (hit.region === 0) return throwPair(pushFlinch, state, at, FLINCH.HEAD_X, clamp(FLINCH_RULES.headGain * x), clamp(FLINCH_RULES.headGain * z))
  if (hit.region === 2 || hit.region === 3) {
    const arm = hit.region === 2 ? 'L' : 'R'
    throwArm(pushFlinch, state, at, arm, x, z)
    pushFlinch(state, at, FLINCH.TWIST, clamp(hit.twist * hit.share))
    return
  }
  throwPair(pushFlinch, state, at, FLINCH.TRUNK_X, x, z)
  pushFlinch(state, at, FLINCH.TWIST, clamp(2 * hit.twist * hit.share + hit.side * FLINCH_RULES.turnOfTrunk * hit.share))
  // the slack head is left behind the trunk
  throwPair(dragFlinch, state, at, FLINCH.HEAD_X, -x, -z)
}

/** Adds a hit to the flinch at `at` in `state`, settled to the moment of the hit (`settleFlinch`). */
export const hitFlinch = (state: State, at: number, hit: FlinchHit): void => {
  const rules = FLINCH_RULES
  const { share, side } = hit
  const x = hit.x * share
  const z = hit.z * share
  const clamp = (v: number): number => Math.max(-1, Math.min(1, v))
  if (hit.down) {
    // the floor stops what would go into it
    const { down } = hit
    const off = Math.max(0, x * down.x + z * down.z) + rules.curl * share
    throwPair(dragFlinch, state, at, FLINCH.HEAD_X, clamp(rules.headGain * (x - down.x * off)), clamp(rules.headGain * (z - down.z * off)))
    if (!hit.isBraced) throwPair(dragFlinch, state, at, FLINCH.TRUNK_X, clamp(x - down.x * off), clamp(z - down.z * off))
    return
  }
  if (hit.isNumb && hit.region < 4) return hitNumb(state, at, hit)
  // a round straight from the front moves nothing across the view of who fired it: the body goes over to a side as well, and turns; less so the more the round itself goes across
  const over = side * share * (1 - Math.abs(hit.x))
  switch (hit.region) {
    case 0:
      throwPair(pushFlinch, state, at, FLINCH.HEAD_X, clamp(rules.headGain * (x + over)), clamp(rules.headGain * z))
      throwPair(dragFlinch, state, at, FLINCH.TRUNK_X, (x + over) * rules.trunkOfHead, z * rules.trunkOfHead)
      sinkFlinch(state, at, rules.legsOfHead * share)
      return
    case 2:
    case 3: {
      const left = hit.region === 2 ? 1 : -1
      const out = clamp(x + left * rules.armOut * share)
      // a part of it at once, the most after the shoulder: the forearm is heavy
      throwArm(pushFlinch, state, at, hit.region === 2 ? 'L' : 'R', out * rules.armAtOnce, z * rules.armAtOnce)
      throwArm(dragFlinch, state, at, hit.region === 2 ? 'L' : 'R', out * (1 - rules.armAtOnce), z * (1 - rules.armAtOnce))
      pushFlinch(state, at, FLINCH.TWIST, hit.twist * share)
      throwPair(pushFlinch, state, at, FLINCH.TRUNK_X, (x + left * share) * rules.trunkOfArm, z * rules.trunkOfArm)
      throwPair(dragFlinch, state, at, FLINCH.HEAD_X, -x * rules.headOfArm, -z * rules.headOfArm)
      sinkFlinch(state, at, rules.legsOfArm * share)
      return
    }
    case 4:
    case 5:
      return buckleFlinch(state, at, hit.region === 4 ? 'L' : 'R', share)
  }
  throwPair(pushFlinch, state, at, FLINCH.TRUNK_X, clamp(x + rules.leanOfTrunk * over), z)
  pushFlinch(state, at, FLINCH.TWIST, clamp(hit.twist * share + rules.turnOfTrunk * over))
  throwPair(dragFlinch, state, at, FLINCH.HEAD_X, -x * rules.headOfTrunk, -z * rules.headOfTrunk)
  throwArm(dragFlinch, state, at, 'L', rules.armsOut * share - x * rules.armsOfTrunk, -z * rules.armsOfTrunk)
  throwArm(dragFlinch, state, at, 'R', -rules.armsOut * share - x * rules.armsOfTrunk, -z * rules.armsOfTrunk)
  sinkFlinch(state, at, rules.legsOfTrunk * share)
}

/** Radians of the foot's turn that count as a metre of its place: how the two share what a leg out of its range leaves. */
const TURN_WEIGHT = 0.1
const SOLVE_STEPS = 8
const SOLVE_OK = 1e-5
const N = 6
const JACOBIAN = new Float64Array(N * N)
const NORMAL = new Float64Array(N * N)
const RIGHT = new Float64Array(N)
const MISS = new Float64Array(N)
const PROBE = new Float64Array(N)
const KEPT = new Float64Array(N)
const FIXED = new Uint8Array(N)

/** The share of the body that the left foot carries in `pose` (0 to 1; the right one has the rest): the lower foot has it. */
export const flinchLoadOf = (skeleton: Skeleton, pose: MixablePose): number => {
  const { legs } = workOf(skeleton)
  return smooth(0.5 + (pose.position[legs[1].ankle * 3 + 1]! - pose.position[legs[0].ankle * 3 + 1]!) / (2 * FLINCH_RULES.loadRange))
}

/** What the foot of `leg` is off its place and its turn in `goal`, into `out`; its size. */
const missOf = (leg: Leg, posed: PosedSkeleton, goal: MixablePose, out: Float64Array): number => {
  const t = leg.toes * 3
  for (let k = 0; k < 3; k++) out[k] = goal.position[t + k]! - posed.position[t + k]!
  // the turn left: goal times the conjugate of the foot's
  const a = leg.ankle * 4
  const gx = goal.orientation[a]!, gy = goal.orientation[a + 1]!, gz = goal.orientation[a + 2]!, gw = goal.orientation[a + 3]!
  const px = posed.orientation[a]!, py = posed.orientation[a + 1]!, pz = posed.orientation[a + 2]!, pw = posed.orientation[a + 3]!
  const w = gw * pw + gx * px + gy * py + gz * pz
  const s = (w < 0 ? -2 : 2) * TURN_WEIGHT
  out[3] = s * (gx * pw - gw * px - gy * pz + gz * py)
  out[4] = s * (gy * pw - gw * py - gz * px + gx * pz)
  out[5] = s * (gz * pw - gw * pz - gx * py + gy * px)
  let sum = 0
  for (let k = 0; k < N; k++) sum += out[k]! * out[k]!
  return Math.sqrt(sum)
}

/** Turns the hip, the knee and the ankle of `leg` in `pose` until its foot is where `goal` has it (damped Newton from the clip's own angles, inside the joints' ranges); how far it is left, metres. */
const plantFoot = (skeleton: Skeleton, leg: Leg, pose: Float64Array, posed: PosedSkeleton, goal: MixablePose): number => {
  const { slots, chain } = leg
  poseJoints(skeleton, pose, posed, chain, 0, chain.length)
  let miss = missOf(leg, posed, goal, MISS)
  let damping = 1e-9
  for (let step = 0; step < SOLVE_STEPS && miss > SOLVE_OK; step++) {
    for (let j = 0; j < N; j++) {
      const slot = slots[j]!
      const kept = posed.angles[slot]!
      pose[slot] = kept
      KEPT[j] = kept
    }
    for (let j = 0; j < N; j++) {
      const slot = slots[j]!
      let probe = 0.25
      pose[slot] = KEPT[j]! + probe
      poseJoints(skeleton, pose, posed, chain, 0, chain.length)
      if (posed.angles[slot] !== pose[slot]) {
        probe = -probe
        pose[slot] = KEPT[j]! + probe
        poseJoints(skeleton, pose, posed, chain, 0, chain.length)
      }
      missOf(leg, posed, goal, PROBE)
      for (let r = 0; r < N; r++) JACOBIAN[r * N + j] = (MISS[r]! - PROBE[r]!) / probe
      pose[slot] = KEPT[j]!
    }
    let better = false
    FIXED.fill(0)
    for (let attempt = 0; attempt < 8 && !better; attempt++) {
      for (let i = 0; i < N; i++) {
        let right = 0
        for (let r = 0; r < N; r++) right += JACOBIAN[r * N + i]! * MISS[r]!
        RIGHT[i] = FIXED[i] ? 0 : right
        for (let j = 0; j < N; j++) {
          let sum = 0
          if (!FIXED[i] && !FIXED[j]) for (let r = 0; r < N; r++) sum += JACOBIAN[r * N + i]! * JACOBIAN[r * N + j]!
          NORMAL[i * N + j] = sum
        }
        NORMAL[i * N + i]! += FIXED[i] ? 1 : damping
      }
      for (let i = 0; i < N; i++)
        for (let r = i + 1; r < N; r++) {
          const f = NORMAL[r * N + i]! / NORMAL[i * N + i]!
          for (let c = i; c < N; c++) NORMAL[r * N + c]! -= f * NORMAL[i * N + c]!
          RIGHT[r]! -= f * RIGHT[i]!
        }
      for (let i = N - 1; i >= 0; i--) {
        let sum = RIGHT[i]!
        for (let c = i + 1; c < N; c++) sum -= NORMAL[i * N + c]! * RIGHT[c]!
        RIGHT[i] = sum / NORMAL[i * N + i]!
      }
      for (let j = 0; j < N; j++) pose[slots[j]!] = KEPT[j]! + Math.max(-20, Math.min(20, RIGHT[j]!))
      poseJoints(skeleton, pose, posed, chain, 0, chain.length)
      const next = missOf(leg, posed, goal, PROBE)
      if (next < miss) {
        better = true
        miss = next
        MISS.set(PROBE)
        damping = Math.max(1e-9, damping / 10)
        continue
      }
      // an angle at the end of its range stays there and the others do its part; with none, a shorter step
      let isStopped = false
      for (let j = 0; j < N; j++)
        if (!FIXED[j] && Math.abs(posed.angles[slots[j]!]! - KEPT[j]!) < 1e-6 && Math.abs(RIGHT[j]!) > 1e-6) {
          FIXED[j] = 1
          isStopped = true
        }
      if (!isStopped) damping = Math.max(1e-7, damping * 30)
    }
    if (!better) {
      for (let j = 0; j < N; j++) pose[slots[j]!] = KEPT[j]!
      poseJoints(skeleton, pose, posed, chain, 0, chain.length)
      return miss
    }
  }
  return miss
}

/** Halvings of the way to the most of a flinch that the feet, or the floor under a lying body, let. */
const HALVINGS = 7
/** Metres a planted foot may be off its place. */
const FOOT_OK = 5e-5
const FLOOR_OK = 5e-5

/**
 * `out` the pose `from` with the flinch at `at` in `state` laid over its joints, `seconds` after the state was written: every angle inside its range, the bones their own length. The pelvis comes
 * down, sways and leans, as far as legs solved again to keep both feet where `from` has them let it: the foot that carries the body neither lifts nor slides, and one in the air goes on along its step. A leg
 * gives only by the share of the body it carries (`load`, the left one's: `flinchLoadOf`; whoever draws frame after frame eases it, or a step of a run would drop the body in one frame). A body that is down keeps its pelvis and its legs, and moves as far as the floor under it lets it. No allocation after a skeleton's first call;
 * `out` is not `from`.
 */
export const flinchPose = (skeleton: Skeleton, from: MixablePose, state: ArrayLike<number>, at: number, seconds: number, out: MixablePose, load: number = flinchLoadOf(skeleton, from)): void => {
  const { slot, elbowL, elbowR, pose, posed, legs, standing, parts } = workOf(skeleton)
  const { volume } = groundOf(skeleton)
  const rules = FLINCH_RULES
  const { position, orientation } = posed
  const value = (channel: number): number => flinchValueAt(state, at, channel, seconds)
  const up = smooth((from.position[1]! / standing - rules.downBelow) / (rules.upAbove - rules.downBelow))
  const over = value(FLINCH.TRUNK_X) * up
  const sink = rules.sink * up * (Math.max(0, value(FLINCH.LEG_L)) * load + Math.max(0, value(FLINCH.LEG_R)) * (1 - load))
  const lean = -rules.tilt * DEG * over
  const qx = from.orientation[0]!, qy = from.orientation[1]!, qz = from.orientation[2]!, qw = from.orientation[3]!
  let give = 1
  let miss = 0
  /** Lays `share` of the jerk of the channels `first` to `last` over the clip's angles. */
  const jerk = (first: number, last: number, share: number): void => {
    for (let k = 0; k < ANGLES.length; k++) {
      const channel = ANGLES[k]![0]
      if (channel >= first && channel <= last) pose[slot[k]!] = from.angles[slot[k]!]! + share * value(channel) * ANGLES[k]![3]
    }
    if (first <= FLINCH.ARM_L_X && last >= FLINCH.ARM_L_Z) pose[elbowL] = from.angles[elbowL]! + share * elbowRoom(from.angles[elbowL]!) * Math.min(1, Math.hypot(value(FLINCH.ARM_L_X), value(FLINCH.ARM_L_Z)))
    if (first <= FLINCH.ARM_R_X && last >= FLINCH.ARM_R_Z) pose[elbowR] = from.angles[elbowR]! + share * elbowRoom(from.angles[elbowR]!) * Math.min(1, Math.hypot(value(FLINCH.ARM_R_X), value(FLINCH.ARM_R_Z)))
  }
  /** The clip's angles over the pelvis as far as `give` has it. */
  const seat = (): void => {
    // to the left is a turn about the front axis from the vertical to +x
    const s = Math.sin((give * lean) / 2)
    const c = Math.cos((give * lean) / 2)
    for (let k = 0; k < pose.length; k++) pose[k] = from.angles[k]!
    position[0] = from.position[0]! + give * rules.sway * over
    position[1] = from.position[1]! - give * sink
    position[2] = from.position[2]! - give * rules.sitBack * sink
    orientation[0] = c * qx - s * qy
    orientation[1] = c * qy + s * qx
    orientation[2] = c * qz + s * qw
    orientation[3] = c * qw - s * qz
  }
  const build = (share: number): number => {
    seat()
    jerk(FLINCH.HEAD_X, FLINCH.ARM_R_Z, share)
    poseJoints(skeleton, pose, posed, null, 1, skeleton.count)
    miss = up > 0 ? Math.max(plantFoot(skeleton, legs[0], pose, posed, from), plantFoot(skeleton, legs[1], pose, posed, from)) : 0
    return lowestOf(volume, posed)
  }
  let low = build(1)
  if (miss > FOOT_OK) {
    // the most the legs let the pelvis move with the feet where they are
    let free = 0
    let shut = 1
    for (let step = 0; step < HALVINGS; step++) {
      give = (free + shut) / 2
      seat()
      // only the legs are asked, and the second one only when the first is planted
      if (plantFoot(skeleton, legs[0], pose, posed, from) <= FOOT_OK && plantFoot(skeleton, legs[1], pose, posed, from) <= FOOT_OK) free = give
      else shut = give
    }
    give = free
    low = build(1)
  }
  if (up < 1 && low < from.low - FLOOR_OK) {
    // the most of it the floor lets: the pelvis coming down, then the head, the trunk and each arm on its own; none of it is the clip's own pose
    const most = give
    give = 0
    // a pose between two samples, built again at its joints, is not to the millimetre where it was drawn: against that height the whole flinch went on and off from frame to frame
    const least = Math.min(from.low, build(0)) - FLOOR_OK
    give = most
    if (build(0) < least) {
      let open = 0
      let closed = give
      for (let step = 0; step < HALVINGS; step++) {
        give = (open + closed) / 2
        if (build(0) >= least) open = give
        else closed = give
      }
      give = open
      build(0)
    }
    // an arm in the air keeps its jerk when the other one lands: stopped with it, the hand jumped 25 cm in that frame. Only the joints of the part are posed again and only its own elements asked
    for (const part of parts) {
      const { first, last, joints, elements } = part
      let isStill = true
      for (let channel = first; channel <= last; channel++) isStill &&= value(channel) === 0
      if (isStill) continue
      const fits = (share: number): boolean => {
        jerk(first, last, share)
        poseJoints(skeleton, pose, posed, joints, 0, joints.length)
        return isOver(volume, posed, elements, least)
      }
      if (fits(1)) continue
      let free = 0
      let shut = 1
      for (let step = 0; step < HALVINGS; step++) {
        const share = (free + shut) / 2
        if (fits(share)) free = share
        else shut = share
      }
      fits(free)
    }
    low = lowestOf(volume, posed)
  }
  out.position.set(position)
  out.orientation.set(orientation)
  out.angles.set(posed.angles)
  // the root's turn is its quaternion: its angles stay the clip's (they are not read back)
  for (let k = 0; k < skeleton.slotCount[0]!; k++) out.angles[skeleton.slot[0]! + k] = from.angles[skeleton.slot[0]! + k]!
  out.low = low
}
