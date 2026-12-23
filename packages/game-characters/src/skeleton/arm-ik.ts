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
/** The weight of the turn about the free axis a target names (a hand closed on a round haft turns about it with nothing changed but where the palm sits): the arm takes the roll that suits it. */
const ROLL_WEIGHT = 0.01
/** The pull toward the natural posture along the arm's redundancy (the elbow's swing about the shoulder-wrist line), per unit of error. */
const POSTURE_PULL = 0.08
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
/**
 * Postures the arm tries from when a descent from where it was stopped short (a limit, a fold of the elbow): a grid of the shoulder's raise, the swing across, the elbow's bend and the
 * forearm's turn, nearest to a natural reach first.
 */
const SEEDS: readonly Float64Array[] = [0, 70, 130].flatMap((raise) => [20, -20].flatMap((across) => [40, 100].flatMap((elbow) => [-40, 40].map((turn) => Float64Array.of(raise, 20 + across, across, elbow, turn, 0, 0)))))
const POSITION_TOLERANCE = 0.0005
const ANGLE_TOLERANCE = 0.01

/** How near a solve came: metres and radians (the hand's turn); `iterations` it took. A target the arm cannot reach (its length, its ranges) leaves the error it could not close. */
export type ArmReach = { positionError: number; angleError: number; iterations: number }

