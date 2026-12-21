import { KIT_RAGDOLL_SOLVER } from '@adatechnology/game-physics'
import type { BodyId, RagdollDrive, RagdollId, RagdollJoint, RagdollPart, SeamWorld, Vec3 } from '@adatechnology/game-physics'

import { createPose, createPosedSkeleton, poseSkeleton } from '../skeleton/skeleton'
import type { PosedSkeleton, Skeleton } from '../skeleton/skeleton'
import type { SegmentId } from '../skeleton/measures'

/**
 * Active ragdoll on the mannequin's skeleton (prototype `poc/queda-fisica`): 16 capsules on the joints that carry the weight, each on a swing-twist joint to its parent
 * (the knee and the elbow too, a swing-twist whose twist runs about the flexion axis and whose cone is shut). The motors pull each body to the pose of the animation
 * (`driveActiveDoll`); the joints that are not bodies (clavicles, forearm twist, head on the neck, hands' fingers, toes) take the animation's angles on top (`readActiveDoll`).
 */

type DollLimit = { readonly cone: number; readonly plane: number; readonly twistMin: number; readonly twistMax: number }

type DollBodyDef = {
  readonly joint: string
  readonly parent: number
  /** The joint where the segment ends (its reference position), or null: the joint's own `endOffset` tip. */
  readonly end: string | null
  /** The segment ends at the tip of this joint instead (the neck's body runs to the top of the head: the head is not a body of its own). */
  readonly tip?: string
  /** Radius at 1.75 m (metres; scaled by stature). */
  readonly radius: number
  readonly segment: SegmentId
  /** Share of the segment's mass (the trunk is split three ways; de Leva 1996: lower, middle and upper trunk 11.2 / 16.3 / 16.0 % of the body). */
  readonly share: number
  /** Degrees. `hinge`: the twist runs about the joint's first axis (flexion) and the cone is shut. */
  readonly limit: DollLimit
  readonly hinge?: boolean
  /** Plane axis of the cone (world, reference pose): the cone's `plane` turns about it. */
  readonly planeAxis?: Vec3
  /** Most torque of the joint's motor at strength 1, N m (peak isometric torques of adults: Anderson 2007, Harbo 2012; declared round numbers). */
  readonly torque: number
}

const SPINE = { cone: 30, plane: 20, twistMin: -15, twistMax: 15 }
const SIDED = (side: 'L' | 'R', parentL: number, parentR: number): number => (side === 'L' ? parentL : parentR)
const limb = (side: 'L' | 'R'): DollBodyDef[] => [
  { joint: `shoulder${side}`, parent: 2, end: `elbow${side}`, radius: 0.045, segment: 'upperArm', share: 1, limit: { cone: 100, plane: 100, twistMin: -60, twistMax: 60 }, torque: 90 },
  { joint: `elbow${side}`, parent: SIDED(side, 4, 5), end: `wrist${side}`, radius: 0.038, segment: 'forearm', share: 1, limit: { cone: 3, plane: 3, twistMin: -2, twistMax: 145 }, hinge: true, torque: 60 },
  { joint: `wrist${side}`, parent: SIDED(side, 6, 7), end: null, radius: 0.035, segment: 'hand', share: 1, limit: { cone: 60, plane: 40, twistMin: -80, twistMax: 80 }, torque: 15 },
]
const leg = (side: 'L' | 'R'): DollBodyDef[] => [
  { joint: `hip${side}`, parent: 0, end: `knee${side}`, radius: 0.07, segment: 'thigh', share: 1, limit: { cone: 85, plane: 40, twistMin: -40, twistMax: 40 }, torque: 250 },
  { joint: `knee${side}`, parent: SIDED(side, 10, 11), end: `ankle${side}`, radius: 0.05, segment: 'shank', share: 1, limit: { cone: 3, plane: 3, twistMin: -2, twistMax: 135 }, hinge: true, torque: 200 },
  { joint: `ankle${side}`, parent: SIDED(side, 12, 13), end: `toes${side}`, radius: 0.04, segment: 'foot', share: 1, limit: { cone: 35, plane: 25, twistMin: -15, twistMax: 15 }, planeAxis: [0, 1, 0], torque: 80 },
]

