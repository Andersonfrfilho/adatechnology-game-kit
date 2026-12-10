/**
 * How the body gets a hand to a point (owner, 2026-12-08; CLAUDE.md §17: one path for every hand interaction, a control worked, a drawer pulled, a thing taken off a shelf or
 * the floor, an arrow picked up): from where the point is against the reach of the arm from the shoulder standing. Far, the body steps up until the point is an arm's bend
 * before the working shoulder (beside the front foot for a thing on the floor); low, it squats as deep as the point needs, the hips down and the trunk over the knees, which
 * takes the shoulder down and forward (`squatShoulder` of game-contracts; nothing for a thing at table height, a bend at the knee, the deepest squat for the floor); high, it rises on its toes;
 * out of reach even so (far above the head) the hand does not go and the player is told why.
 *
 * `planReach` decides once, from the shoulder standing; `createReachBody` walks the body there, and `createReachPosture` carries it down and up at a body's own pace, so the
 * stand-up after a low take is a phase of its own and never a snap. The body that draws the squat (the avatar of game-characters-three) turns its joints by the same
 * `BODY_SQUAT`, and its test measures the shoulder where `squatShoulder` puts it: the hand the plan sends to the point gets there.
 */
import { squatShoulder } from '@adatechnology/game-contracts'

import type { Vec3Tuple } from './hand-math'
import { standWithRoom } from './reach-room'
import type { ReachRoom, ReachStand } from './reach-room'

export const REACH = {
  /** Shoulder to the middle of the palm, metres, as far as the body's arm goes: the avatar's upper arm and forearm short of straight (`ARM_REACH.slack`) and the palm. */
  arm: 0.57,
  /** How far before the working shoulder, on the floor, the point is once the body stepped up to it: an arm's bend, beside the front foot for a thing on the floor. */
  standOff: 0.35,
  /** The same for a point above the shoulder: the body stands close under a high shelf, the arm up rather than out. */
  standOffHigh: 0.25,
  /**
   * How far before the shoulder squatted, on the floor, a low point stays: a squat carries the shoulder (and the eyes) forward, and measured from the standing one the point
   * would end under the chest and behind the eyes, where the eye cannot see the hand take it.
   */
  standOffSquatted: 0.2,
  /** How far the body rises on its toes, metres (a heel raise). */
  tiptoe: 0.1,
  /** How much of the posture's last step the body may not have drawn yet for it to be there, metres of the shoulder (the avatar's `POSED_HIP`). */
  undrawn: 0.003,
} as const

/** Why the hand does not go: the point is above what the arm reaches stretched on tiptoe, or no stand round it leaves the squatting body room (`reach-room.ts`). */
export type ReachRefusal = 'too_high' | 'no_room'

export interface ReachPlan {
  readonly ok: boolean
  readonly reason: ReachRefusal | null
  /** How deep the body squats for it, 0 standing to 1 the deepest. */
  readonly crouch: number
  /** How far the body rises on its toes for it, metres. */
  readonly rise: number
}

export interface ReachInput {
  /** The shoulder of the hand that goes, with the body standing, world space. */
  readonly shoulder: Vec3Tuple
  /** The point the hand goes to, world space. */
  readonly at: Vec3Tuple
}

const shoulderMove: [number, number] = [0, 0]

/**
 * How far before the working shoulder standing, on the floor, the point is once the body stepped up to it: closer under one above the shoulder; for one the body squats to, far
 * enough that it is still `standOffSquatted` before the shoulder the squat carries forward (the squat for that distance, found by a few rounds of the plan).
 */
export function reachStandOff(shoulderY: number, pointY: number): number {
  if (pointY > shoulderY) return REACH.standOffHigh
  let standOff: number = REACH.standOff
  for (let round = 0; round < 4; round++) {
    const up = pointY - shoulderY
    // no squat for a point the arm gets to standing (`planReach`)
    const ahead = Math.hypot(standOff, up) <= REACH.arm ? 0 : squatShoulder(squatFor(standOff, up), shoulderMove)[1]
    standOff = Math.max(REACH.standOff, REACH.standOffSquatted + ahead)
  }
  return standOff
}

/** How far the hand is short of the point with the body squatted `crouch` deep, the point `flat` ahead of the standing shoulder and `up` above it, metres. */
const shortAt = (flat: number, up: number, crouch: number): number => {
  const [down, forward] = squatShoulder(crouch, shoulderMove)
  return Math.hypot(flat - forward, up + down) - REACH.arm
}

/** The shallowest squat that gets the hand to the point (bisection over the depths that get it nearer; the deepest when none gets it all the way). */
function squatFor(flat: number, up: number): number {
  if (shortAt(flat, up, 1) > 0) return 1
  let low = 0
  let high = 1
  for (let k = 0; k < 24; k++) {
    const middle = (low + high) / 2
    if (shortAt(flat, up, middle) > 0) low = middle
    else high = middle
  }
  return high
}

