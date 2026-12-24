import { boutPushOf, BOUT_MOVES } from './bout'
import { createPosedSkeleton, jointsUnder, poseJoints, poseSkeleton, poseSlot } from './skeleton'
import type { Skeleton } from './skeleton'

/**
 * What a blow does to the body it touches, in the instant it touches it (owner, 2026-12-22: "os golpes sempre têm ação e reação, mesmo em defesa e esquiva"): the way it comes from, its force, the region
 * it lands on, whether a guard stopped it and the mass of the body become a push of the head, the trunk, the guard's arm and the weight, laid OVER whatever the body is playing (its guard, its own
 * blow, a staged reaction, a step), from the frame of the contact on. Blows add up: a new one during another's reaction starts from the pose the body has, with no jump. Plain numbers, any body and
 * any blow (a fist, a weapon, a body about at the player): the numbers are `BLOW_REACTION_RULES`.
 */

/** Where the blow lands, as the reaction tells them apart: the head is thrown away with the blow, the chest pushed with it, the belly and the ribs fold over it. */
export type BlowReactionRegion = 'head' | 'chest' | 'body'

export type BlowReactionInput = {
  readonly region: BlowReactionRegion
  /** The blow's force, 0 to 1 (a share of the strongest: the vitals' `force`). */
  readonly force: number
  /** From who threw it to the body, unit, in the body's own frame (x its left, z its front): `[0, -1]` for a blow from the front. */
  readonly away: readonly [number, number]
  /** The way the blow itself goes seen by a body that faces it (`BoutMove.push`: a hook goes across): straight ahead by default. */
  readonly push?: readonly [number, number]
  /** The arm of the guard that stopped it, null for a blow that landed. */
  readonly guard?: 'L' | 'R' | null
  /** The body's mass, kilograms. */
  readonly mass: number
}

/** How a part goes and comes back: starts `delay` seconds after the contact, is whole `rise` later, stays `hold`, and is gone at `seconds` from the contact. */
export type BlowReactionTiming = { readonly delay: number; readonly rise: number; readonly hold: number; readonly seconds: number }
/** A size by the force: `least` for a touch, `least + more` for the strongest blow. */
export type BlowReactionSize = { readonly least: number; readonly more: number }
type Shares = Readonly<Record<string, number>>
export type BlowReactionKind = {
  /** The turn of the head seen from the world (degrees) and of the trunk (degrees), and how far the weight goes with the blow (metres). */
  readonly head: BlowReactionSize
  readonly trunk: BlowReactionSize
  readonly shift: BlowReactionSize
  /** +1: the trunk goes with the blow; -1: it folds over it. The head's own turn likewise. */
  readonly trunkWay: 1 | -1
  readonly headWay: 1 | -1
}

export const BLOW_REACTION_RULES = Object.freeze({
  /** The mass the sizes are given for, the power of its share a body gives more or less by, and the least and most of it. */
  mass: { reference: 75, power: 0.4, least: 0.85, most: 1.2 },
  /**
   * The sizes (declared; the owner's least to be seen: head 12 degrees for a light blow and 20 for a cross or a hook, the trunk 8 for a blow to the body and 6 behind a guard, the guard's arm 4 cm).
   * A blow thrown short from close in keeps a share of its force only (`shortForceOf`): the `least` holds it over them.
   */
  kinds: {
    head: { head: { least: 17, more: 14 }, trunk: { least: 5, more: 7 }, shift: { least: 0.025, more: 0.035 }, trunkWay: 1, headWay: 1 },
    chest: { head: { least: 7, more: 6 }, trunk: { least: 10, more: 8 }, shift: { least: 0.03, more: 0.04 }, trunkWay: 1, headWay: -1 },
    body: { head: { least: 6, more: 6 }, trunk: { least: 10, more: 10 }, shift: { least: 0.035, more: 0.045 }, trunkWay: -1, headWay: -1 },
    guarded: { head: { least: 6, more: 8 }, trunk: { least: 8, more: 8 }, shift: { least: 0.03, more: 0.04 }, trunkWay: 1, headWay: 1 },
  } as Readonly<Record<BlowReactionRegion | 'guarded', BlowReactionKind>>,
  /** The guard's arm giving under the blow, degrees at the whole of it (base names of the arm that took it), and the size by the force. */
  arm: { give: { least: 0.8, more: 0.5 }, angles: { 'clavicle.protraction': -8, 'shoulder.flexion': -16, 'elbow.flexion': 8 } as Shares },
  /** The share of the blow across the body in the sideways bend and in the turn about the spine, of the size. */
  across: { bend: 0.9, turn: 0.6 },
  /** The turn of the trunk about the spine that takes the shoulder of the guard's arm back, a share of the trunk's size. */
  guardTurn: 0.5,
  /** How a turn is shared between the joints. */
  shares: { head: { neck: 0.62, head: 0.38 } as Shares, trunk: { lumbar: 0.5, thoracic: 0.5 } as Shares },
  /** How far the pelvis goes down as the weight goes over a leg (a share of the shift), and the most of it when blows add up (metres). */
  drop: 0.35,
  shiftMost: 0.12,
  timings: {
    arm: { delay: 0, rise: 0.08, hold: 0.06, seconds: 0.5 },
    head: { delay: 0, rise: 0.12, hold: 0.05, seconds: 0.6 },
    trunk: { delay: 0, rise: 0.12, hold: 0.08, seconds: 0.7 },
    shift: { delay: 0.02, rise: 0.18, hold: 0.1, seconds: 0.8 },
  } as Readonly<Record<'arm' | 'head' | 'trunk' | 'shift', BlowReactionTiming>>,
})
export type BlowReactionRules = typeof BLOW_REACTION_RULES
type Part = keyof BlowReactionRules['timings']

