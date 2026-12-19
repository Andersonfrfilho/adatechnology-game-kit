import { createReachSolver } from './interaction/reach'
import type { ReachPoint } from './interaction/reach'
import type { SequenceKey } from './demo-sequences'
import { createPose, createPosedSkeleton, poseSkeleton } from './skeleton'
import type { Skeleton } from './skeleton'

/**
 * Stepping on the spot: a body turns or moves over the floor by steps, its feet planted at world places and the legs solved (inverse kinematics, `createReachSolver`) under
 * every sample, so a foot that stands does not slide: it stays where it was put, or turns on its own ankle (a pivot), until it lifts and steps to the next place.
 *
 * The plan is plain data in the body's starting frame (x to the body's left, z forward, yaw to the left, as the room's `rotation.y`): the pelvis moves by `pelvis` (a shift and a
 * turn, eased from `from` to `to`) and each foot by its `moves` (a step of `by` metres and `turn` radians, lifted `lift` at its middle). The keys hold the legs in the pelvis's own
 * frame (the trunk, the neck and the arms are left to whoever plays them) and `steppingFrameAt` the pelvis's place over the floor at the same time, so the caller turns and moves the
 * body by it.
 *
 * The numbers of `stepTurnOf` and `stepBackOf` are measured on the CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu), trials read with their ASF/AMC reader:
 * - walking 90 degree turns (16_17, 16_18, 16_19, 16_20, 16_27, 16_28, 16_29, 16_30; heading from the hip axis): the heading goes from 10 % to 90 % of the turn in 0.28 to 0.73 s
 *   (median 0.55 s) and the feet make 2 steps inside that window (0 to 3), each foot in the air 0.23 to 0.58 s (median about 0.4 s);
 * - a basketball pivot (78_31, 102_29 "Pivoting"): one foot stays put and turns on the spot while the other steps round it, its swing 0.4 to 0.5 s.
 * So a turn is two steps, one foot pivoting (its ankle held, the foot turning with the pelvis) while the other steps to its place turned, then the other way round, a swing 0.3 to
 * 0.4 s by the angle. A step back is a swing of 0.4 s too.
 */
export type FootMove = {
  readonly foot: 'L' | 'R'
  /** Seconds. */
  readonly from: number
  readonly to: number
  /** Where the foot goes, metres in the starting frame (x left, z forward). */
  readonly by: readonly [number, number]
  /** How far the foot turns about its own ankle, radians (positive to the left). */
  readonly turn: number
  /** How high the foot rises at the middle of the move, metres. */
  readonly lift: number
  /** How high the heel ends off the floor, the foot on its ball (a fighter's back foot), metres; none: flat. */
  readonly heel?: number
}
export type Stepping = {
  readonly duration: number
  /** `rise`: how far the pelvis goes up over the feet (negative: down, a stance on bent knees), metres, eased as the shift; none keeps it at the rest's height. */
  readonly pelvis: {
    readonly from: number
    readonly to: number
    readonly shift: readonly [number, number]
    readonly turn: number
    readonly rise?: number
    /** How far the pelvis already stands up over the feet from the first sample, metres (negative: down; a stance the plan starts in, as a fighter's, where `rise` is eased in). */
    readonly held?: number
  }
  readonly moves: readonly FootMove[]
}

/** Samples a second the legs are solved at; between two samples the keys run on a smooth curve (a foot sags under a millimetre from its place at this rate). */
export const STEPPING_RATE = 30
/** A foot lifts this high at the middle of a swing, metres (declared: the sole clears the floor, CMU walking turns lift the foot 6 to 25 cm; a shuffle is lower). */
export const STEP_LIFT = 0.05
/** Where the turn's first swing ends as a share of its whole (the pelvis is at half its turn then). */
const TURN_SPLIT = 0.5

const smooth = (u: number): number => {
  const c = Math.min(1, Math.max(0, u))
  return c * c * (3 - 2 * c)
}
/** A move's share done at `t`: eased from `from` to `to`; a move with no length (`to <= from`) is made the moment `from` is reached (a foot that starts in its stance). */
const easeOf = (t: number, from: number, to: number): number => (to > from ? smooth((t - from) / (to - from)) : t >= from ? 1 : 0)
const turned = (x: number, z: number, yaw: number): [number, number] => [x * Math.cos(yaw) + z * Math.sin(yaw), -x * Math.sin(yaw) + z * Math.cos(yaw)]

/** The pelvis over the floor at `t`: its shift and its yaw in the starting frame. */
export const steppingFrameAt = (plan: Stepping, t: number): { readonly x: number; readonly z: number; readonly yaw: number } => {
  const u = smooth((t - plan.pelvis.from) / (plan.pelvis.to - plan.pelvis.from))
  return { x: plan.pelvis.shift[0] * u, z: plan.pelvis.shift[1] * u, yaw: plan.pelvis.turn * u }
}

