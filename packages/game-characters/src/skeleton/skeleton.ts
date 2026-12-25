import estimates from './estimates.json'
import { JOINT_DEFS } from './joints'
import type { JointDef, Side } from './joints'
import type { BodyMeasures } from './measures'
import { soleOf } from './sole'
import type { Sole } from './sole'

/**
 * The skeleton of a body, built from its measures and posed by forward kinematics (spec 027 T1.1). Pure: no three.js, nothing about appearance.
 * Reference pose: standing, arms at the sides, palms to the thighs, looking to +z, left = +x, y up, metres; every joint's frame is aligned with the world there,
 * so a joint's offset in its parent's frame is the difference of the two reference positions.
 */
export type Skeleton = {
  readonly measures: BodyMeasures
  readonly defs: readonly JointDef[]
  readonly count: number
  readonly index: ReadonlyMap<string, number>
  /** Parent index per joint, -1 for the root. */
  readonly parent: Int32Array
  readonly children: readonly (readonly number[])[]
  /** Reference world position (x, y, z) per joint. */
  readonly reference: Float64Array
  /** Offset of each joint from its parent in the reference pose. */
  readonly offset: Float64Array
  /** Where the segment each joint carries ends, from the joint, in the reference pose: the joint of the main child or a tip. */
  readonly endOffset: Float64Array
  /** Pose layout: `pose[0..2]` is the root translation in metres; joint `i` has `slotCount[i]` angles in degrees from `slot[i]`, in the order of its axes. */
  readonly slot: Int32Array
  readonly slotCount: Int32Array
  readonly poseSize: number
  /** Axes, three per joint (unused ones zero), and the range ends in radians-free degrees: three min and three max per joint. */
  readonly axis: Float64Array
  readonly min: Float64Array
  readonly max: Float64Array
  /** The foot and the toes as sections (`sole.ts`), the left side; the drawing lofts them and `poseSkeleton` stands the body on them. */
  readonly sole: Sole
  /** The sole's rings of both sides flattened for `poseSkeleton`, `SUPPORT_STRIDE` numbers each, in the joint's frame: joint index, centre (3), the two half axes of the ring (3 + 3). */
  readonly support: Float64Array
  /** The glide of a hinge joint at the end of its range, in the parent's frame (3 per joint, zero for most): added to its offset times the square of the angle's share of the range (the jaw's condyle). */
  readonly glide: Float64Array
}

/** The world state of a posed skeleton, allocated once (`createPosedSkeleton`) and rewritten by every `poseSkeleton`. */
export type PosedSkeleton = {
  /** World position per joint (3 numbers). */
  readonly position: Float64Array
  /** World orientation per joint, a unit quaternion (x, y, z, w). */
  readonly orientation: Float64Array
  /** World position of the end of the segment each joint carries (3 numbers). */
  readonly end: Float64Array
  /** The angles used after clamping, in the pose layout. */
  readonly angles: Float64Array
  /** 1 where the pose slot was outside its range and was clamped. */
  readonly clamped: Uint8Array
}

const MAIN_CHILD_OVERRIDE: Readonly<Record<string, string>> = { wristL: 'middleMCPL', wristR: 'middleMCPR' }

type Vec = readonly [number, number, number]

/** Where a point of a limb hanging straight down from the pivot goes when the limb rests `degrees` away from the body in the frontal plane (a rotation about the pivot). */
const abducted = (degrees: number, side: number, pivot: { readonly x: number; readonly y: number }, x: number, y: number, z: number): Vec => {
  const phi = ((degrees * Math.PI) / 180) * side
  const dx = x - pivot.x * side
  const dy = y - pivot.y
  return [pivot.x * side + dx * Math.cos(phi) - dy * Math.sin(phi), pivot.y + dx * Math.sin(phi) + dy * Math.cos(phi), z]
}

const ARM_CHAIN = /^(elbow|forearm|wrist)$/
const FOREARM_AXES = /^(elbow|forearm)$/
const HAND_CHAIN = /^(thumb(CMC|MCP|IP)|(index|middle|ring|little)(MCP|PIP|DIP))$/

const LEG_CHAIN = /^(knee|ankle)$/

