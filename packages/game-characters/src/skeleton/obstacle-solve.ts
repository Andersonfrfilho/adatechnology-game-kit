import { createArmIk } from './arm-ik'
import { palmOfWrist, wristOfHand } from './hand-grip'
import type { Side } from './joints'
import { monotone } from './monotone'
import { createPosedSkeleton, lowestSupport, poseSkeleton, poseSlot } from './skeleton'
import type { PosedSkeleton, Skeleton } from './skeleton'

/**
 * The solver behind the obstacle moves (owner, 2026-12-17): a move is a PLAN (tracks over time of where the pelvis, each foot's sole and each hand's palm go in the world, and the trunk and arm angles), and this
 * turns the plan into the pose of every key for one body: the root is placed where the plan puts the pelvis, each leg is found by Newton's method on the skeleton's own forward kinematics for the ankle's place
 * and the sole's height and pitch (so a planted sole is on its surface to a tenth of a millimetre whatever the leg's length), and each hand that is on a surface is found by the arm IK (`createArmIk`) for the wrist
 * that puts the palm flat on it. Nothing is tuned by angle: the angles that are not given by the plan are the ones that make the targets true, inside the ranges of `joints.json`.
 *
 * World frame of a move: x across (left = +x), y up, z forward, the body's root at x = 0 and its feet at z = 0 at the first key; an `Obstacle` is a box in it.
 */

/** A box the body meets: `height` tall from `base` (default 0, the floor), `depth` along z, `width` along x centred on x = 0; its front face is at the `front` the move places it at. */
export type Obstacle = { readonly height: number; readonly depth: number; readonly width: number; readonly base?: number }

/** Knots `[seconds, value]`, ascending in time: a monotone cubic through them (it never overshoots a knot, so two equal knots are a rest). */
export type Track = readonly (readonly [number, number])[]
export const trackOf = (knots: Track): ((t: number) => number) => monotone(knots.map(([t]) => t), knots.map(([, v]) => v))

/** Where a foot goes. */
export type FootPlan = {
  /** The toes joint's z (the ball of the foot, which a heel that rises turns on). */
  readonly z: Track
  readonly sole: Track
  /** The foot's pitch in the world while it is planted. */
  readonly pitch: Track
  /** The ankle's angle (dorsiflexion) while the foot is in the air (default 5: a foot that is lifted clear is a little pulled up). */
  readonly ankle?: Track
  /** The ankle joint's height over the floor while the foot is in the air, where the plan wants that and not the sole's (default: the sole's). */
  readonly air?: Track
  /** The foot keeps `pitch` (in the world) in the air too, instead of turning with the ankle's own angle (a shuffle). */
  readonly level?: boolean
  /** The height of the surface the foot is planted on (default the floor): the foot is planted while its sole is within 3 cm of it. */
  readonly surface?: Track
}

/** A palm placed flat on a horizontal surface (`y` is the surface), fingers forward, from `reach` (the hand leaves where it was, to arrive at `from`) to `release` (it leaves the surface at `until`). */
export type HandPlan = { readonly side: Side; readonly x: number; readonly z: number; readonly y: number; readonly from: number; readonly to: number; readonly release: number; readonly until: number }

/** What the plan says is true in a time window, for the checks: a sole (or a palm) on a surface at the world height `y`, or no support at all (a flight, ballistic). */
export type Support = { readonly kind: 'foot' | 'hand'; readonly side: Side; readonly from: number; readonly to: number; readonly y: number; readonly on: 'floor' | 'top' }
export type Flight = { readonly from: number; readonly to: number }

/** The pelvis' path: `at(t, out)` writes its world z and y. */
export type PelvisPath = (t: number, out: Float64Array) => void

