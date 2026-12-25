import { centreOfMass } from './interaction/check'
import { createPose, createPosedSkeleton, poseJoints, poseSkeleton } from './skeleton'
import type { Skeleton } from './skeleton'
import { createPlantedLegs } from './strike-stoop'

/**
 * A fighter's hop back (owner, 2026-12-23: "quando ficar muito próximo nas lutas a pessoa ou agarra ou dá um pulo para trás e continua"): both feet leave the floor together from the guard and
 * land together in it, `distance` metres behind: the knees load, push, a low flight, a landing that gives, and the guard again. Pure, no drawing: the caller moves the body by `placeAt` and
 * draws the pose of `poseAt`, a function of the time alone (any frame rate draws the same hop).
 *
 * The body is driven by its centre of mass, not by its pelvis: in the air it falls with `GRAVITY` and keeps its way over the floor; on the floor its way is a smooth curve with the speeds (and, up
 * and down, the acceleration) of the flight at the takeoff and the landing. The pelvis goes where that centre asks for with the legs as they are, and the legs are solved in closed form
 * (`createPlantedLegs`), each foot on the ball where it stands. Nothing here is measured: the numbers of `BACK_HOP` are CHOSEN, but for gravity.
 */
export const GRAVITY = 9.81

/**
 * Lengths are shares of the hip height and times are for a hip height of `leg` metres: they go with the square root of it (a small body on short legs hops quicker, as a pendulum swings).
 */
export const BACK_HOP = Object.freeze({
  leg: 0.92,
  /** The way of a hop nobody asked a length for, metres (two bodies 0.45 m apart end 0.9 m apart), and the longest a grown body makes, a share of its hip height. */
  distance: 0.45,
  longest: 0.76,
  /** The ages an adult's hop fades between, and what is left of its longest and of its height from the last on. */
  oldFrom: 55,
  oldTo: 80,
  oldShare: 0.68,
  /** Seconds, no shorter than the floor allows (a body cannot drop faster than it falls): the knees load, the push, the flight of the shortest and of the longest hop, the landing gives, the guard comes back. */
  load: 0.22,
  push: 0.14,
  flight: [0.17, 0.25] as readonly [number, number],
  absorb: 0.14,
  recover: 0.27,
  /** How much of the way the centre of mass makes before the feet leave, and after they land; the rest is in the air. */
  before: 0.2,
  after: 0.17,
  /**
   * How far over the guard's the centre of mass is as the feet leave and as they land, shares of the hip height. Low on purpose: the guard's feet are far apart front to back and the body is
   * ahead of them as they land, so a higher one leaves the front knee straight at the takeoff (it snaps) or the back leg short of the floor at the landing.
   */
  takeoff: 0.01,
  landing: -0.02,
  /** The feet's height at the middle of the flight, a share of the hip height, and the least heels up in the air, degrees over the guard's. */
  lift: 0.06,
  heel: 35,
  /** The trunk's lean over the bent knees at the lowest, degrees (the head stays on the other). */
  lean: Object.freeze({ 'pelvis.flexion': 3, 'lumbar.flexion': 3, 'thoracic.flexion': 2, 'neck.flexion': -4, 'head.flexion': -4 }) as Readonly<Record<string, number>>,
  /** The body strikes and defends again from this share of the way from the lowest of the landing to the guard. */
  ready: 0.6,
})
export type BackHopRules = typeof BACK_HOP

/** The times of a hop, seconds from its start: the lowest of the load, the feet off, the feet down, the lowest of the landing, the body ready to strike, and back in the guard. */
export type BackHopTimes = { readonly loaded: number; readonly takeoff: number; readonly landing: number; readonly lowest: number; readonly ready: number; readonly end: number }
export type BackHopPhase = 'load' | 'push' | 'flight' | 'absorb' | 'recover' | 'done'
/** A hop of a body: how far it goes (`distance`: what was asked, no more than the body makes), its times, and the speeds of its centre of mass as the feet leave (up, back) and land (down), m/s. */
export type BackHopPlan = {
  readonly distance: number
  readonly times: BackHopTimes
  readonly up: number
  readonly back: number
  readonly down: number
  /** Its centre of mass over the guard's: the lowest of the load, the takeoff, the landing and the lowest after it, metres. */
  readonly heights: { readonly loaded: number; readonly takeoff: number; readonly landing: number; readonly lowest: number }
  /** The seconds the centre of mass takes to get its speed back before the takeoff, and to lose it after the landing. */
  readonly run: number
  readonly stop: number
}

const clamp01 = (x: number): number => Math.max(0, Math.min(1, x))
const smooth = (x: number): number => {
  const u = clamp01(x)
  return u * u * (3 - 2 * u)
}

type Body = { readonly hipHeight: number; readonly age: number }
/** What age leaves of the hop: all of it to `oldFrom`, `oldShare` from `oldTo` on. */
const vigourOf = (age: number, rules: BackHopRules): number => 1 - (1 - rules.oldShare) * smooth((age - rules.oldFrom) / (rules.oldTo - rules.oldFrom))

