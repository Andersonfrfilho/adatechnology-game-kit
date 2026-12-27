import type { Side } from './joints'
import { createPosedSkeleton, poseJoints, poseSkeleton } from './skeleton'
import type { Skeleton } from './skeleton'
import { createPlantedLegs } from './strike-stoop'

/**
 * The step a body takes with a blow, so that the blow gets there (owner, 2026-12-22: with somebody in reach a blow always lands, and nobody waits for the other to come nearer). Three parts, none of which
 * knows a fist, a kick, a weapon, a room or a player:
 * - `strikeStepOf`: how far the body has to go for a limb of a given `reach` to get to its target. The reach is the caller's number, from the shoulder (or the hip) to the part that hurts: the
 *   knuckles of a punch, the point or the edge of a knife, the head of a hammer; nothing here takes it for a fist;
 * - `createStrikeStep`: that way shared out over the time to the contact, read again every frame (a target that gives ground is followed), never past the longest step;
 * - `createStepFeet`: the feet under a body moved so: each one stays where it stands on the floor until it steps, one at a time, in front first, and the pelvis goes down as far as the open legs ask.
 * The caller moves the body (its own walls and other bodies stop it) and lays the blow's aiming over the result.
 */

/**
 * `max`: the longest step of a blow, metres. What a tall body 1.3 m from the eyes asks of a straight punch (0.55 m: 0.25 from 1.0 m) and a little for one that gives ground; over the half second a punch
 * of the clips takes to its contact the body goes at 1.8 m/s at most, a boxer's step in, not a leap. `ready`: the body is there this long before the contact, seconds (one frame at 30 a second and a little). `speed`: it never goes
 * faster than this, m/s. `landed`: the foot that steps first is down by this share of the time to the contact: the blow lands on a foot that stands.
 */
export const STRIKE_STEP = { max: 0.6, ready: 0.045, speed: 4, landed: 0.8 } as const

const smooth = (x: number): number => {
  const u = Math.max(0, Math.min(1, x))
  return u * u * (3 - 2 * u)
}

/**
 * How far along the floor the root of the limb (`from`: the shoulder or the hip as the blow has it at the contact) has to go straight to `target` to have it within `reach`, metres; 0 when it is there
 * already (the body is never moved back). A target higher or lower than the limb reaches at all: until the limb is over or under it.
 */
export const strikeStepOf = (from: ArrayLike<number>, reach: number, target: ArrayLike<number>): number => {
  const up = target[1]! - from[1]!
  return Math.max(0, Math.hypot(target[0]! - from[0]!, target[2]! - from[2]!) - Math.sqrt(Math.max(0, reach * reach - up * up)))
}

/**
 * How far a body goes for a blow of the whole body to have its room, metres along the way to who it is thrown at: `distance` is place to place, `least` what the blow needs for its trunk to stay out of the other's,
 * `most` where it still lands from. Positive: a step in; negative: a step back; 0 between the two.
 */
export const strikeRoomStepOf = (distance: number, { least, most }: StrikeRoom): number => (distance > most ? distance - most : Math.min(0, distance - least))
export type StrikeRoom = { readonly least: number; readonly most: number }

export type StrikeStep = {
  /** A blow begins: it may step up to `max` metres. */
  begin(max?: number): void
  /**
   * One frame: the metres to go now. `left` is what the target still lacks (`strikeStepOf`, now), `share` how much of the time to the moment the body must be there is gone (0 to 1; from 1 on the
   * body keeps up with its target).
   */
  advance(left: number, share: number, dt: number): number
  /** The way really gone this frame, when what is in the way stopped the body short. */
  stopped(short: number): void
  /** No more of it: the caller's own command, a wall, a fall. */
  cancel(): void
  /** How far it has stepped with this blow, and how far it still may (0 once cancelled), metres. */
  readonly gone: number
  readonly spare: number
}

