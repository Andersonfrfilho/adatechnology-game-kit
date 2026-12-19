import walk from './walk-gait.json'
import { createPosedSkeleton, lowestSupport, poseSkeleton, poseSlot } from './skeleton'
import type { Side } from './joints'
import type { PosedSkeleton, Skeleton } from './skeleton'

/**
 * Ground contact of a gait cycle (spec 027): the stance leg is as long as the body is high. The body stands on whichever foot is lower (`poseSkeleton`), so a cycle whose legs are keyed
 * without regard to the pelvis lets the supporting leg shorten or lengthen by centimetres in a few frames, and the pelvis follows it: a step in height at every heel strike, the little hop of
 * a keyed walk. Here the pelvis keeps the path of a walking body (highest at midstance, lowest in the middle of each double support, the excursion of `walk-gait.json`) and each leg in
 * contact is solved (hip, knee and ankle flexion) to put its sole on the floor at that height with the foot where the cycle keys it (the ankle's distance from the pelvis, the foot's pitch:
 * the heel rocker, the flat foot, the heel rise), so both legs carry the same body through the double support and the path has no corner. After toe-off the legs go back to the swing curves of
 * the cycle over the initial swing, and the swing foot is kept off the floor by bending the knee more where the keys would scrape it. Every number is a phase or a share from `walk-gait.json`; the leg lengths come from the body.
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
  /** Phase at which the mid-swing ends and the foot starts to come down for the heel strike: until then it keeps its clearance. */
  readonly midSwingEnd: number
  /** The least height of the swing foot over the floor from the end of the initial swing to `midSwingEnd`, as a share of the hip height. */
  readonly clearanceOfHipHeight: number
  /** Solve each key of the stance from its own keyed angles instead of from the key before (default false): a crouched gait's keys are already near the answer, and the key before may sit on a joint's limit. */
  readonly fromKeyed?: boolean
  /** Keep the swing leg no longer than the pelvis path from toe-off to heel strike (default false): a low, short stride has the swing leg, keyed for a high walk, reach the floor before the stance leg and hold the pelvis up (a bob). */
  readonly swingUnderBody?: boolean
}

export const WALK_STANCE: Stance = { midstance: walk.midstance.value, toeOff: walk.toeOff.value, initialSwingEnd: walk.initialSwingEnd.value, excursionOfHipHeight: walk.comExcursionOfHipHeight.value, midSwingEnd: walk.midSwingEnd.value, clearanceOfHipHeight: walk.toeClearanceOfHipHeight.value }

type Joint = { slot: number; lo: number; hi: number }
const SIDES: readonly Side[] = ['L', 'R']
const AXES = ['hip', 'knee', 'ankle'] as const
const ITERATIONS = 40
const BISECTIONS = 40
const DEG = Math.PI / 180
/** How far under its limit the crouched knee is kept, degrees: the cubic through the keys of a cycle swings a little past them, and a knee at its limit would be clamped between two keys. */
const KNEE_HEADROOM = 10
/** Keys on either side over which the clearance's extra knee flexion is spread (the keys are 1/50 of the stride apart, so 3 is 6% of it). */
const CLEARANCE_SPREAD = 3
const PROBE_DEGREES = 0.05
const TOLERANCE = 1e-7
/** Pull toward the angles the solve started from (the keyed ones, or the previous key's answer) in the least squares: weak next to the residuals (metres and radians against degrees), enough to pick the answer nearest that start when the foot's distance, which the cycle's keys give only roughly, is not reachable together with its pitch and the pelvis height. */
const KEYED_PULL = 1e-7
/** The weights of the three residuals (pelvis height, ankle distance, foot pitch): the foot is on the floor first, the distance last. */
const WEIGHTS = [10, 0.5, 1] as const
/** The least damping of the Levenberg-Marquardt step. */
const DAMPING = 1e-9

/** The sagittal joints of each leg: the pose slot and the range of the hip's, the knee's and the ankle's flexion. */
const legJointsOf = (skeleton: Skeleton): Record<Side, Joint[]> => {
  const slotsOf = (side: Side): Joint[] =>
    AXES.map((joint, n) => {
      const id = `${joint}${side}`
      const slot = poseSlot(skeleton, id, n === 2 ? 'dorsiflexion' : 'flexion')
      const index = skeleton.index.get(id)!
      const axis = slot - skeleton.slot[index]!
      return { slot, lo: skeleton.min[index * 3 + axis]!, hi: skeleton.max[index * 3 + axis]! }
    })
  return { L: slotsOf('L'), R: slotsOf('R') }
}

