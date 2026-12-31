import type { BodySkin } from './body-skin'
import type { Side } from './joints'
import { limbRadiusAt, solveInto } from './planted-kick'
import type { KickerFrame } from './planted-kick'
import { createPose, createPosedSkeleton, lowestSupport, poseJoints, poseSkeleton } from './skeleton'
import type { PosedSkeleton, Skeleton } from './skeleton'
import { createPlantedLegs } from './strike-stoop'

/**
 * The legs of a body kept out of another one lying at its feet (owner: nothing goes through a body): going down to punch somebody on the floor, the knees went 15 cm into who lies there. As a kick keeps the leg it
 * stands on out (`PlantedKick.stoodIn`), both legs here: each foot goes over the floor to where its leg is out, turned on its ball, which takes the knee out over it, and the whole body goes with them for what the
 * legs alone do not give, back up too, off a knee that would come down on who lies there. Solved by damped least squares on those numbers (`LegStance`), from the ones of the frame before.
 */

/** What the stance of a pose is changed by, the body's own frame: the body over the floor (x, z) and up from where it went down to, then of each leg, left first, its foot over the floor (x, z; metres, the body's way apart), its turn on the ball (radians) and how far it is held over the floor (metres). */
export type LegStance = Float64Array
const STANCE = 11
const UP = 2, FOOT = 3, PER_LEG = 4
const LIFT = 3

export type LegsClearConfig = {
  /** The legs are held this far off the skin, metres: the body lying breathes, and its skin is not a sum of cones. */
  readonly gap: number
  /** What a metre of the body's way, a metre of a foot's and a radian of its turn cost, in metres of a leg in the body. */
  readonly body: number
  readonly foot: number
  readonly turn: number
  /** What a metre of a foot off the floor costs: it steps over a limb, and does not stay on it. */
  readonly lift: number
  readonly liftMost: number
  /** What a joint past its range costs, metres for the whole range. */
  readonly range: number
  /** The farthest the body comes back up, metres. */
  readonly upMost: number
  /** The farthest a foot goes, metres, and turns, radians. */
  readonly footMost: number
  readonly turnMost: number
}
export const LEGS_CLEAR_DEFAULTS: LegsClearConfig = { gap: 0.012, body: 0.2, foot: 0.03, turn: 0.008, lift: 0.08, liftMost: 0.2, range: 0.6, upMost: 0.3, footMost: 0.35, turnMost: 0.9 }

/** The points of a leg kept out: along the thigh's lower half and the shank (shares of them), the calf down to `CALF_TO` as thick as it is the widest way. No farther apart: between them the drawn calf came out by up to 2.4 cm, and a forearm lying fits in. */
const THIGH_AT = [0.35, 0.5, 0.6, 0.72, 0.85, 1] as const
const SHANK_AT = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1] as const
const CALF_TO = 0.75
/** The rings of the foot, shares of the way from the heel's to the ball's, and the toes whose tips are (0 the big one). */
const FOOT_RINGS = [0.05, 0.4, 0.7, 0.94] as const
const TOE_TIPS = [0, 2, 4] as const
/** What each of them is moved by to see what it does. */
const PROBE = 0.004
const DAMPING = 1e-6
/** The slope is done with when it gains less than this, the legs still this deep, metres (squared, and metres). */
const STALLED = 1e-5
const LEFT_IN = 0.003
/** Felt for with nothing said of how far each may go, metres and radians; and the ways, the whole of it first. */
const FELT = 0.06
const FELT_TURN = 0.2
const WAYS = [1, -1, 0.5, -0.5] as const

