import { createPosedSkeleton, poseSkeleton, poseSlot } from '../skeleton'
import type { PosedSkeleton, Skeleton } from '../skeleton'

/**
 * Inverse kinematics on the pure skeleton: some joint angles of a pose (`slots`) are moved until named points of the body reach their targets, while other points keep out of
 * a volume (the partner's body) and the angles stay near the pose they started from. Damped least squares (Levenberg-Marquardt) on a numeric Jacobian, each trial pose run
 * through `poseSkeleton`, so every angle stays inside its cited range (the clamped angles are what the solver keeps) and the body stands on its sole. Pure and allocation-free
 * once made: the interactions solve their contacts with it while they are staged, never per frame.
 */

/** A point carried by a joint: where it is in the reference pose (world metres); posed, it moves rigidly with the joint. */
export type ReachPoint = { readonly joint: string; readonly at: readonly [number, number, number] }

/** How deep point `point` (its index in the solver's points), at (x, y, z) in the body's own frame, is inside something it must stay out of, metres; 0 outside. */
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
  const normal = new Float64Array(n * n)
  const gradient = new Float64Array(n)
  const step = new Float64Array(n)
  const saved = new Float64Array(n)
  const world = new Float64Array(points.length * 3)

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

  /** The residual of `pose` into `out`; returns its squared length. */
  const residualOf = (pose: Float64Array, targets: Float64Array, weights: Float64Array, rest: Float64Array, depthOf: DepthOf | undefined, out: Float64Array): number => {
    pointsAt(pose, world)
    let r = 0
    let sum = 0
    for (let k = 0; k < points.length; k++) {
      const w = weights[k]!
      for (let c = 0; c < 3; c++) {
        const v = w > 0 ? w * (world[k * 3 + c]! - targets[k * 3 + c]!) : 0
        out[r++] = v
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

  /** Copies the angles `poseSkeleton` used (clamped into range) back into the slots of `pose`. */
  const keepClamped = (pose: Float64Array): void => {
    poseSkeleton(skeleton, pose, posed, stand)
    for (let s = 0; s < n; s++) pose[slots[s]!] = posed.angles[slots[s]!]!
  }

  return {
    skeleton,
    slots,
    posed,
    pointsOf: pointsAt,
    solve(pose, targets, weights, rest, depthOf, iterations = 40) {
      keepClamped(pose)
      let cost = residualOf(pose, targets, weights, rest, depthOf, residual)
      let damping = 1e-4
      for (let it = 0; it < iterations && cost > 1e-10; it++) {
        // the Jacobian, one slot at a time (forward differences, in degrees)
        for (let s = 0; s < n; s++) {
          const slot = slots[s]!
          const was = pose[slot]!
          pose[slot] = was + STEP
          residualOf(pose, targets, weights, rest, depthOf, trial)
          pose[slot] = was
          for (let r = 0; r < residualSize; r++) jacobian[r * n + s] = (trial[r]! - residual[r]!) / STEP
        }
        for (let a = 0; a < n; a++) {
          let g = 0
          for (let r = 0; r < residualSize; r++) g -= jacobian[r * n + a]! * residual[r]!
          gradient[a] = g
        }
        let improved = false
        for (let attempt = 0; attempt < 6 && !improved; attempt++) {
          for (let a = 0; a < n; a++) {
            for (let b = a; b < n; b++) {
              let v = 0
              for (let r = 0; r < residualSize; r++) v += jacobian[r * n + a]! * jacobian[r * n + b]!
              normal[a * n + b] = v
              normal[b * n + a] = v
            }
            normal[a * n + a] = normal[a * n + a]! * (1 + damping) + 1e-12
          }
          solveLinear()
          for (let s = 0; s < n; s++) {
            saved[s] = pose[slots[s]!]!
            // never more than 20 degrees a step: the derivative holds near the pose only
            pose[slots[s]!] = saved[s]! + Math.max(-20, Math.min(20, step[s]!))
          }
          keepClamped(pose)
          const next = residualOf(pose, targets, weights, rest, depthOf, trial)
          if (next < cost) {
            // converged: the step bought less than a ten-thousandth of what was left
            if (cost - next < cost * 1e-4) it = iterations
            cost = next
            residual.set(trial)
            damping = Math.max(1e-7, damping / 3)
            improved = true
          } else {
            for (let s = 0; s < n; s++) pose[slots[s]!] = saved[s]!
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
