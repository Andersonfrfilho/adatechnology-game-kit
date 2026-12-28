import type { Side } from './joints'
import { createPosedSkeleton, poseSkeleton, poseSlot } from './skeleton'
import type { PosedSkeleton, Skeleton } from './skeleton'

/**
 * The arm of the pure skeleton reaching for a wrist (PR 4 of the animation plan): the seven angles from the shoulder to the wrist found by damped least squares on the skeleton's own
 * forward kinematics, so every range of `joints.json` binds (the angles are read back clamped after each step) and a target the arm cannot reach is reported as an error, never cut
 * quietly. The clavicle stays as the clip posed it. The arm starts each solve where it ended the last, so a smooth target takes a step or two. Made once per arm; `solve` allocates nothing.
 */

const DEG = Math.PI / 180
/** Angles solved: shoulder flexion, abduction, internal rotation, elbow flexion, forearm pronation, wrist flexion, wrist radial deviation. */
const N = 7
/** Task space: position (m) then orientation (rad, scaled by `ORIENTATION_WEIGHT`). */
const M = 6
const PROBE = 0.5
const MAX_STEP = 20
/** The damping of a step, metres per radian: full while the error is large (a step far from singular), fading with it so the last millimetres close in a few steps. */
const DAMPING = 0.05
const DAMPING_FLOOR = 0.004
const DAMPING_RANGE = 0.1
/** One radian of turn counts as this many metres of position in the error: the hand's place before its turn, both reached when the arm can. */
const ORIENTATION_WEIGHT = 0.12
/** The same in a descent round the ends of the ranges: a hand that cannot have the whole turn is put on its place first, not left off it by what the turn asks for. */
const YIELDING_TURN_WEIGHT = 0.02
/** The weight of the turn about the free axis a target names (a hand closed on a round haft turns about it with nothing changed but where the palm sits): the arm takes the roll that suits it. */
const ROLL_WEIGHT = 0.01
/** The pull toward the natural posture along the arm's redundancy (the elbow's swing about the shoulder-wrist line), per unit of error. */
const POSTURE_PULL = 0.08
/** An arm on its way (every solve but the first) is held to where the last solve left it instead, or the elbow would swing with the number of steps each solve happens to take; it leans toward the natural posture by this share a solve. */
const TRACKING_PULL = 0.5
const TRACKING_LEAN = 0.004
/** What a degree of change from the last solve counts for in a steady descent round the ends of the ranges, metres (root of the sum of squares). */
const CHANGE_COST = 0.0002
/** The same for a `kept` arm, whose shoulder spins along the turn the hand is let off with less. */
const KEPT_CHANGE_COST = 0.001
/** Another posture is taken up only when it is this much nearer, metres plus weighted radians, and then over several solves. The same for whatever an arm that goes round the ends of its ranges does: an angle picks up speed by no more than `CROSSING_STEP` degrees a solve, and slows as it closes the last `CROSSING_EASE` of the way. */
const POSTURE_GAIN = 0.004
const CROSSING_STEP = 1.5
const CROSSING_EASE = 0.4
/** Steps of a crossing a second, and the most of them in one solve (a frame of 1/24 s). */
const CROSSING_RATE = 240
const CROSSING_MOST_STEPS = 10
/** A crossing that only turns the hand goes a step a solve for this many solves, then another more for each as many: a small one is over by then, a long one may not keep the hand waiting. */
const CALM_FOR = 4
/** What a slow start of a crossing may turn the hand from where the arm's goal has it, radians. */
const TURNED_IN_CROSSING = 0.045
const MAX_ITERATIONS = 40
/** A descent that gains less than this (metres plus weighted radians) over `STALL_STEPS` steps has met a limit: it stops. */
const STALL_GAIN = 1e-5
const STALL_STEPS = 3
/** Seeds tried per solve, and the position error (metres) a descent must stop at for them to be worth it: a hand that is only turned wrong at its limit is not helped by another posture. */
const SEEDS_PER_SOLVE = 2
const SEED_ABOVE = 0.03
/** The same for an arm that goes round something: what turned its elbow aside leaves it folded the wrong way for the next target, a centimetre or two short of it. */
const SEED_ABOVE_ROUND = 0.004
/** A target the descent keeps stopping far from gets its other postures tried once in this many solves (a target out of reach costs the most, and nothing changes from frame to frame). */
const SEED_EVERY = 8
const SEED_EVERY_STEADY = 3
/** A steady arm whose hand is on its place but turned wrong by more than this, radians, tries again how it first held what it holds, once in this many solves: a limit met on the way leaves it there though the arm has the turn. */
const TURNED_WRONG = 0.045
const FIRST_EVERY = 4
/**
 * Postures the arm tries from when a descent from where it was stopped short (a limit, a fold of the elbow): a grid of the shoulder's raise, the swing across, the elbow's bend and the
 * forearm's turn, nearest to a natural reach first.
 */