/** The bodies, parents first: pelvis (root), lumbar, thoracic, neck (with the head), upper arms, forearms, hands, thighs, shanks, feet. */
export const ACTIVE_DOLL_BODIES: readonly DollBodyDef[] = [
  { joint: 'pelvis', parent: -1, end: null, radius: 0.11, segment: 'trunk', share: 0.26, limit: SPINE, torque: 0 },
  { joint: 'lumbar', parent: 0, end: 'thoracic', radius: 0.11, segment: 'trunk', share: 0.37, limit: SPINE, torque: 250 },
  { joint: 'thoracic', parent: 1, end: 'neck', radius: 0.13, segment: 'trunk', share: 0.37, limit: { cone: 30, plane: 20, twistMin: -25, twistMax: 25 }, torque: 200 },
  { joint: 'neck', parent: 2, end: null, tip: 'head', radius: 0.09, segment: 'head', share: 1, limit: { cone: 45, plane: 40, twistMin: -50, twistMax: 50 }, torque: 50 },
  ...[...limb('L'), ...limb('R')].sort((a, b) => order(a.joint) - order(b.joint)),
  ...[...leg('L'), ...leg('R')].sort((a, b) => order(a.joint) - order(b.joint)),
]

function order(joint: string): number {
  return ['shoulderL', 'shoulderR', 'elbowL', 'elbowR', 'wristL', 'wristR', 'hipL', 'hipR', 'kneeL', 'kneeR', 'ankleL', 'ankleR'].indexOf(joint)
}

const GUIDE_STATURE = 1.75
const DEG = Math.PI / 180
const MIN_HALF_HEIGHT = 0.01

export type ActiveDoll = {
  readonly skeleton: Skeleton
  readonly ragdoll: RagdollId
  readonly bodies: readonly BodyId[]
  /** Per body: the skeleton joint it stands for. */
  readonly joints: Int32Array
  /** Per skeleton joint: its body, or -1. */
  readonly bodyOf: Int32Array
  /** Per body (4 each): the body's rotation in its joint's frame (the capsule runs along its local y). */
  readonly local: Float64Array
  /** Per body (3 each): the body's centre in its joint's frame. */
  readonly centre: Float64Array
  /** Per body: the most torque of its motor at strength 1 (N m). */
  readonly torque: Float64Array
  /** Per body: its capsule's radius (m). */
  readonly radius: Float64Array
  /** Per body: its mass (kg). */
  readonly mass: Float64Array
  readonly rigidBodies: number
  readonly joints3d: number
}

const quatMul = (out: Float64Array, oo: number, a: ArrayLike<number>, ao: number, b: ArrayLike<number>, bo: number): void => {
  const ax = a[ao]!, ay = a[ao + 1]!, az = a[ao + 2]!, aw = a[ao + 3]!
  const bx = b[bo]!, by = b[bo + 1]!, bz = b[bo + 2]!, bw = b[bo + 3]!
  out[oo] = aw * bx + ax * bw + ay * bz - az * by
  out[oo + 1] = aw * by - ax * bz + ay * bw + az * bx
  out[oo + 2] = aw * bz + ax * by - ay * bx + az * bw
  out[oo + 3] = aw * bw - ax * bx - ay * by - az * bz
}

/** out = conj(a) * b. */
const quatMulConj = (out: Float64Array, oo: number, a: ArrayLike<number>, ao: number, b: ArrayLike<number>, bo: number): void => {
  const ax = -a[ao]!, ay = -a[ao + 1]!, az = -a[ao + 2]!, aw = a[ao + 3]!
  const bx = b[bo]!, by = b[bo + 1]!, bz = b[bo + 2]!, bw = b[bo + 3]!
  out[oo] = aw * bx + ax * bw + ay * bz - az * by
  out[oo + 1] = aw * by - ax * bz + ay * bw + az * bx
  out[oo + 2] = aw * bz + ax * by - ay * bx + az * bw
  out[oo + 3] = aw * bw - ax * bx - ay * by - az * bz
}

