import walk from './walk-gait.json'
import { createPosedSkeleton, lowestSupport, poseSkeleton, poseSlot } from './skeleton'
import type { Side } from './joints'
import type { Skeleton } from './skeleton'

/**
 * Ground contact of a gait cycle (spec 027): the stance leg is as long as the body is high. The body stands on whichever foot is lower (`poseSkeleton`), so a cycle whose legs are keyed
 * without regard to the pelvis lets the supporting leg shorten or lengthen by centimetres in a few frames, and the pelvis follows it: a step in height at every heel strike, the little hop of
 * a keyed walk. Here the pelvis keeps the path of a walking body (highest at midstance, lowest in the middle of each double support, the excursion of `walk-gait.json`) and each leg in
 * contact is solved (hip, knee and ankle flexion) to put its sole on the floor at that height with the foot where the cycle keys it (the ankle's distance from the pelvis, the foot's pitch:
 * the heel rocker, the flat foot, the heel rise), so both legs carry the same body through the double support and the path has no corner. After toe-off the legs go back to the swing curves of
 * the cycle over the initial swing. Every number is a phase or a share from `walk-gait.json`; the leg lengths come from the body.
 */
export type Stance = {
  /** Phase of the stride (0 = heel strike of the foot) at the middle of the single support, where the pelvis is highest. */
  readonly midstance: number
  /** Phase at which the foot leaves the floor. */
  readonly toeOff: number
  /** Phase at which the knee is back on the swing curve. */
  readonly initialSwingEnd: number
  /** Vertical excursion of the pelvis as a share of the hip height. */
  readonly excursionOfHipHeight: number
}

export const WALK_STANCE: Stance = { midstance: walk.midstance.value, toeOff: walk.toeOff.value, initialSwingEnd: walk.initialSwingEnd.value, excursionOfHipHeight: walk.comExcursionOfHipHeight.value }

const SIDES: readonly Side[] = ['L', 'R']
const AXES = ['hip', 'knee', 'ankle'] as const
const ITERATIONS = 40
const PROBE_DEGREES = 0.05
const TOLERANCE = 1e-7
/** Pull toward the angles the solve started from (the keyed ones, or the previous key's answer) in the least squares: weak next to the residuals (metres and radians against degrees), enough to pick the answer nearest that start when the foot's distance, which the cycle's keys give only roughly, is not reachable together with its pitch and the pelvis height. */
const KEYED_PULL = 1e-7
/** The weights of the three residuals (pelvis height, ankle distance, foot pitch): the foot is on the floor first, the distance last. */
const WEIGHTS = [10, 0.5, 1] as const
/** The least damping of the Levenberg-Marquardt step. */
const DAMPING = 1e-9