/** The body for a point: how deep it squats or how far it rises, or why the hand cannot get there. */
export function planReach(input: ReachInput): ReachPlan {
  const { shoulder, at } = input
  // the body steps up to a far point: the point ends no farther before the shoulder on the floor than the body stands from it
  const flat = Math.min(Math.hypot(at[0] - shoulder[0], at[2] - shoulder[2]), reachStandOff(shoulder[1], at[1]))
  const up = at[1] - shoulder[1]
  const short = Math.hypot(flat, up) - REACH.arm
  if (short <= 0) return { ok: true, reason: null, crouch: 0, rise: 0 }
  if (up > 0) return short > REACH.tiptoe ? { ok: false, reason: 'too_high', crouch: 0, rise: 0 } : { ok: true, reason: null, crouch: 0, rise: REACH.tiptoe }
  return { ok: true, reason: null, crouch: squatFor(flat, up), rise: 0 }
}

/** Seconds a body takes down to its deepest squat, and back up from it: getting up is slower than going down. */
export const REACH_POSTURE_SECONDS = { down: 0.4, up: 0.55 } as const

/**
 * How long a body that went down for a thing (squatted; never one up on its toes) waits in that posture after the reach is over before it stands back up, seconds, and how far from where it
 * stood it may walk meanwhile, metres: another thing taken in that time, nearby and at a like height, is taken from the same posture, the hand alone going (a body that stood up
 * and squatted again for every thing on the floor is not a body); a thing at another height asks the posture it needs (`plan`), from the one it keeps.
 */
export const REACH_LINGER = { seconds: 0.8, walk: 0.15 } as const

export interface ReachPosture {
  /** How deep the body is squatted now, 0..1. */
  readonly crouch: number
  /** How far it is risen on its toes now, metres. */
  readonly rise: number
  /** Where the body goes: the plan's squat and rise at `weight` (0 `from` the posture kept, or standing without one; 1 the whole plan). */
  aim(plan: ReachPlan | null, weight: number, from?: ReachPlan | null): void
  /** Moves the body toward where it goes, no faster than a body does (`REACH_POSTURE_SECONDS`), easing in and out. */
  step(dt: number): void
  /** True when the body is where it goes. */
  readonly settled: boolean
}

/** The body going to and from the posture a reach asks for, at its own pace: a squat eases down, and the stand-up after is a phase of its own. */
export function createReachPosture(): ReachPosture {
  let crouch = 0
  let rise = 0
  let crouchTo = 0
  let riseTo = 0
  /** Moves `now` toward `to` by at most `rate * dt`, slowing over the last 15% (no jolt at either end). */
  const toward = (now: number, to: number, rate: number, dt: number): number => {
    const gap = to - now
    const most = rate * dt * Math.min(1, 0.25 + Math.abs(gap) / 0.15)
    return Math.abs(gap) <= most ? to : now + Math.sign(gap) * most
  }
  return {
    get crouch() {
      return crouch
    },
    get rise() {
      return rise
    },
    get settled() {
      return crouch === crouchTo && rise === riseTo
    },
    aim(plan, weight, from) {
      const k = Math.min(1, Math.max(0, weight))
      const [crouch0, rise0] = from ? [from.crouch, from.rise] : [0, 0]
      crouchTo = plan ? crouch0 + (plan.crouch - crouch0) * k : crouch0
      riseTo = plan ? rise0 + (plan.rise - rise0) * k : rise0
    },
    step(dt) {
      crouch = toward(crouch, crouchTo, 1 / (crouchTo > crouch ? REACH_POSTURE_SECONDS.down : REACH_POSTURE_SECONDS.up), dt)
      rise = toward(rise, riseTo, REACH.tiptoe / (riseTo > rise ? REACH_POSTURE_SECONDS.down : REACH_POSTURE_SECONDS.up), dt)
    },
  }
}

/** The body a reach moves: where it stands, a step, a turn and its posture. */
export interface ReachBodyPort {
  /** Where the body's middle stands, metres on the floor (x, z). */
  at(): readonly [number, number]
  /** Steps by (dx, dz) metres, stopped by what is in the way. */
  moveBy(dx: number, dz: number): void
  /** Turns the head and the body a share `k` (0..1) of the way toward the point. */
  face(point: Vec3Tuple, k: number): void
  /**
   * Nods the head a share `k` of the way to the point, up or down only (the body keeps its facing): the eye on the hand at work. Null, back to where it looked before; true while
   * the head is still on its way back. Without it the head keeps its pitch.
   */
  look?(point: Vec3Tuple | null, k: number): boolean
  /** The body's posture, every step while it changes: how deep it squats (0 standing to 1 the deepest) and how far it is risen on its toes (metres). */
  posture?(crouch: number, rise: number): void
  /** The body as drawn has come to the posture it was told (a body that eases its joints after it draws it later); without it, at once. */
  posed?(): boolean
  /** Which way the body faces now (facing (-sin, -cos)); with `room`, the reach keeps the squatting body out of what is solid. */
  yaw?(): number
  /** What is solid round the body (walls, fixed pieces), or null where nothing is known. */
  room?(): ReachRoom | null
}