/** out = a * conj(b). */
const quatMulByConj = (out: Float64Array, oo: number, a: ArrayLike<number>, ao: number, b: ArrayLike<number>, bo: number): void => {
  const ax = a[ao]!, ay = a[ao + 1]!, az = a[ao + 2]!, aw = a[ao + 3]!
  const bx = -b[bo]!, by = -b[bo + 1]!, bz = -b[bo + 2]!, bw = b[bo + 3]!
  out[oo] = aw * bx + ax * bw + ay * bz - az * by
  out[oo + 1] = aw * by - ax * bz + ay * bw + az * bx
  out[oo + 2] = aw * bz + ax * by - ay * bx + az * bw
  out[oo + 3] = aw * bw - ax * bx - ay * by - az * bz
}

const rotate = (out: Float64Array, oo: number, q: ArrayLike<number>, o: number, x: number, y: number, z: number): void => {
  const qx = q[o]!, qy = q[o + 1]!, qz = q[o + 2]!, qw = q[o + 3]!
  const tx = 2 * (qy * z - qz * y)
  const ty = 2 * (qz * x - qx * z)
  const tz = 2 * (qx * y - qy * x)
  out[oo] = x + qw * tx + qy * tz - qz * ty
  out[oo + 1] = y + qw * ty + qz * tx - qx * tz
  out[oo + 2] = z + qw * tz + qx * ty - qy * tx
}

/** The shortest rotation taking +y to the unit vector `d`. */
const fromY = (d: Vec3): [number, number, number, number] => {
  const w = 1 + d[1]
  if (w < 1e-6) return [1, 0, 0, 0]
  const q: [number, number, number, number] = [d[2], 0, -d[0], w]
  const n = Math.hypot(q[0], q[1], q[2], q[3])
  return [q[0] / n, q[1] / n, q[2] / n, q[3] / n]
}

const normalize = (v: Vec3): Vec3 => {
  const n = Math.hypot(v[0], v[1], v[2]) || 1
  return [v[0] / n, v[1] / n, v[2] / n]
}

const squareTo = (axis: Vec3, seed: Vec3): Vec3 => {
  const p = seed[0] * axis[0] + seed[1] * axis[1] + seed[2] * axis[2]
  return normalize([seed[0] - p * axis[0], seed[1] - p * axis[1], seed[2] - p * axis[2]])
}

/** Angle in radians between two unit quaternions. */
export const quatAngle = (a: ArrayLike<number>, ao: number, b: ArrayLike<number>, bo: number): number => {
  const d = Math.abs(a[ao]! * b[bo]! + a[ao + 1]! * b[bo + 1]! + a[ao + 2]! * b[bo + 2]! + a[ao + 3]! * b[bo + 3]!)
  return 2 * Math.acos(Math.min(1, d))
}

/**
 * Makes the doll (solver passes `solverSteps`, the kit's ragdoll passes by default) standing in the reference pose and moves every body to `posed` (the animation's pose now, world space). Its joints' frames are those of the reference pose, so
 * their limits sit around the anatomical position whatever pose the body is taken over in.
 */