const referenceOf = (def: JointDef, m: BodyMeasures): Vec => {
  const hanging = hangingReferenceOf(def, m)
  const side = def.side === 'R' ? -1 : 1
  const arm = (h: Vec): Vec => abducted(m.armRestAbduction, side, { x: m.shoulderJointSpacing / 2, y: m.shoulderJointHeight }, ...h)
  if (ARM_CHAIN.test(def.base)) return arm(hanging)
  if (HAND_CHAIN.test(def.base)) {
    // the hand hangs straight down from the wrist (the wrist rests in ulnar deviation by the arm's tilt), so the fingers bend in the sagittal plane of the world frames
    const wristHanging = hangingReferenceOf({ ...def, base: 'wrist' }, m)
    const wrist = arm(wristHanging)
    return [wrist[0] + hanging[0] - wristHanging[0], wrist[1] + hanging[1] - wristHanging[1], hanging[2]]
  }
  const leg = (h: Vec): Vec => abducted(m.legRestAbduction, side, { x: m.hipJointSpacing / 2, y: m.hipHeight }, ...h)
  if (LEG_CHAIN.test(def.base)) return leg(hanging)
  if (def.base === 'toes') {
    // the foot stays flat on the floor: the ball sits under the abducted ankle, at its offset from the ankle in the standing pose
    const ankle = leg(hangingReferenceOf({ ...def, base: 'ankle' }, m))
    return [ankle[0], ankle[1] + hanging[1] - m.ankleHeight, hanging[2]]
  }
  return hanging
}

/** The reference position of a joint with the arms hanging straight down (before the arm's rest abduction). */
const hangingReferenceOf = (def: JointDef, m: BodyMeasures): Vec => {
  const s = def.side === 'R' ? -1 : 1
  const e = estimates.fractions
  const H = m.stature
  const hl = m.handLength
  const sx = (m.shoulderJointSpacing / 2) * s
  const wristY = m.shoulderJointHeight - m.upperArm - m.forearm
  const hx = (m.hipJointSpacing / 2) * s
  const hand = m.sections.hand
  const finger = /^(index|middle|ring|little)(MCP|PIP|DIP)$/.exec(def.base)
  if (finger) {
    const name = finger[1] as 'index' | 'middle' | 'ring' | 'little'
    const length = e.fingerLength[name]
    const bone = [e.phalanxOfHand.proximal, e.phalanxOfHand.middle, e.phalanxOfHand.distal].map((part) => part * length * hl)
    const mcpY = wristY - e.metacarpalAtOfHand.value * hl
    const z = e.fingerSpacing[name] * hand.fingerSpacing
    if (finger[2] === 'MCP') return [sx, mcpY, z]
    if (finger[2] === 'PIP') return [sx, mcpY - bone[0]!, z]
    return [sx, mcpY - bone[0]! - bone[1]!, z]
  }
  const thumbCmcY = wristY - e.thumb.cmcBelowWristOfHand * hl
  // the thumb root beside the index root, the two half-breadths apart
  const thumbZ = e.fingerSpacing.index * hand.fingerSpacing + (hand.thumbBreadth + hand.fingerBreadth) / 2
  switch (def.base) {
    case 'pelvis':
      return [0, m.hipHeight, 0]
    case 'lumbar':
      return [0, m.hipHeight + e.trunkSplit.lumbar * m.trunk, 0]
    case 'thoracic':
      return [0, m.hipHeight + (e.trunkSplit.lumbar + e.trunkSplit.thoracic) * m.trunk, 0]
    case 'neck':
      return [0, m.cervicaleHeight, 0]
    case 'head':
      return [0, m.headJointHeight, 0]
    case 'jaw': {
      const [, y, z] = jawJointOf(m)
      return [0, m.headJointHeight + y, z]
    }
    case 'eye':
      return [(m.sections.head.face.interpupillary * s) / 2, m.eyeHeight, faceLandmarksOf(m).eyeZ]
    case 'clavicle':
      return [e.claviclePivot.halfWidth * H * s, m.cervicaleHeight - e.claviclePivot.dropFromC7 * H, e.claviclePivot.forward * H]
    case 'shoulder':
      return [sx, m.shoulderJointHeight, 0]
    case 'elbow':
    case 'forearm':
      return [sx, m.shoulderJointHeight - m.upperArm, 0]
    case 'wrist':
      return [sx, wristY, 0]
    case 'thumbCMC':
      return [sx, thumbCmcY, thumbZ]
    case 'thumbMCP':
      return [sx, thumbCmcY - e.thumb.metacarpal * hl, thumbZ]
    case 'thumbIP':
      return [sx, thumbCmcY - (e.thumb.metacarpal + e.thumb.proximal) * hl, thumbZ]
    case 'hip':
      return [hx, m.hipHeight, 0]
    case 'knee':
      return [hx, m.hipHeight - m.thigh, 0]
    case 'ankle':
      return [hx, m.hipHeight - m.thigh - m.shank, 0]
    case 'toes':
      return [hx, e.foot.ballHeightOfAnkleHeight * m.ankleHeight, (e.foot.ballFromHeelOfFoot - e.foot.ankleFromHeelOfFoot) * m.footLength]
    default:
      throw new Error(`no reference position for joint ${def.id}`)
  }
}