const SEEDS: readonly Float64Array[] = [0, 70, 130].flatMap((raise) => [20, -20].flatMap((across) => [40, 100].flatMap((elbow) => [-40, 40].map((turn) => Float64Array.of(raise, 20 + across, across, elbow, turn, 0, 0)))))
/** A joint the last step ran into the end of its range is left out of this many steps, in a descent that goes round the ends (`yielding`): left in, the arm spends every step pushing against it. */
const YIELD_STEPS = 3
/** A yielding descent that has not come nearer in this many steps stops. */
const YIELD_STALL_STEPS = 6
/** Clamped back by more than this, degrees, an angle met the end of its range. */
const END_OF_RANGE = 0.01
/** The angles that are a swing's first (the shoulder's flexion and abduction, the wrist's flexion and deviation): the two share one cone. */
const SWINGS = [0, 5] as const
/** For each angle, the first of the swing it is of; -1 one with a range of its own. */
const swingOf = Int32Array.of(0, 0, -1, -1, -1, 5, 5)
/** The arm across the chest, the elbow out and the hand turned to meet it: how two hands meet low before a trunk. Tried before the grid by an arm that goes round something. */
const ACROSS = Float64Array.of(55, 6, 65, 100, -65, -60, -8)
const POSITION_TOLERANCE = 0.0005
const ANGLE_TOLERANCE = 0.01

/** How near a solve came: metres and radians (the hand's turn); `iterations` it took. A target the arm cannot reach (its length, its ranges) leaves the error it could not close. */
export type ArmReach = { positionError: number; angleError: number; iterations: number }

/** How an arm holds what it holds, degrees by its slots: what another solver of the same arm goes on from (`ArmIk.goOn`). */
export type ArmHold = { readonly theta: Float64Array; readonly first: Float64Array; readonly shown: Float64Array; readonly given: Float64Array }

export type ArmIk = {
  readonly side: Side
  /** The height the elbow leans to (the skeleton's frame, metres), as far as the hand leaves it free; null: none. */
  elbowHeight: number | null
  /** Where the elbow is to be (the skeleton's frame, metres), as near as the hand leaves it free: a thing worn on the forearm. It goes before `elbowHeight` and before the natural posture; null: none. */
  elbowAt: readonly [number, number, number] | null
  /**
   * The angles the arm is led by, degrees (the order of the arm's slots: shoulder flexion, abduction and turn, elbow, forearm, wrist flexion and deviation), and by how much, 0..1: a solve starts that
   * much nearer to them than to the last one. A hand has more than one arm behind it, and on a way that ends in one of them the other is a dead end. Null: none.
   */
  led: { readonly angles: ArrayLike<number>; readonly share: number } | null
  /**
   * A `free` arm that, once on its way, tries no seed (each may be a leap of the whole arm in one frame): a target it stops far from is gone after round the ends of its ranges, the hand's place before its
   * turn, near the last solve. False: none of it.
   */
  kept: boolean
  /** Solves the arm of `pose` for the wrist joint at `position` with `quaternion` (x, y, z, w) in the skeleton's frame, writing the seven angles into `pose`. `freeAxis` (in the wrist's own frame): the turn about it counts for next to nothing, `angleError` is then the rest of the turn (a hand closed on a round haft may roll about it). Returns the shared `reach` it filled. */
  solve(pose: Float64Array, position: Float64Array, quaternion: Float64Array, freeAxis?: readonly [number, number, number], /** The time since the last solve: how far a crossing goes in this one. Absent: a step of it. */ seconds?: number): ArmReach
  /** Forgets the last solution: the next solve starts from the angles of the pose it is given. */
  reset(): void
  /** How it holds now, to go on from; null before its first solve. */
  readonly hold: ArmHold | null
  /** Goes on from a hold instead of searching every posture of the arm for its first solve: for a hand that already has the thing where it is asked to be. */
  goOn(hold: ArmHold): void
}

/** The arm's seven slots in a pose. */
const slotsOf = (skeleton: Skeleton, side: Side): Int32Array =>
  Int32Array.from([
    poseSlot(skeleton, `shoulder${side}`, 'flexion'),
    poseSlot(skeleton, `shoulder${side}`, 'abduction'),
    poseSlot(skeleton, `shoulder${side}`, 'internalRotation'),
    poseSlot(skeleton, `elbow${side}`, 'flexion'),
    poseSlot(skeleton, `forearm${side}`, 'pronation'),
    poseSlot(skeleton, `wrist${side}`, 'flexion'),
    poseSlot(skeleton, `wrist${side}`, 'radialDeviation'),
  ])

/** Solves A x = b for the symmetric positive definite `A` (M x M, row-major) by Gaussian elimination without pivoting (A is J J^T + damping), `b` in place. */
const solveSymmetric = (a: Float64Array, b: Float64Array, columns: number): void => {
  for (let i = 0; i < M; i++) {
    const pivot = a[i * M + i]!
    for (let r = i + 1; r < M; r++) {
      const f = a[r * M + i]! / pivot
      if (f === 0) continue
      for (let c = i; c < M; c++) a[r * M + c] = a[r * M + c]! - f * a[i * M + c]!
      for (let c = 0; c < columns; c++) b[r * columns + c] = b[r * columns + c]! - f * b[i * columns + c]!
    }
  }
  for (let i = M - 1; i >= 0; i--) {
    for (let c = 0; c < columns; c++) {
      let sum = b[i * columns + c]!
      for (let k = i + 1; k < M; k++) sum -= a[i * M + k]! * b[k * columns + c]!
      b[i * columns + c] = sum / a[i * M + i]!
    }
  }
}

/**
 * What an arm goes round: the trunk as an upright elliptic column carried by `joint`, half as broad as `x` and half as deep as `z` (metres, with the arm's own thickness and what is worn on
 * it), its axis `ahead` of the joint, from `low` to `high` over it.
 */
export type ArmColumn = { readonly joint: string; /** The upper arm goes round it from nearer the shoulder too: what is worn there stands out. */ readonly isWorn?: boolean; readonly x: number; readonly z: number; readonly ahead: number; readonly low: number; readonly high: number }