export const createActiveDoll = (world: SeamWorld, skeleton: Skeleton, posed: PosedSkeleton, solverSteps: { readonly velocity: number; readonly position: number } = KIT_RAGDOLL_SOLVER): ActiveDoll => {
  const m = skeleton.measures
  const scale = m.stature / GUIDE_STATURE
  const reference = createPosedSkeleton(skeleton)
  poseSkeleton(skeleton, createPose(skeleton), reference, true)
  const n = ACTIVE_DOLL_BODIES.length
  const joints = new Int32Array(n)
  const bodyOf = new Int32Array(skeleton.count).fill(-1)
  const local = new Float64Array(n * 4)
  const centre = new Float64Array(n * 3)
  const torque = new Float64Array(n)
  const radii = new Float64Array(n)
  const masses = new Float64Array(n)
  const at = (joint: string): Vec3 => {
    const i = skeleton.index.get(joint)
    if (i === undefined) throw new Error(`active doll: no joint ${joint}`)
    return [reference.position[i * 3]!, reference.position[i * 3 + 1]!, reference.position[i * 3 + 2]!]
  }
  const parts = ACTIVE_DOLL_BODIES.map((def, b): RagdollPart => {
    const i = skeleton.index.get(def.joint)!
    joints[b] = i
    bodyOf[i] = b
    torque[b] = def.torque
    const radius = def.radius * scale
    radii[b] = radius
    const from = at(def.joint)
    let direction: Vec3
    let length: number
    let middle: Vec3
    if (def.parent < 0) {
      // the pelvis lies across the hips
      const l = at('hipL')
      const r = at('hipR')
      direction = normalize([l[0] - r[0], l[1] - r[1], l[2] - r[2]])
      length = Math.hypot(l[0] - r[0], l[1] - r[1], l[2] - r[2]) + 2 * radius
      middle = [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2 + radius * 0.5, (l[2] + r[2]) / 2]
    } else {
      const tipJoint = def.tip ? skeleton.index.get(def.tip)! : i
      const tipFrom = def.tip ? at(def.tip) : from
      const to: Vec3 = def.end ? at(def.end) : [tipFrom[0] + skeleton.endOffset[tipJoint * 3]!, tipFrom[1] + skeleton.endOffset[tipJoint * 3 + 1]!, tipFrom[2] + skeleton.endOffset[tipJoint * 3 + 2]!]
      const d: Vec3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]]
      length = Math.hypot(d[0], d[1], d[2])
      direction = normalize(d)
      middle = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2]
    }
    const q = fromY(direction)
    local.set(q, b * 4)
    // reference frames are the world's: the centre in the joint's frame is its offset from the joint
    centre.set([middle[0] - from[0], middle[1] - from[1], middle[2] - from[2]], b * 3)
    const halfHeight = Math.max(MIN_HALF_HEIGHT, length / 2 - radius)
    const body: RagdollPart['body'] = {
      shape: { kind: 'capsule', halfHeight, radius },
      position: middle,
      rotation: q,
      mass: (masses[b] = m.segments[def.segment].mass * def.share),
      layer: 'character',
      angularDamping: 0.3,
      linearDamping: 0.05,
      continuous: def.segment === 'hand' || def.segment === 'foot',
      material: { frictionStatic: 0.8, frictionDynamic: 0.6, restitution: 0.05 },
      allowSleep: true,
      user: b,
    }
    if (def.parent < 0) return { body, parent: -1 }
    const axis0: Vec3 = [skeleton.axis[i * 9]!, skeleton.axis[i * 9 + 1]!, skeleton.axis[i * 9 + 2]!]
    const twistAxis = def.hinge ? normalize(axis0) : direction
    const planeAxis = def.hinge ? squareTo(twistAxis, [0, 1, 0]) : squareTo(twistAxis, def.planeAxis ?? [0, 0, 1])
    const joint: RagdollJoint = {
      kind: 'swingTwist',
      point: from,
      twistAxis,
      planeAxis,
      normalHalfCone: def.limit.cone * DEG,
      planeHalfCone: def.limit.plane * DEG,
      twistMin: def.limit.twistMin * DEG,
      twistMax: def.limit.twistMax * DEG,
      friction: 1,
    }
    return { body, parent: def.parent, joint }
  })
  const made = world.createRagdoll({ parts, stabilize: true, solverSteps })
  const doll: ActiveDoll = { skeleton, ragdoll: made.id, bodies: made.bodies, joints, bodyOf, local, centre, torque, radius: radii, mass: masses, rigidBodies: made.bodies.length, joints3d: made.joints.length }
  placeActiveDoll(world, doll, posed)
  return doll
}

const Q = new Float64Array(4)
const P = new Float64Array(3)
const POSE = new Float64Array(7)

/** Every body to where `posed` puts its joint, still. */
export const placeActiveDoll = (world: SeamWorld, doll: ActiveDoll, posed: PosedSkeleton): void => {
  for (let b = 0; b < doll.bodies.length; b++) {
    const i = doll.joints[b]!
    quatMul(Q, 0, posed.orientation, i * 4, doll.local, b * 4)
    rotate(P, 0, posed.orientation, i * 4, doll.centre[b * 3]!, doll.centre[b * 3 + 1]!, doll.centre[b * 3 + 2]!)
    const id = doll.bodies[b]!
    world.setPose(id, [posed.position[i * 3]! + P[0]!, posed.position[i * 3 + 1]! + P[1]!, posed.position[i * 3 + 2]! + P[2]!], [Q[0]!, Q[1]!, Q[2]!, Q[3]!], true)
    world.setVelocity(id, [0, 0, 0], [0, 0, 0])
  }
}