export type Plan = {
  readonly duration: number
  /** The z of the obstacle's front face the plan was made for. */
  readonly front: number
  readonly labels: readonly (readonly [number, string])[]
  /** The angles by `joint.axis` the plan keeps at `t` (the trunk, the head, the arms that are not on a surface, the fingers), degrees. */
  readonly angles: (t: number) => Record<string, number>
  readonly pelvis: PelvisPath
  readonly feet: Readonly<Record<Side, FootPlan>>
  readonly hands: readonly HandPlan[]
  readonly supports: readonly Support[]
  readonly flights: readonly Flight[]
}

/** The measures of a body the plans are made from, read from its skeleton at rest. */
export type Dims = {
  /** The pelvis' height standing, metres (the hip joints are at it). */
  readonly hip: number
  readonly thigh: number
  readonly shank: number
  /** The ankle joint's height over the sole when the foot is flat. */
  readonly ankle: number
  /** From the ankle joint back to the heel and forward to the tip of the longest toe, metres. */
  readonly heel: number
  readonly toe: number
  /** The toes joint (the ball of the foot) in front of the ankle, metres. */
  readonly ball: number
  /** The hip joint's distance from the middle (half the hip width), the shoulder joint's from the middle, the shoulder's height standing, the arm from the shoulder to the palm's middle, the palm's thickness. */
  readonly hipX: number
  readonly shoulderX: number
  readonly shoulder: number
  readonly arm: number
  readonly palm: number
  readonly stature: number
}

const DEG = Math.PI / 180
const smooth = (x: number): number => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))

export const dimsOf = (skeleton: Skeleton): Dims => {
  const posed = createPosedSkeleton(skeleton)
  poseSkeleton(skeleton, new Float64Array(skeleton.poseSize), posed, true)
  const at = (id: string, axis: 0 | 1 | 2): number => posed.position[skeleton.index.get(id)! * 3 + axis]!
  const length = (a: string, b: string): number => Math.hypot(at(a, 0) - at(b, 0), at(a, 1) - at(b, 1), at(a, 2) - at(b, 2))
  const ankleZ = at('ankleL', 2)
  const toes = skeleton.sole.toes
  const reachOfToes = Math.max(...toes.map((ring) => ring[ring.length - 1]!.z))
  return {
    hip: at('hipL', 1),
    thigh: length('hipL', 'kneeL'),
    shank: length('kneeL', 'ankleL'),
    ankle: at('ankleL', 1),
    heel: -Math.min(...skeleton.sole.foot.map((ring) => ring.z)),
    toe: at('toesL', 2) - ankleZ + reachOfToes,
    ball: at('toesL', 2) - ankleZ,
    hipX: at('hipL', 0),
    shoulderX: at('shoulderL', 0),
    shoulder: at('shoulderL', 1),
    arm: length('shoulderL', 'wristL') + palmOfWrist(skeleton, 'L'),
    palm: skeleton.measures.sections.hand.thickness,
    stature: skeleton.measures.stature,
  }
}

/** The slot, the range of one angle by `joint.axis`. */
type Angle = { readonly slot: number; readonly lo: number; readonly hi: number }
const angleOf = (skeleton: Skeleton, joint: string, axis: string): Angle => {
  const slot = poseSlot(skeleton, joint, axis)
  const index = skeleton.index.get(joint)!
  const k = slot - skeleton.slot[index]!
  return { slot, lo: skeleton.min[index * 3 + k]!, hi: skeleton.max[index * 3 + k]! }
}

/** The palm turned down, fingers forward (`HandPose` axes: x along the fingers, y the back of the hand, z across): the same for both hands. */
const PALM_DOWN: readonly [number, number, number, number] = (() => {
  // columns x = (0, 0, 1), y = (0, 1, 0), z = x cross y = (-1, 0, 0): a quarter turn about y
  const h = Math.SQRT1_2
  return [0, h, 0, h]
})()

/**
 * What a foot is asked: the toes joint's z (the ball of the foot, which a heel that rises turns on), the height of the lowest point of the sole, and how the foot is turned: planted (`swing` 0) it has the world pitch `pitch`
 * (degrees, toes up positive: the sole flat on its surface, or the heel up on the ball), in the air (`swing` 1) its ankle is at the angle `ankle` (dorsiflexion, degrees) whatever the shank does; between, the two blend.
 */
