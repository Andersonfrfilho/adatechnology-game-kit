import { createReachSolver } from './interaction/reach'
import type { ReachPoint } from './interaction/reach'
import type { SequenceKey } from './demo-sequences'
import { createPose, createPosedSkeleton, poseSkeleton, poseSlot } from './skeleton'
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
  /**
   * What the foot turns about: its ankle (none, the default) or the ball of the foot (`'ball'`: a foot pivoting on its toes, the ball where it stands and the heel going round it in an arc).
   * With `'ball'`, `by` is where the ball goes, not the ankle. A foot's moves are taken in the order they are listed.
   */
  readonly about?: 'ball'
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
    /** The pelvis's own angles held through the plan, degrees by `pelvis.<axis>` (a stance's tilt and twist, as a fighter's guard has them); none: square. */
    readonly angles?: Readonly<Record<string, number>>
  }
  readonly moves: readonly FootMove[]
  /** Samples a second the legs are solved at; none: `STEPPING_RATE` (a quick plan whose feet land and lift within a tenth of a second needs more, or the keys smear the planted foot). */
  readonly rate?: number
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
/**
 * How far along the floor the ball of a foot is from its ankle with the heel `up` metres over a ball that stays, as a share of how far it is with the foot flat (`flat` metres along the floor,
 * `drop` metres below the ankle): the foot tips about the ball, so the ball comes nearer the ankle.
 */