/** The scratch skeleton of a body and what a leg does in a pose: the pelvis height above its lowest sole point, the ankle's distance forward of the pelvis, the foot's pitch (the forward axis of the foot against the horizontal; positive toes up). */
const legProbeOf = (skeleton: Skeleton): { readonly posed: PosedSkeleton; legState(pose: Float64Array, side: Side, out: Float64Array): void } => {
  const posed = createPosedSkeleton(skeleton)
  const pelvis = skeleton.index.get('pelvis') ?? 0
  const ankleOf = { L: skeleton.index.get('ankleL')!, R: skeleton.index.get('ankleR')! }
  return {
    posed,
    legState: (pose, side, out) => {
      poseSkeleton(skeleton, pose, posed, false)
      const ankle = ankleOf[side]
      const q = ankle * 4
      const [x, y, z, w] = [posed.orientation[q]!, posed.orientation[q + 1]!, posed.orientation[q + 2]!, posed.orientation[q + 3]!]
      out[0] = posed.position[pelvis * 3 + 1]! - lowestSupport(skeleton, posed, side)
      out[1] = posed.position[ankle * 3 + 2]! - posed.position[pelvis * 3 + 2]!
      // the foot's forward axis (0, 0, 1) in the world: its y and z give the pitch
      out[2] = Math.atan2(2 * (y * z - w * x), 1 - 2 * (x * x + y * y))
    },
  }
}

/**
 * A crouched gait from an upright one (owner, 2026-12-15): the keys of the upright cycle, every foot kept on the path it has in the pelvis' frame (its height, its distance forward, its pitch) with the pelvis
 * lower by `dropOfHipHeight` of the hip height, the feet `reachOfHipHeight` of it further forward (the lower pelvis sits behind the feet, the trunk bent over them) and the distance of each from the mean of
 * its cycle scaled by `stepScale` (a shorter stride). The two-link leg is solved for the ankle's new place (the law of cosines, the knee forward) and the ankle for the foot's pitch as it was keyed, at every
 * key of both legs, the swing too; each angle moves by what the thigh's and the shank's pitch change, so every other angle of the key stays. The last key is the first again.
 */