export type FootTarget = { ball: number; sole: number; pitch: number; ankle: number; swing: number; /** The foot keeps its pitch in the world while it is in the air (a shuffle), instead of the ankle's own angle. */ level?: boolean; /** The ankle joint's height while the foot is in the air (NaN: the one that puts the sole at `sole`). */ air: number }

export type LegIk = {
  /** Poses `side`'s leg (the hip, knee and ankle flexions and the toes' extension) of `pose` for the foot target; returns how far the ball and the sole are from it, metres. */
  solve(pose: Float64Array, target: FootTarget): number
}

/** The foot's pitch in the world, degrees, from the ankle's orientation: the angle of its forward axis above the horizontal. */
const pitchOf = (posed: PosedSkeleton, ankle: number): number => {
  const q = ankle * 4
  const [x, y, z, w] = [posed.orientation[q]!, posed.orientation[q + 1]!, posed.orientation[q + 2]!, posed.orientation[q + 3]!]
  return Math.atan2(2 * (y * z - w * x), 1 - 2 * (x * x + y * y)) / DEG
}

export const createLegIk = (skeleton: Skeleton, side: Side): LegIk => {
  const posed = createPosedSkeleton(skeleton)
  const work = new Float64Array(skeleton.poseSize)
  const angles = [angleOf(skeleton, `hip${side}`, 'flexion'), angleOf(skeleton, `knee${side}`, 'flexion'), angleOf(skeleton, `ankle${side}`, 'dorsiflexion')] as const
  const toes = angleOf(skeleton, `toes${side}`, 'extension')
  const hip = skeleton.index.get(`hip${side}`)!
  const knee = skeleton.index.get(`knee${side}`)!
  const ankle = skeleton.index.get(`ankle${side}`)!
  const toesJoint = skeleton.index.get(`toes${side}`)!
  const u = new Float64Array(3)
  const trial = new Float64Array(3)
  const state = new Float64Array(3)
  const goal = new Float64Array(3)
  const residual = new Float64Array(3)
  const jacobian = new Float64Array(9)
  let swing = 0
  /** The share of the ankle's own angle in the foot's turn: the swing's, or none for a foot that stays level. */
  let free = 0
  let ankleGoal = 0
  const read = (): void => {
    poseSkeleton(skeleton, work, posed, false)
    state[0] = posed.position[toesJoint * 3 + 2]!
    state[1] = posed.position[ankle * 3 + 1]!
    state[2] = (1 - free) * pitchOf(posed, ankle) + free * work[angles[2]!.slot]!
  }
  const lowest = (): number => lowestSupport(skeleton, posed, side)
  const apply = (): void => {
    for (let k = 0; k < 3; k++) work[angles[k]!.slot] = u[k]!
  }
  const clampInto = (target: Float64Array, source: Float64Array, step: Float64Array, scale: number): void => {
    for (let k = 0; k < 3; k++) target[k] = Math.min(angles[k]!.hi, Math.max(angles[k]!.lo, source[k]! + step[k]! * scale))
  }
  const step = new Float64Array(3)
  return {
    solve(pose, target) {
      swing = target.swing
      free = target.level ? 0 : swing
      work.set(pose)
      // a planted foot on its ball has the toes joint bent by the heel's rise (so the ball and the toes lie flat on the surface); a foot in the air keeps its toes straight
      work[toes.slot] = Math.min(toes.hi, 0.9 * Math.max(0, -target.pitch) * (1 - swing))
      ankleGoal = target.ankle
      goal[0] = target.ball
      goal[2] = (1 - free) * target.pitch + free * ankleGoal
      // a first guess: the two-link leg's law of cosines for the ankle's place (the knee forward), the hip's world place being the pelvis'
      work[angles[0]!.slot] = 0
      work[angles[1]!.slot] = 0
      work[angles[2]!.slot] = 0
      poseSkeleton(skeleton, work, posed, false)
      const ballAhead = posed.position[toesJoint * 3 + 2]! - posed.position[ankle * 3 + 2]!
      let ankleY = Number.isNaN(target.air) ? target.sole + 0.07 : target.air
      const upper = Math.hypot(posed.position[knee * 3 + 1]! - posed.position[hip * 3 + 1]!, posed.position[knee * 3 + 2]! - posed.position[hip * 3 + 2]!)
      const lower = Math.hypot(posed.position[ankle * 3 + 1]! - posed.position[knee * 3 + 1]!, posed.position[ankle * 3 + 2]! - posed.position[knee * 3 + 2]!)
      const dz = target.ball - ballAhead * Math.cos((target.pitch * DEG) / 2) - posed.position[hip * 3 + 2]!
      const dy = ankleY - posed.position[hip * 3 + 1]!
      const reach = Math.min(Math.hypot(dz, dy), (upper + lower) * 0.999)
      const line = Math.atan2(dz, -dy)
      const bend = Math.acos(Math.min(1, Math.max(-1, (upper * upper + reach * reach - lower * lower) / (2 * upper * reach))))
      const thigh = line + bend
      const shank = Math.atan2(reach * Math.sin(line) - upper * Math.sin(thigh), reach * Math.cos(line) - upper * Math.cos(thigh))
      u[0] = Math.min(angles[0]!.hi, Math.max(angles[0]!.lo, thigh / DEG))
      u[1] = Math.min(angles[1]!.hi, Math.max(angles[1]!.lo, (thigh - shank) / DEG))
      u[2] = 0
      let lambda = 1e-9
      const norm = (): number => Math.hypot(goal[0]! - state[0]!, goal[1]! - state[1]!, (goal[2]! - state[2]!) * 0.01)
      for (let outer = 0; outer < 4; outer++) {
        goal[1] = ankleY
        apply()
        read()
        let current = norm()
        for (let iteration = 0; iteration < 40 && current > 1e-8; iteration++) {
          for (let k = 0; k < 3; k++) residual[k] = (goal[k]! - state[k]!) * (k === 2 ? 0.01 : 1)
          // the Jacobian by a probe of each angle
          const base0 = state[0]!, base1 = state[1]!, base2 = state[2]!
          for (let k = 0; k < 3; k++) {
            const kept = u[k]!
            const probeStep = kept + 0.5 > angles[k]!.hi ? -0.5 : 0.5
            u[k] = kept + probeStep
            apply()
            read()
            jacobian[k] = (state[0]! - base0) / probeStep
            jacobian[3 + k] = (state[1]! - base1) / probeStep
            jacobian[6 + k] = ((state[2]! - base2) / probeStep) * 0.01
            u[k] = kept
          }
          const [a, b, c, d, e, f, g, h, i] = jacobian as unknown as [number, number, number, number, number, number, number, number, number]
          const rhs0 = a * residual[0]! + d * residual[1]! + g * residual[2]!
          const rhs1 = b * residual[0]! + e * residual[1]! + h * residual[2]!
          const rhs2 = c * residual[0]! + f * residual[1]! + i * residual[2]!
          let accepted = false
          for (let attempt = 0; attempt < 10 && !accepted; attempt++) {
            // damped solve of (J^T J + lambda I) x = J^T r (symmetric 3 x 3, by Cramer)
            const m00 = a * a + d * d + g * g + lambda, m01 = a * b + d * e + g * h, m02 = a * c + d * f + g * i
            const m11 = b * b + e * e + h * h + lambda, m12 = b * c + e * f + h * i, m22 = c * c + f * f + i * i + lambda
            const det = m00 * (m11 * m22 - m12 * m12) - m01 * (m01 * m22 - m12 * m02) + m02 * (m01 * m12 - m11 * m02)
            step[0] = (rhs0 * (m11 * m22 - m12 * m12) - m01 * (rhs1 * m22 - m12 * rhs2) + m02 * (rhs1 * m12 - m11 * rhs2)) / det
            step[1] = (m00 * (rhs1 * m22 - m12 * rhs2) - rhs0 * (m01 * m22 - m12 * m02) + m02 * (m01 * rhs2 - rhs1 * m02)) / det
            step[2] = (m00 * (m11 * rhs2 - rhs1 * m12) - m01 * (m01 * rhs2 - rhs1 * m02) + rhs0 * (m01 * m12 - m11 * m02)) / det
            trial.set(u)
            const largest = Math.max(Math.abs(step[0]!), Math.abs(step[1]!), Math.abs(step[2]!))
            clampInto(u, trial, step, largest > 20 ? 20 / largest : 1)
            apply()
            read()
            const next = norm()
            if (next < current) {
              current = next
              lambda = Math.max(1e-12, lambda / 3)
              accepted = true
            } else {
              u.set(trial)
              lambda *= 10
            }
          }
          if (!accepted) break
        }
        // the ankle's height that puts the lowest point of the sole on the target: the foot is rigid, so its height over the sole is set by its own turn
        apply()
        read()
        const over = state[1]! - lowest()
        const wanted = (1 - swing) * (target.sole + over) + swing * (Number.isNaN(target.air) ? target.sole + over : target.air)
        if (Math.abs(ankleY - wanted) < 1e-7) break
        ankleY = wanted
      }
      apply()
      read()
      for (let k = 0; k < 3; k++) pose[angles[k]!.slot] = u[k]!
      pose[toes.slot] = work[toes.slot]!
      return Math.hypot(goal[0]! - state[0]!, goal[1]! - state[1]!)
    },
  }
}