/** What is worn on the body: a block square to `joint`'s frame, its middle at `center` and `half` as large each way (metres, with the arm's own thickness). */
export type ArmBlock = { readonly joint: string; readonly isWorn?: boolean; /** Only the upper arm goes round it: the hand is let to what it takes things from. */ readonly upperOnly?: boolean; readonly center: readonly [number, number, number]; readonly half: readonly [number, number, number] }
export type ArmObstacle = ArmColumn | ArmBlock

/** Where along the upper arm and the forearm the arm must be clear of what it goes round (the shoulder itself hangs from the trunk). */
const CLEAR_UPPER = [0.6, 0.8, 1] as const
const CLEAR_UPPER_WORN = [0.4, 0.6, 0.8, 1] as const
const CLEAR_FOREARM = [0.25, 0.5, 0.75, 0.95] as const
/** How much of the way out of an obstacle one step tries (the part of it that would move the hand is taken away), and the depth that is let be, metres. */
const CLEAR_GAIN = 2
const CLEAR_TOLERANCE = 0.002

/** How far one step takes an elbow toward the height it leans to, and how near is near enough, metres. */
const ELBOW_STEP = 0.008
const ELBOW_STRIDE = 0.04
const ELBOW_NEAR = 0.003

/**
 * How the arm goes from one solve to the next. `free`: straight to the target (a blow turns the arm tens of degrees a frame, and the keys of a clip lie that far apart). `steady`: it holds a thing
 * still on the screen, so it keeps its posture and takes up another over several solves, and goes round the ends of its ranges.
 */
export type ArmPace = 'free' | 'steady'