export type Crouch = {
  readonly dropOfHipHeight: number
  readonly reachOfHipHeight: number
  readonly stepScale: number
  /** The highest the swing foot is lifted over the lowest point of its path, as a share of the hip height (default: as keyed). The lift is compressed with a tanh, so the small lifts around toe-off and heel strike stay as keyed (the stance planting needs them) and only the mid-swing peak is held down: a sneak lifts the foot a few centimetres, not a stride's worth. */
  readonly liftCapOfHipHeight?: number
  /** How much of the keyed foot pitch (the heel rocker, the heel rise) is kept (default 1): a quiet gait rolls the flat foot, it does not strike with the heel or rise onto the ball. */
  readonly pitchScale?: number
}
export const crouchLegs = (skeleton: Skeleton, crouch: Crouch, poses: readonly Float64Array[]): void => {
  const { posed, legState } = legProbeOf(skeleton)
  const joints = legJointsOf(skeleton)
  const keyed = new Float64Array(3)
  const now = new Float64Array(3)
  const at = new Float64Array(6)
  const lower = crouch.dropOfHipHeight * skeleton.measures.hipHeight
  const forward = crouch.reachOfHipHeight * skeleton.measures.hipHeight
  const cap = (crouch.liftCapOfHipHeight ?? 0) * skeleton.measures.hipHeight
  /** The sagittal pitch of the thigh and of the shank (from straight down, the knee and the ankle forward positive) and the hip's and the ankle's z and y into `at`. */
  const pitches = (pose: Float64Array, side: Side): void => {
    legState(pose, side, now)
    const [hip, knee, ankle] = ['hip', 'knee', 'ankle'].map((joint) => skeleton.index.get(`${joint}${side}`)! * 3) as [number, number, number]
    const p = posed.position
    at[0] = Math.atan2(p[knee + 2]! - p[hip + 2]!, p[hip + 1]! - p[knee + 1]!)
    at[1] = Math.atan2(p[ankle + 2]! - p[knee + 2]!, p[knee + 1]! - p[ankle + 1]!)
    at[2] = p[hip + 2]!
    at[3] = p[hip + 1]!
    at[4] = p[ankle + 2]!
    at[5] = p[ankle + 1]!
  }
  /** How much a reading changes for one degree more of `joint` (the pose is left as it was). */
  const slopeOf = (pose: Float64Array, joint: Joint, read: () => number): number => {
    const saved = pose[joint.slot]!
    const before = read()
    pose[joint.slot] = saved + 1
    const after = read()
    pose[joint.slot] = saved
    return after - before
  }
  SIDES.forEach((side) => {
    const [hipJoint, kneeJoint, ankleJoint] = joints[side] as [Joint, Joint, Joint]
    const kneeAt = skeleton.index.get(`knee${side}`)! * 3
    let middle = 0
    // the lowest the ankle goes over the cycle (the stance's height): the swing foot's lift is measured from it
    let floorAnkle = Infinity
    for (let i = 0; i < poses.length - 1; i++) {
      pitches(poses[i]!, side)
      middle += now[1]! / (poses.length - 1)
      floorAnkle = Math.min(floorAnkle, at[5]!)
    }
    for (let i = 0; i < poses.length - 1; i++) {
      const pose = poses[i]!
      pitches(pose, side)
      keyed.set(now)
      keyed[2] = keyed[2]! * (crouch.pitchScale ?? 1)
      const [thigh, shank, hipZ, hipY, ankleZ, ankleY] = at as unknown as [number, number, number, number, number, number]
      const kneeZ = posed.position[kneeAt + 2]!
      const kneeY = posed.position[kneeAt + 1]!
      const lengthThigh = Math.hypot(kneeZ - hipZ, kneeY - hipY)
      const lengthShank = Math.hypot(ankleZ - kneeZ, ankleY - kneeY)
      // the calibration of each joint's angle against the pitch it moves (+1 or -1)
      const thighSlope = slopeOf(pose, hipJoint, () => (pitches(pose, side), at[0]!)) > 0 ? 1 : -1
      const kneeSlope = slopeOf(pose, kneeJoint, () => (pitches(pose, side), at[0]! - at[1]!)) > 0 ? 1 : -1
      const dz = ankleZ + (middle + (keyed[1]! - middle) * crouch.stepScale + forward - keyed[1]!) - hipZ
      const dy = floorAnkle + (cap ? cap * Math.tanh((ankleY - floorAnkle) / cap) : ankleY - floorAnkle) + lower - hipY
      const reach = Math.min(Math.hypot(dz, dy), (lengthThigh + lengthShank) * 0.9995)
      const line = Math.atan2(dz, -dy)
      const bend = Math.acos(Math.min(1, Math.max(-1, (lengthThigh * lengthThigh + reach * reach - lengthShank * lengthShank) / (2 * lengthThigh * reach))))
      const thighTo = line + bend
      const shankTo = Math.atan2(reach * Math.sin(line) - lengthThigh * Math.sin(thighTo), reach * Math.cos(line) - lengthThigh * Math.cos(thighTo))
      pose[hipJoint.slot] = Math.min(hipJoint.hi, Math.max(hipJoint.lo, pose[hipJoint.slot]! + (thighSlope * (thighTo - thigh)) / DEG))
      pose[kneeJoint.slot] = Math.min(kneeJoint.hi - KNEE_HEADROOM, Math.max(kneeJoint.lo, pose[kneeJoint.slot]! + (kneeSlope * (thighTo - shankTo - (thigh - shank))) / DEG))
      // the ankle: the foot's pitch as it was keyed
      const pitchSlope = slopeOf(pose, ankleJoint, () => (legState(pose, side, now), now[2]!))
      legState(pose, side, now)
      pose[ankleJoint.slot] = Math.min(ankleJoint.hi, Math.max(ankleJoint.lo, pose[ankleJoint.slot]! + (keyed[2]! - now[2]!) / pitchSlope))
    }
    const last = poses[poses.length - 1]!
    const first = poses[0]!
    for (const { slot } of joints[side]) last[slot] = first[slot]!
  })
}