export type LegsClear = {
  /** How deep the legs are in `other` with the body posed as `pose` at `frame`, metres; 0 with `spare` metres between the two. `leg`: of that one alone. */
  depth(pose: Float64Array, stand: boolean, other: BodySkin, frame: KickerFrame, spare?: number, leg?: Side): number
  /** The same of a body already posed. */
  depthOf(posed: PosedSkeleton, other: BodySkin, frame: KickerFrame, leg?: Side): number
  /** The same with the body at each of `frames`, posed once. */
  depths(pose: Float64Array, stand: boolean, other: BodySkin, frames: readonly KickerFrame[], spare?: number): readonly number[]
  /** Takes `stance` nearer to the one that has the legs of `pose` out of `other`, in `passes` steps; `stays`: the body where it is, by the feet alone; `within`: each of its numbers no farther than this from where it is (what a frame gives it); `rest`: the stance it goes back to with nothing in the way, in place of the pose's own; `near`: each of its numbers no farther than this from the one `rest` gives it (a fist is on its way from there). Answers how deep the legs are left, metres. */
  solve(pose: Float64Array, stand: boolean, other: BodySkin, frame: KickerFrame, stance: LegStance, passes: number, stays?: boolean, within?: ArrayLike<number>, rest?: LegStance, near?: ArrayLike<number>): number
  /** Lays `stance` on `pose`. */
  lay(pose: Float64Array, stand: boolean, stance: LegStance): void
}

export const createStance = (): LegStance => new Float64Array(STANCE)