/** The longest hop back a body makes, metres: by its legs and its age. */
export const backHopLongestOf = (body: Body, rules: BackHopRules = BACK_HOP): number => rules.longest * body.hipHeight * vigourOf(body.age, rules)

/** The hop of `distance` metres (default `BACK_HOP.distance`) of a body: no longer than it makes (`backHopLongestOf`), nor than `most`, the caller's own limit. */
export const backHopPlanOf = (params: { readonly body: Body; readonly distance?: number; readonly most?: number; readonly rules?: BackHopRules }): BackHopPlan => {
  const { body, rules = BACK_HOP } = params
  const longest = backHopLongestOf(body, rules)
  const distance = Math.max(0, Math.min(params.distance ?? rules.distance, params.most ?? Infinity, longest))
  const L = body.hipHeight
  const pace = Math.sqrt(L / rules.leg)
  const vigour = vigourOf(body.age, rules)
  const flight = pace * (rules.flight[0] + (rules.flight[1] - rules.flight[0]) * (distance / (rules.longest * L)))
  const takeoffHeight = rules.takeoff * L * vigour
  const landingHeight = rules.landing * L * vigour
  const up = (landingHeight - takeoffHeight) / flight + (GRAVITY * flight) / 2
  const down = GRAVITY * flight - up
  const back = (distance * (1 - rules.before - rules.after)) / flight
  const push = rules.push * pace
  const absorb = rules.absorb * pace
  const loaded = rules.load * pace
  const takeoff = loaded + push
  const landing = takeoff + flight
  const lowest = landing + absorb
  const end = lowest + rules.recover * pace
  return {
    distance,
    times: { loaded, takeoff, landing, lowest, ready: lowest + rules.ready * (end - lowest), end },
    up,
    back,
    down,
    // the depth that gives the speed over the push, and that takes the landing's: about half the speed times the time
    heights: { loaded: takeoffHeight - 0.55 * up * push, takeoff: takeoffHeight, landing: landingHeight, lowest: landingHeight - 0.55 * down * absorb },
    // a way of half the speed times the time is a speed that only grows (or only fades): the body never swings back over its feet
    run: back > 0 ? (2 * rules.before * distance) / back : 0,
    stop: back > 0 ? (2 * rules.after * distance) / back : 0,
  }
}

export const backHopPhaseAt = (plan: BackHopPlan, t: number): BackHopPhase => {
  const { loaded, takeoff, landing, lowest, end } = plan.times
  return t < loaded ? 'load' : t < takeoff ? 'push' : t < landing ? 'flight' : t < lowest ? 'absorb' : t < end ? 'recover' : 'done'
}

/** A point of a curve: its place, speed and acceleration. */
type Knot = readonly [number, number, number]
/** The quintic from `a` to `b` in `span` seconds, at `t`. */
const between = (a: Knot, b: Knot, span: number, t: number): number => {
  const u = clamp01(t / span)
  const v0 = a[1] * span, a0 = a[2] * span * span, v1 = b[1] * span, a1 = b[2] * span * span
  const d = b[0] - a[0] - v0 - a0 / 2, dv = v1 - v0 - a0, da = a1 - a0
  return a[0] + u * (v0 + u * (a0 / 2 + u * (10 * d - 4 * dv + da / 2 + u * (-15 * d + 7 * dv - da + u * (6 * d - 3 * dv + da / 2)))))
}

/** Where the centre of mass is at `t`, from where the guard has it: how far up, and how far back (0 to `distance`), metres. */
export const backHopMassAt = (plan: BackHopPlan, t: number): { readonly up: number; readonly back: number } => {
  const { times, heights } = plan
  const { loaded, takeoff, landing, lowest, end } = times
  const push = takeoff - loaded, absorb = lowest - landing
  // the lowest of each bend has the acceleration that turns the body round
  const low: Knot = [heights.loaded, 0, plan.up / push]
  const give: Knot = [heights.lowest, 0, plan.down / absorb]
  const air = t - takeoff
  const up =
    t <= 0 || t >= end ? 0
    : t < loaded ? between([0, 0, 0], low, loaded, t)
    : t < takeoff ? between(low, [heights.takeoff, plan.up, -GRAVITY], push, t - loaded)
    : t < landing ? heights.takeoff + plan.up * air - (GRAVITY * air * air) / 2
    : t < lowest ? between([heights.landing, -plan.down, -GRAVITY], give, absorb, t - landing)
    : between(give, [0, 0, 0], end - lowest, t - lowest)
  const first = (plan.back * plan.run) / 2
  const last = plan.distance - (plan.back * plan.stop) / 2
  const back =
    t < takeoff ? (plan.run > 0 ? between([0, 0, 0], [first, plan.back, 0], plan.run, t - (takeoff - plan.run)) : 0)
    : t < landing ? first + plan.back * air
    : plan.stop > 0 ? between([last, plan.back, 0], [plan.distance, 0, 0], plan.stop, t - landing)
    : plan.distance
  return { up, back }
}