/** The face's midline landmarks in the head joint's frame (y up, z ahead) and the right tragion (x out). */
export type FaceLandmarks = {
  readonly tragion: Vec
  readonly nasion: readonly [number, number]
  readonly subnasale: readonly [number, number]
  readonly gnathion: readonly [number, number]
  /** The eye centre's depth. */
  readonly eyeZ: number
}

/**
 * Where the face stands, from the head joint (the skull base) in the reference pose. The tragion is the cited tragion-top of head under the vertex (ANSUR II), the
 * cited tragion-tragion half breadth (K16S cranial base width) beside the midline, over the head joint (`tragionForwardOfHeadJoint`); the nasion, the subnasale and the gnathion
 * stand on the midline at their cited heights above the chin (n-gn, sn-gn) and at the cited straight distances from it (K16S tragion-nasion, tragion-subnasale, tragion-gnathion
 * depths: each a distance in space, across the half breadth and the height between them as well as ahead). The eye centre lies `eyeBehindNasionOfEyeRadius` eyeball radii
 * behind the nasion. Before, the chin and the eye stood at shares of the head height in front of the joint (no opened source) and the chin came 20 mm in front of the face.
 */
export const faceLandmarksOf = (m: BodyMeasures): FaceLandmarks => {
  const e = estimates.fractions
  const face = m.sections.head.face
  const chinY = m.headAboveJoint - m.headHeight
  const tragion: Vec = [face.bitragion / 2, m.headAboveJoint - m.sections.head.tragionBelowVertex, e.tragionForwardOfHeadJoint.value * m.headHeight]
  const ahead = (depth: number, y: number): readonly [number, number] => [y, tragion[2] + Math.sqrt(Math.max(0, depth ** 2 - tragion[0] ** 2 - (y - tragion[1]) ** 2))]
  const nasion = ahead(face.upperDepth, chinY + face.height)
  return {
    tragion,
    nasion,
    subnasale: ahead(face.midDepth, chinY + face.lowerHeight),
    gnathion: ahead(face.lowerDepth, chinY),
    eyeZ: nasion[1] - e.eyeBehindNasionOfEyeRadius.value * face.eyeRadius,
  }
}

/**
 * The jaw's joint, the temporomandibular joint, from the head joint (the skull base) in the reference pose: the condyle at the tragion's height, in front of it by
 * `condyleForwardOfHeadHeight`, on the midline (the jaw hinges as one bone). Before it was the head joint itself, and the jaw swung about the back of the skull, the chin back
 * into the neck.
 */
export const jawJointOf = (m: BodyMeasures): Vec => {
  const { tragion } = faceLandmarksOf(m)
  return [0, tragion[1], tragion[2] + estimates.fractions.jawJoint.condyleForwardOfHeadHeight * m.headHeight]
}

/**
 * The glide of the condyle at the jaw's full opening, in the head's frame: the share of the incisal point's displacement that rotation does not explain
 * (`rotationShare`), the incisal point at the mouth (`stomionOfLowerFace` of subnasale-gnathion above the chin), forward and down the articular eminence
 * (`eminenceInclination` under the head's horizontal). `poseSkeleton` adds it times the square of the opening's share.
 */