export const createStrikeStep = (): StrikeStep => {
  let most = 0
  let gone = 0
  let done = 0
  let on = false
  return {
    begin(max = STRIKE_STEP.max) {
      most = Math.max(0, max)
      gone = 0
      done = 0
      on = most > 0
    },
    advance(left, share, dt) {
      if (!on || dt <= 0) return 0
      const eased = smooth(share)
      const part = done >= 1 - 1e-9 ? 1 : (eased - done) / (1 - done)
      done = Math.max(done, eased)
      const go = Math.min(Math.max(0, Math.min(left, most - gone)) * part, STRIKE_STEP.speed * dt)
      gone += go
      return go
    },
    stopped(short) {
      gone = Math.max(0, gone - Math.max(0, short))
    },
    cancel() {
      on = false
    },
    get gone() {
      return gone
    },
    get spare() {
      return on ? most - gone : 0
    },
  }
}

// ---- the feet -----------------------------------------------------------------------------------------------------------------------------------------------------------------

/** Where a body stands: its root over the floor and its yaw (radians, its front +z turned by it). */
export type StepFrame = { readonly x: number; readonly z: number; readonly yaw: number }

/** A foot steps when it is this far from its place, metres; nearer, it goes there as the layer fades. */
const STEP_FROM = 0.015
/** A foot left farther than this behind its place, a share of the hip height, once the first is down, goes along before the contact too: the leg does not get that far. */
const BOTH_FROM = 0.25
/** The seconds of a step, and the shortest a hurried one takes (the front foot of a quick jab). */
const STEP_SECONDS = 0.2
const STEP_LEAST = 0.12
/** How high a foot goes at the middle of its step, metres: a low, quick step. */
const STEP_LIFT = 0.05
/** The share of the step at each end where the foot only rises or comes down. */
const STEP_HELD = 0.12
/** A foot this much higher than it stands is the clip's own (a kick's), metres; and the seconds what is left of the step takes to leave it. */
const CLIP_LIFTED = 0.02
const LIFTED_FADE = 0.05
/** The seconds the layer takes to go once both feet are in their places. */
const FADE = 0.2
/** The pelvis goes down at most this share of the hip height for the open legs, found in this many halvings. */
const DROP_MOST = 0.12
const DROP_PASSES = 10
/** The fastest the pelvis goes down or comes up for them, m/s. */
const DROP_SPEED = 1

export type StepFeet = {
  /**
   * The body starts to move from `frame`, its feet where `posed` drew them last; `toward` is the way it goes over the floor (world): the foot in front along it steps first, or the one asked for
   * (`foot`: the standing foot of a kick; null: none before the contact, both stay where they are). While the feet are still at work from the last blow they go on from where they are. `within`: the first foot is down after this
   * many seconds at the most, for a kick whose other leg leaves the floor at once. `lift`: how high the feet go, metres (over somebody lying in the way), both of them in their places by the contact: the body goes all the way down between them.
   */
  begin(posed: { readonly position: Float64Array }, frame: StepFrame, toward: readonly [number, number], foot?: Side | null, within?: number, hop?: boolean, lift?: number): void
  /**
   * Lays the feet and the pelvis on `pose` (the body stood by `stand` at `frame`): `ahead` is where the body will be when the blow lands (where the feet step to), `contactIn` the seconds to that,
   * negative after it.
   */
  lay(pose: Float64Array, stand: boolean, frame: StepFrame, ahead: StepFrame, contactIn: number, dt: number): void
  /** The legs go back to the pose over `seconds` whatever they do (the body walks). */
  release(seconds: number): void
  /** The body fell or left the floor: nothing is left of it. */
  drop(): void
  readonly active: boolean
  /** How far the pelvis is down for the open legs, metres. */
  readonly down: number
}

type Foot = { x: number; z: number; fromX: number; fromZ: number; t: number; seconds: number; lifted: boolean }

