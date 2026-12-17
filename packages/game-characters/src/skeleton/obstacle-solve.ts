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
  /** While planted, the heel lifts (the foot turns on its ball) as far as the ankle needs to stay inside its dorsiflexion range when the pelvis passes ahead of the foot, instead of keeping `pitch`: the pitch is then the plan's or lower, never higher. */
  readonly heelRise?: boolean
  /** The ball's x in the world (the toes joint): the hip's abduction is solved to keep it there, so a leg whose hip is turned (`internalRotation` among the plan's angles) does not slide its planted foot sideways. Default: the abduction is the plan's and x is free. */
  readonly x?: Track
  /** The ankle joint's z while the foot is in the air, where the plan places a swinging foot by its ankle (a foot curled up behind the knee points its ball back): blended with `z` by how far the sole is off its surface. */
  readonly ankleZ?: Track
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
  /** The ball of the foot's distance from the middle (x) standing. */
  readonly ballX: number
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
    ballX: at('toesL', 0),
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
  // columns x = (0, 0, 1), y = (0, 1, 0), z = x cross y = (-1, 0, 0): a quarter turn about y, clockwise seen from above (+90 would point the fingers back, which no arm reaches)
  const h = Math.SQRT1_2
  return [0, -h, 0, h]
})()

/**
 * What a foot is asked: the toes joint's z (the ball of the foot, which a heel that rises turns on), the height of the lowest point of the sole, and how the foot is turned: planted (`swing` 0) it has the world pitch `pitch`
 * (degrees, toes up positive: the sole flat on its surface, or the heel up on the ball), in the air (`swing` 1) its ankle is at the angle `ankle` (dorsiflexion, degrees) whatever the shank does; between, the two blend.
 */
export type FootTarget = { ball: number; sole: number; pitch: number; ankle: number; swing: number; /** The foot keeps its pitch in the world while it is in the air (a shuffle), instead of the ankle's own angle. */ level?: boolean; /** The ankle joint's height while the foot is in the air (NaN: the one that puts the sole at `sole`). */ air: number; /** Start from the last solve's angles (consecutive keys of one move). */ warm?: boolean; /** The ball's x in the world: the hip's abduction is solved to hold it (undefined: the abduction is the pose's). */ x?: number; /** The ankle joint's z while the foot is in the air (undefined: the ball's `ball` is the z goal there too). */ ankleZ?: number; /** A planted foot may lift its heel when the ankle runs out of dorsiflexion (see `FootPlan.heelRise`). */ heelRise?: boolean }

export type LegIk = {
  /** Poses `side`'s leg (the hip, knee and ankle flexions and the toes' extension) of `pose` for the foot target; returns how far the ball and the sole are from it, metres. */
  solve(pose: Float64Array, target: FootTarget): number
  /** Forgets the last solve: the next warm start is a cold one. */
  reset(): void
}

/** The share of the hip's swing cone the solver uses (a hair inside it, so `poseSkeleton` never clamps what the solver found). */
const CONE = 0.999
/** A leg that is this close to its target (metres) is on it: no other start is tried. */
const MISS_OK = 1e-4
/** A palm on a surface this close to its place (metres) is on it; one further gets the arm's descent run again up to `ARM_RETRIES` times. */
const ARM_OK = 0.002
const ARM_RETRIES = 4
/** How far inside its dorsiflexion range (degrees) the ankle is held when the heel lifts for it. */
const HEEL_MARGIN = 1

/** The foot's pitch in the world, degrees, from the ankle's orientation: the angle of its forward axis above the horizontal. */
const pitchOf = (posed: PosedSkeleton, ankle: number): number => {
  const q = ankle * 4
  const [x, y, z, w] = [posed.orientation[q]!, posed.orientation[q + 1]!, posed.orientation[q + 2]!, posed.orientation[q + 3]!]
  // the forward axis (0, 0, 1) turned by the joint: its rise over its run on the floor (a foot turned out keeps the same pitch)
  return Math.atan2(2 * (y * z - w * x), Math.hypot(2 * (x * z + w * y), 1 - 2 * (x * x + y * y))) / DEG
}