const tippedReach = (flat: number, drop: number, up: number): number => {
  if (up <= 0) return 1
  const reach = Math.hypot(flat, drop)
  return Math.sqrt(Math.max(0, reach * reach - (drop + up) * (drop + up))) / flat
}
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
 * ball 0.059 m, the pelvis 0.069 m down; the ball of the foot 0.136 m ahead of its ankle and 0.058 m below it). The numbers are for that body's `FIGHT_BASE_HIP`; another body's are those by its hip over it (a body's stance scales with its size).
 */
export const FIGHT_BASE = {
  lead: { out: 0.199, ahead: 0.15, turn: -0.026 },
  back: { in: 0.021, behind: 0.299, turn: -0.784, heel: 0.059 },
  down: 0.069,
  ball: 0.136,
  /** How far the ball of the foot is below the ankle with the foot flat (metres): a foot on its ball tips about it (`tippedReach`). */
  ballDrop: 0.058,
  /** The guard's pelvis, degrees (the clip's own: tipped forward 3.4, turned 7 to the side of the back foot). */
  pelvis: { flexion: 3.4, twist: -7 },
} as const
/** Half the distance between the feet of the body `FIGHT_BASE` was measured on (the ankles, metres). */
export const FIGHT_BASE_HIP = 0.0851
/**
 * A pivot of a fighter lasts this long at a quarter turn (seconds). Declared, not measured: no fighting pivot is in the body-clips measures (`tools/body-clips` measures the strikes only),
 * in the numbers ported to the kit or in the CMU trials read (the pivoting trials are a basketball pivot, a swing of 0.4 to 0.5 s, and walking turns of 0.55 s); a boxer's is quicker, the
 * owner asked for 0.3 to 0.4 s a quarter turn and a blow at the side is critical, so the quick end: 0.3 s.
 */
export const FIGHT_PIVOT_TIME = 0.3
/** The pivot of the least angle takes this much of `FIGHT_PIVOT_TIME`, the rest by the angle (a pivot of a few degrees is no slower than a step's worth). */
const FIGHT_PIVOT_FLOOR = 0.55
/** The largest angle one pivot turns by, degrees (a larger turn is pivots one after the other, as `stepTurnOf`'s). */
export const FIGHT_PIVOT_MAX = 100
/** Where the back foot's step of a pivot ends and the lead foot's begins, as a share of the pivot (each foot is planted on its ball while the other steps). */
const PIVOT_SPLIT = 0.5
/** A pivot's legs are solved at this many samples a second: each foot is planted for 0.1 to 0.15 s, and at `STEPPING_RATE` the curve through the keys slides it a centimetre and a half where the other lands. */
const FIGHT_PIVOT_RATE = 60

/**
 * A fighter's pivot by `angle` radians (positive to the left, up to `FIGHT_PIVOT_MAX` degrees: a larger turn is pivots one after the other): the body turns about the middle of its base (the
 * point halfway between the balls of its feet), so the pelvis stays nearly where it is (it moves by that point's distance from it, 6 cm on the measured body, times the chord of the angle: 8.5 cm
 * at a quarter turn) and the feet end in the same stance (`FIGHT_BASE`, the lead on `lead`'s side, as `fightGuardOf`) turned by `angle`, the same distance from an opponent it turns to.
 * The feet change places one at a time: one foot steps round while the other pivots on its ball (the ball where it stands, the heel going round it in an arc: `about: 'ball'`), then the
 * other way round; turning to the lead's side the back foot steps first, to the back foot's side the lead does (the stepping foot never crosses behind the planted one). The feet start in the stance (the plan holds it from its first sample:
 * its legs go with the guard's), not at the rest's. `hip` is half the distance between the feet at rest. The turn takes `FIGHT_PIVOT_TIME` at a quarter turn and less for less.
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
  // the ball of each foot, ahead of its ankle along its toes (the back foot's nearer: it is on its ball, the heel up)
  const ballOf = (at: readonly [number, number], turn: number, heel: number): [number, number] => {
    const [x, z] = turned(0, base.ball * k * tippedReach(base.ball * k, base.ballDrop * k, heel), turn)
    return [at[0] + x, at[1] + z]
  }
  const leadBall = ballOf([sign * hip + leadBy[0], leadBy[1]], leadTurn, 0)
  const backBall = ballOf([-sign * hip + backBy[0], backBy[1]], backTurn, base.back.heel * k)
  // the stance turned by `angle` about the middle of the base: where a point of the body goes, as a step from where it stood
  const centre: [number, number] = [(leadBall[0] + backBall[0]) / 2, (leadBall[1] + backBall[1]) / 2]
  const goes = (at: readonly [number, number]): [number, number] => {
    const [x, z] = turned(at[0] - centre[0], at[1] - centre[1], angle)
    return [centre[0] + x - at[0], centre[1] + z - at[1]]
  }
  const size = Math.min(1, Math.abs(angle) / (Math.PI / 2))
  const duration = FIGHT_PIVOT_TIME * (FIGHT_PIVOT_FLOOR + (1 - FIGHT_PIVOT_FLOOR) * size)
  const split = duration * PIVOT_SPLIT
  // turning to the side of the lead, the back foot steps first (round behind the lead foot it turns on); turning to the side of the back foot, the lead steps first, so the foot that steps
  // never crosses behind the one it turns on (the hip that stands would have to turn past its reach, and the ball it stands on would slide)
  const first: 'L' | 'R' = Math.sign(angle) === sign ? back : lead
  const other: 'L' | 'R' = first === lead ? back : lead
  const stepThenPivot = (stepping: 'L' | 'R', standing: 'L' | 'R', from: number, to: number, by: [number, number], turn: number): FootMove[] => [
    { foot: stepping, from, to, by, turn, lift: STEP_LIFT, about: 'ball' },
    { foot: standing, from, to, by: [0, 0], turn, lift: 0, about: 'ball' },
  ]
  return {
    duration,
    rate: FIGHT_PIVOT_RATE,
    pelvis: { from: 0, to: duration, shift: goes([0, 0]), turn: angle, held: -base.down * k, angles: { 'pelvis.flexion': base.pelvis.flexion, 'pelvis.twist': sign * base.pelvis.twist } },
    moves: [
      // into the stance: no time, the feet are there at the first sample
      { foot: lead, from: 0, to: 0, by: leadBy, turn: leadTurn, lift: 0 },
      { foot: back, from: 0, to: 0, by: backBy, turn: backTurn, lift: 0, heel: base.back.heel * k },
      // the first foot steps round to its place (its ball where the turned stance has it) while the other turns on its ball, then the other way round
      ...stepThenPivot(first, other, 0, split, goes(first === lead ? leadBall : backBall), angle * PIVOT_SPLIT),
      ...stepThenPivot(other, first, split, duration, goes(other === lead ? leadBall : backBall), angle * (1 - PIVOT_SPLIT)),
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

/**
 * A step out to the side (`side` +1 to the body's left, -1 to its right) of `length` metres, out of the line of a kick (owner, 2026-12-19: "esquiva saindo para o lado"): the foot on that side
 * goes first, quick (0.3 s), the other follows it to the same width (0.25 s), the pelvis with them. Declared: a slip is the quickest step a fighter makes, shorter than a step back's 0.4 s swing.
 */
export const stepAsideOf = (side: 1 | -1, length: number): Stepping => {
  const first = 0.3
  const follow = 0.25
  const lead: 'L' | 'R' = side > 0 ? 'L' : 'R'
  const trail: 'L' | 'R' = side > 0 ? 'R' : 'L'
  const moves: FootMove[] = [
    { foot: lead, from: 0, to: first, by: [side * length, 0], turn: 0, lift: STEP_LIFT },
    { foot: trail, from: first, to: first + follow, by: [side * length, 0], turn: 0, lift: STEP_LIFT },
  ]
  const duration = first + follow
  return { duration, pelvis: { from: 0, to: duration, shift: [side * length, 0], turn: 0 }, moves }
}

export type SteppingSolver = {
  /** Samples in the whole plan; `solve(k)` for `k` from 0 to this answers the key at `time(k)`. */
  readonly samples: number
  time(k: number): number
  /** The key `k`: the angles of the legs (and the root), solved from the key before it. */
  solve(k: number): SequenceKey
}

/** The first key of a plan is solved this many times over (from the rest pose, one solve leaves a stance on bent knees a centimetre or more above its height). */
const FIRST_KEY_ROUNDS = 4
/** A held pelvis is settled to its height on the sole in at most this many solves more a key, to within `SETTLED` metres. */
const SETTLE_ROUNDS = 4
const SETTLED = 0.001
/** Under a held pelvis a key is solved again, at most this many times, while the ball of a foot is more than `SOLVED` metres off its place. */
const MORE_ROUNDS = 3
const SOLVED = 0.002
/** How much more the knees are bent to start a stuck key over, degrees. */
const KNEE_KICK = 15
/** The weight of the ball of the foot in a plan with a foot that turns on it (`about: 'ball'`): the point the foot stands on, against 1 for the ankle. */
const BALL_WEIGHT = 10

/**
 * The samples of a plan: at least its `rate` (`STEPPING_RATE`) a second, as few more as put every start and end of a move on a sample (the keys run on a smooth curve between samples, so a foot that
 * lands or lifts between two of them is smeared over both: the planted foot slides by a centimetre or more there), none more if none up to twice as many does.
 */
const samplesOf = (plan: Stepping): number => {
  const least = Math.max(2, Math.ceil(plan.duration * (plan.rate ?? STEPPING_RATE) - 1e-9))
  const ends = plan.moves.flatMap((move) => [move.from, move.to]).filter((t) => t > 0 && t < plan.duration)
  for (let n = least; n <= least * 2; n++) if (ends.every((t) => Math.abs((t / plan.duration) * n - Math.round((t / plan.duration) * n)) < 1e-6)) return n
  return least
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
  // a pelvis that goes up or down is a point of the root held at its height (the body stands on its sole, so the knees bend under it); a plan that starts in a stance (`held`) holds the
  // pelvis at its height itself and solves the legs under it, the body not stood on its sole while it is solved (`createReachSolver`'s `stand`: standing, the two legs that have to bend
  // together to lower it each hand the body to the other foot, and it stays a centimetre or two up)
  const root = skeleton.defs[0]!.id
  const held = (plan.pelvis.held ?? 0) !== 0
  const points = [...pointsOf('L'), ...pointsOf('R'), ...(plan.pelvis.rise && !held ? [{ joint: root, at: ref(root) }] : [])]
  const solver = createReachSolver(skeleton, [...LEG_SLOTS('L'), ...LEG_SLOTS('R')], points, [], !held)
  const pose = createPose(skeleton)
  const rest = createPose(skeleton)
  const posed = createPosedSkeleton(skeleton)
  // the root's height of the rest stood on its sole: the height a held pelvis goes down from
  poseSkeleton(skeleton, rest, posed)
  const standing = posed.angles[1]!
  if (held) pose[1] = standing
  // what the root of a held pelvis is moved by so the body stood on its sole is at the plan's height (`SETTLE_ROUNDS`), carried from key to key
  let settled = 0
  const start = new Float64Array(points.length * 3)
  solver.pointsOf(pose, start)
  // the pelvis's own tilt, held from the first key (after the start is read: the places of the plan are from the rest's square pelvis)
  const tilt = Object.entries(plan.pelvis.angles ?? {}).map(([name, value]) => {
    const [joint, axis] = name.split('.') as [string, string]
    const slot = poseSlot(skeleton, joint, axis)
    if (slot < 0) throw new Error(`stepping: no joint axis ${name}`)
    pose[slot] = value
    rest[slot] = value
    return [name, value] as const
  })
  // a plan that starts with the pelvis down starts the solve with the knees bent as much as that takes (a straight knee is a dead point for the solver: bending it moves the foot by nothing
  // at first, so from the rest a straight lead leg stays straight and holds the pelvis up)
  const down = -Math.min(0, plan.pelvis.held ?? 0)
  if (down > 0) {
    const leg = ref(root)[1]
    const bend = (2 * Math.acos(Math.max(0, 1 - down / leg)) * 180) / Math.PI
    for (const side of ['L', 'R'] as const) pose[poseSlot(skeleton, `knee${side}`, 'flexion')] = bend
  }
  const targets = new Float64Array(points.length * 3)
  const reached = new Float64Array(points.length * 3)
  // the ankle and the ball hold the foot; the point to its side, less
  const onBall = plan.moves.some((move) => move.about === 'ball')
  const weights = Float64Array.from(points.map((_, k) => (k % 3 === 2 ? 0.3 : k % 3 === 1 && onBall ? BALL_WEIGHT : 1)))
  const samples = samplesOf(plan)
  const names: string[] = []
  for (const side of ['L', 'R'] as const) for (const name of LEG_SLOTS(side)) names.push(name)
  const slots = Array.from(solver.slots)
  const toeSlots = [poseSlot(skeleton, 'toesL', 'extension'), poseSlot(skeleton, 'toesR', 'extension')]
  const kneeSlots = [poseSlot(skeleton, 'kneeL', 'flexion'), poseSlot(skeleton, 'kneeR', 'flexion')]
  const toeBend = [0, 0]
  const planted = [true, true]
  const time = (k: number): number => (k / samples) * plan.duration
  return {
    samples,
    time,
    solve(k) {
      const t = time(k)
      const frame = steppingFrameAt(plan, t)
      for (let foot = 0; foot < 2; foot++) {
        const side = foot === 0 ? 'L' : 'R'
        const anchor = foot * 9
        // the ball of the foot from its ankle at rest (the foot square ahead), what a move `about` the ball turns round; the ball is below the ankle and ahead of it, so a heel that rises
        // over a ball that stays tips the foot and brings the ball nearer the ankle along the floor (`reachOf`)
        const ballX = start[anchor + 3]! - start[anchor]!
        const ballZ = start[anchor + 5]! - start[anchor + 2]!
        const ballDrop = start[anchor + 1]! - start[anchor + 4]!
        const ballReach = Math.hypot(ballX, ballDrop, ballZ)
        const flat = Math.hypot(ballX, ballZ)
        const tipOf = (up: number): number => Math.asin(Math.min(1, (ballDrop + up) / ballReach)) - Math.asin(ballDrop / ballReach)
        const reachOf = (up: number): number => tippedReach(flat, ballDrop, up)
        let dx = 0
        let dz = 0
        let yaw = 0
        let lift = 0
        let heel = 0
        for (const move of plan.moves) {
          if (move.foot !== side) continue
          const u = easeOf(t, move.from, move.to)
          if (move.about === 'ball') {
            // the ball where the foot has it, moved by the step; the ankle round it by the foot's yaw
            const near = reachOf(heel)
            const [bx, bz] = turned(ballX * near, ballZ * near, yaw)
            yaw += move.turn * u
            const [ax, az] = turned(ballX * near, ballZ * near, yaw)
            dx += bx + move.by[0] * u - ax
            dz += bz + move.by[1] * u - az
          } else {
            dx += move.by[0] * u
            dz += move.by[1] * u
            yaw += move.turn * u
          }
          heel += (move.heel ?? 0) * u
          if (t > move.from && t < move.to) lift = Math.max(lift, move.lift * Math.sin((Math.PI * (t - move.from)) / (move.to - move.from)))
        }
        planted[foot] = lift === 0
        // a foot on its ball bends its toes up by the foot's tilt, so they lie on the floor (tipped down with the foot, they would stand the body up on their tips)
        toeBend[foot] = heel > 0 ? (tipOf(heel) * 180) / Math.PI : 0
        pose[toeSlots[foot]!] = toeBend[foot]!
        const near = reachOf(heel)
        for (let p = 0; p < 3; p++) {
          const o = anchor + p * 3
          // the point turned about the ankle by the foot's yaw (the ball nearer, the heel up), the ankle moved by the step, then the world into the pelvis's frame: minus its shift, turned back by its yaw
          const k = p === 1 ? near : 1
          const [rx, rz] = turned((start[o]! - start[anchor]!) * k, (start[o + 2]! - start[anchor + 2]!) * k, yaw)
          const [lx, lz] = turned(start[anchor]! + dx + rx - frame.x, start[anchor + 2]! + dz + rz - frame.z, -frame.yaw)
          targets[o] = lx
          // the heel up: the ankle and the point at its side rise, the ball stays
          targets[o + 1] = start[o + 1]! + lift + (p === 1 ? 0 : heel)
          targets[o + 2] = lz
        }
      }
      const rise = (plan.pelvis.rise ?? 0) * smooth((t - plan.pelvis.from) / (plan.pelvis.to - plan.pelvis.from))
      const height = standing + (plan.pelvis.held ?? 0) + rise
      if (held) pose[1] = height + settled
      else if (plan.pelvis.rise) {
        targets[18] = start[18]!
        targets[19] = start[19]! + rise
        targets[20] = start[20]!
      }
      // the first key starts from the rest pose: solved to the end (`FIRST_KEY_ROUNDS`), so a plan that starts in a stance starts at its height, not on the way to it
      for (let round = k === 0 ? FIRST_KEY_ROUNDS : 1; round > 0; round--) solver.solve(pose, targets, weights, rest, undefined, iterations)
      // how far the balls of the planted feet are from their places (what a foot stands on: the ankle of a foot turned out and on bent knees stays a centimetre or so off, the foot tipped by as
      // much; a foot in the air goes where it can)
      const offOf = (): number => {
        solver.pointsOf(pose, reached)
        let worst = 0
        for (const p of [1, 4]) if (planted[(p - 1) / 3]) worst = Math.max(worst, Math.hypot(reached[p * 3]! - targets[p * 3]!, reached[p * 3 + 1]! - targets[p * 3 + 1]!, reached[p * 3 + 2]! - targets[p * 3 + 2]!))
        return worst
      }
      let error = held ? offOf() : 0
      // under a held pelvis (where the feet can reach their places exactly) a key the feet moved far from the last is solved again while a point is off its place (`SOLVED`); one that is
      // stuck (a fold of the legs that the solver cannot leave by small steps) starts over from the knees bent more (`KNEE_KICK`), and the better of the two is kept
      for (let round = 0; held && round < MORE_ROUNDS && error > SOLVED; round++) {
        solver.solve(pose, targets, weights, rest, undefined, iterations)
        error = offOf()
      }
      if (held && error > SOLVED) {
        const stuck = Float64Array.from(slots, (slot) => pose[slot]!)
        for (const slot of kneeSlots) pose[slot] = pose[slot]! + KNEE_KICK
        let again = Infinity
        for (let round = 0; round <= MORE_ROUNDS && again > SOLVED; round++) {
          solver.solve(pose, targets, weights, rest, undefined, iterations)
          again = offOf()
        }
        if (again > error) slots.forEach((slot, i) => (pose[slot] = stuck[i]!))
      }
      // a held pelvis: the body stood on its sole ends where the plan holds it (a foot a few millimetres off its place under the floor stands it up by that), the root moved by what is left
      for (let round = 0; held && round < SETTLE_ROUNDS; round++) {
        poseSkeleton(skeleton, pose, posed)
        const off = posed.angles[1]! - height
        if (Math.abs(off) < SETTLED) break
        settled -= off
        pose[1] = height + settled
        solver.solve(pose, targets, weights, rest, undefined, iterations)
      }
      // the legs are held near the stance the plan starts in, not near the rest's straight legs (held near those, a foot on bent knees stays millimetres off its place)
      if (held && k === 0) for (const slot of slots) rest[slot] = pose[slot]!
      poseSkeleton(skeleton, pose, posed)
      const angles: Record<string, number> = {}
      slots.forEach((slot, i) => {
        const value = posed.angles[slot]!
        pose[slot] = value
        if (Math.abs(value) > 1e-6) angles[names[i]!] = Math.round(value * 1e4) / 1e4
      })
      for (const [name, value] of tilt) if (Math.abs(value) > 1e-6) angles[name] = value
      toeBend.forEach((bend, foot) => {
        if (bend > 1e-6) angles[`toes${foot === 0 ? 'L' : 'R'}.extension`] = Math.round(bend * 1e4) / 1e4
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