export const createStepFeet = (skeleton: Skeleton): StepFeet => {
  const joint = (id: string): number => skeleton.index.get(id)!
  const toes = [joint('toesL'), joint('toesR')] as const
  const pelvis = joint('pelvis')
  const hips = Int32Array.of(pelvis, joint('hipL'), joint('hipR'))
  const plantLegs = createPlantedLegs(skeleton)
  const base = createPosedSkeleton(skeleton)
  const now = createPosedSkeleton(skeleton)
  const flat = new Float64Array(2)
  const feet: readonly [Foot, Foot] = [0, 1].map(() => ({ x: 0, z: 0, fromX: 0, fromZ: 0, t: -1, seconds: STEP_SECONDS, lifted: false })) as unknown as readonly [Foot, Foot]
  const goal = new Float64Array(4)
  const here = new Float64Array(4)
  let active = false
  let first = -1
  /** The foot that follows the first before the contact, on a long way; -1: none. */
  let second = -1
  let stepLift = STEP_LIFT
  /** The second foot goes along before the contact when it is this far behind its place, metres. */
  let bothFrom = 0
  /** The foot a kick stands on, from its step to the contact: what its clip lifts of it (a heel, a toe) is no kick; -1: none. */
  let standing = -1
  /** The foot a kick stands on may step with the other one in the air. */
  let hops = false
  /** The seconds the first foot has for its step, when it has less than the contact gives it. */
  let quick = Infinity
  /** How much of the layer shows, and how fast it goes (a second; 0: it stays). */
  let weight = 1
  let leaving = 0
  let down = 0
  const place = (out: Float64Array, k: number, frame: StepFrame): void => {
    const x = base.position[toes[k]! * 3]!, z = base.position[toes[k]! * 3 + 2]!
    const c = Math.cos(frame.yaw), s = Math.sin(frame.yaw)
    out[k * 2] = frame.x + x * c + z * s
    out[k * 2 + 1] = frame.z - x * s + z * c
  }
  const off = (k: number): number => Math.hypot(goal[k * 2]! - feet[k]!.x, goal[k * 2 + 1]! - feet[k]!.z)
  /** Lays the legs with the pelvis `drop` metres down; by which share they are past their range. */
  const under = (pose: Float64Array, drop: number): number => {
    pose[1] = base.position[pelvis * 3 + 1]! - skeleton.reference[pelvis * 3 + 1]! - drop
    poseJoints(skeleton, pose, now, hips, 0, hips.length)
    return plantLegs(pose, base, now, flat, flat)
  }
  return {
    begin(posed, frame, toward, asked, within = Infinity, hop = false, lift) {
      hops = hop
      stepLift = lift ?? STEP_LIFT
      bothFrom = lift === undefined ? BOTH_FROM * skeleton.measures.hipHeight : STEP_FROM
      const c = Math.cos(frame.yaw), s = Math.sin(frame.yaw)
      const ahead = [0, 0]
      feet.forEach((foot, k) => {
        if (!active) {
          const x = posed.position[toes[k]! * 3]!, z = posed.position[toes[k]! * 3 + 2]!
          foot.x = frame.x + x * c + z * s
          foot.z = frame.z - x * s + z * c
          foot.t = -1
          foot.lifted = false
        }
        ahead[k] = foot.x * toward[0] + foot.z * toward[1]
      })
      quick = within
      first = asked === null ? -1 : asked ? (asked === 'L' ? 0 : 1) : ahead[0]! >= ahead[1]! ? 0 : 1
      second = -1
      standing = asked ? first : -1
      active = true
      weight = 1
      leaving = 0
    },
    lay(pose, stand, frame, ahead, contactIn, dt) {
      if (!active) return
      weight = Math.max(0, weight - leaving * dt)
      if (weight <= 0) {
        active = false
        down = 0
        return
      }
      now.clamped.fill(0)
      poseSkeleton(skeleton, pose, base, stand)
      for (let k = 0; k < 2; k++) {
        place(goal, k, ahead)
        place(here, k, frame)
      }
      const lifts = [0, 0]
      feet.forEach((foot, k) => {
        const high = base.position[toes[k]! * 3 + 1]! - skeleton.reference[toes[k]! * 3 + 1]!
        if (high > CLIP_LIFTED && !(k === standing && contactIn > 0)) {
          // the clip's own foot, in the air: it follows the body, what is left of its way behind it fading
          if (!foot.lifted) {
            foot.lifted = true
            foot.t = -1
            foot.fromX = foot.x - here[k * 2]!
            foot.fromZ = foot.z - here[k * 2 + 1]!
          }
          const keep = Math.exp(-dt / LIFTED_FADE)
          foot.fromX *= keep
          foot.fromZ *= keep
          foot.x = here[k * 2]! + foot.fromX
          foot.z = here[k * 2 + 1]! + foot.fromZ
          return
        }
        foot.lifted = false
        if (foot.t < 0) return
        foot.t = Math.min(foot.seconds, foot.t + dt)
        const u = foot.t / foot.seconds
        const share = smooth((u - STEP_HELD) / (1 - 2 * STEP_HELD))
        foot.x = foot.fromX + (goal[k * 2]! - foot.fromX) * share
        foot.z = foot.fromZ + (goal[k * 2 + 1]! - foot.fromZ) * share
        lifts[k] = stepLift * Math.sin(Math.PI * u)
        if (u >= 1) foot.t = -1
      })
      // one foot at a time, never while the clip has the other in the air, but the one a kick stands on: turned into another kick on its way up, the body hops on it
      const stands = (k: number): boolean => feet[k]!.t < 0 && !feet[k]!.lifted
      if ((stands(0) && stands(1)) || (hops && first >= 0 && first === standing && stands(first) && contactIn > 0)) {
        // until the contact only the foot asked for first steps, the blow leaving from the other one, which follows on a long way
        const next = contactIn > 0 ? (first >= 0 ? first : second >= 0 && off(second) > bothFrom ? second : -1) : off(0) >= off(1) ? 0 : 1
        if (next >= 0 && off(next) > STEP_FROM) {
          const foot = feet[next]!
          foot.fromX = foot.x
          foot.fromZ = foot.z
          foot.t = 0
          foot.seconds = contactIn > 0 ? Math.min(next === first ? quick : Infinity, Math.max(STEP_LEAST, contactIn * STRIKE_STEP.landed * (next === first ? 0.5 : 1))) : STEP_SECONDS
        } else if (contactIn <= 0 && leaving === 0) leaving = 1 / FADE
        if (first >= 0) second = 1 - first
        else if (next === second) second = -1
        first = -1
      }
      const shown = smooth(weight)
      const c = Math.cos(frame.yaw), s = Math.sin(frame.yaw)
      feet.forEach((foot, k) => {
        const dx = here[k * 2]! + (foot.x - here[k * 2]!) * shown - frame.x
        const dz = here[k * 2 + 1]! + (foot.z - here[k * 2 + 1]!) * shown - frame.z
        const at = toes[k]! * 3
        base.position[at] = dx * c - dz * s
        base.position[at + 1] = base.position[at + 1]! + lifts[k]! * shown
        base.position[at + 2] = dx * s + dz * c
      })
      // as low as the open legs ask, and no lower
      let asks = 0
      if (under(pose, 0) > 0) {
        const most = DROP_MOST * skeleton.measures.hipHeight
        // a joint that going down does not help (a hip at the end of its swing) asks for nothing
        if (under(pose, most) <= 0) {
          let low = 0
          asks = most
          for (let pass = 0; pass < DROP_PASSES; pass++) {
            const middle = (low + asks) / 2
            if (under(pose, middle) > 0) low = middle
            else asks = middle
          }
        }
      }
      down += Math.max(-DROP_SPEED * dt, Math.min(DROP_SPEED * dt, asks - down))
      under(pose, down)
    },
    release(seconds) {
      if (active) leaving = Math.max(leaving, 1 / Math.max(1e-3, seconds))
    },
    drop() {
      active = false
      down = 0
    },
    get active() {
      return active
    },
    get down() {
      return down
    },
  }
}