/** Solves (A + lambda I) x = b in place for the symmetric `n` x `n` A (row-major, stride 4) by Gaussian elimination: `b` becomes x. A is J^T J, positive semi-definite, so the damped matrix needs no pivoting. */
const solveDamped = (a: Float64Array, b: Float64Array, n: number, lambda: number): void => {
  for (let i = 0; i < n; i++) a[i * 4 + i] = a[i * 4 + i]! + lambda
  for (let i = 0; i < n; i++) {
    const pivot = a[i * 4 + i]!
    for (let r = i + 1; r < n; r++) {
      const f = a[r * 4 + i]! / pivot
      for (let c = i; c < n; c++) a[r * 4 + c] = a[r * 4 + c]! - f * a[i * 4 + c]!
      b[r] = b[r]! - f * b[i]!
    }
  }
  for (let i = n - 1; i >= 0; i--) {
    let sum = b[i]!
    for (let k = i + 1; k < n; k++) sum -= a[i * 4 + k]! * b[k]!
    b[i] = sum / a[i * 4 + i]!
  }
}

export const createLegIk = (skeleton: Skeleton, side: Side): LegIk => {
  const posed = createPosedSkeleton(skeleton)
  const work = new Float64Array(skeleton.poseSize)
  // the hip's abduction is the fourth angle, solved only for a foot whose ball has a place across (`FootTarget.x`)
  const angles = [angleOf(skeleton, `hip${side}`, 'flexion'), angleOf(skeleton, `knee${side}`, 'flexion'), angleOf(skeleton, `ankle${side}`, 'dorsiflexion'), angleOf(skeleton, `hip${side}`, 'abduction')] as const
  const toes = angleOf(skeleton, `toes${side}`, 'extension')
  const hip = skeleton.index.get(`hip${side}`)!
  const knee = skeleton.index.get(`knee${side}`)!
  const ankle = skeleton.index.get(`ankle${side}`)!
  const toesJoint = skeleton.index.get(`toes${side}`)!
  const u = new Float64Array(4)
  const trial = new Float64Array(4)
  const state = new Float64Array(4)
  const goal = new Float64Array(4)
  const residual = new Float64Array(4)
  /** The Jacobian (row: goal, column: angle, stride 4), the normal matrix and the right-hand side of a step. */
  const jacobian = new Float64Array(16)
  const normal = new Float64Array(16)
  /** The goals' weights: the ball's z, the ankle's height, the foot's turn (a degree counts as a centimetre) and the ball's x. */
  const WEIGHT = [1, 1, 0.01, 1] as const
  /** How many angles this solve moves: 3, or 4 with the hip's abduction for a ball placed across. */
  let n = 3
  /** The share of the ankle's z (instead of the ball's) in the z goal: the swing's, for a foot placed by its ankle in the air (`FootTarget.ankleZ`). */
  let zShare = 0
  let swing = 0
  /** The share of the ankle's own angle in the foot's turn: the swing's, or none for a foot that stays level. */
  let free = 0
  let ankleGoal = 0
  const read = (): void => {
    poseSkeleton(skeleton, work, posed, false)
    state[0] = (1 - zShare) * posed.position[toesJoint * 3 + 2]! + zShare * posed.position[ankle * 3 + 2]!
    state[1] = posed.position[ankle * 3 + 1]!
    state[2] = (1 - free) * pitchOf(posed, ankle) + free * work[angles[2]!.slot]!
    state[3] = posed.position[toesJoint * 3]!
  }
  const lowest = (): number => lowestSupport(skeleton, posed, side)
  const apply = (): void => {
    for (let k = 0; k < n; k++) work[angles[k]!.slot] = u[k]!
  }
  const clampInto = (target: Float64Array, source: Float64Array, step: Float64Array, scale: number): void => {
    for (let k = 0; k < n; k++) target[k] = Math.min(angles[k]!.hi, Math.max(angles[k]!.lo, source[k]! + step[k]! * scale))
    if (n > 3) {
      // the hip's flexion and abduction share one cone (`poseSkeleton` clamps their swing to the ellipse of the two ranges): the step stays inside it
      const a = target[0]!
      const b = target[3]!
      const ra = a / (a >= 0 ? angles[0]!.hi : -angles[0]!.lo)
      const rb = b / (b >= 0 ? angles[3]!.hi : -angles[3]!.lo)
      const r = ra * ra + rb * rb
      if (r > CONE) {
        const f = Math.sqrt(CONE / r)
        target[0] = a * f
        target[3] = b * f
      }
    }
  }
  const step = new Float64Array(4)
  /** The angles of the last solve (a warm start keeps a leg on the branch it was on: a cold one can flip the knee to another solution between two keys). */
  const last = new Float64Array(4)
  let hasLast = false
  let lastN = 3
  const best = new Float64Array(4)
  let toesBend = 0
  /** The two-link leg's law of cosines for the ankle's place (the knee forward), the hip's world place being the pelvis'. */
  const seedCold = (target: FootTarget, ankleY: number): void => {
    work[angles[0]!.slot] = 0
    work[angles[1]!.slot] = 0
    work[angles[2]!.slot] = 0
    poseSkeleton(skeleton, work, posed, false)
    const ballAhead = posed.position[toesJoint * 3 + 2]! - posed.position[ankle * 3 + 2]!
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
    u[3] = work[angles[3]!.slot]!
  }
  const norm = (): number => Math.hypot(goal[0]! - state[0]!, goal[1]! - state[1]!, (goal[2]! - state[2]!) * 0.01, n > 3 ? goal[3]! - state[3]! : 0)
  /** Damped Newton from the angles in `u` for the goal, the ankle's height re-aimed so that the lowest point of the sole is on its target; returns the miss of the ball and the ankle, metres. */
  const newton = (target: FootTarget, startY: number): number => {
    work[toes.slot] = toesBend
    let ankleY = startY
    let lambda = 1e-9
    for (let outer = 0; outer < 4; outer++) {
      goal[1] = ankleY
      apply()
      read()
      let current = norm()
      for (let iteration = 0; iteration < 40 && current > 1e-8; iteration++) {
        for (let k = 0; k < n; k++) residual[k] = (goal[k]! - state[k]!) * WEIGHT[k]!
        // the Jacobian by a probe of each angle
        const base0 = state[0]!, base1 = state[1]!, base2 = state[2]!, base3 = state[3]!
        for (let k = 0; k < n; k++) {
          const kept = u[k]!
          const probeStep = kept + 0.5 > angles[k]!.hi ? -0.5 : 0.5
          u[k] = kept + probeStep
          apply()
          read()
          jacobian[k] = (state[0]! - base0) / probeStep
          jacobian[4 + k] = (state[1]! - base1) / probeStep
          jacobian[8 + k] = ((state[2]! - base2) / probeStep) * WEIGHT[2]
          jacobian[12 + k] = (state[3]! - base3) / probeStep
          u[k] = kept
        }
        let accepted = false
        for (let attempt = 0; attempt < 10 && !accepted; attempt++) {
          // damped solve of (J^T J + lambda I) x = J^T r
          for (let i = 0; i < n; i++) {
            let rhs = 0
            for (let r = 0; r < n; r++) rhs += jacobian[r * 4 + i]! * residual[r]!
            step[i] = rhs
            for (let j = 0; j < n; j++) {
              let sum = 0
              for (let r = 0; r < n; r++) sum += jacobian[r * 4 + i]! * jacobian[r * 4 + j]!
              normal[i * 4 + j] = sum
            }
          }
          solveDamped(normal, step, n, lambda)
          trial.set(u)
          let largest = 0
          for (let k = 0; k < n; k++) largest = Math.max(largest, Math.abs(step[k]!))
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
    return Math.hypot(goal[0]! - state[0]!, goal[1]! - state[1]!, n > 3 ? goal[3]! - state[3]! : 0)
  }
  /** Solves from a warm start (the last solve's angles) when asked and known, from the cold seed otherwise or when the warm one stops short; keeps the better. */
  const attempt = (target: FootTarget): number => {
    const startY = Number.isNaN(target.air) ? target.sole + 0.07 : target.air
    let miss = Infinity
    if (target.warm && hasLast && lastN === n) {
      u.set(last)
      miss = newton(target, startY)
      best.set(u)
    }
    if (miss > MISS_OK) {
      seedCold(target, startY)
      const cold = newton(target, startY)
      if (cold < miss) {
        miss = cold
        best.set(u)
      }
    }
    u.set(best)
    apply()
    read()
    return miss
  }
  return {
    solve(pose, target) {
      swing = target.swing
      free = target.level ? 0 : swing
      n = target.x !== undefined && Number.isFinite(target.x) ? 4 : 3
      zShare = target.ankleZ !== undefined && Number.isFinite(target.ankleZ) ? swing : 0
      goal[3] = target.x ?? 0
      work.set(pose)
      // a planted foot on its ball has the toes joint bent by the heel's rise (so the ball and the toes lie flat on the surface); a foot in the air keeps its toes straight
      toesBend = Math.min(toes.hi, 0.9 * Math.max(0, -target.pitch) * (1 - swing))
      ankleGoal = target.ankle
      goal[0] = (1 - zShare) * target.ball + zShare * (target.ankleZ ?? 0)
      goal[2] = (1 - free) * target.pitch + free * ankleGoal
      let miss = attempt(target)
      // a planted foot whose ankle has run out of dorsiflexion lifts its heel (it turns on the ball, the ankle held just inside its range): the pitch is then the one the leg makes, never above the plan's
      if (target.heelRise && swing < 1 && miss > MISS_OK && u[2]! >= angles[2]!.hi - 0.5) {
        const kept = { miss, u0: u[0]!, u1: u[1]!, u2: u[2]!, u3: u[3]!, toes: toesBend }
        const keptFree = free
        free = 1
        goal[2] = angles[2]!.hi - HEEL_MARGIN
        for (let pass = 0; pass < 3; pass++) {
          miss = attempt(target)
          const pitch = pitchOf(posed, ankle)
          const bend = Math.min(toes.hi, 0.9 * Math.max(0, -pitch) * (1 - swing))
          if (Math.abs(bend - toesBend) < 0.2) break
          toesBend = bend
        }
        if (miss >= kept.miss || pitchOf(posed, ankle) > target.pitch) {
          free = keptFree
          goal[2] = (1 - free) * target.pitch + free * ankleGoal
          u[0] = kept.u0
          u[1] = kept.u1
          u[2] = kept.u2
          u[3] = kept.u3
          toesBend = kept.toes
          work[toes.slot] = toesBend
          miss = kept.miss
          apply()
          read()
        }
      }
      last.set(u)
      lastN = n
      hasLast = true
      for (let k = 0; k < n; k++) pose[angles[k]!.slot] = u[k]!
      pose[toes.slot] = work[toes.slot]!
      return miss
    },
    reset() {
      hasLast = false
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
  const footTracks = (foot: FootPlan) => ({ ankleZ: foot.ankleZ ? trackOf(foot.ankleZ) : null, x: foot.x ? trackOf(foot.x) : null, heelRise: foot.heelRise === true, level: foot.level === true, z: trackOf(foot.z), sole: trackOf(foot.sole), pitch: trackOf(foot.pitch), ankle: trackOf(foot.ankle ?? [[0, 5]]), air: foot.air ? trackOf(foot.air) : null, surface: trackOf(foot.surface ?? [[0, 0]]) })
  const tracks = { L: footTracks(plan.feet.L), R: footTracks(plan.feet.R) }
  const target: FootTarget = { ball: 0, sole: 0, pitch: 0, ankle: 0, swing: 0, air: NaN, warm: true }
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
      target.heelRise = foot.heelRise
      target.x = foot.x ? foot.x(t) : undefined
      target.ankleZ = foot.ankleZ ? foot.ankleZ(t) : undefined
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
      let reach = ik.solve(pose, wristPosition, targetQuaternion)
      // a palm that has just come down may need the descent to go on from where it stopped (each solve starts from the last one)
      for (let again = 0; again < ARM_RETRIES && weight >= 1 && reach.positionError > ARM_OK; again++) reach = ik.solve(pose, wristPosition, targetQuaternion)
      if (weight >= 1) out.armMiss = Math.max(out.armMiss, reach.positionError)
    }
  })
  return out
}