/** The reaction to one blow: the angles of each part at the whole of it (degrees by `joint.axis`) and the way the weight goes (metres, the body's frame). */
export type BlowReaction = {
  readonly parts: Readonly<Record<'arm' | 'head' | 'trunk', Shares>>
  readonly shift: readonly [number, number]
}

const clamp01 = (value: number): number => Math.max(0, Math.min(1, value))
const smooth = (u: number): number => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u))

/** The way the blow pushes the body (unit, its frame): `push` (as a body facing it sees it) turned to where the blow really comes from. */
export const blowPushOf = (away: readonly [number, number], push: readonly [number, number] = [0, -1]): readonly [number, number] => {
  const x = -push[1] * away[0] - push[0] * away[1]
  const z = -push[1] * away[1] + push[0] * away[0]
  const length = Math.hypot(x, z) || 1
  return [x / length, z / length]
}

/** The way strike `id` thrown with `hand` goes, seen by a body that faces it (`BOUT_MOVES`); straight ahead for one the bout does not know. */
export const strikePushOf = (id: string, hand: 'L' | 'R'): readonly [number, number] => {
  const move = BOUT_MOVES.find((entry) => entry.clip === id || id.startsWith(`${entry.clip}_`))
  return move ? boutPushOf(move, hand) : [0, -1]
}

export const blowReactionOf = (input: BlowReactionInput, rules: BlowReactionRules = BLOW_REACTION_RULES): BlowReaction => {
  const { mass, across } = rules
  const guard = input.guard ?? null
  const kind = rules.kinds[guard ? 'guarded' : input.region]
  const force = clamp01(input.force)
  const give = Math.max(mass.least, Math.min(mass.most, (mass.reference / Math.max(1, input.mass)) ** mass.power))
  const sizeOf = (size: BlowReactionSize): number => (size.least + size.more * force) * give
  const way = blowPushOf(input.away, input.push)
  // a blow across turns the face with it from the front and against it from behind; one square on the side only bends
  const front = -input.away[1]
  const angles = (shares: Shares, size: number, sign: 1 | -1, turn: number): Record<string, number> => {
    const out: Record<string, number> = {}
    for (const [joint, share] of Object.entries(shares)) {
      out[`${joint}.flexion`] = way[1] * size * sign * share
      out[`${joint}.lateralFlexion`] = way[0] * size * sign * across.bend * share
      out[`${joint}.twist`] = turn * share
    }
    return out
  }
  const head = sizeOf(kind.head)
  const trunk = sizeOf(kind.trunk)
  // the shoulder of the guard's arm goes back: the trunk turns to that side
  const guardTurn = guard ? (guard === 'L' ? 1 : -1) * trunk * rules.guardTurn * Math.max(0, front) : 0
  const arm: Record<string, number> = {}
  if (guard) for (const [name, value] of Object.entries(rules.arm.angles)) arm[name.replace('.', `${guard}.`)] = value * sizeOf(rules.arm.give)
  const shift = sizeOf(kind.shift)
  return {
    parts: {
      arm,
      head: angles(rules.shares.head, head, kind.headWay, way[0] * head * across.turn * front),
      trunk: angles(rules.shares.trunk, trunk, kind.trunkWay, way[0] * trunk * across.turn * front + guardTurn),
    },
    shift: [way[0] * shift, way[1] * shift],
  }
}

/** How much of a part shows (0 to 1) `seconds` after the contact. */
export const blowReactionWeightAt = (timing: BlowReactionTiming, seconds: number): number => {
  const t = seconds - timing.delay
  const from = timing.rise + timing.hold
  return smooth(t / timing.rise) * (1 - smooth((t - from) / (timing.seconds - timing.delay - from)))
}

