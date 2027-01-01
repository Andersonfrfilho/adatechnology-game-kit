import type { Side } from './joints'
import type { PosedSkeleton, Skeleton } from './skeleton'
import { createPosedSkeleton, multiply, poseJoints } from './skeleton'
import { createPlantedLegs } from './strike-stoop'
import type { StepFrame } from './strike-step'

/**
 * The feet and the hips under a trunk that is turned by somebody else (the view, an aim, the bladed stance of a long gun):
 * - standing, the feet stay where they are on the floor while the trunk turns; the hips and the spine give, and past what they give a foot steps round, then the other;
 * - walking somewhere else than where the trunk faces, the hips go part of the way there (`walkOf`) and the stride the rest (`slant`): the legs carry the body along, and no foot slides.
 * - on one knee, the knee and both feet stay while the trunk turns on the loin; past what the loin gives, the front foot steps round and the hips swing after it on the knee, the toes behind with them (`knelt`).
 *   The body then turns about its knee, not about the place its caller has it at: it is drawn aside of that by `shiftX` and `shiftZ`, and back on its feet it steps to it.
 * It works under a body already posed, arms and all: from the chest up nothing moves. It knows no weapon and no camera.
 * The numbers are CHOSEN, one object (`FOOTING`), but the ranges, which are the skeleton's.
 */
export const FOOTING = {
  /** The farthest the hips are turned from the trunk as the body walks, radians: under what the loin and the chest turn together (30 degrees), with room left for the gait's own swing. */
  walks: 0.4,
  /** How fast they get there and back, seconds. */
  follow: 0.12,
  /** The most the stride itself goes aside of the way the hips face, radians: farther, the legs would cross. */
  slants: Math.PI / 4,
  /** A foot this far turned from its place steps once the trunk has stopped, radians, or this far off it, metres. */
  stopped: { turn: 0.1, off: 0.02 },
  /**
   * While it turns, standing and crouched. The `inner` foot is the one on the side of the turn. `leaves`: a foot this far behind the trunk steps, radians, or one `off` metres off its place; `leads`: it lands
   * up to this far ahead of it; `swing`: a step, seconds (`stepTurnOf`: 0.3 to 0.4 at a walk's turn; these are shorter, the body does not wait for them), no shorter than `least`, going round no farther than `reach`.
   * `hips`: the hips' share of the way from the trunk to the feet: the spine gives that much, the hip joints the rest, a foot turned no farther than `inward` or `outward` of them.
   * Crouched, the thighs folded on the belly have little to give: the inner foot opens the way and the outer one closes it. Its numbers were found by a search for the least a foot on the floor is dragged, both sexes,
   * turning at 0.5 to 2.5 radians a second.
   */
  standing: { inner: { leaves: 0.38, leads: 0.2 }, outer: { leaves: 0.37, leads: 0.2 }, off: 0.12, swing: 0.24, least: 0.12, reach: 0.4, hips: 0.5, inward: 0.4, outward: 0.6 },
  crouched: { inner: { leaves: 0.07, leads: 0.18 }, outer: { leaves: 0.17, leads: 0 }, off: 0.08, swing: 0.16, least: 0.1, reach: 0.26, hips: 0.9, inward: 0.21, outward: 0.1 },
  /**
   * On one knee. `leaves`: the share of what the loin gives that the trunk may turn before the legs have to be under it again; `leads`: a step lands up to this far ahead of the trunk, radians; `least`,
   * `swing`, `reach`: as above; `inward`, `outward`: how far the front foot may be round from the hips, across the body and out of it, radians: with the thigh lifted level the hip has no more (measured on the
   * solved leg, both sexes, on the knee and on the heel); `gains`: no step shorter than this is worth it; `toes`: how high the toes behind go, metres; `held`: as below.
   * `quick`: a turn faster than this, radians a second, leaves no time for one step after the other within that hip: the foot and the hips swing round together on the knee, a step as long as the trunk takes to turn `round` radians, landing `ahead` of it.
   */
  knelt: { leaves: 0.8, leads: 0.25, swing: 0.3, least: 0.1, reach: 0.11, inward: 0.19, outward: 0.11, gains: 0.12, toes: 0.025, held: 0.14, quick: 0.9, round: 0.6, ahead: 0.1 },
  /** Up from the knee, the body goes to its place no faster than this, metres a second, and slows down over the last of the way by this rate, 1/s. */
  returns: { speed: 1.2, slows: 6 },
  /** Beside a wall: a foot of the pose farther than `from` from the body's place asks for room, `air` round its tip and its ankle, metres (half a shoe); without it, it comes down nearer to the body. */
  walled: { from: 0.25, air: 0.04 },
  /** How high a step goes, metres. */
  lift: 0.05,
  /** The share of the step at each end where the foot only rises or comes down. */
  held: 0.12,
  /** No foot is left farther behind than this, radians: the hip has no more; a quicker turn takes it along. */
  most: 0.7,
  /** The trunk turns slower than this, radians a second, for this long: it has stopped. */
  still: { rate: 0.1, seconds: 0.1 },
  /** The seconds the legs take to go back to the pose: standing, and for a gait that starts. */
  leaves: 0.2,
  toGait: 0.15,
  /** The fastest the pelvis goes down over open legs, and comes up, metres a second. */
  sinks: 0.8,
} as const

const DEG = Math.PI / 180
/** The share of the spine's twist that may be used, so no joint is pressed against its end. */
const TWIST_SHARE = 0.93
/** A foot of the pose higher over its rest than this is in the air, metres. */
const IN_THE_AIR = 0.02
const NONE = 1e-5
/** A joint this share past its range still counts as within it (the ankle's own solve ends this near), and the halvings that find how far a leg goes. */
const FITS = 1e-3
const FIT_PASSES = 7
/** The same for how far a foot comes in from a wall. */
const ROOM_PASSES = 10
/** The turn of the trunk in one frame that plants the feet, radians. */
const TURNS = 0.0005