const jawGlideOf = (m: BodyMeasures, maxDeg: number): Vec => {
  const e = estimates.fractions
  const [, y, z] = jawJointOf(m)
  const [chinY, chinZ] = faceLandmarksOf(m).gnathion
  const face = m.sections.head.face
  const incisal = Math.hypot(chinY + e.jawJoint.stomionOfLowerFace * (face.height - face.noseLength) - y, chinZ - z)
  const rotation = 2 * incisal * Math.sin((maxDeg * Math.PI) / 360)
  const glide = rotation * (1 / e.jawJoint.rotationShare - 1)
  const slope = (e.jawJoint.eminenceInclination * Math.PI) / 180
  return [0, -glide * Math.sin(slope), glide * Math.cos(slope)]
}

/** Tips of the terminal segments, from the joint, in the reference pose. */
const tipOf = (def: JointDef, m: BodyMeasures): Vec | undefined => {
  const e = estimates.fractions
  const hl = m.handLength
  const finger = /^(index|middle|ring|little)DIP$/.exec(def.base)
  const down = (length: number): Vec => [0, -length, 0]
  if (finger) return down(e.phalanxOfHand.distal * e.fingerLength[finger[1] as 'index' | 'middle' | 'ring' | 'little'] * hl)
  switch (def.base) {
    case 'head':
      return [0, m.headAboveJoint, 0]
    case 'jaw': {
      const [, y, z] = jawJointOf(m)
      const [chinY, chinZ] = faceLandmarksOf(m).gnathion
      return [0, chinY - y, chinZ - z]
    }
    case 'eye':
      return [0, 0, m.sections.head.face.eyeRadius]
    case 'thumbIP':
      return down(e.thumb.distal * hl)
    case 'toes':
      return [0, -e.foot.ballHeightOfAnkleHeight * m.ankleHeight, (1 - e.foot.ballFromHeelOfFoot) * m.footLength]
    default:
      return undefined
  }
}

/** The skeleton of a body: the reference position of every joint, computed from the measures' lengths and widths. */
export const buildSkeleton = (measures: BodyMeasures): Skeleton => {
  const defs = JOINT_DEFS
  const count = defs.length
  const index = new Map<string, number>(defs.map((def, i) => [def.id, i]))
  const parent = new Int32Array(count)
  const children: number[][] = defs.map(() => [])
  const reference = new Float64Array(count * 3)
  const offset = new Float64Array(count * 3)
  const endOffset = new Float64Array(count * 3)
  const slot = new Int32Array(count)
  const slotCount = new Int32Array(count)
  const axis = new Float64Array(count * 9)
  const min = new Float64Array(count * 3)
  const max = new Float64Array(count * 3)
  let next = 3
  defs.forEach((def, i) => {
    parent[i] = def.parent === null ? -1 : index.get(def.parent)!
    if (parent[i]! >= 0) children[parent[i]!]!.push(i)
    reference.set(referenceOf(def, measures), i * 3)
    slot[i] = next
    slotCount[i] = def.axes.length
    next += def.axes.length
    // the elbow's hinge and the forearm's twist turn with the arm's rest abduction, as the forearm they move does (`referenceOf`): the forearm twists about its own line,
    // not about the vertical (the wrist's axes stay in the frame of the hand, which hangs straight down)
    const tilt = FOREARM_AXES.test(def.base) ? ((measures.armRestAbduction * Math.PI) / 180) * (def.side === 'R' ? -1 : 1) : 0
    def.axes.forEach((a, k) => {
      const [ax, ay, az] = a.axis
      axis.set([ax * Math.cos(tilt) - ay * Math.sin(tilt), ax * Math.sin(tilt) + ay * Math.cos(tilt), az], i * 9 + k * 3)
      min[i * 3 + k] = a.min.deg
      max[i * 3 + k] = a.max.deg
    })
  })
  defs.forEach((def, i) => {
    for (let k = 0; k < 3; k++) offset[i * 3 + k] = reference[i * 3 + k]! - (parent[i]! >= 0 ? reference[parent[i]! * 3 + k]! : 0)
    // the root's offset is its reference position
    const tip = tipOf(def, measures)
    const mainChild = MAIN_CHILD_OVERRIDE[def.id] !== undefined ? index.get(MAIN_CHILD_OVERRIDE[def.id]!)! : children[i]![0]
    if (tip) endOffset.set(tip, i * 3)
    else if (mainChild !== undefined) for (let k = 0; k < 3; k++) endOffset[i * 3 + k] = reference[mainChild * 3 + k]! - reference[i * 3 + k]!
    else throw new Error(`joint ${def.id} has neither a child nor a tip`)
  })
  const toesL = index.get('toesL')!
  const ankleL = index.get('ankleL')!
  const sole = soleOf(measures, { ballZ: reference[toesL * 3 + 2]! - reference[ankleL * 3 + 2]!, ballHeight: reference[toesL * 3 + 1]!, toeLength: endOffset[toesL * 3 + 2]!, floor: -reference[ankleL * 3 + 1]! })
  const rows: number[] = []
  for (const [side, sign] of [['L', 1], ['R', -1]] as const) {
    const ankle = index.get(`ankle${side}`)!
    const toes = index.get(`toes${side}`)!
    for (const ring of sole.foot) rows.push(ankle, sign * ring.cx, ring.cy, ring.z, ring.breadth / 2, 0, 0, 0, ring.height / 2, 0)
    for (const toe of sole.toes) for (const ring of toe) rows.push(toes, sign * ring.cx, ring.cy, ring.z, ring.breadth / 2, 0, 0, 0, ring.height / 2, 0)
    // the pin's two end circles
    const r = sole.pin.diameter / 2
    for (const end of [-1, 1]) rows.push(toes, sign * sole.pin.cx + (end * sole.pin.length) / 2, 0, 0, 0, r, 0, 0, 0, r)
  }
  const glide = new Float64Array(count * 3)
  const jaw = index.get('jaw')
  if (jaw !== undefined) glide.set(jawGlideOf(measures, max[jaw * 3]!), jaw * 3)
  return { measures, defs, count, index, parent, children, reference, offset, endOffset, slot, slotCount, poseSize: next, axis, min, max, sole, support: Float64Array.from(rows), glide }
}