/** The fastest a part of a walking or running body moves (m/s): a sprinter's foot in the swing is about 10. */
const MOVING_MOST = 10

/**
 * Every body to where `posed` puts its joint, moving as the joint moved from `before` over `dt` seconds (each body's own speed, from its centre in both poses): a walking or running body
 * hands its motion to the doll with no jump of pose or speed. The turn's speed is left out (the limbs' swing is slow beside the step).
 */
export const placeActiveDollMoving = (world: SeamWorld, doll: ActiveDoll, posed: PosedSkeleton, before: PosedSkeleton, dt: number, most = MOVING_MOST): void => {
  placeActiveDoll(world, doll, posed)
  if (!(dt > 0)) return
  for (let b = 0; b < doll.bodies.length; b++) {
    const i = doll.joints[b]!
    const cx = doll.centre[b * 3]!, cy = doll.centre[b * 3 + 1]!, cz = doll.centre[b * 3 + 2]!
    rotate(P, 0, posed.orientation, i * 4, cx, cy, cz)
    const nx = posed.position[i * 3]! + P[0]!, ny = posed.position[i * 3 + 1]! + P[1]!, nz = posed.position[i * 3 + 2]! + P[2]!
    rotate(P, 0, before.orientation, i * 4, cx, cy, cz)
    const bx = before.position[i * 3]! + P[0]!, by = before.position[i * 3 + 1]! + P[1]!, bz = before.position[i * 3 + 2]! + P[2]!
    const vx = (nx - bx) / dt
    const vy = (ny - by) / dt
    const vz = (nz - bz) / dt
    // a pose that jumped between the two frames (a walker turned on the spot) is not a speed: held to `most`
    const k = Math.min(1, most / (Math.hypot(vx, vy, vz) || 1))
    world.setVelocity(doll.bodies[b]!, [vx * k, vy * k, vz * k], [0, 0, 0])
  }
}

/** The world rotation of each body when its joint is posed as in `posed` (4 per body). */
const bodyRotations = (doll: ActiveDoll, posed: PosedSkeleton, out: Float64Array): void => {
  for (let b = 0; b < doll.bodies.length; b++) quatMul(out, b * 4, posed.orientation, doll.joints[b]! * 4, doll.local, b * 4)
}

export type ActiveDollDrive = RagdollDrive & { readonly rotations: Float64Array; readonly maxTorque: Float64Array; readonly world: Float64Array; frequency: number }

export const createActiveDollDrive = (doll: ActiveDoll): ActiveDollDrive => {
  const n = doll.bodies.length
  return { rotations: new Float64Array(n * 4), maxTorque: new Float64Array(n), world: new Float64Array(n * 4), frequency: 0, damping: 1 }
}

/** Sets the motors toward `target` (the animation's pose) at `strength` 0 (limp: motors off) to 1: it scales the spring (`frequency` Hz at 1) and every joint's torque. */
export const driveActiveDoll = (world: SeamWorld, doll: ActiveDoll, drive: ActiveDollDrive, target: PosedSkeleton, strength: number, frequency: number, share?: ArrayLike<number>): void => {
  if (!world.driveRagdoll) throw new Error('active doll: the physics engine has no joint motors (driveRagdoll)')
  if (strength <= 0) {
    world.driveRagdoll(doll.ragdoll, null)
    return
  }
  bodyRotations(doll, target, drive.world)
  // a step of a tenth of a hertz: a ramp does not rewrite every motor every step
  drive.frequency = Math.round(frequency * strength * 10) / 10
  for (let b = 0; b < doll.bodies.length; b++) {
    const parent = ACTIVE_DOLL_BODIES[b]!.parent
    // `share`: a part of the body with its own share of the strength (0: loose)
    drive.maxTorque[b] = doll.torque[b]! * strength * (share ? share[b]! : 1)
    if (parent < 0) continue
    quatMulConj(drive.rotations, b * 4, drive.world, parent * 4, drive.world, b * 4)
  }
  world.driveRagdoll(doll.ragdoll, drive)
}