/** Sets the sagittal angles of every key of a cycle (`poses`, one per key, at `phases` of the stride; the legs half a stride apart) so that each leg in contact puts its sole at the pelvis path's height. */
export const plantStance = (skeleton: Skeleton, stance: Stance, phases: readonly number[], poses: readonly Float64Array[]): void => {
  const posed = createPosedSkeleton(skeleton)
  const pelvis = skeleton.index.get('pelvis') ?? 0
  const work = new Float64Array(skeleton.poseSize)
  const slotsOf = (side: Side): { slot: number; lo: number; hi: number }[] =>
    AXES.map((joint, n) => {
      const id = `${joint}${side}`
      const slot = poseSlot(skeleton, id, n === 2 ? 'dorsiflexion' : 'flexion')
      const index = skeleton.index.get(id)!
      const axis = slot - skeleton.slot[index]!
      return { slot, lo: skeleton.min[index * 3 + axis]!, hi: skeleton.max[index * 3 + axis]! }
    })
  const joints = { L: slotsOf('L'), R: slotsOf('R') }
  const ankleOf = { L: skeleton.index.get('ankleL')!, R: skeleton.index.get('ankleR')! }
  /** What a leg does in a pose: the pelvis height above its lowest sole point, the ankle's distance forward of the pelvis, the foot's pitch (the forward axis of the foot against the horizontal). */
  const legState = (pose: Float64Array, side: Side, out: Float64Array): void => {
    poseSkeleton(skeleton, pose, posed, false)
    const ankle = ankleOf[side]
    const q = ankle * 4
    const [x, y, z, w] = [posed.orientation[q]!, posed.orientation[q + 1]!, posed.orientation[q + 2]!, posed.orientation[q + 3]!]
    out[0] = posed.position[pelvis * 3 + 1]! - lowestSupport(skeleton, posed, side)
    out[1] = posed.position[ankle * 3 + 2]! - posed.position[pelvis * 3 + 2]!
    // the foot's forward axis (0, 0, 1) in the world: its y and z give the pitch
    out[2] = Math.atan2(2 * (y * z - w * x), 1 - 2 * (x * x + y * y))
  }
  const legPhase = (phase: number, side: Side): number => (((phase + (side === 'R' ? 0.5 : 0)) % 1) + 1) % 1
  const state = new Float64Array(3)
  // the highest the pelvis goes: the length of the leg at midstance, as keyed
  let nearest = 0
  phases.forEach((phase, i) => {
    if (Math.abs(phase - stance.midstance) < Math.abs(phases[nearest]! - stance.midstance)) nearest = i
  })
  legState(poses[nearest]!, 'L', state)
  const peak = state[0]!
  const excursion = stance.excursionOfHipHeight * skeleton.measures.hipHeight
  /** Pelvis height at a phase of the stride: two peaks per stride, at midstance of each leg, the lowest halfway between them. */
  const height = (phase: number): number => peak - (excursion * (1 - Math.cos(4 * Math.PI * (phase - stance.midstance)))) / 2
  const target = new Float64Array(3)
  const now = new Float64Array(3)
  const probe = new Float64Array(3)
  const residual = new Float64Array(3)
  const jacobian = new Float64Array(9)
  const step = new Float64Array(3)
  /** The three angles of the leg that give the keyed foot (distance and pitch) at the pelvis height `depth`: Levenberg-Marquardt from `from` (the keyed angles when it is null). */
  const plant = (pose: Float64Array, side: Side, depth: number, from: Float64Array | null): Float64Array => {
    const own = joints[side]
    work.set(pose)
    legState(work, side, target)
    target[0] = depth
    const keyed = from ?? Float64Array.from(own, ({ slot }) => pose[slot]!)
    const angle = Float64Array.from(keyed)
    const apply = (): void => own.forEach(({ slot, lo, hi }, n) => (work[slot] = Math.min(hi, Math.max(lo, angle[n]!))))
    const missAt = (): number => {
      apply()
      legState(work, side, now)
      for (let n = 0; n < 3; n++) residual[n] = (now[n]! - target[n]!) * WEIGHTS[n]!
      return Math.hypot(residual[0]!, residual[1]!, residual[2]!)
    }
    let miss = missAt()
    let damping = DAMPING
    for (let it = 0; it < ITERATIONS && miss > TOLERANCE; it++) {
      missAt()
      for (let n = 0; n < 3; n++) {
        const saved = work[own[n]!.slot]!
        work[own[n]!.slot] = saved + PROBE_DEGREES
        legState(work, side, probe)
        work[own[n]!.slot] = saved
        for (let m = 0; m < 3; m++) jacobian[m * 3 + n] = ((probe[m]! - now[m]!) / PROBE_DEGREES) * WEIGHTS[m]!
      }
      // Levenberg-Marquardt: (J^T J + damping I) step = -J^T r, the damping grown until the step lowers the miss
      const before = Float64Array.from(angle)
      let accepted = false
      for (let tries = 0; tries < 12 && !accepted; tries++) {
        const normal = new Float64Array(9)
        const rhs = new Float64Array(3)
        for (let a = 0; a < 3; a++) {
          for (let b = 0; b < 3; b++) for (let m = 0; m < 3; m++) normal[a * 3 + b] = normal[a * 3 + b]! + jacobian[m * 3 + a]! * jacobian[m * 3 + b]!
          normal[a * 3 + a] = normal[a * 3 + a]! + damping + KEYED_PULL
          rhs[a] = -KEYED_PULL * (angle[a]! - keyed[a]!)
          for (let m = 0; m < 3; m++) rhs[a] = rhs[a]! - jacobian[m * 3 + a]! * residual[m]!
        }
        solve3(normal, rhs, step)
        for (let n = 0; n < 3; n++) angle[n] = before[n]! + step[n]!
        const next = missAt()
        if (next < miss) {
          miss = next
          damping = Math.max(DAMPING, damping / 3)
          accepted = true
        } else {
          damping *= 10
          angle.set(before)
        }
      }
      if (!accepted) break
    }
    return Float64Array.from(own, ({ lo, hi }, n) => Math.min(hi, Math.max(lo, angle[n]!)))
  }
  // each leg's keys in the order of its own phase, every one solved from the one before (the answer nearest it: the foot's distance is only a soft constraint, so the keys alone leave the leg more than one way to reach the height)
  const solved: Float64Array[][] = poses.map(() => [new Float64Array(3), new Float64Array(3)])
  SIDES.forEach((side, s) => {
    // the last key is the first again: it takes the first one's answer, so the loop closes
    const order = poses.map((_, i) => i).filter((i) => i < poses.length - 1).sort((a, b) => legPhase(phases[a]!, side) - legPhase(phases[b]!, side))
    let before: Float64Array | null = null
    for (const i of order) {
      before = plant(poses[i]!, side, height(legPhase(phases[i]!, side)), before)
      solved[i]![s] = before
    }
    solved[poses.length - 1]![s] = solved[0]![s]!
  })
  poses.forEach((pose, i) =>
    SIDES.forEach((side, s) => {
      const p = legPhase(phases[i]!, side)
      if (p >= stance.initialSwingEnd) return
      const u = Math.min(1, Math.max(0, (p - stance.toeOff) / (stance.initialSwingEnd - stance.toeOff)))
      const swing = u * u * (3 - 2 * u)
      joints[side].forEach(({ slot }, n) => (pose[slot] = solved[i]![s]![n]! * (1 - swing) + pose[slot]! * swing))
    }),
  )
}

/** Solves the 3 x 3 system `a x = b` by Gaussian elimination with pivoting; `a` is left changed. */
const solve3 = (a: Float64Array, b: Float64Array, x: Float64Array): void => {
  for (let c = 0; c < 3; c++) {
    let pivot = c
    for (let r = c + 1; r < 3; r++) if (Math.abs(a[r * 3 + c]!) > Math.abs(a[pivot * 3 + c]!)) pivot = r
    if (pivot !== c) {
      for (let k = 0; k < 3; k++) [a[c * 3 + k], a[pivot * 3 + k]] = [a[pivot * 3 + k]!, a[c * 3 + k]!]
      ;[b[c], b[pivot]] = [b[pivot]!, b[c]!]
    }
    for (let r = c + 1; r < 3; r++) {
      const f = a[r * 3 + c]! / a[c * 3 + c]!
      for (let k = c; k < 3; k++) a[r * 3 + k] = a[r * 3 + k]! - f * a[c * 3 + k]!
      b[r] = b[r]! - f * b[c]!
    }
  }
  for (let r = 2; r >= 0; r--) {
    let sum = b[r]!
    for (let k = r + 1; k < 3; k++) sum -= a[r * 3 + k]! * x[k]!
    x[r] = sum / a[r * 3 + r]!
  }
}