export const SUPPORT_STRIDE = 10

/** The y of the vector at `v[k..k+2]` turned by the orientation of joint `j` in `q`, over `base`: the height alone of `rotateAdd`, the same bytes. */
export const turnedY = (q: Float64Array, j: number, v: Float64Array, k: number, base: number): number => {
  const qx = q[j * 4]!, qy = q[j * 4 + 1]!, qz = q[j * 4 + 2]!, qw = q[j * 4 + 3]!
  const x = v[k]!, y = v[k + 1]!, z = v[k + 2]!
  return base + y + qw * (2 * (qz * x - qx * z)) + qz * (2 * (qy * z - qz * y)) - qx * (2 * (qx * y - qy * x))
}

/** The lowest y of the posed sole (of one foot with `side`, of both without): per ring, the centre's height less the ring's reach downward (an ellipse of half axes u and v reaches sqrt(u_y^2 + v_y^2) below its centre). */
export const lowestSupport = (skeleton: Skeleton, out: PosedSkeleton, side?: Side): number => {
  const { support } = skeleton
  const { orientation, position } = out
  let lowest = Infinity
  for (let r = 0; r < support.length; r += SUPPORT_STRIDE) {
    const j = support[r]!
    if (side !== undefined && skeleton.defs[j]!.side !== side) continue
    const cy = turnedY(orientation, j, support, r + 1, position[j * 3 + 1]!)
    const uy = turnedY(orientation, j, support, r + 4, 0)
    const vy = turnedY(orientation, j, support, r + 7, 0)
    const y = cy - Math.sqrt(uy * uy + vy * vy)
    if (y < lowest) lowest = y
  }
  return lowest
}

/** The joints under the joints of `roots`, themselves included, parents before children (what an angle of theirs moves). Allocates. */
export const jointsUnder = (skeleton: Skeleton, roots: readonly number[]): Int32Array => {
  const under = new Uint8Array(skeleton.count)
  for (const j of roots) under[j] = 1
  const out: number[] = []
  for (let j = 0; j < skeleton.count; j++) {
    const p = skeleton.parent[j]!
    if (p >= 0 && under[p]) under[j] = 1
    if (under[j]) out.push(j)
  }
  return Int32Array.from(out)
}