/**
 * A turn of the whole body by `angle` radians (positive to the left, up to 100 degrees: a larger one is turns one after the other): the foot on the side of the turn pivots while
 * the other steps to its place (the stance turned by `angle` about the pelvis) and lands square to the pelvis, then the pivot foot steps to its place while the other pivots in its turn. `hip` is half the distance between
 * the feet (the skeleton's `hipJointSpacing` over 2 is a stance as wide as the hips).
 */
export const stepTurnOf = (angle: number, hip: number): Stepping => {
  const size = Math.min(1, Math.abs(angle) / (Math.PI / 2))
  const swing = 0.3 + 0.1 * size
  const left = angle >= 0
  const pivot: 'L' | 'R' = left ? 'L' : 'R'
  const free: 'L' | 'R' = left ? 'R' : 'L'
  const side = (foot: 'L' | 'R'): number => (foot === 'L' ? hip : -hip)
  // the stance turned about the pelvis: the place each foot goes to, as a step from where it stands
  const goes = (foot: 'L' | 'R'): [number, number] => {
    const [x, z] = turned(side(foot), 0, angle)
    return [x - side(foot), z]
  }
  const first = swing * 2 * TURN_SPLIT
  return {
    duration: swing * 2,
    pelvis: { from: 0, to: swing * 2, shift: [0, 0], turn: angle },
    moves: [
      // the pivot foot turns on its ankle with the pelvis through the first swing, the free foot steps to its place and lands square to the pelvis, turned half the angle
      { foot: pivot, from: 0, to: first, by: [0, 0], turn: angle * TURN_SPLIT, lift: 0 },
      { foot: free, from: 0, to: first, by: goes(free), turn: angle * TURN_SPLIT, lift: STEP_LIFT },
      // then the pivot foot steps to its place turned the rest, and the free foot turns on its ankle with the pelvis
      { foot: pivot, from: first, to: swing * 2, by: goes(pivot), turn: angle * (1 - TURN_SPLIT), lift: STEP_LIFT },
      { foot: free, from: first, to: swing * 2, by: [0, 0], turn: angle * (1 - TURN_SPLIT), lift: 0 },
    ],
  }
}

/**
 * A fighter's stance as the steps from the rest stance (feet side by side, hip width) put the feet, measured on the guard (`fight_guard`, orthodox: the left fist and foot ahead) of
 * the adult male body of 1.76 m, build 1 (`stanceStepsOf` of the test area: the left foot 0.199 m out and 0.150 m ahead, the right 0.021 m in and 0.299 m back, turned 45 degrees out and on its
 * ball 0.059 m, the pelvis 0.069 m down; the ball of the foot 0.136 m ahead of its ankle). The numbers are for that body's `FIGHT_BASE_HIP`; another body's are those by its hip over it (a body's stance scales with its size).
 */
export const FIGHT_BASE = { lead: { out: 0.199, ahead: 0.15, turn: -0.026 }, back: { in: 0.021, behind: 0.299, turn: -0.784, heel: 0.059 }, down: 0.069, ball: 0.136 } as const
/** Half the distance between the feet of the body `FIGHT_BASE` was measured on (the ankles, metres). */
export const FIGHT_BASE_HIP = 0.0851
/** A pivot of a fighter lasts this long at a quarter turn (seconds). Declared, not measured: no fighting pivot is in the body-clips measures or in the CMU trials read (the pivoting trials are
 * a basketball pivot, a swing of 0.4 to 0.5 s, and walking turns of 0.55 s); a boxer's is quicker, the owner asked for 0.3 to 0.4 s a quarter turn and a blow at the side is critical, so the quick end: 0.3 s. */
export const FIGHT_PIVOT_TIME = 0.3
/** The pivot of the least angle takes this much of `FIGHT_PIVOT_TIME`, the rest by the angle (a pivot of a few degrees is no slower than a step's worth). */
const FIGHT_PIVOT_FLOOR = 0.55
/** The largest angle one pivot turns by, degrees (a larger turn is pivots one after the other, as `stepTurnOf`'s). */
export const FIGHT_PIVOT_MAX = 100

/**
 * A fighter's pivot by `angle` radians (positive to the left, up to `FIGHT_PIVOT_MAX` degrees: a larger turn is pivots one after the other): the body turns about the ball of the lead foot, which
 * stays where it is put and turns on it, while the back foot steps round to its place, so the feet end in the same stance (`FIGHT_BASE`, the lead on `lead`'s side, as `fightGuardOf`) turned by
 * `angle`. The feet start in the stance (the plan holds it from its first sample: its legs go with the guard's), not at the rest's. `hip` is half the distance between the feet at rest.
 * The turn takes `FIGHT_PIVOT_TIME` at a quarter turn and less for less.
 */
