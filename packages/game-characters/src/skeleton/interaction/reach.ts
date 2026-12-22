import { SUPPORT_STRIDE, copyJoints, createPosedSkeleton, jointsUnder, lowestSupport, poseJoints, poseSkeleton, poseSlot } from '../skeleton'
import type { PosedSkeleton, Skeleton } from '../skeleton'

/**
 * Inverse kinematics on the pure skeleton: some joint angles of a pose (`slots`) are moved until named points of the body reach their targets, while other points keep out of
 * a volume (the partner's body) and the angles stay near the pose they started from. Damped least squares (Levenberg-Marquardt) on a numeric Jacobian, each trial pose run
 * through the skeleton's forward kinematics (the joints under the moved angles alone: the bytes are the whole body's), so every angle stays inside its cited range (the clamped
 * angles are what the solver keeps) and the body stands on its sole. Pure and allocation-free once made: the interactions solve their contacts with it while they are staged, never
 * per frame.
 */

/** A point carried by a joint: where it is in the reference pose (world metres); posed, it moves rigidly with the joint. */
export type ReachPoint = { readonly joint: string; readonly at: readonly [number, number, number] }

/** How deep point `point` (its index in the solver's points), at (x, y, z) in the body's own frame, is inside something it must stay out of, metres; 0 outside. It must be a pure function of its
 * arguments: it is not called again for a point the moved angle does not carry, and it cannot read `ReachSolver.posed` during a solve (that is only brought up to date at the end). */
export type DepthOf = (x: number, y: number, z: number, point: number) => number

export type ReachSolver = {
  readonly skeleton: Skeleton
  /** The pose slots the solver moves, in the order given. */
  readonly slots: Int32Array
  /** The posed skeleton of the last pose the solver read (`pointsOf` or `solve`). */
  readonly posed: PosedSkeleton
  /** Writes the posed world position of every point (3 numbers each) of `pose` into `out`. */
  pointsOf(pose: Float64Array, out: Float64Array): void
  /**
   * Moves the slots of `pose` (in place) so that each point `k` with `weights[k] > 0` goes to `targets[3k..3k+2]`, each of the `avoid` points stays out of `depthOf`, and the
   * slots stay near `rest` (the same layout as `pose`). Returns the largest distance of a weighted point from its target after the solve, metres.
   */
  solve(pose: Float64Array, targets: Float64Array, weights: Float64Array, rest: Float64Array, depthOf?: DepthOf, iterations?: number): number
}

/** How strongly the slots are held to the rest pose, per degree, against a metre of target error: a degree off rest weighs as 0.1 mm off target. */
const REST_PER_DEGREE = 0.0001
/** The weight of a millimetre inside the avoided volume against a millimetre off target. */
const AVOID_WEIGHT = 3
/** The step of the numeric derivative, degrees. */
const STEP = 0.05

/**
 * A solver for `slots` (`joint.axis` names) and `points` of one skeleton. `avoid` lists the indices of the points that must keep out of the `depthOf` volume of a solve
 * (the elbow, the forearm, the hand and the fingertips of an arm that goes around a partner). `stand` false poses the body at the pose's own root height instead of on its sole
 * (`poseSkeleton`'s `stand`): the legs are solved under a pelvis held where the caller puts it (standing, bending one leg only hands the body to the other foot, so a pelvis that both
 * legs have to bend to lower does not come down).
 */