/** The reactions of one body playing: each blow taken adds its own, laid together over the pose of the frame. Made once per body. */
export type BlowReactionLayer = {
  /** A blow touched the body now. */
  add(reaction: BlowReaction): void
  /** Seconds go by. */
  step(dt: number): void
  /**
   * Lays the reactions playing over `pose` (in place): the joints stay in their ranges, the feet where they stand. `stance` (0 to 1, 0 left out): how much the body stands on the bent knees of a
   * fighter's stance, which take the weight over a leg without the pelvis going lower.
   */
  lay(pose: Float64Array, stance?: number): void
  /** How many are playing. */
  readonly playing: number
  /** How much they show now (0 to 1, the longest part's): what would hold the head still (the look) gives way by it. */
  readonly showing: number
  reset(): void
}

const PARTS = ['arm', 'head', 'trunk'] as const
/** The leg's solve: its rounds, and the miss (metres) that is on the place. */
const LEG_ROUNDS = 4
const LEG_OK = 2e-4

/** A joint's angle: its slot in the pose and its range. */
const angleOf = (skeleton: Skeleton, name: string): { readonly slot: number; readonly low: number; readonly high: number } => {
  const [joint, axis] = name.split('.') as [string, string]
  const slot = poseSlot(skeleton, joint, axis)
  const i = skeleton.index.get(joint)!
  const at = i * 3 + slot - skeleton.slot[i]!
  return { slot, low: skeleton.min[at]!, high: skeleton.max[at]! }
}

/** The legs under a pelvis that moved: each ankle back to where it was by the hip and the knee, the sole kept level by the ankle. */
export const createPlant = (skeleton: Skeleton) => {
  const posed = createPosedSkeleton(skeleton)
  const legs = (['L', 'R'] as const).map((side) => ({
    under: jointsUnder(skeleton, [skeleton.index.get(`hip${side}`)!]),
    ankle: skeleton.index.get(`ankle${side}`)! * 3,
    turns: [`hip${side}.flexion`, `hip${side}.abduction`, `knee${side}.flexion`].map((name) => angleOf(skeleton, name)),
    sole: angleOf(skeleton, `ankle${side}.dorsiflexion`),
    kept: new Float64Array(3),
  }))
  const miss = new Float64Array(3)
  const columns = new Float64Array(9)
  const missOf = (leg: (typeof legs)[number], pose: Float64Array, drop: number, out: Float64Array, at: number): void => {
    poseJoints(skeleton, pose, posed, leg.under, 0, leg.under.length)
    for (let c = 0; c < 3; c++) out[at + c] = leg.kept[c]! + (c === 1 ? drop : 0) - posed.position[leg.ankle + c]!
  }
  const solve = (leg: (typeof legs)[number], pose: Float64Array, drop: number): void => {
    const hip = pose[leg.turns[0]!.slot]!
    const knee = pose[leg.turns[2]!.slot]!
    for (let round = 0; round < LEG_ROUNDS; round++) {
      missOf(leg, pose, drop, miss, 0)
      if (Math.hypot(miss[0]!, miss[1]!, miss[2]!) < LEG_OK) break
      for (let k = 0; k < 3; k++) {
        const { slot, high } = leg.turns[k]!
        const was = pose[slot]!
        const probe = was + 0.5 > high ? -0.5 : 0.5
        pose[slot] = was + probe
        missOf(leg, pose, drop, columns, k * 3)
        for (let c = 0; c < 3; c++) columns[k * 3 + c] = (miss[c]! - columns[k * 3 + c]!) / probe
        pose[slot] = was
      }
      // damped least squares by the normal equations (a straight knee has no pull of its own): Cramer on the 3 x 3
      const dot = (a: number, b: number): number => columns[a * 3]! * columns[b * 3]! + columns[a * 3 + 1]! * columns[b * 3 + 1]! + columns[a * 3 + 2]! * columns[b * 3 + 2]!
      const right = (a: number): number => columns[a * 3]! * miss[0]! + columns[a * 3 + 1]! * miss[1]! + columns[a * 3 + 2]! * miss[2]!
      const e = 1e-7
      const [a, b, c, d, f, g] = [dot(0, 0) + e, dot(0, 1), dot(0, 2), dot(1, 1) + e, dot(1, 2), dot(2, 2) + e]
      const [p, q, r] = [right(0), right(1), right(2)]
      const determinant = a * (d * g - f * f) - b * (b * g - f * c) + c * (b * f - d * c)
      const steps = [
        (p * (d * g - f * f) - b * (q * g - f * r) + c * (q * f - d * r)) / determinant,
        (a * (q * g - f * r) - p * (b * g - f * c) + c * (b * r - q * c)) / determinant,
        (a * (d * r - q * f) - b * (b * r - q * c) + p * (b * f - d * c)) / determinant,
      ]
      for (let k = 0; k < 3; k++) {
        const { slot, low, high } = leg.turns[k]!
        pose[slot] = Math.max(low, Math.min(high, pose[slot]! + Math.max(-15, Math.min(15, steps[k]!))))
      }
    }
    const level = pose[leg.sole.slot]! - (pose[leg.turns[0]!.slot]! - hip) + (pose[leg.turns[2]!.slot]! - knee)
    pose[leg.sole.slot] = Math.max(leg.sole.low, Math.min(leg.sole.high, level))
  }
  return {
    /** Moves the pelvis of `pose` by `x`, `z` and `drop` down (metres), the feet where they are. */
    move(pose: Float64Array, x: number, z: number, drop: number): void {
      poseSkeleton(skeleton, pose, posed, false)
      for (const leg of legs) for (let c = 0; c < 3; c++) leg.kept[c] = posed.position[leg.ankle + c]!
      pose[0] = pose[0]! + x
      pose[2] = pose[2]! + z
      poseSkeleton(skeleton, pose, posed, false)
      for (const leg of legs) solve(leg, pose, drop)
    },
  }
}