const smooth = (x: number): number => {
  const u = Math.min(1, Math.max(0, x))
  return u * u * (3 - 2 * u)
}
const wrap = (angle: number): number => angle - 2 * Math.PI * Math.round(angle / (2 * Math.PI))
const within = (value: number, most: number): number => Math.max(-most, Math.min(most, value))

type Stance = 'standing' | 'crouched'

/** `stands`: on both feet, in place; `walks`: a gait carries it; `kneels`: on one knee, in place; `down`: on its way to the knee or from it, or lying; `other`: something else has the legs. */
export type FootingMode = 'stands' | 'walks' | 'kneels' | 'down' | 'other'
export type FootingView = {
  readonly mode: FootingMode
  readonly crouched: boolean
  /** Walking: how far to the left of the trunk the hips go, and the stride of the hips, radians (`walkOf`). */
  readonly toward: number
  readonly slant: number
  /** Kneeling: the side of the knee that is down. */
  readonly knee?: Side
  /** Where somebody else has the body from its place, metres of its own frame, while its knee is not planted. Null or left out: nobody, and it goes back to its place by itself. */
  readonly place?: { readonly x: number; readonly z: number } | null
  /** Whether there is room on the floor within `radius` of (x, z) (world): no foot of a gait goes into a wall. Left out: there is everywhere. */
  readonly hasRoom?: ((x: number, z: number, radius: number) => boolean) | undefined
}

/**
 * How the legs carry a body going `way` radians to the left of where its trunk faces (backwards past a quarter turn): the hips `toward` it as far as they go, and the stride aside of the hips (now `turned`)
 * for the rest. Near a quarter turn there is no such stride: it is left to a sideways gait. Into `out`.
 */
export const walkOf = (way: number, turned: number, out: { toward: number; slant: number }): void => {
  const along = way - Math.PI * Math.round(way / Math.PI)
  out.toward = within(along, FOOTING.walks)
  const rest = within(along - turned, Math.PI / 2)
  out.slant = Math.abs(rest) <= FOOTING.slants ? rest : Math.sign(rest) * Math.min(FOOTING.slants, Math.PI / 2 - Math.abs(rest))
}

export type Footing = {
  /**
   * One frame, before the arms: the body as it is posed (`posed`, standing on the floor) with its trunk at `frame`.
   * Answers how far down the pelvis goes for the open legs, metres.
   */
  step(posed: PosedSkeleton, frame: StepFrame, view: FootingView, dt: number): number
  /** Lays the hips, the spine and the legs under the finished body: `pose` and `posed` hold it, `pose[1]` where it is drawn. No allocation. */
  lay(pose: Float64Array, posed: PosedSkeleton, frame: StepFrame): void
  /** The body's place was moved by this much (world) under it, and `FootingView.place` with it: it was not pushed. */
  carried(dx: number, dz: number): void
  /** The body fell, or left the floor. */
  drop(): void
  /** How far to the left of the trunk the hips are turned, radians, and the stride from them: the legs walk where both add to. */
  readonly turned: number
  readonly slant: number
  /** The feet are held on the floor. */
  readonly active: boolean
  /** How far from its place the body is to be drawn, metres, in its own frame: `step` finds it, and the caller moves the body by it before `lay`. */
  readonly shiftX: number
  readonly shiftZ: number
}

type Foot = { x: number; z: number; heading: number; fromX: number; fromZ: number; fromHeading: number; /** Seconds into its step; -1: it stands. */ t: number; seconds: number }