export const createArmIk = (skeleton: Skeleton, side: Side, obstacles: readonly ArmObstacle[] = [], pace: ArmPace = 'free'): ArmIk => {
  const steady = pace === 'steady'
  const slots = slotsOf(skeleton, side)
  const wrist = skeleton.index.get(`wrist${side}`)!
  const swingJoints = [skeleton.index.get(`shoulder${side}`)!, wrist] as const
  const posed: PosedSkeleton = createPosedSkeleton(skeleton)
  const work = new Float64Array(skeleton.poseSize)
  const theta = new Float64Array(N)
  const rest = new Float64Array(N)
  const jacobian = new Float64Array(M * N)
  const error = new Float64Array(M)
  const base = new Float64Array(7)
  const probe = new Float64Array(7)
  const normal = new Float64Array(M * M)
  const rhs = new Float64Array(M * 2)
  const step = new Float64Array(N)
  /** Where the last solve left the arm, leaned toward the natural posture: what a steady solve holds the redundancy to. */
  const anchor = new Float64Array(N)
  /** The angles given out by the last solve: `theta` but while the arm crosses to another posture. */
  const shown = new Float64Array(N)
  /** The same with the hand brought back to its place while the arm crosses. */
  const given = new Float64Array(N)
  const previous = new Float64Array(N)
  /** How far each angle given out moved in the last solve. */
  const speed = new Float64Array(N)
  /** How far each angle went in the whole of it. */
  const moved = new Float64Array(N)
  let crossing = false
  /** The crossing only turns a hand that is on its place: it is in no haste (`CALM_FOR`). */
  let calm = false
  /** Solves the crossing has gone on for. */
  let crossed = 0
  const delta = new Float64Array(M)
  const reach: ArmReach = { positionError: 0, angleError: 0, iterations: 0 }
  const seedEvery = steady ? SEED_EVERY_STEADY : SEED_EVERY
  const seedAbove = obstacles.length > 0 ? SEED_ABOVE_ROUND : SEED_ABOVE
  /** The angles of the first solve, how the arm holds what it was given to hold: tried before the seeds when it is stuck on its way back there. */
  const first = new Float64Array(N)
  let warm = false
  let turnWeight = ORIENTATION_WEIGHT
  let nextSeed = 0
  let stuck = 0
  /** Solves in a row that left the hand on its place and turned wrong. */
  let twisted = 0
  /** The arm got where it is round the ends of its ranges, and is kept there the same way. */
  let round = false
  /** The next stuck solve starts from `ACROSS`, or from `first`: by turns. */
  let across = true
  // the natural posture the redundancy leans toward: the arm hanging a little out, the elbow bent a little (anatomical rest, the upper arm at its rest abduction)
  rest[1] = skeleton.measures.armRestAbduction
  rest[3] = 25

  /** The wrist's pose for the angles in `values`: position (0..2) and orientation (3..6) into `out`; the angles after the joints' own clamp are written back into `values`. */
  const forward = (values: Float64Array, out: Float64Array): void => {
    for (let k = 0; k < N; k++) work[slots[k]!] = values[k]!
    poseSkeleton(skeleton, work, posed, false)
    for (let k = 0; k < N; k++) values[k] = posed.angles[slots[k]!]!
    out[0] = posed.position[wrist * 3]!
    out[1] = posed.position[wrist * 3 + 1]!
    out[2] = posed.position[wrist * 3 + 2]!
    out[3] = posed.orientation[wrist * 4]!
    out[4] = posed.orientation[wrist * 4 + 1]!
    out[5] = posed.orientation[wrist * 4 + 2]!
    out[6] = posed.orientation[wrist * 4 + 3]!
  }

  const around = obstacles.map((each) => ({ ...each, at: skeleton.index.get(each.joint)! }))
  const joints = { shoulder: skeleton.index.get(`shoulder${side}`)! * 3, elbow: skeleton.index.get(`elbow${side}`)! * 3, wrist: wrist * 3 }
  const slope = new Float64Array(N)
  const want = new Float64Array(N)
  /** How far the elbow goes its way with each angle, metres a degree; and where it leans to. */
  const lift = new Float64Array(N)
  let elbowHeight: number | null = null
  let elbowAt: readonly [number, number, number] | null = null
  let led: ArmIk['led'] = null
  let keeps = false
  /** The way the elbow is to go, unit. */
  const elbowWay = new Float64Array(3)
  const crash = new Float64Array(2)
  /** How deep the arm of the last `forward` is in the obstacles (metres, the points summed), into `crash[into]`. */
  const crashInto = (into: number): void => {
    let depth = 0
    for (let k = 0; k < around.length; k++) {
      const obstacle = around[k]!, at = obstacle.at
      const q = at * 4, qx = -posed.orientation[q]!, qy = -posed.orientation[q + 1]!, qz = -posed.orientation[q + 2]!, qw = posed.orientation[q + 3]!
      for (let part = 0; part < 2; part++) {
        const from = part === 0 ? joints.shoulder : joints.elbow, to = part === 0 ? joints.elbow : joints.wrist
        const shares = part === 1 ? CLEAR_FOREARM : obstacle.isWorn ? CLEAR_UPPER_WORN : CLEAR_UPPER
        for (let i = 0; i < shares.length; i++) {
          const share = shares[i]!
          const px = posed.position[from]! + (posed.position[to]! - posed.position[from]!) * share - posed.position[at * 3]!
          const py = posed.position[from + 1]! + (posed.position[to + 1]! - posed.position[from + 1]!) * share - posed.position[at * 3 + 1]!
          const pz = posed.position[from + 2]! + (posed.position[to + 2]! - posed.position[from + 2]!) * share - posed.position[at * 3 + 2]!
          const tx = 2 * (qy * pz - qz * py), ty = 2 * (qz * px - qx * pz), tz = 2 * (qx * py - qy * px)
          const lx = px + qw * tx + qy * tz - qz * ty, ly = py + qw * ty + qz * tx - qx * tz, lz = pz + qw * tz + qx * ty - qy * tx
          if ('half' in obstacle) {
            const { center, half } = obstacle
            if (obstacle.upperOnly && part === 1) continue
            const inside = Math.min(half[0] - Math.abs(lx - center[0]), half[1] - Math.abs(ly - center[1]), half[2] - Math.abs(lz - center[2]))
            if (inside > 0) depth += inside
            continue
          }
          if (ly < obstacle.low || ly > obstacle.high) continue
          const ahead = lz - obstacle.ahead
          const radius = Math.sqrt((lx * lx) / (obstacle.x * obstacle.x) + (ahead * ahead) / (obstacle.z * obstacle.z))
          if (radius < 1) depth += (1 - radius) * Math.min(obstacle.x, obstacle.z)
        }
      }
    }
    crash[into] = depth
  }

  /** The turn from `from` to `to` (both unit quaternions at `o`) as a rotation vector, shortest way, into `out[at..at+2]`. */
  const turnBetween = (from: Float64Array, to: Float64Array, out: Float64Array, at: number): void => {
    // to * conj(from)
    const fx = -from[3]!, fy = -from[4]!, fz = -from[5]!, fw = from[6]!
    const tx = to[3]!, ty = to[4]!, tz = to[5]!, tw = to[6]!
    let x = tw * fx + tx * fw + ty * fz - tz * fy
    let y = tw * fy - tx * fz + ty * fw + tz * fx
    let z = tw * fz + tx * fy - ty * fx + tz * fw
    let w = tw * fw - tx * fx - ty * fy - tz * fz
    if (w < 0) {
      x = -x
      y = -y
      z = -z
      w = -w
    }
    const s = Math.sqrt(x * x + y * y + z * z)
    const angle = 2 * Math.atan2(s, w)
    const k = s > 1e-12 ? angle / s : 2
    out[at] = x * k
    out[at + 1] = y * k
    out[at + 2] = z * k
  }

  /** A swing sent past the edge of its cone keeps its first angle and gives up the second: shrunk together, as the joint clamps them, an arm on its way up is pulled back down. */
  const ontoCone = (pair: number): void => {
    const at = SWINGS[pair]!, joint = swingJoints[pair]! * 3
    const a = Math.max(skeleton.min[joint]!, Math.min(skeleton.max[joint]!, theta[at]!)), b = theta[at + 1]!
    const la = a >= 0 ? skeleton.max[joint]! : -skeleton.min[joint]!, lb = b >= 0 ? skeleton.max[joint + 1]! : -skeleton.min[joint + 1]!
    const most = la > 0 ? lb * Math.sqrt(Math.max(0, 1 - (a / la) * (a / la))) : 0
    theta[at] = a
    if (Math.abs(b) > most) theta[at + 1] = Math.sign(b) * most
  }

  const target = new Float64Array(7)
  /** The free axis of the target in the world (unit), when the solve names one. */
  const axis = new Float64Array(3)
  let free = false
  /** The rotation vector at `from[at..]` weighted into `out[to..]`: the turn about the free axis counts for little. */
  const weigh = (from: Float64Array, at: number, out: Float64Array, to: number): void => {
    const x = from[at]!, y = from[at + 1]!, z = from[at + 2]!
    if (!free) {
      out[to] = x * turnWeight
      out[to + 1] = y * turnWeight
      out[to + 2] = z * turnWeight
      return
    }
    const roll = x * axis[0]! + y * axis[1]! + z * axis[2]!
    const extra = ROLL_WEIGHT - turnWeight
    out[to] = x * turnWeight + roll * axis[0]! * extra
    out[to + 1] = y * turnWeight + roll * axis[1]! * extra
    out[to + 2] = z * turnWeight + roll * axis[2]! * extra
  }

  const measure = (values: Float64Array, out: Float64Array): void => {
    forward(values, out)
    crashInto(0)
    for (let k = 0; k < 3; k++) delta[k] = target[k]! - out[k]!
    turnBetween(out, target, delta, 3)
    error[0] = delta[0]!
    error[1] = delta[1]!
    error[2] = delta[2]!
    weigh(delta, 3, error, 3)
  }

  const best = new Float64Array(N)
  /** The error now (position metres plus weighted radians), left in `measured[0]`: a number returned from a function would be boxed on the heap, one per call. */
  const measured = new Float64Array(1)
  const measureDistance = (): void => {
    measured[0] = Math.sqrt(error[0]! * error[0]! + error[1]! * error[1]! + error[2]! * error[2]!) + Math.sqrt(error[3]! * error[3]! + error[4]! * error[4]! + error[5]! * error[5]!) + crash[0]!
  }
  /** The target lies further from the shoulder than the arm is long: no posture gets there. */
  const isBeyond = (): boolean => {
    const x = target[0]! - posed.position[joints.shoulder]!, y = target[1]! - posed.position[joints.shoulder + 1]!, z = target[2]! - posed.position[joints.shoulder + 2]!
    const length = skeleton.measures.upperArm + skeleton.measures.forearm
    return x * x + y * y + z * z > length * length
  }
  /** The error with the hand's place before its turn, as a descent round the ends weighs it. */
  const placeFirst = (): number => Math.sqrt(error[0]! * error[0]! + error[1]! * error[1]! + error[2]! * error[2]!) + (Math.sqrt(error[3]! * error[3]! + error[4]! * error[4]! + error[5]! * error[5]!) / turnWeight) * YIELDING_TURN_WEIGHT + crash[0]!
  /** The turn the arm's goal leaves the hand off by, as `error` has it. */
  const goalTurn = new Float64Array(3)
  /** How far the hand is turned from where the arm's goal has it, radians. */
  const turnedFromGoal = (): number => {
    const x = error[3]! - goalTurn[0]!, y = error[4]! - goalTurn[1]!, z = error[5]! - goalTurn[2]!
    return Math.sqrt(x * x + y * y + z * z) / turnWeight
  }
  const changeCost = (): number => {
    if (!warm || !(steady || keeps)) return 0
    let sum = 0
    for (let k = 0; k < N; k++) sum += (theta[k]! - previous[k]!) * (theta[k]! - previous[k]!)
    return (keeps ? KEPT_CHANGE_COST : CHANGE_COST) * Math.sqrt(sum)
  }
  const reached = (): boolean => crash[0]! <= CLEAR_TOLERANCE && Math.sqrt(error[0]! * error[0]! + error[1]! * error[1]! + error[2]! * error[2]!) < POSITION_TOLERANCE && Math.sqrt(error[3]! * error[3]! + error[4]! * error[4]! + error[5]! * error[5]!) / turnWeight < ANGLE_TOLERANCE

  /** For each angle, how many more steps it is left out of (`YIELD_STEPS`), and where the last step sent it. */
  const yields = new Float64Array(N)
  const sent = new Float64Array(N)
  /** The nearest a yielding descent has been. */
  const near = new Float64Array(N)
  const tangent = new Float64Array(2)
  /** The way along the edge of a swing's cone (an ellipse with an axis for each way of each angle, `poseSkeleton`) where the angles are, unit, into `tangent`. */
  const alongCone = (pair: number): void => {
    const at = SWINGS[pair]!, joint = swingJoints[pair]! * 3
    const a = theta[at]!, b = theta[at + 1]!
    const la = a >= 0 ? skeleton.max[joint]! : skeleton.min[joint]!, lb = b >= 0 ? skeleton.max[joint + 1]! : skeleton.min[joint + 1]!
    const na = a / (la * la || 1), nb = b / (lb * lb || 1)
    const length = Math.sqrt(na * na + nb * nb) || 1
    tangent[0] = -nb / length
    tangent[1] = na / length
  }
  /** Descends from the angles in `theta` toward the target, `yielding` with the joints at the ends of their ranges left to the others; returns the steps it took (the error is left in `error`, the pose in `base`). */
  const descend = (yielding = false): number => {
    yields.fill(0)
    turnWeight = yielding ? YIELDING_TURN_WEIGHT : ORIENTATION_WEIGHT
    measure(theta, base)
    let iterations = 0
    let lastDistance = Infinity
    let stalled = 0
    let leaned = elbowHeight === null && elbowAt === null
    for (; iterations < MAX_ITERATIONS; iterations++) {
      const positionError = Math.sqrt(error[0]! * error[0]! + error[1]! * error[1]! + error[2]! * error[2]!)
      const angleError = Math.sqrt(error[3]! * error[3]! + error[4]! * error[4]! + error[5]! * error[5]!) / turnWeight
      if (positionError < POSITION_TOLERANCE && angleError < ANGLE_TOLERANCE && crash[0]! <= CLEAR_TOLERANCE && leaned) break
      measureDistance()
      if (yielding) measured[0] = measured[0]! + changeCost()
      const elbowX = posed.position[joints.elbow]!, elbowY = posed.position[joints.elbow + 1]!, elbowZ = posed.position[joints.elbow + 2]!
      let away = 0
      if (elbowAt) {
        const x = elbowAt[0] - elbowX, y = elbowAt[1] - elbowY, z = elbowAt[2] - elbowZ
        away = Math.sqrt(x * x + y * y + z * z)
        elbowWay[0] = x / (away || 1)
        elbowWay[1] = y / (away || 1)
        elbowWay[2] = z / (away || 1)
      } else if (elbowHeight !== null) {
        away = Math.abs(elbowHeight - elbowY)
        elbowWay[0] = elbowWay[2] = 0
        elbowWay[1] = Math.sign(elbowHeight - elbowY)
      }
      const leans = !leaned && away > ELBOW_NEAR
      leaned = true
      const gained = leans || lastDistance - measured[0]! >= STALL_GAIN
      stalled = gained ? 0 : stalled + 1
      if (stalled >= (yielding ? YIELD_STALL_STEPS : STALL_STEPS)) break
      // round the ends of the ranges a step may lose ground before it gains: measured against the nearest so far, which is kept
      if (!yielding || gained) lastDistance = measured[0]!
      if (yielding && gained) near.set(theta)
      // the Jacobian by a probe of each angle; the probe that the joint's range clamps goes the other way, and one blocked both ways leaves its column zero
      for (let k = 0; k < N; k++) {
        if (yields[k]! > 0 && swingOf[k]! < 0) {
          yields[k] = yields[k]! - 1
          for (let r = 0; r < M; r++) jacobian[r * N + k] = 0
          slope[k] = 0
          lift[k] = 0
          continue
        }
        const kept = theta[k]!
        // on its cone a swing is probed inwards: outwards the clamp would move both its angles
        let used = yielding && swingOf[k]! >= 0 && kept > 0 ? -PROBE : PROBE
        theta[k] = kept + used
        forward(theta, probe)
        if (Math.abs(theta[k]! - kept) < PROBE * 0.5) {
          used = -PROBE
          theta[k] = kept - PROBE
          forward(theta, probe)
          if (Math.abs(theta[k]! - kept) < PROBE * 0.5) used = 0
        }
        const moved = used === 0 ? 0 : theta[k]! - kept
        lift[k] = leans && moved !== 0 ? ((posed.position[joints.elbow]! - elbowX) * elbowWay[0]! + (posed.position[joints.elbow + 1]! - elbowY) * elbowWay[1]! + (posed.position[joints.elbow + 2]! - elbowZ) * elbowWay[2]!) / moved : 0
        theta[k] = kept
        if (moved === 0) {
          for (let r = 0; r < M; r++) jacobian[r * N + k] = 0
          slope[k] = 0
          continue
        }
        if (crash[0]! > 0) {
          crashInto(1)
          slope[k] = (crash[1]! - crash[0]!) / moved
        } else slope[k] = 0
        for (let r = 0; r < 3; r++) jacobian[r * N + k] = (probe[r]! - base[r]!) / (moved * DEG)
        // the turn the probe made, as a rotation vector
        delta[3] = 0
        turnBetween(base, probe, delta, 3)
        weigh(delta, 3, delta, 3)
        for (let r = 0; r < 3; r++) jacobian[(3 + r) * N + k] = delta[3 + r]! / (moved * DEG)
      }
      for (let pair = 0; pair < SWINGS.length; pair++) {
        const a = SWINGS[pair]!, b = a + 1
        if (yields[a]! <= 0) continue
        yields[a] = yields[a]! - 1
        alongCone(pair)
        for (let r = 0; r < M; r++) {
          const along = jacobian[r * N + a]! * tangent[0]! + jacobian[r * N + b]! * tangent[1]!
          jacobian[r * N + a] = along * tangent[0]!
          jacobian[r * N + b] = along * tangent[1]!
        }
      }
      // forward() left the posed state at the last probe: the base is measured again below
      // normal = J J^T + damping^2 I; solve for the error and for J times the pull toward the rest posture (the redundancy)
      const damping = Math.max(DAMPING_FLOOR, DAMPING * Math.min(1, (positionError + angleError * turnWeight) / DAMPING_RANGE))
      for (let r = 0; r < M; r++) {
        for (let c = 0; c < M; c++) {
          let sum = 0
          for (let k = 0; k < N; k++) sum += jacobian[r * N + k]! * jacobian[c * N + k]!
          normal[r * M + c] = sum + (r === c ? damping * damping : 0)
        }
      }
      // where the redundancy is asked to go: the rest posture, and out of what the arm must go round
      let steep = 0
      for (let k = 0; k < N; k++) steep += slope[k]! * slope[k]!
      const outward = steep > 1e-12 ? (CLEAR_GAIN * crash[0]!) / steep : 0
      for (let k = 0; k < N; k++) want[k] = outward > 0 ? -outward * slope[k]! : elbowAt ? 0 : warm && (steady || (keeps && yielding)) ? TRACKING_PULL * (anchor[k]! - theta[k]!) : POSTURE_PULL * (rest[k]! - theta[k]!)
      if (leans) {
        let steepness = 0
        for (let k = 0; k < N; k++) steepness += lift[k]! * lift[k]!
        const on = steepness > 1e-12 ? Math.min(elbowAt ? ELBOW_STRIDE : ELBOW_STEP, away) / steepness : 0
        for (let k = 0; k < N; k++) want[k] = want[k]! + on * lift[k]!
      }
      for (let r = 0; r < M; r++) {
        rhs[r * 2] = error[r]!
        let pull = 0
        for (let k = 0; k < N; k++) pull += jacobian[r * N + k]! * want[k]! * DEG
        rhs[r * 2 + 1] = pull
      }
      solveSymmetric(normal, rhs, 2)
      // step = J^T y (toward the target) + the rest pull projected off the task: r - J^T w
      let largest = 0
      for (let k = 0; k < N; k++) {
        let toward = 0
        let along = 0
        for (let r = 0; r < M; r++) {
          toward += jacobian[r * N + k]! * rhs[r * 2]!
          along += jacobian[r * N + k]! * rhs[r * 2 + 1]!
        }
        step[k] = toward / DEG + (want[k]! - along / DEG)
        largest = Math.max(largest, Math.abs(step[k]!))
      }
      const scale = largest > MAX_STEP ? MAX_STEP / largest : 1
      for (let k = 0; k < N; k++) {
        // an angle left out stays where it is: neither the target nor the posture moves it
        if (yields[k]! > 0 && swingOf[k]! < 0) step[k] = 0
        sent[k] = theta[k]! + step[k]! * scale
        theta[k] = sent[k]!
      }
      if (yielding) for (let pair = 0; pair < SWINGS.length; pair++) ontoCone(pair)
      measure(theta, base)
      if (yielding) for (let k = 0; k < N; k++) if (Math.abs(sent[k]! - theta[k]!) > END_OF_RANGE) yields[swingOf[k]! >= 0 ? swingOf[k]! : k] = YIELD_STEPS
    }
    measure(theta, base)
    if (yielding && lastDistance < Infinity) {
      measureDistance()
      if (measured[0]! + changeCost() > lastDistance) {
        theta.set(near)
      }
      turnWeight = ORIENTATION_WEIGHT
      measure(theta, base)
    }
    turnWeight = ORIENTATION_WEIGHT
    return iterations
  }

  return {
    side,
    get led() {
      return led
    },
    set led(by) {
      led = by
    },
    get kept() {
      return keeps
    },
    set kept(on) {
      keeps = on
    },
    get elbowAt() {
      return elbowAt
    },
    set elbowAt(place) {
      elbowAt = place
    },
    get elbowHeight() {
      return elbowHeight
    },
    set elbowHeight(height) {
      elbowHeight = height
    },
    reset() {
      warm = false
      twisted = 0
      round = false
      crossing = false
      // how many solves the last target was missed for, the posture to be tried next and how fast the angles were going are the last hold's: kept, the same blow fell into another posture after another one
      stuck = 0
      nextSeed = 0
      across = true
      speed.fill(0)
    },
    get hold() {
      return warm ? { theta: theta.slice(), first: first.slice(), shown: shown.slice(), given: given.slice() } : null
    },
    goOn(hold) {
      theta.set(hold.theta)
      first.set(hold.first)
      shown.set(hold.shown)
      given.set(hold.given)
      speed.fill(0)
      warm = true
    },
    solve(pose, position, quaternion, freeAxis, seconds) {
      for (let k = 0; k < N; k++) work[slots[k]!] = pose[slots[k]!]!
      // the rest of the body as the pose has it
      for (let i = 0; i < pose.length; i++) if (!slots.includes(i)) work[i] = pose[i]!
      for (let k = 0; k < 3; k++) target[k] = position[k]!
      for (let k = 0; k < 4; k++) target[3 + k] = quaternion[k]!
      free = freeAxis !== undefined
      if (freeAxis) {
        // the axis, given in the wrist's own frame, turned into the world by the target's orientation
        const qx = quaternion[0]!, qy = quaternion[1]!, qz = quaternion[2]!, qw = quaternion[3]!
        const tx = 2 * (qy * freeAxis[2] - qz * freeAxis[1])
        const ty = 2 * (qz * freeAxis[0] - qx * freeAxis[2])
        const tz = 2 * (qx * freeAxis[1] - qy * freeAxis[0])
        axis[0] = freeAxis[0] + qw * tx + qy * tz - qz * ty
        axis[1] = freeAxis[1] + qw * ty + qz * tx - qx * tz
        axis[2] = freeAxis[2] + qw * tz + qx * ty - qy * tx
      }
      if (!warm) for (let k = 0; k < N; k++) theta[k] = pose[slots[k]!]!
      if (led) for (let k = 0; k < N; k++) theta[k] = theta[k]! + (led.angles[k]! - theta[k]!) * led.share
      previous.set(theta)
      for (let k = 0; k < N; k++) anchor[k] = theta[k]! + TRACKING_LEAN * (rest[k]! - theta[k]!)
      let iterations = descend(round)
      if (keeps && warm && Math.sqrt(error[0]! * error[0]! + error[1]! * error[1]! + error[2]! * error[2]!) > seedAbove) {
        const placed = placeFirst() + changeCost()
        best.set(theta)
        iterations += descend(true)
        if (placeFirst() + changeCost() >= placed) {
          theta.set(best)
          measure(theta, base)
        }
      }
      // a descent that stopped short (a limit, a fold of the elbow) tries again from the postures an arm takes to reach, and keeps the nearest
      // the first solve (no pose to start from) tries every posture the arm takes to reach; a tracking one, a couple, and only for a target the descent stopped far from
      const cold = !warm
      stuck = reached() || Math.sqrt(error[0]! * error[0]! + error[1]! * error[1]! + error[2]! * error[2]!) <= seedAbove && crash[0]! <= CLEAR_TOLERANCE * 5 ? 0 : stuck + 1
      if (!reached() && (cold || (!keeps && stuck % seedEvery === 1))) {
        best.set(theta)
        measureDistance()
        const margin = cold || !steady ? 0 : POSTURE_GAIN
        let nearest = measured[0]! - margin
        // going round the ends it may stop dead for a solve: it goes on the way it was going, and if that is no better the plain way keeps the hand on its place, the turn left to the next
        for (let way = 0; way < 2 && round && !cold; way++) {
          const placed = placeFirst()
          best.set(theta)
          for (let k = 0; k < N; k++) theta[k] = previous[k]! + (way ? 0 : moved[k]!)
          iterations += descend(!way)
          if (placeFirst() < placed) {
            measureDistance()
            nearest = measured[0]! - margin
            best.set(theta)
            break
          }
          theta.set(best)
          measure(theta, base)
        }
        // from where it stopped, round the ends it stopped against
        if (steady && !reached()) {
          iterations += descend(true)
          measureDistance()
          if (measured[0]! < nearest) {
            nearest = measured[0]!
            best.set(theta)
            round = true
          }
        }
        // (out of the arm's length none of them reaches: the first solve tries a couple too, not all of them, 900 steps in one frame when a shield was taken up)
        const seeds = cold && !isBeyond() ? SEEDS.length : SEEDS_PER_SOLVE
        for (let tried = 0; !reached() && tried < seeds; tried++) {
          if (!cold && tried === 0 && obstacles.length > 0) theta.set(across ? ACROSS : first)
          else {
            theta.set(SEEDS[nextSeed]!)
            nextSeed = (nextSeed + 1) % SEEDS.length
          }
          iterations += descend(obstacles.length > 0)
          measureDistance()
          if (measured[0]! < nearest) {
            nearest = measured[0]!
            best.set(theta)
            round = obstacles.length > 0
          }
          if (reached()) break
        }
        for (let k = 0; k < N; k++) if (warm && steady && Math.abs(best[k]! - previous[k]!) > CROSSING_STEP) {
          crossing = true
          calm = false
        }
        theta.set(best)
        measure(theta, base)
        across = !across
      }
      twisted = steady && !cold && stuck === 0 && !crossing && Math.sqrt(error[3]! * error[3]! + error[4]! * error[4]! + error[5]! * error[5]!) / turnWeight > TURNED_WRONG ? twisted + 1 : 0
      if (twisted > 0 && twisted % FIRST_EVERY === 0) {
        best.set(theta)
        measureDistance()
        const nearest = measured[0]! - POSTURE_GAIN / 4
        theta.set(first)
        iterations += descend(obstacles.length > 0)
        measureDistance()
        if (measured[0]! < nearest) {
          for (let k = 0; k < N; k++) if (Math.abs(theta[k]! - previous[k]!) > CROSSING_STEP) crossing = calm = true
          round = obstacles.length > 0
        } else {
          theta.set(best)
          measure(theta, base)
        }
      }
      if (cold) first.set(theta)
      // as many of the crossing's own steps as fit in the time that went by: in a slow frame the arm goes as far as it does in the quick ones, or it falls behind what it holds
      const inTime = seconds === undefined ? 1 : Math.max(1, Math.min(CROSSING_MOST_STEPS, Math.round(seconds * CROSSING_RATE)))
      // it starts off with one of them and gathers way: all at once the elbow leapt 3 cm in the first frame
      crossed = crossing && steady ? crossed + 1 : 0
      const steps = crossed === 0 ? inTime : Math.min(inTime, calm ? 1 + Math.floor(crossed / CALM_FOR) : crossed)
      if (crossing || (round && !cold && steady)) {
        measure(theta, base)
        for (let k = 0; k < 3; k++) goalTurn[k] = error[3 + k]!
        let pass = 0
        for (let most = steps; ; most++) {
          for (; pass < most; pass++) {
            crossing = false
            for (let k = 0; k < N; k++) {
              const way = theta[k]! - shown[k]!
              const most = CROSSING_STEP + Math.min(Math.abs(speed[k]!), CROSSING_EASE * Math.abs(way))
              if (Math.abs(way) > most) crossing = true
              speed[k] = Math.max(-most, Math.min(most, way))
              shown[k] = shown[k]! + speed[k]!
            }
            if (!crossing) break
          }
          measure(shown, base)
          given.set(shown)
          if (!crossing) break
          // between two postures of the arm the hand is off its place: the arm is brought to it from there
          measureDistance()
          const off = measured[0]!
          best.set(theta)
          theta.set(shown)
          anchor.set(shown)
          iterations += descend()
          measureDistance()
          if (measured[0]! < off) given.set(theta)
          else measure(shown, base)
          theta.set(best)
          // a hand that falls behind its place, or is on it but turned (its fingers go through what it holds), has no time for the slow start
          if (Math.sqrt(error[0]! * error[0]! + error[1]! * error[1]! + error[2]! * error[2]!) > seedAbove) calm = false
          if (pass >= inTime || turnedFromGoal() < TURNED_IN_CROSSING) break
        }
      } else {
        measure(theta, base)
        for (let k = 0; k < N; k++) speed[k] = cold ? 0 : (theta[k]! - shown[k]!) / steps
        shown.set(theta)
        given.set(theta)
      }
      warm = true
      reach.positionError = Math.sqrt(error[0]! * error[0]! + error[1]! * error[1]! + error[2]! * error[2]!)
      reach.angleError = Math.sqrt(error[3]! * error[3]! + error[4]! * error[4]! + error[5]! * error[5]!) / turnWeight
      reach.iterations = iterations
      for (let k = 0; k < N; k++) {
        moved[k] = cold ? 0 : theta[k]! - previous[k]!
        pose[slots[k]!] = given[k]!
      }
      return reach
    },
  }
}