export type ArmIk = {
  readonly side: Side
  /** Solves the arm of `pose` for the wrist joint at `position` with `quaternion` (x, y, z, w) in the skeleton's frame, writing the seven angles into `pose`. `freeAxis` (in the wrist's own frame): the turn about it counts for next to nothing, `angleError` is then the rest of the turn (a hand closed on a round haft may roll about it). Returns the shared `reach` it filled. */
  solve(pose: Float64Array, position: Float64Array, quaternion: Float64Array, freeAxis?: readonly [number, number, number]): ArmReach
  /** Forgets the last solution: the next solve starts from the angles of the pose it is given. */
  reset(): void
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
export type ArmColumn = { readonly joint: string; readonly x: number; readonly z: number; readonly ahead: number; readonly low: number; readonly high: number }

/** What is worn on the body: a block square to `joint`'s frame, its middle at `center` and `half` as large each way (metres, with the arm's own thickness). */
export type ArmBlock = { readonly joint: string; /** Only the upper arm goes round it: the hand is let to what it takes things from. */ readonly upperOnly?: boolean; readonly center: readonly [number, number, number]; readonly half: readonly [number, number, number] }
export type ArmObstacle = ArmColumn | ArmBlock

/** Where along the upper arm and the forearm the arm must be clear of what it goes round (the shoulder itself hangs from the trunk). */
const CLEAR_UPPER = [0.6, 0.8, 1] as const
const CLEAR_FOREARM = [0.25, 0.5, 0.75, 0.95] as const
/** How much of the way out of an obstacle one step tries (the part of it that would move the hand is taken away), and the depth that is let be, metres. */
const CLEAR_GAIN = 2
const CLEAR_TOLERANCE = 0.002

export const createArmIk = (skeleton: Skeleton, side: Side, obstacles: readonly ArmObstacle[] = []): ArmIk => {
  const slots = slotsOf(skeleton, side)
  const wrist = skeleton.index.get(`wrist${side}`)!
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
  const delta = new Float64Array(M)
  const reach: ArmReach = { positionError: 0, angleError: 0, iterations: 0 }
  const seedAbove = obstacles.length > 0 ? SEED_ABOVE_ROUND : SEED_ABOVE
  /** The angles of the first solve, how the arm holds what it was given to hold: tried before the seeds when it is stuck on its way back there. */
  const first = new Float64Array(N)
  let warm = false
  let nextSeed = 0
  let stuck = 0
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
  const crash = new Float64Array(2)
  /** How deep the arm of the last `forward` is in the obstacles (metres, the points summed), into `crash[into]`. */
  const crashInto = (into: number): void => {
    let depth = 0
    for (let k = 0; k < around.length; k++) {
      const obstacle = around[k]!, at = obstacle.at
      const q = at * 4, qx = -posed.orientation[q]!, qy = -posed.orientation[q + 1]!, qz = -posed.orientation[q + 2]!, qw = posed.orientation[q + 3]!
      for (let part = 0; part < 2; part++) {
        const from = part === 0 ? joints.shoulder : joints.elbow, to = part === 0 ? joints.elbow : joints.wrist
        const shares = part === 0 ? CLEAR_UPPER : CLEAR_FOREARM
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

  const target = new Float64Array(7)
  /** The free axis of the target in the world (unit), when the solve names one. */
  const axis = new Float64Array(3)
  let free = false
  /** The rotation vector at `from[at..]` weighted into `out[to..]`: the turn about the free axis counts for little. */
  const weigh = (from: Float64Array, at: number, out: Float64Array, to: number): void => {
    const x = from[at]!, y = from[at + 1]!, z = from[at + 2]!
    if (!free) {
      out[to] = x * ORIENTATION_WEIGHT
      out[to + 1] = y * ORIENTATION_WEIGHT
      out[to + 2] = z * ORIENTATION_WEIGHT
      return
    }
    const roll = x * axis[0]! + y * axis[1]! + z * axis[2]!
    const extra = ROLL_WEIGHT - ORIENTATION_WEIGHT
    out[to] = x * ORIENTATION_WEIGHT + roll * axis[0]! * extra
    out[to + 1] = y * ORIENTATION_WEIGHT + roll * axis[1]! * extra
    out[to + 2] = z * ORIENTATION_WEIGHT + roll * axis[2]! * extra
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
  const reached = (): boolean => crash[0]! <= CLEAR_TOLERANCE && Math.sqrt(error[0]! * error[0]! + error[1]! * error[1]! + error[2]! * error[2]!) < POSITION_TOLERANCE && Math.sqrt(error[3]! * error[3]! + error[4]! * error[4]! + error[5]! * error[5]!) / ORIENTATION_WEIGHT < ANGLE_TOLERANCE

  /** Descends from the angles in `theta` toward the target; returns the steps it took (the error is left in `error`, the pose in `base`). */
  const descend = (): number => {
    measure(theta, base)
    let iterations = 0
    let lastDistance = Infinity
    let stalled = 0
    for (; iterations < MAX_ITERATIONS; iterations++) {
      const positionError = Math.sqrt(error[0]! * error[0]! + error[1]! * error[1]! + error[2]! * error[2]!)
      const angleError = Math.sqrt(error[3]! * error[3]! + error[4]! * error[4]! + error[5]! * error[5]!) / ORIENTATION_WEIGHT
      if (positionError < POSITION_TOLERANCE && angleError < ANGLE_TOLERANCE && crash[0]! <= CLEAR_TOLERANCE) break
      measureDistance()
      stalled = lastDistance - measured[0]! < STALL_GAIN ? stalled + 1 : 0
      if (stalled >= STALL_STEPS) break
      lastDistance = measured[0]!
      // the Jacobian by a probe of each angle; the probe that the joint's range clamps goes the other way, and one blocked both ways leaves its column zero
      for (let k = 0; k < N; k++) {
        const kept = theta[k]!
        let used = PROBE
        theta[k] = kept + PROBE
        forward(theta, probe)
        if (Math.abs(theta[k]! - kept) < PROBE * 0.5) {
          used = -PROBE
          theta[k] = kept - PROBE
          forward(theta, probe)
          if (Math.abs(theta[k]! - kept) < PROBE * 0.5) used = 0
        }
        const moved = used === 0 ? 0 : theta[k]! - kept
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
      // forward() left the posed state at the last probe: the base is measured again below
      // normal = J J^T + damping^2 I; solve for the error and for J times the pull toward the rest posture (the redundancy)
      const damping = Math.max(DAMPING_FLOOR, DAMPING * Math.min(1, (positionError + angleError * ORIENTATION_WEIGHT) / DAMPING_RANGE))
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
      for (let k = 0; k < N; k++) want[k] = outward > 0 ? -outward * slope[k]! : POSTURE_PULL * (rest[k]! - theta[k]!)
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
      for (let k = 0; k < N; k++) theta[k] = theta[k]! + step[k]! * scale
      measure(theta, base)
    }
    measure(theta, base)
    return iterations
  }

  return {
    side,
    reset() {
      warm = false
    },
    solve(pose, position, quaternion, freeAxis) {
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
      let iterations = descend()
      // a descent that stopped short (a limit, a fold of the elbow) tries again from the postures an arm takes to reach, and keeps the nearest
      // the first solve (no pose to start from) tries every posture the arm takes to reach; a tracking one, a couple, and only for a target the descent stopped far from
      const cold = !warm
      stuck = reached() || Math.sqrt(error[0]! * error[0]! + error[1]! * error[1]! + error[2]! * error[2]!) <= seedAbove && crash[0]! <= CLEAR_TOLERANCE * 5 ? 0 : stuck + 1
      if (!reached() && (cold || stuck % SEED_EVERY === 1)) {
        best.set(theta)
        measureDistance()
        let nearest = measured[0]!
        for (let tried = 0; tried < (cold ? SEEDS.length : SEEDS_PER_SOLVE); tried++) {
          if (!cold && tried === 0 && obstacles.length > 0) theta.set(first)
          else {
            theta.set(SEEDS[nextSeed]!)
            nextSeed = (nextSeed + 1) % SEEDS.length
          }
          iterations += descend()
          measureDistance()
          if (measured[0]! < nearest) {
            nearest = measured[0]!
            best.set(theta)
          }
          if (reached()) break
        }
        theta.set(best)
      }
      measure(theta, base)
      if (cold) first.set(theta)
      warm = true
      reach.positionError = Math.sqrt(error[0]! * error[0]! + error[1]! * error[1]! + error[2]! * error[2]!)
      reach.angleError = Math.sqrt(error[3]! * error[3]! + error[4]! * error[4]! + error[5]! * error[5]!) / ORIENTATION_WEIGHT
      reach.iterations = iterations
      for (let k = 0; k < N; k++) pose[slots[k]!] = theta[k]!
      return reach
    },
  }
}