export const createFooting = (skeleton: Skeleton): Footing => {
  const { slot, slotCount, axis, max, offset, reference } = skeleton
  const joint = (id: string): number => skeleton.index.get(id)!
  const pelvis = joint('pelvis'), lumbar = joint('lumbar'), thoracic = joint('thoracic')
  const spine = Int32Array.of(pelvis, lumbar, thoracic, joint('hipL'), joint('hipR'))
  const legs = Int32Array.of(...(['L', 'R'] as const).flatMap((side) => ['hip', 'knee', 'ankle', 'toes'].map((id) => joint(id + side))))
  const hips = [joint('hipL'), joint('hipR')] as const, knees = [joint('kneeL'), joint('kneeR')] as const
  const ankles = [joint('ankleL'), joint('ankleR')] as const, toes = [joint('toesL'), joint('toesR')] as const
  const lengthOf = (j: number): number => Math.hypot(offset[j * 3]!, offset[j * 3 + 1]!, offset[j * 3 + 2]!)
  const shankLength = [0, 1].map((k) => lengthOf(ankles[k]!))
  const legLength = [0, 1].map((k) => lengthOf(knees[k]!) + lengthOf(ankles[k]!))
  const loinShare = max[lumbar * 3 + 2]! / (max[lumbar * 3 + 2]! + max[thoracic * 3 + 2]!)
  const twistMost = (max[lumbar * 3 + 2]! + max[thoracic * 3 + 2]!) * TWIST_SHARE * DEG
  const plantLegs = createPlantedLegs(skeleton)
  const base = createPosedSkeleton(skeleton)
  const flat = new Float64Array(2), pivot = new Float64Array(2)
  const footOf = (): Foot => ({ x: 0, z: 0, heading: 0, fromX: 0, fromZ: 0, fromHeading: 0, t: -1, seconds: FOOTING.standing.swing })
  const feet: readonly [Foot, Foot] = [footOf(), footOf()]
  /** Where each foot was drawn last (world): x, z and heading. */
  const seen = new Float64Array(6)
  /** Where the pose has the ball of each foot (the body's frame), and how high the step has it over that. */
  const place = new Float64Array(6), lifts = new Float64Array(2)
  /** The same as the pose was given to `step`: who has the legs in between moves them on from there (`handOver`). */
  const given = new Float64Array(6)
  let isOthers = false
  /** The share of the way to the body's place each foot of the pose is brought in, for a wall. */
  const inward = new Float64Array(2), reach = new Float64Array(7)
  const quat = new Float64Array(4), chest = new Float64Array(4), chestAt = new Float64Array(6), swing = new Float64Array(4)
  let hasSeen = false
  let active = false
  let weight = 0
  let turned = 0
  let slant = 0
  let down = 0
  let rate = 0
  /** The same of this frame alone: a turn that starts is quicker than `rate` says. */
  let rateNow = 0
  let still = 0
  let yawWas = 0
  let walked = false
  /** The knee that is down (0 left, 1 right; -1: none), where it is on the floor (world), and where the frame before drew each knee. */
  let knelt = -1
  const kneeAt = new Float64Array(2), seenKnees = new Float64Array(4)
  /** From the body's place to where it is drawn, metres (world), and the same in its own frame. */
  const aside = new Float64Array(2), shift = new Float64Array(2)
  /** From the pelvis to the loin's joint over the floor (x and z of the body's frame, before the hips are turned): hips that are not level move as they turn under a chest that stays (the loin turns about its own length). */
  const leans = new Float64Array(2)
  /** How far the trunk was turned on the hips by the pose itself, radians. */
  let twist = 0
  /** The body where it is drawn: its place, `aside` and its yaw. */
  const here = { x: 0, z: 0, yaw: 0 }

  /** The turn about the vertical by `angle`, into `quat`. */
  const upright = (angle: number): void => {
    quat[0] = quat[2] = 0
    quat[1] = Math.sin(angle / 2)
    quat[3] = Math.cos(angle / 2)
  }
  /** Writes into `pose` the angles of joint `j` for its turn from its parent in `quat`: the swing first, then the twist about the bone (y), as `poseSkeleton` reads them. */
  const writeAngles = (pose: Float64Array, j: number): void => {
    const twist = wrap(2 * Math.atan2(quat[1]!, quat[3]!))
    swing[0] = swing[2] = 0
    swing[1] = -Math.sin(twist / 2)
    swing[3] = Math.cos(twist / 2)
    multiply(quat, quat, 0, swing, 0, 0)
    if (quat[3]! < 0) for (let k = 0; k < 4; k++) quat[k] = -quat[k]!
    const s = Math.sqrt(quat[0]! * quat[0]! + quat[1]! * quat[1]! + quat[2]! * quat[2]!)
    const k = (s > 1e-12 ? (2 * Math.atan2(s, quat[3]!)) / s : 2) / DEG
    const at = slot[j]!, o = j * 9
    pose[at] = k * (quat[0]! * axis[o]! + quat[1]! * axis[o + 1]! + quat[2]! * axis[o + 2]!)
    pose[at + 1] = k * (quat[0]! * axis[o + 3]! + quat[1]! * axis[o + 4]! + quat[2]! * axis[o + 5]!)
    pose[at + 2] = (twist / DEG) * axis[o + 7]!
  }
  /** `quat` = the inverse of `a` times `b`. */
  const between = (a: Float64Array, ao: number, b: Float64Array, bo: number): void => {
    swing[0] = -a[ao]!
    swing[1] = -a[ao + 1]!
    swing[2] = -a[ao + 2]!
    swing[3] = a[ao + 3]!
    multiply(quat, swing, 0, b, bo, 0)
  }
  /** Where the pose has the pelvis over the floor, the body's frame. */
  let pelvisX = 0, pelvisZ = 0
  /** The place of foot `k` in the pose, turned by `by` about the pelvis: along x or z of the body's frame. */
  const placeX = (k: number, by: number): number => pelvisX + (place[k * 3]! - pelvisX) * Math.cos(by) + (place[k * 3 + 2]! - pelvisZ) * Math.sin(by)
  const placeZ = (k: number, by: number): number => pelvisZ - (place[k * 3]! - pelvisX) * Math.sin(by) + (place[k * 3 + 2]! - pelvisZ) * Math.cos(by)
  /** Foot `k` of the pose over the floor, turned with the hips, into `reach`: its ball, and its tip and its ankle from there (world, from the body's place). */
  const reachOf = (k: number, posed: PosedSkeleton): void => {
    const t = toes[k]! * 3, a = ankles[k]! * 3, c = Math.cos(here.yaw), s = Math.sin(here.yaw), ct = Math.cos(here.yaw + turned), st = Math.sin(here.yaw + turned)
    const x = placeX(k, turned), z = placeZ(k, turned)
    reach[0] = x * c + z * s
    reach[1] = z * c - x * s
    for (let p = 0; p < 2; p++) {
      const points = p === 0 ? posed.end : posed.position, j = p === 0 ? t : a
      const fx = points[j]! - posed.position[t]!, fz = points[j + 2]! - posed.position[t + 2]!
      reach[2 + p * 2] = fx * ct + fz * st
      reach[3 + p * 2] = fz * ct - fx * st
    }
  }
  /** Whether the tip and the ankle of `reach` have room, brought in by the share in `reach[6]` (in there, not an argument: a number handed over is boxed). */
  const fits = (hasRoom: NonNullable<FootingView['hasRoom']>): boolean => {
    const left = 1 - reach[6]!
    for (let p = 2; p < 6; p += 2) {
      const x = reach[0]! * left + reach[p]!, z = reach[1]! * left + reach[p + 1]!
      if (Math.sqrt(x * x + z * z) > FOOTING.walled.from && !hasRoom(here.x + x, here.z + z, FOOTING.walled.air)) return false
    }
    return true
  }
  const isBroughtIn = (): boolean => inward[0] !== 0 || inward[1] !== 0
  /** Brings the feet of a gait in from what they would go into; what is past comes back out little by little. */
  const keepOut = (posed: PosedSkeleton, hasRoom: FootingView['hasRoom'], dt: number): void => {
    for (let k = 0; k < 2; k++) {
      let needs = 0
      if (hasRoom) {
        reachOf(k, posed)
        reach[6] = 0
        if (!fits(hasRoom)) {
          let low = 0
          needs = 1
          for (let pass = 0; pass < ROOM_PASSES; pass++) {
            reach[6] = (low + needs) / 2
            if (fits(hasRoom)) needs = reach[6]!
            else low = reach[6]!
          }
        }
      }
      inward[k] = Math.max(needs, inward[k]! * Math.exp(-dt / FOOTING.follow))
      if (inward[k]! < NONE) inward[k] = 0
      if (inward[k] === 0) continue
      // (`place` is turned about the pelvis by `placeX`: brought in there, it ends the same share nearer to the body's place)
      const x = placeX(k, turned) * (1 - inward[k]!) - pelvisX, z = placeZ(k, turned) * (1 - inward[k]!) - pelvisZ
      const c = Math.cos(turned), s = Math.sin(turned)
      place[k * 3] = pelvisX + x * c - z * s
      place[k * 3 + 2] = pelvisZ + x * s + z * c
    }
  }
  const plantAsSeen = (): void => {
    for (let k = 0; k < 2; k++) {
      const foot = feet[k]!
      foot.x = seen[k * 3]!
      foot.z = seen[k * 3 + 1]!
      foot.heading = seen[k * 3 + 2]!
      foot.t = -1
    }
    active = true
    weight = 1
  }
  /** How far the body is from its place, metres, and how fast it goes there. */
  const asideBy = (): number => Math.hypot(aside[0]!, aside[1]!)
  const returnsAt = (far: number): number => Math.min(FOOTING.returns.speed, far * FOOTING.returns.slows)
  const lift = (k: number, seconds: number): void => {
    const foot = feet[k]!
    foot.fromX = foot.x
    foot.fromZ = foot.z
    foot.fromHeading = foot.heading
    foot.t = 0
    foot.seconds = seconds
  }
  /** The feet of a standing body, one frame: which steps, and where to. */
  const stand = (frame: StepFrame, stance: Stance, dt: number): void => {
    const rules = FOOTING[stance], speed = Math.abs(rate), side = Math.sign(rate)
    const seconds = Math.max(rules.least, Math.min(rules.swing, rules.reach / Math.max(1e-6, speed)))
    const far = asideBy(), isStill = still >= FOOTING.still.seconds && far === 0
    let next = -1, needs = 1, isStepping = false
    for (let k = 0; k < 2; k++) {
      const foot = feet[k]!
      const own = (k === 0) === rate > 0 ? rules.inner : rules.outer
      // where it goes: its place under the trunk as that will be when it lands, and somewhat ahead
      const left = foot.t < 0 ? seconds : foot.seconds - foot.t
      const heading = frame.yaw + (isStill ? 0 : rate * left + side * Math.min(own.leads, speed * seconds))
      const ahead = heading - frame.yaw, ownX = placeX(k, ahead), ownZ = placeZ(k, ahead)
      const nearer = far > 0 ? Math.min(1, (returnsAt(far) * left) / far) : 0
      const goalX = frame.x - aside[0]! * nearer + ownX * Math.cos(frame.yaw) + ownZ * Math.sin(frame.yaw), goalZ = frame.z - aside[1]! * nearer - ownX * Math.sin(frame.yaw) + ownZ * Math.cos(frame.yaw)
      lifts[k] = 0
      if (foot.t < 0) {
        const behind = wrap(foot.heading - frame.yaw), over = behind - within(behind, FOOTING.most)
        if (over !== 0) {
          const c = Math.cos(over), s = Math.sin(over), dx = foot.x - frame.x, dz = foot.z - frame.z
          foot.heading -= over
          foot.x = frame.x + dx * c - dz * s
          foot.z = frame.z + dx * s + dz * c
        }
        // one the pose has in the air is on its way already
        const isUp = place[k * 3 + 1]! - reference[toes[k]! * 3 + 1]! > IN_THE_AIR
        const turnedOff = wrap(frame.yaw - foot.heading), at = -turnedOff, x = placeX(k, at), z = placeZ(k, at)
        const off = Math.hypot(frame.x + x * Math.cos(frame.yaw) + z * Math.sin(frame.yaw) - foot.x, frame.z - x * Math.sin(frame.yaw) + z * Math.cos(frame.yaw) - foot.z)
        const need = isUp ? 100 : isStill ? Math.max(Math.abs(turnedOff) / FOOTING.stopped.turn, off / FOOTING.stopped.off) : Math.max((turnedOff * side) / own.leaves, off / rules.off)
        if (need > needs) {
          needs = need
          next = k
        }
        continue
      }
      isStepping = true
      foot.t = Math.min(foot.seconds, foot.t + dt)
      const u = foot.t / foot.seconds, share = smooth((u - FOOTING.held) / (1 - 2 * FOOTING.held))
      foot.x = foot.fromX + (goalX - foot.fromX) * share
      foot.z = foot.fromZ + (goalZ - foot.fromZ) * share
      foot.heading = foot.fromHeading + wrap(heading - foot.fromHeading) * share
      lifts[k] = FOOTING.lift * Math.sin(Math.PI * u) ** 2
      if (u >= 1) foot.t = -1
    }
    if (isStepping) return
    if (next >= 0) lift(next, seconds)
    else if (isStill) weight = Math.max(0, weight - dt / FOOTING.leaves)
  }
  /** Where foot `k` of the pose is over the floor once the body has turned to `heading` about the knee, less where it is: into the foot. */
  const roundKnee = (k: number, heading: number, posed: PosedSkeleton, offX: number, offZ: number): void => {
    const j = knees[knelt]! * 3, x = place[k * 3]! - posed.position[j]!, z = place[k * 3 + 2]! - posed.position[j + 2]!
    const c = Math.cos(heading), s = Math.sin(heading)
    feet[k]!.x = kneeAt[0]! + x * c + z * s + offX
    feet[k]!.z = kneeAt[1]! - x * s + z * c + offZ
    feet[k]!.heading = heading
  }
  /** Foot `k` starts a step round the knee: what it stands off its place there is made up on the way. */
  const leave = (k: number, seconds: number, posed: PosedSkeleton): void => {
    const foot = feet[k]!, x = foot.x, z = foot.z
    lift(k, seconds)
    roundKnee(k, foot.fromHeading, posed, 0, 0)
    foot.fromX = x - foot.x
    foot.fromZ = z - foot.z
    foot.x = x
    foot.z = z
  }
  /**
   * The legs of a body on one knee, one frame. The knee is where it is; the hips and the leg behind are one piece that turns on it (`feet[knelt].heading`), and the front foot is the other.
   * Of the two the one with more way to go steps, as far as the front hip lets them be apart.
   */
  const kneel = (posed: PosedSkeleton, yaw: number, dt: number): void => {
    const rules = FOOTING.knelt, speed = Math.max(Math.abs(rate), rateNow * Math.sign(rate)), front = 1 - knelt, back = feet[knelt]!, ahead = feet[front]!
    const isStill = still >= FOOTING.still.seconds
    const isQuick = !isStill && speed > rules.quick
    const seconds = isQuick ? Math.min(rules.swing, rules.round / speed) : Math.max(rules.least, Math.min(rules.swing, rules.reach / Math.max(1e-6, speed)))
    // to the left of the hips is out of the body for the left foot
    const left = front === 0 ? rules.outward : rules.inward, right = front === 0 ? rules.inward : rules.outward
    const isTogether = back.t >= 0 && ahead.t >= 0
    let isStepping = false
    lifts[0] = lifts[1] = 0
    for (let k = 0; k < 2; k++) {
      const foot = feet[k]!
      if (foot.t < 0) continue
      isStepping = true
      const to = headingOf(k, yaw, foot.seconds - foot.t, isTogether ? Math.PI : left, isTogether ? Math.PI : right)
      const done = smooth((foot.t / foot.seconds - rules.held) / (1 - 2 * rules.held))
      foot.t = Math.min(foot.seconds, foot.t + dt)
      const u = foot.t / foot.seconds, share = smooth((u - rules.held) / (1 - 2 * rules.held))
      // a share of the way that is left, not of the whole: a trunk that stops while the foot comes down does not draw it back over the floor
      const heading = done < 1 ? foot.heading + (wrap(to - foot.heading) * (share - done)) / (1 - done) : foot.heading
      roundKnee(k, heading, posed, foot.fromX * (1 - share), foot.fromZ * (1 - share))
      lifts[k] = (k === front ? FOOTING.lift : rules.toes) * Math.sin(Math.PI * u) ** 2
      if (u >= 1) foot.t = -1
    }
    // the loin has no more: the hips are taken along
    const off = wrap(back.heading - yaw)
    back.heading = yaw + Math.max(Math.min(0, twist - twistMost), Math.min(Math.max(0, twist + twistMost), off))
    roundKnee(knelt, back.heading, posed, 0, 0)
    if (isStepping) return
    if (isQuick) {
      const far = wrap(yaw - back.heading) * Math.sign(rate), gives = rate > 0 ? twistMost - twist : twistMost + twist
      if (far + speed * seconds / 2 > gives * rules.leaves) for (let k = 0; k < 2; k++) leave(k, seconds, posed)
      return
    }
    const wayF = wrap(headingOf(front, yaw, seconds, left, right) - ahead.heading), wayB = wrap(headingOf(knelt, yaw, seconds, left, right) - back.heading)
    const behind = wrap(yaw - back.heading), side = isStill ? Math.sign(behind) : Math.sign(rate)
    const room = Math.max(0.05, side > 0 ? twistMost - twist : twistMost + twist)
    // both steps have to be over before the loin has no more
    const isDue = isStill
      ? Math.max(Math.abs(behind), Math.abs(wrap(yaw - ahead.heading))) > FOOTING.stopped.turn
      : behind * side + speed * 2 * seconds > room * rules.leaves || wrap(ahead.heading - back.heading) * side > rules.gains
    if (!isDue) return
    const forth = isStill ? Math.abs(wayF) : wayF * side, after = isStill ? Math.abs(wayB) : wayB * side
    if (Math.max(forth, after) < (isStill ? FOOTING.stopped.turn / 2 : rules.gains)) return
    leave(forth >= after ? front : knelt, seconds, posed)
  }
  /** Where a step of foot `k` that lands in `until` seconds goes, radians (world): the trunk's heading then and somewhat more, no farther from the other than the front hip has. */
  const headingOf = (k: number, yaw: number, until: number, left: number, right: number): number => {
    const isStill = still >= FOOTING.still.seconds
    const to = yaw + (isStill ? 0 : rate * until + Math.sign(rate) * Math.min(left < Math.PI ? FOOTING.knelt.leads : FOOTING.knelt.ahead, Math.abs(rate) * FOOTING.knelt.swing))
    const other = feet[1 - k]!.heading, off = wrap(to - other)
    return other + (k === knelt ? Math.max(-left, Math.min(right, off)) : Math.max(-right, Math.min(left, off)))
  }
  /** Where the body is drawn so that its hips stand over the knee on the floor. */
  const overKnee = (posed: PosedSkeleton, frame: StepFrame): void => {
    const j = knees[knelt]! * 3, x = pelvisX - posed.position[j]!, z = pelvisZ - posed.position[j + 2]!
    const h = feet[knelt]!.heading, c = Math.cos(frame.yaw), s = Math.sin(frame.yaw)
    const hips = wrap(h - frame.yaw), ch = Math.cos(hips), sh = Math.sin(hips)
    // where the body has its hips once they are turned under the chest (`lay`)
    const px = pelvisX + leans[0]! - (leans[0]! * ch + leans[1]! * sh)
    const pz = pelvisZ + leans[1]! - (leans[1]! * ch - leans[0]! * sh)
    aside[0] = kneeAt[0]! + x * Math.cos(h) + z * Math.sin(h) - (px * c + pz * s) - frame.x
    aside[1] = kneeAt[1]! - x * Math.sin(h) + z * Math.cos(h) - (pz * c - px * s) - frame.z
  }
  /** How much lower the pelvis has to be for both legs to reach their feet. */
  const lacks = (posed: PosedSkeleton, frame: StepFrame): number => {
    const share = active ? smooth(weight) : 0, c = Math.cos(turned), s = Math.sin(turned)
    const px = posed.position[pelvis * 3]!, pz = posed.position[pelvis * 3 + 2]!
    let most = 0
    for (let k = 0; k < 2; k++) {
      const foot = feet[k]!, h = hips[k]! * 3, a = ankles[k]! * 3, t = toes[k]! * 3
      const by = turned + wrap(foot.heading - frame.yaw - turned) * share
      const fx = posed.position[a]! - posed.position[t]!, fz = posed.position[a + 2]! - posed.position[t + 2]!
      const hx = posed.position[h]! - px, hz = posed.position[h + 2]! - pz
      const x = footX(k, frame, share) + fx * Math.cos(by) + fz * Math.sin(by) - (px + hx * c + hz * s)
      const z = footZ(k, frame, share) - fx * Math.sin(by) + fz * Math.cos(by) - (pz - hx * s + hz * c)
      const high = posed.position[h + 1]! - posed.position[a + 1]! - lifts[k]! * share
      most = Math.max(most, high - Math.sqrt(Math.max(0, legLength[k]! ** 2 - x * x - z * z)))
    }
    return most
  }
  /** Where the ball of foot `k` goes, the body's frame. */
  const footX = (k: number, frame: StepFrame, share: number): number => {
    const own = placeX(k, turned)
    if (share <= 0) return own
    const dx = feet[k]!.x - frame.x, dz = feet[k]!.z - frame.z
    return own + (dx * Math.cos(frame.yaw) - dz * Math.sin(frame.yaw) - own) * share
  }
  const footZ = (k: number, frame: StepFrame, share: number): number => {
    const own = placeZ(k, turned)
    if (share <= 0) return own
    const dx = feet[k]!.x - frame.x, dz = feet[k]!.z - frame.z
    return own + (dx * Math.sin(frame.yaw) + dz * Math.cos(frame.yaw) - own) * share
  }

  /** What has the legs while the feet held here are let go of: they go to where it has them, or they would jump there once nothing is held. */
  const handOver = (posed: PosedSkeleton): void => {
    for (let k = 0; k < 2; k++) {
      for (let c = 0; c < 3; c++) {
        const moved = posed.position[toes[k]! * 3 + c]! - (c === 1 ? -down : shift[c / 2]!) - given[k * 3 + c]!
        if (Math.abs(moved) > NONE) place[k * 3 + c] = place[k * 3 + c]! + moved
      }
    }
  }
  /** Where foot `k` is to be laid, into `base` and `pivot`: `share` of the way from where the pose has it to where it stands. */
  const putFoot = (k: number, frame: StepFrame, share: number): void => {
    const t = toes[k]! * 3
    base.position[t] = footX(k, frame, share) + shift[0]!
    base.position[t + 1] = place[k * 3 + 1]! + lifts[k]! * share
    base.position[t + 2] = footZ(k, frame, share) + shift[1]!
    pivot[k] = wrap(feet[k]!.heading - frame.yaw - turned) * share
  }
  /** A leg asked past its range: its foot is taken along with the body, no farther than the leg asks, and stands there. */
  const fit = (pose: Float64Array, posed: PosedSkeleton, frame: StepFrame, share: number): void => {
    const only = knelt < 0 ? -1 : 1 - knelt
    for (let k = 0; k < 2; k++) {
      if (k === knelt) continue
      const foot = feet[k]!
      putFoot(1 - k, frame, 0)
      putFoot(k, frame, share)
      if (plantLegs(pose, base, posed, flat, pivot, only) <= FITS) continue
      let low = 0, high = 1
      for (let pass = 0; pass < FIT_PASSES; pass++) {
        const middle = (low + high) / 2
        putFoot(k, frame, share * middle)
        if (plantLegs(pose, base, posed, flat, pivot, only) > FITS) high = middle
        else low = middle
      }
      const c = Math.cos(frame.yaw), s = Math.sin(frame.yaw), x = placeX(k, turned), z = placeZ(k, turned)
      foot.x += (frame.x + x * c + z * s - foot.x) * (1 - low)
      foot.z += (frame.z - x * s + z * c - foot.z) * (1 - low)
      foot.heading += wrap(frame.yaw + turned - foot.heading) * (1 - low)
      // as high as the leg was found to go, not as the step asks
      lifts[k] = lifts[k]! * low
    }
    for (let k = 0; k < 2; k++) putFoot(k, frame, share)
    plantLegs(pose, base, posed, flat, pivot, only)
  }

  return {
    step(posed, frame, { mode, crouched, toward, slant: across, knee, place: placed, hasRoom }, dt) {
      const stance = crouched ? 'crouched' : 'standing'
      pelvisX = posed.position[pelvis * 3]!
      pelvisZ = posed.position[pelvis * 3 + 2]!
      for (let k = 0; k < 2; k++) for (let c = 0; c < 3; c++) given[k * 3 + c] = place[k * 3 + c] = posed.position[toes[k]! * 3 + c]!
      isOthers = mode === 'other'
      const by = hasSeen ? wrap(frame.yaw - yawWas) : 0
      const wentX = hasSeen ? frame.x + aside[0]! - here.x : 0, wentZ = hasSeen ? frame.z + aside[1]! - here.z : 0
      yawWas = frame.yaw
      if (dt > 0) rateNow = by / dt
      if (dt > 0) rate += (rateNow - rate) * (1 - Math.exp(-dt / FOOTING.still.seconds))
      still = Math.abs(rate) < FOOTING.still.rate ? still + dt : 0
      lifts[0] = lifts[1] = 0
      const wasAside = asideBy()
      if (mode === 'kneels' && hasSeen) {
        if (Math.abs(by) > TURNS && (!active || weight < 1 || knelt < 0)) {
          plantAsSeen()
          knelt = knee === 'L' ? 0 : 1
          kneeAt[0] = seenKnees[knelt * 2]!
          kneeAt[1] = seenKnees[knelt * 2 + 1]!
        }
        if (active) {
          // somebody moved the body: its knee and its feet go along
          kneeAt[0] = kneeAt[0]! + wentX
          kneeAt[1] = kneeAt[1]! + wentZ
          for (const foot of feet) {
            foot.x += wentX
            foot.z += wentZ
          }
          kneel(posed, frame.yaw, dt)
          overKnee(posed, frame)
        }
      } else if (!placed && wasAside > 0 && (mode !== 'down' || wentX !== 0 || wentZ !== 0)) {
        // back to its place on its feet, or as it crawls: down and still it would slide
        const left = Math.max(0, wasAside - Math.max(returnsAt(wasAside), 0.02) * dt) / wasAside
        aside[0] = aside[0]! * left
        aside[1] = aside[1]! * left
      }
      if (placed && !(mode === 'kneels' && active)) {
        aside[0] = placed.x * Math.cos(frame.yaw) + placed.z * Math.sin(frame.yaw)
        aside[1] = placed.z * Math.cos(frame.yaw) - placed.x * Math.sin(frame.yaw)
      }
      here.x = frame.x + aside[0]!
      here.z = frame.z + aside[1]!
      here.yaw = frame.yaw
      shift[0] = aside[0]! * Math.cos(frame.yaw) - aside[1]! * Math.sin(frame.yaw)
      shift[1] = aside[0]! * Math.sin(frame.yaw) + aside[1]! * Math.cos(frame.yaw)
      if (mode === 'kneels' && hasSeen) {
        // its legs are laid already
      } else if (mode === 'stands' && hasSeen) {
        if (knelt >= 0) weight = 0
        knelt = -1
        // the trunk turned, or the gait that just ended had the hips turned from it: the feet stay where they were drawn
        const isOff = Math.abs(by) > TURNS || wasAside > 0 || (walked && Math.abs(turned) > TURNS)
        if (isOff && (!active || weight < 1)) plantAsSeen()
        if (active) stand(here, stance, dt)
      } else {
        weight = Math.max(0, weight - dt / FOOTING.toGait)
        // a foot in the middle of its step comes down as it would have, not at once
        if (isOthers) for (let k = 0; k < 2; k++) {
          const foot = feet[k]!
          if (foot.t < 0) continue
          foot.t = Math.min(foot.seconds, foot.t + dt)
          lifts[k] = FOOTING.lift * Math.sin((Math.PI * foot.t) / foot.seconds) ** 2
          if (foot.t >= foot.seconds) foot.t = -1
        }
        if (mode !== 'down') knelt = -1
      }
      walked = mode === 'walks'
      if (weight <= 0) {
        active = false
        knelt = -1
      }
      const rules = FOOTING[stance]
      const share = active ? smooth(weight) : 0, footL = wrap(feet[0].heading - frame.yaw) * share, footR = wrap(feet[1].heading - frame.yaw) * share
      const wanted = mode === 'walks' ? toward : mode === 'stands' ? ((footL + footR) / 2) * rules.hips : 0
      const isKnelt = mode === 'kneels' && knelt >= 0
      if (isKnelt) turned = wrap(feet[knelt]!.heading - frame.yaw)
      else turned += (wanted - turned) * (1 - Math.exp(-dt / FOOTING.follow))
      if (share > 0 && knelt < 0) {
        // the hips go with the foot whose thigh has no more turn to give
        const least = Math.max(footL - rules.outward, footR - rules.inward), most = Math.min(footL + rules.inward, footR + rules.outward)
        turned = least > most ? (least + most) / 2 : Math.max(least, Math.min(most, turned))
      }
      if (Math.abs(turned) < NONE && wanted === 0) turned = 0
      slant += ((mode === 'walks' ? across : 0) - slant) * (1 - Math.exp(-dt / FOOTING.follow))
      if (Math.abs(slant) < NONE) slant = 0
      if (slant !== 0) {
        // the stride (what the gait moves each foot by from its place under the hip) goes aside, the feet as far apart as they were
        const c = Math.cos(slant), s = Math.sin(slant)
        for (let k = 0; k < 2; k++) {
          const t = toes[k]! * 3, x = pelvisX + reference[t]! - reference[pelvis * 3]!, z = pelvisZ + reference[t + 2]! - reference[pelvis * 3 + 2]!
          const dx = place[k * 3]! - x, dz = place[k * 3 + 2]! - z
          place[k * 3] = x + dx * c + dz * s
          place[k * 3 + 2] = z - dx * s + dz * c
        }
      }
      const asksRoom = mode === 'walks' || mode === 'stands' ? hasRoom : undefined
      if (asksRoom || isBroughtIn()) keepOut(posed, asksRoom, dt)
      const asks = (active && knelt < 0) || slant !== 0 || isBroughtIn() ? lacks(posed, here) : 0
      down += within(asks - down, FOOTING.sinks * dt)
      return down
    },
    lay(pose, posed, frame) {
      const { position, orientation, angles, clamped } = posed
      const twisted = (angles[slot[lumbar]! + 2]! * axis[lumbar * 9 + 7]! + angles[slot[thoracic]! + 2]! * axis[thoracic * 9 + 7]!) * DEG
      twist = twisted
      for (let k = 0; k < 2; k++) leans[k] = position[lumbar * 3 + k * 2]! - position[pelvis * 3 + k * 2]!
      turned = Math.max(Math.min(0, twisted - twistMost), Math.min(Math.max(0, twisted + twistMost), turned))
      const share = active ? smooth(weight) : 0
      const isLaid = share > 0 || slant !== 0 || isBroughtIn()
      if (isOthers && isLaid) handOver(posed)
      if (turned !== 0 || isLaid) {
        for (let k = 0; k < 4; k++) chest[k] = orientation[thoracic * 4 + k]!
        for (let k = 0; k < 3; k++) {
          chestAt[k] = position[thoracic * 3 + k]!
          chestAt[3 + k] = posed.end[thoracic * 3 + k]!
        }
        if (isLaid) {
          // the feet as the pose has them, turned with the hips: `plantLegs` turns each on from there
          for (let k = 0; k < 2; k++) {
            upright(turned)
            multiply(base.orientation, quat, 0, orientation, ankles[k]! * 4, ankles[k]! * 4)
            multiply(base.orientation, quat, 0, orientation, knees[k]! * 4, knees[k]! * 4)
            const a = slot[ankles[k]!]!, t = slot[toes[k]!]!
            for (let n = 0; n < slotCount[ankles[k]!]!; n++) base.angles[a + n] = angles[a + n]!
            for (let n = 0; n < slotCount[toes[k]!]!; n++) base.angles[t + n] = angles[t + n]!
            putFoot(k, here, share)
          }
        }
        if (turned !== 0) {
          // the loin turned about its own length from where it is, and the chest left as it is: the trunk leans where it leaned
          upright(turned)
          multiply(quat, quat, 0, orientation, pelvis * 4, 0)
          writeAngles(pose, pelvis)
          upright(turned)
          multiply(base.orientation, quat, 0, orientation, pelvis * 4, pelvis * 4)
          upright(turned * (1 - loinShare))
          multiply(base.orientation, orientation, lumbar * 4, quat, 0, lumbar * 4)
          between(base.orientation, pelvis * 4, base.orientation, lumbar * 4)
          writeAngles(pose, lumbar)
          for (let k = 0; k < 3; k++) for (let n = 0; n < 3; n++) clamped[slot[spine[k]!]! + n] = 0
          pose[1] = angles[1]!
          poseJoints(skeleton, pose, posed, spine, 0, 2)
          between(orientation, lumbar * 4, chest, 0)
          writeAngles(pose, thoracic)
          poseJoints(skeleton, pose, posed, spine, 2, 3)
          for (let k = 0; k < 3; k++) angles[k] = pose[k] = pose[k]! + chestAt[k]! - position[thoracic * 3 + k]!
          poseJoints(skeleton, pose, posed, spine, 0, 3)
          for (let k = 0; k < 4; k++) orientation[thoracic * 4 + k] = chest[k]!
          for (let k = 0; k < 3; k++) {
            position[thoracic * 3 + k] = chestAt[k]!
            posed.end[thoracic * 3 + k] = chestAt[3 + k]!
          }
        }
        poseJoints(skeleton, pose, posed, spine, 3, 5)
        if (isLaid && plantLegs(pose, base, posed, flat, pivot, knelt < 0 ? -1 : 1 - knelt) > FITS && share > 0) fit(pose, posed, here, share)
        if (knelt >= 0 && lifts[knelt]! > 0) {
          // the toes behind come up by the shank turning on the knee
          const at = slot[knees[knelt]!]!
          pose[at] = Math.min(max[knees[knelt]! * 3]!, pose[at]! + lifts[knelt]! / shankLength[knelt]! / DEG)
        }
        for (const j of legs) for (let n = 0; n < slotCount[j]!; n++) clamped[slot[j]! + n] = 0
        poseJoints(skeleton, pose, posed, legs, 0, legs.length)
      }
      const c = Math.cos(frame.yaw), s = Math.sin(frame.yaw)
      for (let k = 0; k < 2; k++) {
        const x = footX(k, here, share), z = footZ(k, here, share), j = knees[k]! * 3
        seen[k * 3] = here.x + x * c + z * s
        seen[k * 3 + 1] = here.z - x * s + z * c
        seen[k * 3 + 2] = frame.yaw + turned + (share > 0 ? wrap(feet[k]!.heading - frame.yaw - turned) * share : 0)
        seenKnees[k * 2] = frame.x + position[j]! * c + position[j + 2]! * s
        seenKnees[k * 2 + 1] = frame.z - position[j]! * s + position[j + 2]! * c
      }
      hasSeen = true
    },
    carried(dx, dz) {
      here.x += dx
      here.z += dz
    },
    drop() {
      active = hasSeen = false
      weight = turned = slant = down = rate = still = twist = 0
      knelt = -1
      aside.fill(0)
      shift.fill(0)
      inward.fill(0)
    },
    get turned() {
      return turned
    },
    get slant() {
      return slant
    },
    get active() {
      return active
    },
    get shiftX() {
      return shift[0]!
    },
    get shiftZ() {
      return shift[1]!
    },
  }
}