/** Copies the posed joints `only[from..to)` (place, turn and end; not the angles) of one posed skeleton into another: `angles` and `clamped` of `out`
 * do not hold until its next whole pose (`poseSkeleton`). No allocation. */
export const copyJoints = (source: PosedSkeleton, out: PosedSkeleton, only: Int32Array, from: number, to: number): void => {
  for (let listed = from; listed < to; listed++) {
    const j = only[listed]!
    for (let c = 0; c < 3; c++) {
      out.position[j * 3 + c] = source.position[j * 3 + c]!
      out.end[j * 3 + c] = source.end[j * 3 + c]!
    }
    for (let c = 0; c < 4; c++) out.orientation[j * 4 + c] = source.orientation[j * 4 + c]!
  }
}

/** Preallocated output for `poseSkeleton`. */
export const createPosedSkeleton = (skeleton: Skeleton): PosedSkeleton => ({
  position: new Float64Array(skeleton.count * 3),
  orientation: new Float64Array(skeleton.count * 4),
  end: new Float64Array(skeleton.count * 3),
  angles: new Float64Array(skeleton.poseSize),
  clamped: new Uint8Array(skeleton.poseSize),
})

/** A zero pose (the reference pose). */
export const createPose = (skeleton: Skeleton): Float64Array => new Float64Array(skeleton.poseSize)

/** The index in a pose of one angle of a joint (the axis by name), or -1. */
export const poseSlot = (skeleton: Skeleton, jointId: string, axisName: string): number => {
  const i = skeleton.index.get(jointId)
  if (i === undefined) return -1
  const k = skeleton.defs[i]!.axes.findIndex((a) => a.name === axisName)
  return k < 0 ? -1 : skeleton.slot[i]! + k
}

const DEG = Math.PI / 180
const SWING = new Float64Array(4)
const LOCAL = new Float64Array(4)

const axisQuaternion = (out: Float64Array, ax: number, ay: number, az: number, radians: number): void => {
  const h = radians / 2
  const s = Math.sin(h)
  out[0] = ax * s
  out[1] = ay * s
  out[2] = az * s
  out[3] = Math.cos(h)
}

/** out = a * b (apply b first, then a); every number is read before one is written, so `out` may be `a` or `b`. */
export const multiply = (out: Float64Array, a: Float64Array, ao: number, b: Float64Array, bo: number, oo: number): void => {
  const ax = a[ao]!, ay = a[ao + 1]!, az = a[ao + 2]!, aw = a[ao + 3]!
  const bx = b[bo]!, by = b[bo + 1]!, bz = b[bo + 2]!, bw = b[bo + 3]!
  out[oo] = aw * bx + ax * bw + ay * bz - az * by
  out[oo + 1] = aw * by - ax * bz + ay * bw + az * bx
  out[oo + 2] = aw * bz + ax * by - ay * bx + az * bw
  out[oo + 3] = aw * bw - ax * bx - ay * by - az * bz
}

/** Rotates the vector (x, y, z) by the quaternion at `q[o..o+3]` into `out[oo..oo+2]` and adds `base`. */
const rotateAdd = (out: Float64Array, oo: number, q: Float64Array, o: number, x: number, y: number, z: number, bx: number, by: number, bz: number): void => {
  const qx = q[o]!, qy = q[o + 1]!, qz = q[o + 2]!, qw = q[o + 3]!
  const tx = 2 * (qy * z - qz * y)
  const ty = 2 * (qz * x - qx * z)
  const tz = 2 * (qx * y - qy * x)
  out[oo] = bx + x + qw * tx + qy * tz - qz * ty
  out[oo + 1] = by + y + qw * ty + qz * tx - qx * tz
  out[oo + 2] = bz + z + qw * tz + qx * ty - qy * tx
}

const clampTo = (value: number, low: number, high: number): number => (value < low ? low : value > high ? high : value)