/**
 * The drawn pose from the bodies: a joint that is a body takes the body's place and turn; the others take their angles from `animation` (the clip under the doll) on top of
 * their parent as the doll put it. `out` is a whole posed skeleton (positions, orientations, segment ends).
 */
export const readActiveDoll = (world: SeamWorld, doll: ActiveDoll, animation: PosedSkeleton, out: PosedSkeleton): void => {
  const { skeleton } = doll
  const { parent, endOffset } = skeleton
  for (let i = 0; i < skeleton.count; i++) {
    const b = doll.bodyOf[i]!
    if (b >= 0) {
      world.readPose(doll.bodies[b]!, POSE, 0)
      // joint = body * conj(local); position = body centre - joint * centre
      quatMulByConj(out.orientation, i * 4, POSE, 3, doll.local, b * 4)
      rotate(P, 0, out.orientation, i * 4, doll.centre[b * 3]!, doll.centre[b * 3 + 1]!, doll.centre[b * 3 + 2]!)
      out.position[i * 3] = POSE[0]! - P[0]!
      out.position[i * 3 + 1] = POSE[1]! - P[1]!
      out.position[i * 3 + 2] = POSE[2]! - P[2]!
    } else {
      const p = parent[i]!
      // local of the animation: conj(parent) * joint, and the offset in the parent's frame
      quatMulConj(Q, 0, animation.orientation, p * 4, animation.orientation, i * 4)
      quatMul(out.orientation, i * 4, out.orientation, p * 4, Q, 0)
      const dx = animation.position[i * 3]! - animation.position[p * 3]!
      const dy = animation.position[i * 3 + 1]! - animation.position[p * 3 + 1]!
      const dz = animation.position[i * 3 + 2]! - animation.position[p * 3 + 2]!
      // the offset turns with the parent from its animated frame to its doll frame: dollParent * conj(animParent)
      quatMulByConj(Q, 0, out.orientation, p * 4, animation.orientation, p * 4)
      rotate(P, 0, Q, 0, dx, dy, dz)
      out.position[i * 3] = out.position[p * 3]! + P[0]!
      out.position[i * 3 + 1] = out.position[p * 3 + 1]! + P[1]!
      out.position[i * 3 + 2] = out.position[p * 3 + 2]! + P[2]!
    }
    rotate(P, 0, out.orientation, i * 4, endOffset[i * 3]!, endOffset[i * 3 + 1]!, endOffset[i * 3 + 2]!)
    out.end[i * 3] = out.position[i * 3]! + P[0]!
    out.end[i * 3 + 1] = out.position[i * 3 + 1]! + P[1]!
    out.end[i * 3 + 2] = out.position[i * 3 + 2]! + P[2]!
  }
  out.angles.set(animation.angles)
  out.clamped.set(animation.clamped)
}

/** Mean angle (radians) between each body's turn against its parent now and the one the drive asks for: how well the motors hold the pose. */
export const activeDollTracking = (world: SeamWorld, doll: ActiveDoll, drive: ActiveDollDrive): number => {
  const n = doll.bodies.length
  for (let b = 0; b < n; b++) {
    world.readPose(doll.bodies[b]!, POSE, 0)
    drive.world.set(POSE.subarray(3, 7), b * 4)
  }
  let sum = 0
  for (let b = 1; b < n; b++) {
    quatMulConj(Q, 0, drive.world, ACTIVE_DOLL_BODIES[b]!.parent * 4, drive.world, b * 4)
    sum += quatAngle(Q, 0, drive.rotations, b * 4)
  }
  return sum / (n - 1)
}

/** Fastest body speed now (m/s): the doll has come to rest when it stays low. */
export const activeDollSpeed = (world: SeamWorld, doll: ActiveDoll, scratch: Float64Array): number => {
  let top = 0
  for (const id of doll.bodies) {
    world.readVelocity(id, scratch, 0)
    top = Math.max(top, Math.hypot(scratch[0]!, scratch[1]!, scratch[2]!))
  }
  return top
}

export const removeActiveDoll = (world: SeamWorld, doll: ActiveDoll): void => world.removeRagdoll(doll.ragdoll)