export const fightPivotOf = (angle: number, hip: number, lead: 'L' | 'R' = 'L'): Stepping => {
  const k = hip / FIGHT_BASE_HIP
  const sign = lead === 'L' ? 1 : -1
  const back: 'L' | 'R' = lead === 'L' ? 'R' : 'L'
  const base = FIGHT_BASE
  // the stance as the rest's feet go to it: each foot's step, its turn and the ankle's place (x to the body's left, z ahead) in the pelvis's frame
  const leadBy: [number, number] = [sign * base.lead.out * k, base.lead.ahead * k]
  const backBy: [number, number] = [-sign * base.back.in * k, -base.back.behind * k]
  const leadTurn = sign * base.lead.turn
  const backTurn = sign * base.back.turn
  const leadAt: [number, number] = [sign * hip + leadBy[0], leadBy[1]]
  const backAt: [number, number] = [-sign * hip + backBy[0], backBy[1]]
  // the ball of the lead foot, ahead of its ankle along its toes
  const [bx, bz] = turned(0, base.ball * k, leadTurn)
  const ball: [number, number] = [leadAt[0] + bx, leadAt[1] + bz]
  // the stance turned by `angle` about the ball: where a point of the body goes, as a step from where it stood
  const goes = (at: readonly [number, number]): [number, number] => {
    const [x, z] = turned(at[0] - ball[0], at[1] - ball[1], angle)
    return [ball[0] + x - at[0], ball[1] + z - at[1]]
  }
  const size = Math.min(1, Math.abs(angle) / (Math.PI / 2))
  const duration = FIGHT_PIVOT_TIME * (FIGHT_PIVOT_FLOOR + (1 - FIGHT_PIVOT_FLOOR) * size)
  return {
    duration,
    pelvis: { from: 0, to: duration, shift: goes([0, 0]), turn: angle, held: -base.down * k },
    moves: [
      // into the stance: no time, the feet are there at the first sample
      { foot: lead, from: 0, to: 0, by: leadBy, turn: leadTurn, lift: 0 },
      { foot: back, from: 0, to: 0, by: backBy, turn: backTurn, lift: 0, heel: base.back.heel * k },
      // the lead foot turns on its ball (its ankle goes round it), the back foot steps round to its place
      { foot: lead, from: 0, to: duration, by: goes(leadAt), turn: angle, lift: 0 },
      { foot: back, from: 0, to: duration, by: goes(backAt), turn: angle, lift: STEP_LIFT },
    ],
  }
}

/**
 * `count` steps straight back (along -z of the starting frame), each `length` metres, then the trailing foot closes up: the feet end side by side, `count * length` behind where they
 * stood, the pelvis with them. The foot on the right goes first (a swing of 0.4 s), the feet pass each other, and the closing swing is 0.3 s: a body backing away from a threat.
 * A negative `length` steps forward the same way (a body closing in on another).
 */
export const stepBackOf = (count: number, length: number): Stepping => {
  const swing = 0.4
  const closing = 0.3
  const moves: FootMove[] = []
  const feet: ('L' | 'R')[] = ['R', 'L']
  const z = { L: 0, R: 0 }
  for (let k = 0; k < count; k++) {
    const foot = feet[k % 2]!
    moves.push({ foot, from: swing * k, to: swing * (k + 1), by: [0, -(k + 1) * length - z[foot]], turn: 0, lift: STEP_LIFT })
    z[foot] = -(k + 1) * length
  }
  // the foot that lags on the way closes up to the one that went farthest
  const trailing = (length >= 0) === (z.L > z.R) ? 'L' : 'R'
  const from = swing * count
  moves.push({ foot: trailing, from, to: from + closing, by: [0, -count * length - z[trailing]], turn: 0, lift: STEP_LIFT })
  const duration = from + closing
  return { duration, pelvis: { from: 0, to: duration, shift: [0, -count * length], turn: 0 }, moves }
}

export type SteppingSolver = {
  /** Samples in the whole plan; `solve(k)` for `k` from 0 to this answers the key at `time(k)`. */
  readonly samples: number
  time(k: number): number
  /** The key `k`: the angles of the legs (and the root), solved from the key before it. */
  solve(k: number): SequenceKey
}

const LEG_SLOTS = (s: 'L' | 'R'): string[] => [`hip${s}.flexion`, `hip${s}.abduction`, `hip${s}.internalRotation`, `knee${s}.flexion`, `ankle${s}.dorsiflexion`, `ankle${s}.inversion`]

/**
 * The legs of a body for `plan`, one key at a time (the caller may spread the samples over frames): each foot's ankle, ball and a point 4 cm to its side are put at the places the
 * plan gives them in the pelvis's frame at that time, the legs solved from the sample before. Keys are in order: `solve(k)` needs `solve(k - 1)` solved before it.
 */