/**
 * Forward kinematics. `pose` holds angles in degrees per joint axis (layout in `Skeleton`); each is clamped to its range, the swing of a ball joint to the elliptic cone of
 * its two axes (four quarter-ellipses, one per sign). `out.clamped` marks what was clamped and `out.angles` holds the angles used; the pose itself is not changed.
 * The body stands on the floor: the whole body moves up or down so that the lowest point of the sole (`Skeleton.sole`, the drawn foot and toes) rests on y = 0, whatever the
 * pose's root height (`out.angles[1]` holds the root height used). `stand` false is forward kinematics alone (the pose's root as given). `'airborne'` stands the body on its sole as `true` does and then
 * lifts it by the pose's root height (`pose[1]`, metres, never below 0): the lowest point of the sole is that high over the floor, and the pelvis is where a flight puts it (`Motion.flight`).
 * `only` poses just those joints (a parent before its child) over an `out` that already holds the others: a finger tried at many bends, without the rest of the body.
 * Returns how many angles were clamped. No allocation.
 */
export const poseSkeleton = (skeleton: Skeleton, pose: Float64Array, out: PosedSkeleton, stand: boolean | 'airborne' = true, only: ArrayLike<number> | null = null): number => {
  const { position, end, angles } = out
  out.clamped.fill(0)
  for (let k = 0; k < 3; k++) angles[k] = pose[k]!
  const clampedCount = poseJoints(skeleton, pose, out, only, 0, only ? only.length : skeleton.count)
  // the floor: the body stands on it. The root moves up or down by what puts the lowest point of the sole on y = 0, whatever the pose's own root height
  const lift = stand ? (stand === 'airborne' ? Math.max(0, pose[1]!) : 0) - lowestSupport(skeleton, out) : 0
  if (lift !== 0) {
    angles[1] = angles[1]! + lift
    for (let i = 0; i < skeleton.count; i++) {
      position[i * 3 + 1] = position[i * 3 + 1]! + lift
      end[i * 3 + 1] = end[i * 3 + 1]! + lift
    }
  }
  return clampedCount
}

/**
 * The forward kinematics of some joints of a pose, before the body stands on the floor: the joints `only[from..to)` (parents before children; every joint when `only` is null, `from` 0 and `to` the
 * count). The parent of a joint listed must be posed already in `out`, by this call or an earlier one: a solver that moves one angle poses again the joints under it alone and gets the same bytes as
 * the whole body. `out.clamped` is only ever set here (`poseSkeleton` clears it), so after a partial pose or a
 * `copyJoints` back, `out.angles` and `out.clamped` do not hold until the next whole pose. Returns how many angles of these joints were clamped. No allocation.
 */