export const createBlowReactionLayer = (skeleton: Skeleton, rules: BlowReactionRules = BLOW_REACTION_RULES): BlowReactionLayer => {
  const playing: { readonly reaction: BlowReaction; t: number }[] = []
  const angles = new Map<string, ReturnType<typeof angleOf>>()
  const offsets = new Float64Array(skeleton.poseSize)
  const plant = createPlant(skeleton)
  const last = Math.max(...Object.values(rules.timings).map((timing) => timing.seconds))
  const weightOf = (part: Part, t: number): number => blowReactionWeightAt(rules.timings[part], t)
  const read = (name: string): ReturnType<typeof angleOf> => {
    let angle = angles.get(name)
    if (!angle) angles.set(name, (angle = angleOf(skeleton, name)))
    return angle
  }
  return {
    add(reaction) {
      playing.push({ reaction, t: 0 })
    },
    step(dt) {
      for (let i = playing.length - 1; i >= 0; i--) if ((playing[i]!.t += dt) >= last) playing.splice(i, 1)
    },
    lay(pose, stance = 0) {
      if (playing.length === 0) return
      offsets.fill(0)
      let x = 0
      let z = 0
      for (const { reaction, t } of playing) {
        for (const part of PARTS) {
          const weight = weightOf(part, t)
          if (weight > 0) for (const [name, value] of Object.entries(reaction.parts[part])) offsets[read(name).slot]! += value * weight
        }
        const weight = weightOf('shift', t)
        x += reaction.shift[0] * weight
        z += reaction.shift[1] * weight
      }
      for (const { slot, low, high } of angles.values()) {
        const was = pose[slot]!
        // the reaction stops at the joint's end; a pose already past it is not pulled back
        if (offsets[slot] !== 0) pose[slot] = Math.max(Math.min(low, was), Math.min(Math.max(high, was), was + offsets[slot]!))
      }
      const far = Math.hypot(x, z)
      if (far < 1e-5) return
      const held = Math.min(1, rules.shiftMost / far)
      plant.move(pose, x * held, z * held, far * held * rules.drop * (1 - stance))
    },
    get playing() {
      return playing.length
    },
    get showing() {
      return playing.reduce((most, { t }) => Math.max(most, weightOf('shift', t), weightOf('head', t)), 0)
    },
    reset() {
      playing.length = 0
    },
  }
}

/** Seconds the pose a body had when a blow came takes to go into what it does next. */
export const BLOW_CARRY = 0.2

/** Keeps a body from jumping when what it plays changes in one frame (a blow restarts its flinch, drops its guard, brings a track in): the pose it had is carried into the new one. Made once per body. */
export type PoseCarry = {
  /** What the body plays changes now: the next pose is reached from the last. */
  begin(): void
  /** The pose of this frame (in place), `dt` seconds after the last. */
  lay(pose: Float64Array, dt: number): void
  /** Forgets the pose it had: what comes next shows as it is. */
  reset(): void
}
export const createPoseCarry = (skeleton: Skeleton, seconds = BLOW_CARRY): PoseCarry => {
  const last = new Float64Array(skeleton.poseSize)
  const offset = new Float64Array(skeleton.poseSize)
  let begun = false
  let t = seconds
  return {
    begin() {
      begun = true
    },
    reset() {
      begun = false
      t = seconds
    },
    lay(pose, dt) {
      if (begun) {
        for (let k = 0; k < pose.length; k++) offset[k] = last[k]! - pose[k]!
        begun = false
        t = 0
      }
      // the change shows from this very frame on
      t += dt
      const left = 1 - smooth(t / seconds)
      if (left > 0) for (let k = 0; k < pose.length; k++) pose[k] = pose[k]! + offset[k]! * left
      last.set(pose)
    },
  }
}