export const steppingSolverOf = (skeleton: Skeleton, plan: Stepping, iterations = 30): SteppingSolver => {
  const ref = (id: string): [number, number, number] => {
    const j = skeleton.index.get(id)!
    return [skeleton.reference[j * 3]!, skeleton.reference[j * 3 + 1]!, skeleton.reference[j * 3 + 2]!]
  }
  const pointsOf = (s: 'L' | 'R'): ReachPoint[] => {
    const ankle = ref(`ankle${s}`)
    return [
      { joint: `ankle${s}`, at: ankle },
      { joint: `ankle${s}`, at: ref(`toes${s}`) },
      { joint: `ankle${s}`, at: [ankle[0] + (s === 'L' ? 0.04 : -0.04), ankle[1], ankle[2]] },
    ]
  }
  // a pelvis that goes up or down is a point of the root held at its height (the body stands on its sole, so the knees bend under it)
  const root = skeleton.defs[0]!.id
  const points = [...pointsOf('L'), ...pointsOf('R'), ...(plan.pelvis.rise || plan.pelvis.held ? [{ joint: root, at: ref(root) }] : [])]
  const solver = createReachSolver(skeleton, [...LEG_SLOTS('L'), ...LEG_SLOTS('R')], points)
  const pose = createPose(skeleton)
  const rest = createPose(skeleton)
  const posed = createPosedSkeleton(skeleton)
  const start = new Float64Array(points.length * 3)
  solver.pointsOf(pose, start)
  const targets = new Float64Array(points.length * 3)
  // the ankle and the ball hold the foot; the point to its side, less
  const weights = Float64Array.from(points.map((_, k) => (k % 3 === 2 ? 0.3 : 1)))
  const samples = Math.max(2, Math.ceil(plan.duration * STEPPING_RATE))
  const names: string[] = []
  for (const side of ['L', 'R'] as const) for (const name of LEG_SLOTS(side)) names.push(name)
  const slots = Array.from(solver.slots)
  const time = (k: number): number => (k / samples) * plan.duration
  return {
    samples,
    time,
    solve(k) {
      const t = time(k)
      const frame = steppingFrameAt(plan, t)
      for (let foot = 0; foot < 2; foot++) {
        const side = foot === 0 ? 'L' : 'R'
        let dx = 0
        let dz = 0
        let yaw = 0
        let lift = 0
        let heel = 0
        for (const move of plan.moves) {
          if (move.foot !== side) continue
          const u = easeOf(t, move.from, move.to)
          dx += move.by[0] * u
          dz += move.by[1] * u
          yaw += move.turn * u
          heel += (move.heel ?? 0) * u
          if (t > move.from && t < move.to) lift = Math.max(lift, move.lift * Math.sin((Math.PI * (t - move.from)) / (move.to - move.from)))
        }
        const anchor = foot * 9
        for (let p = 0; p < 3; p++) {
          const o = anchor + p * 3
          // the point turned about the ankle by the foot's yaw, the ankle moved by the step, then the world into the pelvis's frame: minus its shift, turned back by its yaw
          const [rx, rz] = turned(start[o]! - start[anchor]!, start[o + 2]! - start[anchor + 2]!, yaw)
          const [lx, lz] = turned(start[anchor]! + dx + rx - frame.x, start[anchor + 2]! + dz + rz - frame.z, -frame.yaw)
          targets[o] = lx
          // the heel up: the ankle and the point at its side rise, the ball stays
          targets[o + 1] = start[o + 1]! + lift + (p === 1 ? 0 : heel)
          targets[o + 2] = lz
        }
      }
      if (plan.pelvis.rise || plan.pelvis.held) {
        targets[18] = start[18]!
        targets[19] = start[19]! + (plan.pelvis.held ?? 0) + (plan.pelvis.rise ?? 0) * smooth((t - plan.pelvis.from) / (plan.pelvis.to - plan.pelvis.from))
        targets[20] = start[20]!
      }
      solver.solve(pose, targets, weights, rest, undefined, iterations)
      poseSkeleton(skeleton, pose, posed)
      const angles: Record<string, number> = {}
      slots.forEach((slot, i) => {
        const value = posed.angles[slot]!
        pose[slot] = value
        if (Math.abs(value) > 1e-6) angles[names[i]!] = Math.round(value * 1e4) / 1e4
      })
      return { t, angles, root: [0, posed.angles[1]!, 0] }
    },
  }
}

/** All the keys of `plan` for a body, solved at once. */
export const steppingKeysOf = (skeleton: Skeleton, plan: Stepping, iterations?: number): SequenceKey[] => {
  const solver = steppingSolverOf(skeleton, plan, iterations)
  const keys: SequenceKey[] = []
  for (let k = 0; k <= solver.samples; k++) keys.push(solver.solve(k))
  return keys
}