export const poseJoints = (skeleton: Skeleton, pose: Float64Array, out: PosedSkeleton, only: ArrayLike<number> | null, from: number, to: number): number => {
  const { parent, offset, endOffset, slot, slotCount, axis, min, max, reference, glide } = skeleton
  const { position, orientation, end, angles, clamped } = out
  let clampedCount = 0
  for (let listed = from; listed < to; listed++) {
    const i = only ? only[listed]! : listed
    const at = slot[i]!
    const n = slotCount[i]!
    const kind = skeleton.defs[i]!.kind
    const ball = kind === 'free' || kind === 'swingTwist' || kind === 'swing'
    // clamp
    for (let k = 0; k < n; k++) angles[at + k] = pose[at + k]!
    if (ball) {
      const a = pose[at]!
      const b = pose[at + 1]!
      const la = a >= 0 ? max[i * 3]! : -min[i * 3]!
      const lb = b >= 0 ? max[i * 3 + 1]! : -min[i * 3 + 1]!
      const ra = la > 0 ? a / la : a !== 0 ? Infinity : 0
      const rb = lb > 0 ? b / lb : b !== 0 ? Infinity : 0
      const s = ra * ra + rb * rb
      // a swing already on the cone (one this clamp gave back, rounded) is not clamped again: the projection stays idempotent
      if (s > 1 + 1e-9) {
        const f = 1 / Math.sqrt(s)
        angles[at] = a * f
        angles[at + 1] = b * f
        if (angles[at] !== a) {
          clamped[at] = 1
          clampedCount++
        }
        if (angles[at + 1] !== b) {
          clamped[at + 1] = 1
          clampedCount++
        }
      }
      if (n === 3) {
        const t = clampTo(pose[at + 2]!, min[i * 3 + 2]!, max[i * 3 + 2]!)
        if (t !== pose[at + 2]) {
          angles[at + 2] = t
          clamped[at + 2] = 1
          clampedCount++
        }
      }
    } else {
      const v = clampTo(pose[at]!, min[i * 3]!, max[i * 3]!)
      if (v !== pose[at]) {
        angles[at] = v
        clamped[at] = 1
        clampedCount++
      }
    }
    // local rotation: swing (exponential map of a*A + b*B) then twist about the bone axis
    LOCAL[0] = 0
    LOCAL[1] = 0
    LOCAL[2] = 0
    LOCAL[3] = 1
    if (ball) {
      const a = angles[at]! * DEG
      const b = angles[at + 1]! * DEG
      const vx = a * axis[i * 9]! + b * axis[i * 9 + 3]!
      const vy = a * axis[i * 9 + 1]! + b * axis[i * 9 + 4]!
      const vz = a * axis[i * 9 + 2]! + b * axis[i * 9 + 5]!
      const angle = Math.sqrt(vx * vx + vy * vy + vz * vz)
      if (angle > 1e-15) axisQuaternion(SWING, vx / angle, vy / angle, vz / angle, angle)
      else {
        SWING[0] = 0
        SWING[1] = 0
        SWING[2] = 0
        SWING[3] = 1
      }
      if (n === 3 && angles[at + 2] !== 0) {
        // the twist about the bone axis, then LOCAL = SWING * TWIST, written out here: as calls they left a boxed number on the heap every frame (CLAUDE.md §15)
        const h = (angles[at + 2]! * DEG) / 2
        const s = Math.sin(h)
        const tx = axis[i * 9 + 6]! * s, ty = axis[i * 9 + 7]! * s, tz = axis[i * 9 + 8]! * s, tw = Math.cos(h)
        const sx = SWING[0]!, sy = SWING[1]!, sz = SWING[2]!, sw = SWING[3]!
        LOCAL[0] = sw * tx + sx * tw + sy * tz - sz * ty
        LOCAL[1] = sw * ty - sx * tz + sy * tw + sz * tx
        LOCAL[2] = sw * tz + sx * ty - sy * tx + sz * tw
        LOCAL[3] = sw * tw - sx * tx - sy * ty - sz * tz
      } else {
        for (let k = 0; k < 4; k++) LOCAL[k] = SWING[k]!
      }
    } else {
      axisQuaternion(LOCAL, axis[i * 9]!, axis[i * 9 + 1]!, axis[i * 9 + 2]!, angles[at]! * DEG)
    }
    // world
    const p = parent[i]!
    if (p < 0) {
      for (let k = 0; k < 4; k++) orientation[i * 4 + k] = LOCAL[k]!
      position[i * 3] = reference[i * 3]! + pose[0]!
      position[i * 3 + 1] = reference[i * 3 + 1]! + pose[1]!
      position[i * 3 + 2] = reference[i * 3 + 2]! + pose[2]!
    } else {
      multiply(orientation, orientation, p * 4, LOCAL, 0, i * 4)
      // a hinge that glides (the jaw's condyle) moves its joint along the glide by the square of the angle's share of the range
      const share = !ball && max[i * 3]! > 0 ? angles[at]! / max[i * 3]! : 0
      const g = share * share
      rotateAdd(position, i * 3, orientation, p * 4, offset[i * 3]! + glide[i * 3]! * g, offset[i * 3 + 1]! + glide[i * 3 + 1]! * g, offset[i * 3 + 2]! + glide[i * 3 + 2]! * g, position[p * 3]!, position[p * 3 + 1]!, position[p * 3 + 2]!)
    }
    rotateAdd(end, i * 3, orientation, i * 4, endOffset[i * 3]!, endOffset[i * 3 + 1]!, endOffset[i * 3 + 2]!, position[i * 3]!, position[i * 3 + 1]!, position[i * 3 + 2]!)
  }
  return clampedCount
}

/** The names of the clamped angles of a `poseSkeleton` result (`shoulderL.flexion`), for reports and tests; this one allocates. */
export const clampedNames = (skeleton: Skeleton, out: PosedSkeleton): string[] => {
  const names: string[] = []
  skeleton.defs.forEach((def, i) => def.axes.forEach((a, k) => out.clamped[skeleton.slot[i]! + k] && names.push(`${def.id}.${a.name}`)))
  return names
}