export const createLegsClear = (skeleton: Skeleton, config: LegsClearConfig = LEGS_CLEAR_DEFAULTS): LegsClear => {
  const joint = (id: string): number => skeleton.index.get(id)!
  const { reference } = skeleton
  const { thigh, shank } = skeleton.measures.sections
  const { foot: rings, toes: toeRings } = skeleton.sole
  const legs = (['L', 'R'] as const).map((side) => {
    const [hip, knee, ankle, toes] = [joint(`hip${side}`), joint(`knee${side}`), joint(`ankle${side}`), joint(`toes${side}`)]
    const outward = side === 'L' ? 1 : -1
    return {
      toes,
      ankle,
      /** From joint to joint, the share of the way, the radius. */
      along: [
        ...THIGH_AT.map((u) => [hip, knee, u, limbRadiusAt(thigh, u)] as const),
        ...SHANK_AT.map((u) => [knee, ankle, u, limbRadiusAt(shank, u, u <= CALF_TO ? Math.max : Math.min)] as const),
      ],
      /** Carried by a joint: its place from it in the reference pose, the radius. */
      carried: [
        ...FOOT_RINGS.flatMap((u) => {
          const ring = rings[Math.round(u * (rings.length - 1))]!
          const radius = Math.min(ring.breadth, ring.height) / 2
          return [-1, 1].map((edge) => [ankle, outward * (ring.cx + edge * (ring.breadth / 2 - radius)), ring.cy, ring.z, radius] as const)
        }),
        ...TOE_TIPS.flatMap((k) => toeRings[k]!.map((ring) => [toes, outward * ring.cx, ring.cy, ring.z, ring.height / 2] as const)),
      ],
    }
  })
  const points = legs[0]!.along.length + legs[0]!.carried.length
  /** Of each leg: its points, then its joints' range. */
  const rows = points + 1
  const moved = Int32Array.from(['pelvis', 'hipL', 'kneeL', 'ankleL', 'toesL', 'hipR', 'kneeR', 'ankleR', 'toesR'].map(joint))
  const hips = Int32Array.of(joint('pelvis'), joint('hipL'), joint('hipR'))
  const plantLegs = createPlantedLegs(skeleton)
  const base = createPosedSkeleton(skeleton)
  const planted = createPosedSkeleton(skeleton)
  const now = createPosedSkeleton(skeleton)
  const work = createPose(skeleton)
  const raise = new Float64Array(2)
  const pivot = new Float64Array(2)
  const found = new Float64Array(rows * 2)
  const probed = new Float64Array(rows * 2)
  const jacobian = new Float64Array(rows * 2 * STANCE)
  const normal = new Float64Array(STANCE * STANCE)
  const step = new Float64Array(STANCE)
  const solved = new Float64Array(STANCE)
  const trial = new Float64Array(STANCE)
  const started = new Float64Array(STANCE)
  const hessian = new Float64Array(STANCE * STANCE)
  const downhill = new Float64Array(STANCE)
  const held = new Uint8Array(STANCE)
  const OWN = new Float64Array(STANCE)
  let eased: LegStance = OWN
  const costs = [config.body, config.body, config.body, config.foot, config.foot, config.turn, config.lift, config.foot, config.foot, config.turn, config.lift]
  let volume: BodySkin | null = null
  let place: KickerFrame = { x: 0, y: 0, z: 0, yaw: 0 }
  let c = 1, s = 0
  /** How far the body is drawn under where `now` has it: stood on the floor by its lowest sole (`poseSkeleton`), with both feet held up it comes down on it. */
  let sinks = 0

  const depthAt = (x: number, y: number, z: number, radius: number, gap: number): number =>
    Math.max(0, radius + gap - volume!.distance(place.x + x * c + z * s, place.y + y - sinks, place.z - x * s + z * c, radius + gap))
  /** How deep each point of the leg `k` posed in `posed` is, into `out`; the deepest. */
  const readLeg = (posed: PosedSkeleton, k: number, gap: number, out: Float64Array | null): number => {
    const { along, carried } = legs[k]!
    const { position: p, orientation: q } = posed
    let deepest = 0
    let row = k * rows
    for (let i = 0; i < along.length; i++) {
      const [a, b, u, radius] = along[i]!
      const depth = depthAt(p[a * 3]! + (p[b * 3]! - p[a * 3]!) * u, p[a * 3 + 1]! + (p[b * 3 + 1]! - p[a * 3 + 1]!) * u, p[a * 3 + 2]! + (p[b * 3 + 2]! - p[a * 3 + 2]!) * u, radius, gap)
      if (depth > deepest) deepest = depth
      if (out) out[row++] = depth
    }
    for (let i = 0; i < carried.length; i++) {
      const [j, x, y, z, radius] = carried[i]!
      const qx = q[j * 4]!, qy = q[j * 4 + 1]!, qz = q[j * 4 + 2]!, qw = q[j * 4 + 3]!
      const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x)
      const depth = depthAt(p[j * 3]! + x + qw * tx + qy * tz - qz * ty, p[j * 3 + 1]! + y + qw * ty + qz * tx - qx * tz, p[j * 3 + 2]! + z + qw * tz + qx * ty - qy * tx, radius, gap)
      if (depth > deepest) deepest = depth
      if (out) out[row++] = depth
    }
    return deepest
  }
  const read = (other: BodySkin, frame: KickerFrame): void => {
    volume = other
    place = frame
    c = Math.cos(frame.yaw)
    s = Math.sin(frame.yaw)
    sinks = 0
  }
  /** Lays `stance` on `work`, a copy of the pose in `base`; by which share the worse joint is past its range. */
  const layOn = (pose: Float64Array, stance: LegStance): number => {
    planted.position.set(base.position)
    for (let k = 0; k < 2; k++) {
      const at = legs[k]!.toes * 3, f = FOOT + k * PER_LEG
      planted.position[at] = base.position[at]! + stance[0]! + stance[f]!
      planted.position[at + 1] = base.position[at + 1]! + stance[f + LIFT]!
      planted.position[at + 2] = base.position[at + 2]! + stance[1]! + stance[f + 1]!
      pivot[k] = stance[f + 2]!
    }
    pose[0] = pose[0]! + stance[0]!
    pose[2] = pose[2]! + stance[1]!
    // (stood on the floor by its lowest sole: the pelvis where that left it)
    pose[1] = base.position[hips[0]! * 3 + 1]! - reference[hips[0]! * 3 + 1]! + stance[UP]!
    now.clamped.fill(0)
    poseJoints(skeleton, pose, now, hips, 0, hips.length)
    return plantLegs(pose, planted, now, raise, pivot)
  }
  let stands = true
  const readBase = (pose: Float64Array, stand: boolean): void => {
    stands = stand
    base.clamped.fill(0)
    poseSkeleton(skeleton, pose, base, stand)
    planted.orientation.set(base.orientation)
    planted.angles.set(base.angles)
  }
  /** What `stance` leaves of `pose` (read in `base`) in the other body, into `out`; the deepest. */
  const tryStance = (pose: Float64Array, stance: LegStance, out: Float64Array): number => {
    work.set(pose)
    const over = layOn(work, stance)
    poseJoints(skeleton, work, now, moved, 0, moved.length)
    sinks = stands ? lowestSupport(skeleton, now) : 0
    let deepest = 0
    for (let k = 0; k < 2; k++) {
      deepest = Math.max(deepest, readLeg(now, k, config.gap, out))
      out[k * rows + points] = config.range * Math.max(0, over)
    }
    return deepest
  }
  /** The least a height goes to: a foot to the floor, the body to where it went down to, or lower where it is asked to (`eased`). */
  const leastOf = (k: number): number => (k === UP ? Math.min(0, eased[UP]!) : 0)
  /** The step down from `stance` into `step`: a number that would pass what it may go (`within` of where it started) stops there, and the others make up for it. */
  const stepWithin = (stance: LegStance, from: number, within: ArrayLike<number> | undefined, near: ArrayLike<number> | undefined): void => {
    for (let k = 0; k < STANCE; k++) {
      held[k] = k < from || (from > 0 && (k - FOOT) % PER_LEG === LIFT) ? 1 : 0
      step[k] = 0
    }
    for (let turn = 0; turn < STANCE; turn++) {
      for (let i = 0; i < STANCE; i++) {
        let sum = downhill[i]!
        for (let j = 0; j < STANCE; j++) {
          normal[i * STANCE + j] = held[i] || held[j] ? (i === j ? 1 : 0) : hessian[i * STANCE + j]!
          if (held[j]) sum -= hessian[i * STANCE + j]! * step[j]!
        }
        solved[i] = held[i] ? step[i]! : sum
      }
      solveInto(normal, solved, STANCE)
      let stopped = false
      for (let k = 0; k < STANCE; k++) {
        if (held[k]) continue
        let least = within ? started[k]! - within[k]! - stance[k]! : -Infinity, most = within ? started[k]! + within[k]! - stance[k]! : Infinity
        if (k === UP || k === FOOT + LIFT || k === FOOT + PER_LEG + LIFT) {
          most = Math.min(most, (k === UP ? config.upMost : config.liftMost) - stance[k]!)
          least = Math.min(most, Math.max(least, leastOf(k) - stance[k]!))
        }
        if (near && near[k]! < Infinity) {
          // (nearer to its place than it is, as fast as it may)
          least = Math.min(most, Math.max(least, eased[k]! - near[k]! - stance[k]!))
          most = Math.max(least, Math.min(most, eased[k]! + near[k]! - stance[k]!))
        }
        if (solved[k]! < least || solved[k]! > most) {
          step[k] = solved[k]! < least ? least : most
          held[k] = 1
          stopped = true
        }
      }
      if (stopped) continue
      for (let k = 0; k < STANCE; k++) step[k] = solved[k]!
      return
    }
  }
  let deepest = 0
  let cost = 0
  /** Goes to `trial` (its feet no farther than they go) when it is better; by how much. */
  const take = (pose: Float64Array, stance: LegStance): number => {
    for (let k = 0; k < 2; k++) {
      const f = FOOT + k * PER_LEG
      const far = Math.sqrt(trial[f]! * trial[f]! + trial[f + 1]! * trial[f + 1]!)
      if (far > config.footMost) for (let a = 0; a < 2; a++) trial[f + a] = (trial[f + a]! * config.footMost) / far
      trial[f + 2] = Math.max(-config.turnMost, Math.min(config.turnMost, trial[f + 2]!))
    }
    const deep = tryStance(pose, trial, probed)
    const now = costOf(probed, trial)
    if (now >= cost) return 0
    const gained = cost - now
    stance.set(trial)
    found.set(probed)
    cost = now
    deepest = deep
    return gained
  }
  const feel = (pose: Float64Array, stance: LegStance, from: number, within: ArrayLike<number> | undefined, near: ArrayLike<number> | undefined): number => {
    let best = -1, by = 0, least = cost
    for (let k = from; k < STANCE; k++) {
      if (from > 0 && (k - FOOT) % PER_LEG === LIFT) continue
      for (const way of WAYS) {
        const go = way * (within ? within[k]! : k >= FOOT && (k - FOOT) % PER_LEG === 2 ? FELT_TURN : FELT)
        const to = stance[k]! + go
        if (within && Math.abs(to - started[k]!) > within[k]! + 1e-9) continue
        if (near && Math.abs(to - eased[k]!) > near[k]!) continue
        if (to < leastOf(k) && (k === UP || (k >= FOOT && (k - FOOT) % PER_LEG === LIFT))) continue
        trial.set(stance)
        trial[k] = to
        tryStance(pose, trial, probed)
        const now = costOf(probed, trial)
        if (now >= least) continue
        least = now
        best = k
        by = go
      }
    }
    if (best < 0) return 0
    trial.set(stance)
    trial[best] = trial[best]! + by
    return take(pose, stance)
  }
  const costOf = (out: Float64Array, stance: LegStance): number => {
    let sum = 0
    for (let r = 0; r < out.length; r++) sum += out[r]! * out[r]!
    for (let k = 0; k < STANCE; k++) sum += (costs[k]! * (stance[k]! - eased[k]!)) ** 2
    return sum
  }

  return {
    depth(pose, stand, other, frame, spare = 0, leg) {
      read(other, frame)
      poseSkeleton(skeleton, pose, base, stand)
      return Math.max(leg === 'R' ? 0 : readLeg(base, 0, spare, null), leg === 'L' ? 0 : readLeg(base, 1, spare, null))
    },
    depthOf(posed, other, frame, leg) {
      read(other, frame)
      return Math.max(leg === 'R' ? 0 : readLeg(posed, 0, 0, null), leg === 'L' ? 0 : readLeg(posed, 1, 0, null))
    },
    depths(pose, stand, other, frames, spare = 0) {
      poseSkeleton(skeleton, pose, base, stand)
      return frames.map((frame) => {
        read(other, frame)
        return Math.max(readLeg(base, 0, spare, null), readLeg(base, 1, spare, null))
      })
    },
    solve(pose, stand, other, frame, stance, passes, stays = false, within, rest = OWN, near) {
      eased = rest
      started.set(stance)
      read(other, frame)
      readBase(pose, stand)
      deepest = tryStance(pose, stance, found)
      cost = costOf(found, stance)
      const from = stays ? FOOT : 0
      for (let pass = 0; pass < passes && cost > 1e-9; pass++) {
        // the feet's numbers move one leg each: the two legs are probed together
        jacobian.fill(0)
        for (let col = from; col < FOOT + PER_LEG; col++) {
          trial.set(stance)
          trial[col] = trial[col]! + PROBE
          if (col >= FOOT) trial[col + PER_LEG] = trial[col + PER_LEG]! + PROBE
          tryStance(pose, trial, probed)
          for (let r = 0; r < rows * 2; r++) {
            const slope = (probed[r]! - found[r]!) / PROBE
            if (col < FOOT) jacobian[r * STANCE + col] = slope
            else {
              jacobian[r * STANCE + col] = r < rows ? slope : 0
              jacobian[r * STANCE + col + PER_LEG] = r < rows ? 0 : slope
            }
          }
        }
        for (let i = 0; i < STANCE; i++) {
          for (let j = 0; j < STANCE; j++) {
            let sum = i === j ? costs[i]! ** 2 + DAMPING : 0
            for (let r = 0; r < rows * 2; r++) sum += jacobian[r * STANCE + i]! * jacobian[r * STANCE + j]!
            hessian[i * STANCE + j] = sum
          }
          let sum = -(costs[i]! ** 2) * (stance[i]! - eased[i]!)
          for (let r = 0; r < rows * 2; r++) sum -= jacobian[r * STANCE + i]! * found[r]!
          downhill[i] = sum
        }
        stepWithin(stance, from, within, near)
        // as far along the step as it gets better
        let gained = 0
        for (let share = 1; share > 0.05 && gained === 0; share /= 2) {
          for (let k = 0; k < STANCE; k++) trial[k] = stance[k]! + share * step[k]!
          gained = take(pose, stance)
        }
        // where the skin turns a corner its slope says nothing: one number at a time, as far as it may go, the one that helps the most
        if (gained < STALLED && deepest > config.gap + LEFT_IN) gained = Math.max(gained, feel(pose, stance, from, within, near))
        if (gained < 1e-6) break
      }
      return Math.max(0, deepest - config.gap)
    },
    lay(pose, stand, stance) {
      readBase(pose, stand)
      layOn(pose, stance)
    },
  }
}