export function createReachSolver(skeleton: Skeleton, slotNames: readonly string[], points: readonly ReachPoint[], avoid: readonly number[] = [], stand = true): ReachSolver {
  const slots = Int32Array.from(
    slotNames.map((name) => {
      const [joint, axis] = name.split('.') as [string, string]
      const slot = poseSlot(skeleton, joint, axis)
      if (slot < 0) throw new Error(`reach: no joint axis ${name}`)
      return slot
    }),
  )
  const joints = Int32Array.from(
    points.map((point) => {
      const j = skeleton.index.get(point.joint)
      if (j === undefined) throw new Error(`reach: no joint ${point.joint}`)
      return j
    }),
  )
  // the points in their joint's frame: the frames are aligned with the world in the reference pose, so the local offset is the difference of the reference positions
  const local = new Float64Array(points.length * 3)
  points.forEach((point, k) => {
    for (let c = 0; c < 3; c++) local[k * 3 + c] = point.at[c]! - skeleton.reference[joints[k]! * 3 + c]!
  })
  const avoided = Int32Array.from(avoid)
  const n = slots.length
  const posed = createPosedSkeleton(skeleton)
  const residualSize = points.length * 3 + avoided.length + n
  const residual = new Float64Array(residualSize)
  const trial = new Float64Array(residualSize)
  const jacobian = new Float64Array(residualSize * n)
  /** The normal matrix before damping: the same for every attempt of an iteration. */
  const hessian = new Float64Array(n * n)
  const normal = new Float64Array(n * n)
  const gradient = new Float64Array(n)
  const step = new Float64Array(n)
  const saved = new Float64Array(n)
  const world = new Float64Array(points.length * 3)

  // ---- what a solve reads (`prepare`): the points it weighs or keeps out, and the joints that place them ----
  const { count, parent, support } = skeleton
  /** The body posed before it stands: at the pose accepted, and at the one tried. */
  const at = createPosedSkeleton(skeleton)
  const work = createPosedSkeleton(skeleton)
  /** The joint each slot turns, and (by slot and joint) the joints under it. */
  const turned = Int32Array.from(slots, (slot) => skeleton.slot.findIndex((first, j) => first <= slot && slot < first + skeleton.slotCount[j]!))
  const under = new Uint8Array(n * count)
  for (let s = 0; s < n; s++) for (const j of jointsUnder(skeleton, [turned[s]!])) under[s * count + j] = 1
  const underAny = new Uint8Array(count)
  for (let s = 0; s < n; s++) for (let j = 0; j < count; j++) if (under[s * count + j]) underAny[j] = 1
  const keptOut = new Uint8Array(points.length)
  for (const k of avoided) keptOut[k] = 1
  const needed = new Uint8Array(count)
  const everyJoint = Int32Array.from({ length: count }, (_, j) => j)
  /** The joints each slot moves among the needed ones, slot after slot (`moved[movedFrom[s]..movedFrom[s + 1])`), and those any slot moves. */
  const moved = new Int32Array(n * count)
  const movedFrom = new Int32Array(n + 1)
  const movedAny = new Int32Array(count)
  let movedAnyCount = 0
  /** The rows of the residual that can be other than 0, in order, but the last `n` (the hold to rest: row `s` answers to slot `s` alone). */
  const rows = new Int32Array(points.length * 3 + avoided.length)
  let rowCount = 0
  /** Whether a slot moves the sole, which moves the whole body up or down. */
  const lifts = new Uint8Array(n)
  let liftsAny = false

  const pointsAt = (pose: Float64Array, out: Float64Array): void => {
    poseSkeleton(skeleton, pose, posed, stand)
    const { position, orientation } = posed
    for (let k = 0; k < points.length; k++) {
      const j = joints[k]!
      const qx = orientation[j * 4]!, qy = orientation[j * 4 + 1]!, qz = orientation[j * 4 + 2]!, qw = orientation[j * 4 + 3]!
      const x = local[k * 3]!, y = local[k * 3 + 1]!, z = local[k * 3 + 2]!
      const tx = 2 * (qy * z - qz * y)
      const ty = 2 * (qz * x - qx * z)
      const tz = 2 * (qx * y - qy * x)
      out[k * 3] = position[j * 3]! + x + qw * tx + qy * tz - qz * ty
      out[k * 3 + 1] = position[j * 3 + 1]! + y + qw * ty + qz * tx - qx * tz
      out[k * 3 + 2] = position[j * 3 + 2]! + z + qw * tz + qx * ty - qy * tx
    }
  }

  const REST_ROW = points.length * 3 + avoided.length
  const markNeeded = (joint: number): void => {
    for (let j = joint; j >= 0 && !needed[j]; j = parent[j]!) needed[j] = 1
  }
  /** Reads which points and joints a solve with these weights needs. */
  const prepare = (weights: Float64Array): void => {
    needed.fill(0)
    rowCount = 0
    for (let k = 0; k < points.length; k++) {
      if (!(weights[k]! > 0)) continue
      markNeeded(joints[k]!)
      for (let c = 0; c < 3; c++) rows[rowCount++] = k * 3 + c
    }
    for (let a = 0; a < avoided.length; a++) {
      markNeeded(joints[avoided[a]!]!)
      rows[rowCount++] = points.length * 3 + a
    }
    for (let s = 0; s < n; s++) markNeeded(turned[s]!)
    if (stand) for (let r = 0; r < support.length; r += SUPPORT_STRIDE) markNeeded(support[r]!)
    let size = 0
    liftsAny = false
    for (let s = 0; s < n; s++) {
      movedFrom[s] = size
      for (let j = 0; j < count; j++) if (needed[j] && under[s * count + j]) moved[size++] = j
      lifts[s] = 0
      if (stand) for (let r = 0; r < support.length; r += SUPPORT_STRIDE) if (under[s * count + support[r]!]) lifts[s] = 1
      if (lifts[s]) liftsAny = true
    }
    movedFrom[n] = size
    movedAnyCount = 0
    for (let j = 0; j < count; j++) if (needed[j] && underAny[j]) movedAny[movedAnyCount++] = j
    residual.fill(0)
    trial.fill(0)
  }

  /** Where point `k` is on the body posed in `work` and lifted by `lift`, into `world`. */
  const placePoint = (k: number, lift: number): void => {
    const { position, orientation } = work
    const j = joints[k]!
    const qx = orientation[j * 4]!, qy = orientation[j * 4 + 1]!, qz = orientation[j * 4 + 2]!, qw = orientation[j * 4 + 3]!
    const x = local[k * 3]!, y = local[k * 3 + 1]!, z = local[k * 3 + 2]!
    const tx = 2 * (qy * z - qz * y)
    const ty = 2 * (qz * x - qx * z)
    const tz = 2 * (qx * y - qy * x)
    world[k * 3] = position[j * 3]! + x + qw * tx + qy * tz - qz * ty
    world[k * 3 + 1] = position[j * 3 + 1]! + lift + y + qw * ty + qz * tx - qx * tz
    world[k * 3 + 2] = position[j * 3 + 2]! + z + qw * tz + qx * ty - qy * tx
  }

  /** The residual of `pose`, posed in `work`, into `out`; returns its squared length. */
  const residualOf = (pose: Float64Array, targets: Float64Array, weights: Float64Array, rest: Float64Array, depthOf: DepthOf | undefined, lift: number, out: Float64Array): number => {
    let r = 0
    let sum = 0
    for (let k = 0; k < points.length; k++, r += 3) {
      const w = weights[k]!
      if (w > 0 || keptOut[k]) placePoint(k, lift)
      if (!(w > 0)) continue
      for (let c = 0; c < 3; c++) {
        const v = w * (world[k * 3 + c]! - targets[k * 3 + c]!)
        out[r + c] = v
        sum += v * v
      }
    }
    for (let a = 0; a < avoided.length; a++) {
      const k = avoided[a]!
      const v = depthOf ? AVOID_WEIGHT * depthOf(world[k * 3]!, world[k * 3 + 1]!, world[k * 3 + 2]!, k) : 0
      out[r++] = v
      sum += v * v
    }
    for (let s = 0; s < n; s++) {
      const v = REST_PER_DEGREE * (pose[slots[s]!]! - rest[slots[s]!]!)
      out[r++] = v
      sum += v * v
    }
    return sum
  }

  /**
   * The column of the Jacobian of slot `s` (forward differences from `residual`, in degrees), the pose already moved by `STEP` and posed in `work`: the rows of the points the slot
   * moves; a point it does not move has the same residual, so its rows are 0.
   */
  const columnOf = (s: number, pose: Float64Array, targets: Float64Array, weights: Float64Array, rest: Float64Array, depthOf: DepthOf | undefined, lift: number): void => {
    for (let r = 0; r < rowCount; r++) jacobian[rows[r]! * n + s] = 0
    for (let k = 0; k < points.length; k++) {
      const w = weights[k]!
      if (!(w > 0 || keptOut[k]) || !(lifts[s] || under[s * count + joints[k]!])) continue
      placePoint(k, lift)
      if (w > 0) for (let c = 0; c < 3; c++) jacobian[(k * 3 + c) * n + s] = (w * (world[k * 3 + c]! - targets[k * 3 + c]!) - residual[k * 3 + c]!) / STEP
    }
    if (depthOf)
      for (let a = 0; a < avoided.length; a++) {
        const k = avoided[a]!
        if (!(lifts[s] || under[s * count + joints[k]!])) continue
        const r = points.length * 3 + a
        jacobian[r * n + s] = (AVOID_WEIGHT * depthOf(world[k * 3]!, world[k * 3 + 1]!, world[k * 3 + 2]!, k) - residual[r]!) / STEP
      }
    const slot = slots[s]!
    jacobian[(REST_ROW + s) * n + s] = (REST_PER_DEGREE * (pose[slot]! - rest[slot]!) - residual[REST_ROW + s]!) / STEP
  }

  /** Solves `normal * step = gradient` (n by n, symmetric positive definite after damping) in place by Gaussian elimination; `step` gets the answer. */
  const solveLinear = (): void => {
    for (let i = 0; i < n; i++) step[i] = gradient[i]!
    for (let col = 0; col < n; col++) {
      let pivot = col
      for (let row = col + 1; row < n; row++) if (Math.abs(normal[row * n + col]!) > Math.abs(normal[pivot * n + col]!)) pivot = row
      if (pivot !== col) {
        for (let c = 0; c < n; c++) {
          const t = normal[col * n + c]!
          normal[col * n + c] = normal[pivot * n + c]!
          normal[pivot * n + c] = t
        }
        const t = step[col]!
        step[col] = step[pivot]!
        step[pivot] = t
      }
      const d = normal[col * n + col]!
      if (Math.abs(d) < 1e-18) continue
      for (let row = col + 1; row < n; row++) {
        const f = normal[row * n + col]! / d
        if (f === 0) continue
        for (let c = col; c < n; c++) normal[row * n + c] = normal[row * n + c]! - f * normal[col * n + c]!
        step[row] = step[row]! - f * step[col]!
      }
    }
    for (let row = n - 1; row >= 0; row--) {
      let v = step[row]!
      for (let c = row + 1; c < n; c++) v -= normal[row * n + c]! * step[c]!
      const d = normal[row * n + row]!
      step[row] = Math.abs(d) < 1e-18 ? 0 : v / d
    }
  }

  /** How much the body posed in `work` goes up or down to stand on its sole (`poseSkeleton`'s). */
  const liftOf = (): number => (stand ? 0 - lowestSupport(skeleton, work) : 0)

  /** Copies the angles used (clamped into range) back into the slots of `pose`; whether any was another. */
  const keepClamped = (pose: Float64Array): boolean => {
    let changed = false
    for (let s = 0; s < n; s++) {
      const slot = slots[s]!
      if (pose[slot] === work.angles[slot]) continue
      pose[slot] = work.angles[slot]!
      changed = true
    }
    return changed
  }

  return {
    skeleton,
    slots,
    posed,
    pointsOf: pointsAt,
    solve(pose, targets, weights, rest, depthOf, iterations = 40) {
      prepare(weights)
      poseSkeleton(skeleton, pose, work, false)
      if (keepClamped(pose)) poseSkeleton(skeleton, pose, work, false)
      copyJoints(work, at, everyJoint, 0, count)
      let lift = liftOf()
      let cost = residualOf(pose, targets, weights, rest, depthOf, lift, residual)
      let damping = 1e-4
      for (let it = 0; it < iterations && cost > 1e-10; it++) {
        // the Jacobian, one slot at a time (forward differences, in degrees)
        for (let s = 0; s < n; s++) {
          const slot = slots[s]!
          const was = pose[slot]!
          pose[slot] = was + STEP
          poseJoints(skeleton, pose, work, moved, movedFrom[s]!, movedFrom[s + 1]!)
          columnOf(s, pose, targets, weights, rest, depthOf, lifts[s] ? liftOf() : lift)
          pose[slot] = was
          copyJoints(at, work, moved, movedFrom[s]!, movedFrom[s + 1]!)
        }
        for (let a = 0; a < n; a++) {
          let g = 0
          for (let k = 0; k < rowCount; k++) g -= jacobian[rows[k]! * n + a]! * residual[rows[k]!]!
          gradient[a] = g - jacobian[(REST_ROW + a) * n + a]! * residual[REST_ROW + a]!
          for (let b = a; b < n; b++) {
            let v = 0
            for (let k = 0; k < rowCount; k++) v += jacobian[rows[k]! * n + a]! * jacobian[rows[k]! * n + b]!
            if (a === b) v += jacobian[(REST_ROW + a) * n + a]! * jacobian[(REST_ROW + a) * n + a]!
            hessian[a * n + b] = v
            hessian[b * n + a] = v
          }
        }
        let improved = false
        for (let attempt = 0; attempt < 6 && !improved; attempt++) {
          normal.set(hessian)
          for (let a = 0; a < n; a++) normal[a * n + a] = hessian[a * n + a]! * (1 + damping) + 1e-12
          solveLinear()
          for (let s = 0; s < n; s++) {
            saved[s] = pose[slots[s]!]!
            // never more than 20 degrees a step: the derivative holds near the pose only
            pose[slots[s]!] = saved[s]! + Math.max(-20, Math.min(20, step[s]!))
          }
          poseJoints(skeleton, pose, work, movedAny, 0, movedAnyCount)
          if (keepClamped(pose)) poseJoints(skeleton, pose, work, movedAny, 0, movedAnyCount)
          const nextLift = liftsAny ? liftOf() : lift
          const next = residualOf(pose, targets, weights, rest, depthOf, nextLift, trial)
          if (next < cost) {
            // converged: the step bought less than a ten-thousandth of what was left
            if (cost - next < cost * 1e-4) it = iterations
            cost = next
            lift = nextLift
            residual.set(trial)
            copyJoints(work, at, movedAny, 0, movedAnyCount)
            damping = Math.max(1e-7, damping / 3)
            improved = true
          } else {
            for (let s = 0; s < n; s++) pose[slots[s]!] = saved[s]!
            copyJoints(at, work, movedAny, 0, movedAnyCount)
            damping *= 8
          }
        }
        if (!improved) break
      }
      pointsAt(pose, world)
      let worst = 0
      for (let k = 0; k < points.length; k++) {
        if (!(weights[k]! > 0)) continue
        worst = Math.max(worst, Math.hypot(world[k * 3]! - targets[k * 3]!, world[k * 3 + 1]! - targets[k * 3 + 1]!, world[k * 3 + 2]! - targets[k * 3 + 2]!))
      }
      return worst
    },
  }
}