/** The hand's palm in the world with the plan's weight at `t`: 0 until it starts toward its surface, 1 from arrival to release, back to 0 at `until`. */
export const handWeight = (hand: HandPlan, t: number): number => (t < hand.to ? smooth((t - hand.from) / (hand.to - hand.from)) : t <= hand.release ? 1 : 1 - smooth((t - hand.release) / (hand.until - hand.release)))

export type Solved = {
  /** The worst the legs missed their targets, metres. */
  legMiss: number
  /** The worst the arms missed their palms' places, metres. */
  armMiss: number
  /** The legs' miss at each key (the worse of the two), metres. */
  readonly legMissAt: Float64Array
}

/** Writes the plan into the key poses (`times`, one pose per key, every angle zero but what is already there): the root, the plan's angles, both legs and the hands on a surface. */
export const solvePlan = (skeleton: Skeleton, plan: Plan, times: Float64Array, poses: readonly Float64Array[]): Solved => {
  const legs: Record<Side, LegIk> = { L: createLegIk(skeleton, 'L'), R: createLegIk(skeleton, 'R') }
  const arms: Record<Side, ReturnType<typeof createArmIk>> = { L: createArmIk(skeleton, 'L'), R: createArmIk(skeleton, 'R') }
  const footTracks = (foot: FootPlan) => ({ level: foot.level === true, z: trackOf(foot.z), sole: trackOf(foot.sole), pitch: trackOf(foot.pitch), ankle: trackOf(foot.ankle ?? [[0, 5]]), air: foot.air ? trackOf(foot.air) : null, surface: trackOf(foot.surface ?? [[0, 0]]) })
  const tracks = { L: footTracks(plan.feet.L), R: footTracks(plan.feet.R) }
  const target: FootTarget = { ball: 0, sole: 0, pitch: 0, ankle: 0, swing: 0, air: NaN }
  const posed = createPosedSkeleton(skeleton)
  const work = new Float64Array(skeleton.poseSize)
  const pelvis = new Float64Array(2)
  const height = skeleton.reference[skeleton.index.get('pelvis')! * 3 + 1]!
  const wrist = { L: skeleton.index.get('wristL')!, R: skeleton.index.get('wristR')! }
  const palm = { L: palmOfWrist(skeleton, 'L'), R: palmOfWrist(skeleton, 'R') }
  const slotCache = new Map<string, number>()
  const slotOf = (name: string): number => {
    let slot = slotCache.get(name)
    if (slot === undefined) {
      const [joint, axis] = name.split('.') as [string, string]
      slot = poseSlot(skeleton, joint, axis)
      if (slot < 0) throw new Error(`obstacle move: no joint axis ${name}`)
      slotCache.set(name, slot)
    }
    return slot
  }
  const wristPosition = new Float64Array(3)
  const wristQuaternion = new Float64Array(4)
  const out: Solved = { legMiss: 0, armMiss: 0, legMissAt: new Float64Array(poses.length) }
  const free = new Float64Array(7)
  const palmAt = new Float64Array(3)
  const targetQuaternion = new Float64Array(4)
  const mixed = new Float64Array(4)
  const armHeld: Record<Side, boolean> = { L: false, R: false }
  poses.forEach((pose, k) => {
    const t = times[k]!
    for (const [name, value] of Object.entries(plan.angles(t))) pose[slotOf(name)] = value
    plan.pelvis(t, pelvis)
    pose[0] = 0
    pose[1] = pelvis[1]! - height
    pose[2] = pelvis[0]!
    for (const side of ['L', 'R'] as const) {
      const foot = tracks[side]
      target.ball = foot.z(t)
      target.sole = foot.sole(t)
      target.pitch = foot.pitch(t)
      target.ankle = foot.ankle(t)
      target.air = foot.air ? foot.air(t) : NaN
      target.swing = smooth((target.sole - foot.surface(t)) / 0.03)
      target.level = foot.level
      const miss = legs[side].solve(pose, target)
      out.legMiss = Math.max(out.legMiss, miss)
      out.legMissAt[k] = Math.max(out.legMissAt[k]!, miss)
    }
    for (const hand of plan.hands) {
      const weight = handWeight(hand, t)
      const ik = arms[hand.side]
      if (weight <= 0) {
        if (armHeld[hand.side]) ik.reset()
        armHeld[hand.side] = false
        continue
      }
      armHeld[hand.side] = true
      // where the wrist is with the arm as the plan keeps it, and where it must be for the palm flat on the surface
      work.set(pose)
      poseSkeleton(skeleton, work, posed, false)
      const w = wrist[hand.side]
      for (let c = 0; c < 3; c++) free[c] = posed.position[w * 3 + c]!
      for (let c = 0; c < 4; c++) free[3 + c] = posed.orientation[w * 4 + c]!
      palmAt[0] = hand.x
      palmAt[1] = hand.y + skeleton.measures.sections.hand.thickness / 2
      palmAt[2] = hand.z
      wristOfHand(palm[hand.side], hand.side, palmAt as unknown as readonly [number, number, number], PALM_DOWN, wristPosition, wristQuaternion)
      for (let c = 0; c < 3; c++) wristPosition[c] = free[c]! + (wristPosition[c]! - free[c]!) * weight
      // the turn: from the wrist's own orientation to the palm-down one by the weight (a normalised lerp of the quaternions, the short way)
      const dot = free[3]! * wristQuaternion[0]! + free[4]! * wristQuaternion[1]! + free[5]! * wristQuaternion[2]! + free[6]! * wristQuaternion[3]!
      const sign = dot < 0 ? -1 : 1
      let norm = 0
      for (let c = 0; c < 4; c++) {
        mixed[c] = free[3 + c]! * (1 - weight) + sign * wristQuaternion[c]! * weight
        norm += mixed[c]! * mixed[c]!
      }
      norm = Math.sqrt(norm)
      for (let c = 0; c < 4; c++) targetQuaternion[c] = mixed[c]! / norm
      const reach = ik.solve(pose, wristPosition, targetQuaternion)
      if (weight >= 1) out.armMiss = Math.max(out.armMiss, reach.positionError)
    }
  })
  return out
}