export type BackHop = {
  readonly plan: BackHopPlan
  /** How far back of where it began the body's place is at `t`, metres (0 to `plan.distance`): the place the pose of the same `t` is drawn at, along the body's own back. */
  placeAt(t: number): number
  /** Writes the whole pose of the body at `t` into `out`, to be drawn as it is (`poseSkeleton` with `stand` false: the hop has its own height). */
  poseAt(t: number, out: Float64Array): void
}

/** The pelvis is moved until the centre of mass is this near its place, metres, in at most `MASS_PASSES`. */
const MASS_NEAR = 1e-6
const MASS_PASSES = 12
const DEG = Math.PI / 180

/**
 * The hop of one body from the pose `guard` (the fighting guard as it stands, orthodox or southpaw, `stand` as it is drawn with): the hop begins and ends on it exactly.
 * The arms stay as the guard has them: the caller lays its own over the pose. Made once per hop.
 */
export const createBackHop = (params: { readonly skeleton: Skeleton; readonly guard: Float64Array; readonly distance?: number; readonly most?: number; readonly rules?: BackHopRules; readonly stand?: boolean }): BackHop => {
  const { skeleton, rules = BACK_HOP } = params
  const plan = backHopPlanOf({ body: skeleton.measures, distance: params.distance, most: params.most, rules })
  const { times } = plan
  const L = skeleton.measures.hipHeight
  const joint = (id: string): number => skeleton.index.get(id)!
  const pelvis = joint('pelvis')
  const toes = [joint('toesL') * 3, joint('toesR') * 3] as const
  const hips = Int32Array.of(pelvis, joint('hipL'), joint('hipR'))
  const plantLegs = createPlantedLegs(skeleton)
  const now = createPosedSkeleton(skeleton)
  const base = createPosedSkeleton(skeleton)
  const held = createPose(skeleton)
  held.set(params.guard)
  poseSkeleton(skeleton, held, base, params.stand ?? true)
  // the guard as it is drawn: its root where it stands on its soles, its angles inside their ranges
  held.set(base.angles)
  for (let k = 0; k < 3; k++) held[k] = base.position[pelvis * 3 + k]! - skeleton.reference[pelvis * 3 + k]!
  const feet = toes.map((at) => [base.position[at]!, base.position[at + 1]!, base.position[at + 2]!] as const)
  const rest = new Float64Array(3)
  centreOfMass(skeleton, base, rest)
  const mass = new Float64Array(3)
  const raise = new Float64Array(2)
  const flat = new Float64Array(2)
  const leans = Object.entries(rules.lean).map(([name, degrees]) => {
    const [id, axisName] = name.split('.') as [string, string]
    const j = joint(id)
    return { slot: skeleton.slot[j]! + skeleton.defs[j]!.axes.findIndex((axis) => axis.name === axisName), degrees }
  })
  const flight = times.landing - times.takeoff
  /** How bent over the body is (0 to 1): up with the load, gone as the feet leave, back as the landing gives, gone in the guard. */
  const leanAt = (t: number): number => (t < times.takeoff ? smooth(t / times.loaded) * (1 - smooth((t - times.loaded) / (times.takeoff - times.loaded))) : smooth((t - times.landing) / (times.lowest - times.landing)) * (1 - smooth((t - times.lowest) / (times.end - times.lowest))))
  /** How far the heels are up of their own (0 to 1): from the push to the air, and down as the landing gives. */
  const heelAt = (t: number): number => smooth((t - times.loaded) / (times.takeoff - times.loaded)) * (1 - smooth((t - times.landing) / (times.lowest - times.landing)))

  return {
    plan,
    placeAt: (t) => backHopMassAt(plan, t).back,
    poseAt(t, out) {
      out.set(held)
      if (t <= 0 || t >= times.end) return
      const { up, back } = backHopMassAt(plan, t)
      const lean = leanAt(t)
      for (const { slot, degrees } of leans) out[slot] = out[slot]! + degrees * lean
      const u = clamp01((t - times.takeoff) / flight)
      const gone = plan.distance * smooth(u)
      const lift = rules.lift * L * Math.sin(Math.PI * u)
      // the feet in the frame of the body's place, which goes back with the centre of mass
      toes.forEach((at, k) => {
        base.position[at + 1] = feet[k]![1] + lift
        base.position[at + 2] = feet[k]![2] - gone + back
      })
      raise.fill(rules.heel * DEG * heelAt(t))
      out[1] = out[1]! + up
      for (let pass = 0; pass < MASS_PASSES; pass++) {
        poseJoints(skeleton, out, now, hips, 0, hips.length)
        plantLegs(out, base, now, raise, flat)
        poseSkeleton(skeleton, out, now, false)
        centreOfMass(skeleton, now, mass)
        const x = rest[0]! - mass[0]!, y = rest[1]! + up - mass[1]!, z = rest[2]! - mass[2]!
        if (Math.hypot(x, y, z) < MASS_NEAR) break
        // the pelvis carries most of the mass, the legs under it follow by half
        out[0] = out[0]! + x
        out[1] = out[1]! + y
        out[2] = out[2]! + z
      }
    },
  }
}