/** Sets the sagittal angles of every key of a cycle (`poses`, one per key, at `phases` of the stride; the legs half a stride apart) so that each leg in contact puts its sole at the pelvis path's height. */
export const plantStance = (skeleton: Skeleton, stance: Stance, phases: readonly number[], poses: readonly Float64Array[]): void => {
  const { legState } = legProbeOf(skeleton)
  const work = new Float64Array(skeleton.poseSize)
  const joints = legJointsOf(skeleton)
  const legPhase = (phase: number, side: Side): number => (((phase + (side === 'R' ? 0.5 : 0)) % 1) + 1) % 1
  const state = new Float64Array(3)
  // the highest the pelvis goes: the length of the leg at midstance, as keyed
  let nearest = 0
  phases.forEach((phase, i) => {
    if (Math.abs(phase - stance.midstance) < Math.abs(phases[nearest]! - stance.midstance)) nearest = i
  })
  let peak = 0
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
  legState(poses[nearest]!, 'L', state)
  peak = state[0]!
  // each leg's keys in the order of its own phase, every one solved from the one before (the answer nearest it: the foot's distance is only a soft constraint, so the keys alone leave the leg more than one way to reach the height)
  const solved: Float64Array[][] = poses.map(() => [new Float64Array(3), new Float64Array(3)])
  SIDES.forEach((side, s) => {
    // the last key is the first again: it takes the first one's answer, so the loop closes
    const order = poses.map((_, i) => i).filter((i) => i < poses.length - 1).sort((a, b) => legPhase(phases[a]!, side) - legPhase(phases[b]!, side))
    let before: Float64Array | null = null
    for (const i of order) {
      before = plant(poses[i]!, side, height(legPhase(phases[i]!, side)), stance.fromKeyed ? null : before)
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
  const clearance = stance.clearanceOfHipHeight * skeleton.measures.hipHeight
  SIDES.forEach((side) => {
    const own = joints[side]
    const [, knee, ankle] = own as [Joint, Joint, Joint]
    const order = poses.map((_, i) => i).filter((i) => i < poses.length - 1).sort((a, b) => legPhase(phases[a]!, side) - legPhase(phases[b]!, side))
    /** The knee flexion the clearance asks for on top of the key's, and how many degrees of ankle go with each degree of knee to keep the foot's pitch. */
    const more = new Float64Array(order.length)
    const keep = new Float64Array(order.length)
    order.forEach((i, r) => {
      const p = legPhase(phases[i]!, side)
      // the swing foot clears the floor through the mid-swing; in the terminal swing it comes down to the heel strike
      const inMidSwing = p >= stance.initialSwingEnd && p <= stance.midSwingEnd
      if (!inMidSwing && !(stance.swingUnderBody && p >= stance.toeOff)) return
      const need = inMidSwing ? clearance : 0
      const pose = poses[i]!
      const body = height(p)
      work.set(pose)
      const keyedKnee = pose[knee.slot]!
      const keyedAnkle = pose[ankle.slot]!
      legState(work, side, probe)
      work[knee.slot] = keyedKnee + 1
      legState(work, side, now)
      const kneePitch = now[2]! - probe[2]!
      work[knee.slot] = keyedKnee
      work[ankle.slot] = keyedAnkle + 1
      legState(work, side, now)
      keep[r] = -kneePitch / (now[2]! - probe[2]!)
      // the pelvis is at `body` (the other leg is in contact): the foot's height is the pelvis height less the leg's length, which more flexion (the foot's pitch kept) shortens
      const lift = (extra: number): number => {
        work[knee.slot] = keyedKnee + extra
        work[ankle.slot] = keyedAnkle + keep[r]! * extra
        legState(work, side, now)
        return body - now[0]!
      }
      if (lift(0) >= need) return
      let lo = 0
      let top = knee.hi - keyedKnee
      if (lift(top) < need) {
        more[r] = top
        return
      }
      for (let n = 0; n < BISECTIONS; n++) {
        const mid = (lo + top) / 2
        if (lift(mid) < need) lo = mid
        else top = mid
      }
      more[r] = top
    })
    // what the clearance asks for is the larger of two curves where the keys scrape the floor and nothing where they do not: spread it over the neighbouring keys (the largest of them, then their mean, never less than the key asks), inside the swing only, so the knee does not jump between keys and the legs in contact are left alone
    const swingStart = order.findIndex((i) => legPhase(phases[i]!, side) >= (stance.swingUnderBody ? stance.toeOff : stance.initialSwingEnd))
    const spread = (values: Float64Array, width: number, mean: boolean): Float64Array =>
      values.map((_, r) => {
        if (r < swingStart) return 0
        let sum = 0
        let top = 0
        let count = 0
        for (let k = Math.max(swingStart, r - width); k <= Math.min(values.length - 1, r + width); k++) {
          sum += values[k]!
          top = Math.max(top, values[k]!)
          count++
        }
        return mean ? sum / count : top
      })
    const extra = spread(spread(more, CLEARANCE_SPREAD, false), CLEARANCE_SPREAD, true)
    order.forEach((i, r) => {
      const pose = poses[i]!
      pose[knee.slot] = Math.min(knee.hi, pose[knee.slot]! + extra[r]!)
      pose[ankle.slot] = Math.min(ankle.hi, Math.max(ankle.lo, pose[ankle.slot]! + keep[r]! * extra[r]!))
    })
    // the last key is the first again
    const last = poses[poses.length - 1]!
    const first = poses[0]!
    for (const { slot } of own) last[slot] = first[slot]!
  })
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