export interface ReachBody {
  /** Plans a reach from the working shoulder as it is now (a body still squatted from the last one is measured as it will stand); starts the walk up to the point. */
  plan(shoulder: Vec3Tuple, at: Vec3Tuple): ReachPlan
  /** Steps the body up to the point until it is `REACH.standOff` before the working shoulder, turning it so the point is ahead of that shoulder; true once there (or in the way, or walked too long). */
  approach(dt: number, at: Vec3Tuple, shoulder: Vec3Tuple | null): boolean
  /** The body has stepped up to the point. */
  readonly there: boolean
  /** How much of the plan's posture the body takes now (0 standing, 1 all of it). */
  aim(weight: number): void
  /** Moves the posture on, at a body's pace, and tells the body. */
  step(dt: number): void
  /** The posture is where it goes. */
  readonly settled: boolean
  /** The reach is over: the body stands back up at its own pace (`step` goes on moving it), after `REACH_LINGER` for another reach to take from the same posture. */
  release(): void
  readonly crouch: number
  readonly rise: number
}

/** How fast the body steps up to a point, m/s; the longest walk, seconds; how fast it turns to it, per second. */
const STEP_SPEED = 2.5
const MAX_WALK_SECONDS = 1.5
const TURN_RATE = 8

/** The body of a reach (every hand interaction, CLAUDE.md §17): the steps up to the point, the turn to it, and the squat or the tiptoe, at a body's pace. */
export function createReachBody(port: ReachBodyPort | undefined): ReachBody {
  const posture = createReachPosture()
  let plan: ReachPlan | null = null
  let standOff: number = REACH.standOff
  let walked = 0
  let there = false
  const facing: [number, number, number] = [0, 0, 0]
  // the point itself, for the head's nod (`facing` is the one ahead of the working shoulder, for the turn)
  const aimed: [number, number, number] = [0, 0, 0]
  let looked = false
  // how far the posture's last step moved the shoulder, metres: the body draws a step after it is taken, so that much of the posture is not drawn yet (`settled`)
  let undrawn = 0
  // the stand the body walks to when the plain one leaves the squat no room (side-on to a wall): null, straight at the point
  let stand: ReachStand | null = null
  // the posture the last reach left the body in, held for `REACH_LINGER` before it stands up, and where it stood then
  let kept: ReachPlan | null = null
  let linger = 0
  const lingerAt: [number, number] = [0, 0]
  const roomy = (shoulder: Vec3Tuple, at: Vec3Tuple, next: ReachPlan): ReachStand | null | 'none' => {
    const room = next.ok && next.crouch > 0 && port?.yaw ? port.room?.() : null
    if (!room || !port?.yaw) return null
    const [x, z] = port.at()
    return standWithRoom({ room, at, shoulder, from: { x, z, yaw: port.yaw() }, standOff, crouch: next.crouch, arm: REACH.arm, crouchFor: (off) => squatFor(off, at[1] - shoulder[1]) })
  }
  /** Steps to the stand that leaves the body room and turns to its facing; true once there (or in the way, or walked too long). */
  const toStand = (dt: number, body: ReachBodyPort, to: ReachStand): boolean => {
    const [x, z] = body.at()
    facing[0] = x - Math.sin(to.yaw) * 4
    facing[1] = aimed[1]
    facing[2] = z - Math.cos(to.yaw) * 4
    body.face(facing, Math.min(1, dt * TURN_RATE))
    const dx = to.x - x
    const dz = to.z - z
    const d = Math.hypot(dx, dz)
    const turned = Math.abs(Math.atan2(Math.sin(to.yaw - (body.yaw?.() ?? to.yaw)), Math.cos(to.yaw - (body.yaw?.() ?? to.yaw)))) < 0.05
    if ((d <= 0.03 && turned) || walked > MAX_WALK_SECONDS) return (there = true)
    walked += dt
    if (d <= 0.03) return false
    const go = Math.min(d, STEP_SPEED * dt)
    body.moveBy((dx / d) * go, (dz / d) * go)
    const [x1, z1] = body.at()
    if (d - Math.hypot(to.x - x1, to.z - z1) < go * 0.2) there = true
    return there
  }
  return {
    plan(shoulder, at) {
      const standing: Vec3Tuple = [shoulder[0], shoulder[1] + squatShoulder(posture.crouch, shoulderMove)[0] - posture.rise, shoulder[2]]
      let next = planReach({ shoulder: standing, at })
      standOff = reachStandOff(standing[1], at[1])
      const found = roomy(standing, at, next)
      if (found === 'none') next = { ok: false, reason: 'no_room', crouch: 0, rise: 0 }
      stand = found === 'none' ? null : found
      if (stand?.crouch !== undefined) next = { ...next, crouch: stand.crouch }
      // another reach while the body holds the last one's posture (that reach still on, or after it for `REACH_LINGER`) is made from it and comes back to it, never up and
      // down again; a body already standing up holds nothing: the posture eases on from where it is and the reach ends standing, never back in a half squat it was passing
      const held = plan !== null || linger > 0
      plan = next.ok ? next : null
      if (next.ok) {
        linger = 0
        kept = held && (posture.crouch > 0.01 || posture.rise > 0.005) ? { ok: true, reason: null, crouch: posture.crouch, rise: posture.rise } : null
      }
      walked = 0
      there = !port
      return next
    },
    approach(dt, at, shoulder) {
      aimed[0] = at[0]
      aimed[1] = at[1]
      aimed[2] = at[2]
      if (there || !port) return (there = true)
      if (stand) return toStand(dt, port, stand)
      const [x, z] = port.at()
      // the body turns so the point is ahead of the working shoulder, not of its middle: the hand goes straight to it, beside the front foot
      const sx = shoulder ? shoulder[0] - x : 0
      const sz = shoulder ? shoulder[2] - z : 0
      facing[0] = at[0] - sx
      facing[1] = at[1]
      facing[2] = at[2] - sz
      port.face(facing, Math.min(1, dt * TURN_RATE))
      const dx = at[0] - (x + sx)
      const dz = at[2] - (z + sz)
      const d = Math.hypot(dx, dz)
      if (d <= standOff + 0.03 || walked > MAX_WALK_SECONDS) return (there = true)
      const go = Math.min(d - standOff, STEP_SPEED * dt)
      if (go < 1e-4) return false
      port.moveBy((dx / d) * go, (dz / d) * go)
      const [x1, z1] = port.at()
      walked += dt
      // something in the way (the step slid along it and got no nearer): the hand goes from here
      if (d - Math.hypot(at[0] - (x1 + sx), at[2] - (z1 + sz)) < go * 0.2) there = true
      return there
    },
    get there() {
      return there
    },
    aim(weight) {
      if (linger > 0) return
      posture.aim(plan, weight, kept)
    },
    step(dt) {
      if (linger > 0) {
        const [x, z] = port?.at() ?? lingerAt
        linger = Math.hypot(x - lingerAt[0], z - lingerAt[1]) > REACH_LINGER.walk ? 0 : Math.max(0, linger - dt)
        if (linger === 0) {
          kept = null
          posture.aim(null, 0)
        }
      }
      // the head nods to the point while the body is at it (squatted over a thing on the floor, the eye sees the hand take it), and back up as the body stands
      const at = plan && there
      if (at) looked = true
      if (looked && !port?.look?.(at ? aimed : null, Math.min(1, dt * TURN_RATE)) && !at) looked = false
      undrawn = 0
      if (posture.settled) return
      const down = squatShoulder(posture.crouch, shoulderMove)[0] - posture.rise
      posture.step(dt)
      undrawn = Math.abs(squatShoulder(posture.crouch, shoulderMove)[0] - posture.rise - down)
      port?.posture?.(posture.crouch, posture.rise)
    },
    // the drawn body, not only the posture asked: a body still easing down carries the shoulder (and the hand reaching from it) on down after the posture is there. Nor
    // a last step of the posture the body has not drawn yet (`posed` reads the frame before it): a hand closed on an arrow with the hips 13 mm over where they came to
    get settled() {
      return posture.settled && undrawn <= REACH.undrawn && (port?.posed?.() ?? true)
    },
    release() {
      const held: ReachPlan | null = plan ? { ok: true, reason: null, crouch: posture.crouch, rise: posture.rise } : null
      plan = null
      stand = null
      there = false
      if (linger > 0) return
      // only a body that went down waits so: one up on its toes for a high thing comes down off them at once, a held tiptoe being no rest for the next take
      if (held && held.crouch > 0.01) {
        kept = held
        linger = REACH_LINGER.seconds
        const [x, z] = port?.at() ?? lingerAt
        lingerAt[0] = x
        lingerAt[1] = z
        return
      }
      kept = null
      posture.aim(null, 0)
    },
    get crouch() {
      return posture.crouch
    },
    get rise() {
      return posture.rise
    },
  }
}
