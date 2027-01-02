import { bodyShellOf } from '../interaction/shell'
import { extentsOf } from '../measures'
import type { LimbId } from '../measures'
import { turnedY } from '../skeleton'
import type { PosedSkeleton, Skeleton } from '../skeleton'

/**
 * The body as the floor sees it (owner, 2026-12-15: the ground postures, "no body part below the floor, contact points actually touching it"): every surface the body can rest on,
 * as ellipsoids carried by the skeleton's joints, read from the same measures the mannequin's skin is lofted through. A ring of a section is an ellipsoid with one axis of zero:
 * - the sole and the toes: the rings of `Skeleton.sole` (the ones `poseSkeleton` stands the body on);
 * - the torso and the neck: the rings of the interaction shell (`bodyShellOf`: the torso levels, the neck), split into the pelvis (the trochanters and the iliac crest), the trunk and the neck;
 * - the buttocks: one ellipsoid each side carried by the hip joint (the drawn lower trunk turns with the thigh), as deep as the hips level's back, down the thigh to the gluteal fold;
 * - the joints the mannequin draws: the knee and elbow hinge pins, the ankle and wrist balls;
 * - the limbs: the rings of the three stations of the thigh, shank, upper arm and forearm (`sections`), across the segment at their share of its length;
 * - the hand: the palm as an ellipsoid (length, breadth, thickness), and a ball of the finger's breadth on every finger joint and fingertip;
 * - the head: the shell's ellipsoid.
 * Between two rings of a limb the drawing interpolates linearly, so the lowest point of a limb lies on one of its rings: the rings alone say how low the limb goes.
 * `lowestOf` and `groundBody` read a posed skeleton and allocate nothing.
 */

/** The parts of the body the floor can touch, per side where the body has two. */
export const GROUND_PARTS = [
  'heelL', 'heelR', 'archL', 'archR', 'ballL', 'ballR', 'toesL', 'toesR',
  'shankL', 'shankR', 'kneeL', 'kneeR', 'thighL', 'thighR', 'buttockL', 'buttockR',
  'pelvis', 'trunk', 'neck', 'head',
  'upperArmL', 'upperArmR', 'elbowL', 'elbowR', 'forearmL', 'forearmR', 'handL', 'handR', 'fingersL', 'fingersR',
] as const
export type GroundPart = (typeof GROUND_PARTS)[number]

/** Numbers per element: joint, centre (3) from the joint in its frame, three half axes (3 + 3 + 3) in its frame, part index. */
export const ELEMENT_STRIDE = 14

export type GroundVolume = {
  readonly skeleton: Skeleton
  /** `ELEMENT_STRIDE` numbers per element. */
  readonly elements: Float64Array
  readonly count: number
}

const PART_INDEX: ReadonlyMap<GroundPart, number> = new Map(GROUND_PARTS.map((part, i) => [part, i]))
export const partIndex = (part: GroundPart): number => PART_INDEX.get(part)!

type Vec = readonly [number, number, number]
const ZERO: Vec = [0, 0, 0]

/** The volume of a body: its elements, built once from the measures. */
export function groundVolumeOf(skeleton: Skeleton): GroundVolume {
  const { measures: m, reference, index, endOffset } = skeleton
  const rows: number[] = []
  const ref = (j: number): Vec => [reference[j * 3]!, reference[j * 3 + 1]!, reference[j * 3 + 2]!]
  /** An element carried by joint `j`, its centre given in the reference pose's world coordinates. */
  const add = (part: GroundPart, j: number, centre: Vec, a: Vec, b: Vec, c: Vec = ZERO): void => {
    const r = ref(j)
    rows.push(j, centre[0] - r[0], centre[1] - r[1], centre[2] - r[2], ...a, ...b, ...c, partIndex(part))
  }
  // the sole: the foot's rings in the ankle frame, the toes' in the toes frame, mirrored on the right
  const sole = skeleton.sole
  const heelEnd = sole.foot[0]!.z + 0.25 * m.footLength
  const ballStart = sole.foot[sole.foot.length - 1]!.z - 0.18 * m.footLength
  for (const [side, sign] of [['L', 1], ['R', -1]] as const) {
    const ankle = index.get(`ankle${side}`)!
    const toes = index.get(`toes${side}`)!
    const a = ref(ankle)
    for (const ring of sole.foot) {
      const part: GroundPart = ring.z <= heelEnd ? `heel${side}` : ring.z >= ballStart ? `ball${side}` : `arch${side}`
      add(part, ankle, [a[0] + sign * ring.cx, a[1] + ring.cy, a[2] + ring.z], [ring.breadth / 2, 0, 0], [0, ring.height / 2, 0])
    }
    const t = ref(toes)
    for (const toe of sole.toes) for (const ring of toe) add(`toes${side}`, toes, [t[0] + sign * ring.cx, t[1] + ring.cy, t[2] + ring.z], [ring.breadth / 2, 0, 0], [0, ring.height / 2, 0])
    const r = sole.pin.diameter / 2
    for (const end of [-1, 1]) add(`ball${side}`, toes, [t[0] + sign * sole.pin.cx + (end * sole.pin.length) / 2, t[1], t[2]], [0, r, 0], [0, 0, r])
  }
  // the torso and the neck: the shell's rings
  const shell = bodyShellOf(skeleton)
  const ringCount = shell.rings.length / 6
  for (let k = 0; k < ringCount; k++) {
    const o = k * 6
    const j = shell.rings[o]!
    const part: GroundPart = k < 2 ? 'pelvis' : k < ringCount - 2 ? 'trunk' : 'neck'
    add(part, j, [0, shell.rings[o + 1]!, shell.rings[o + 4]!], [shell.rings[o + 2]!, 0, 0], [0, 0, shell.rings[o + 3]!])
  }
  // the buttocks: the drawn lower trunk turns with the thigh under the hip (the mannequin skins it so), so each buttock is carried by its hip joint: centred on it, half the hips'
  // breadth across, as deep behind it as the hips level's back, and down the thigh to the gluteal fold but never shorter than that back. Measured on the drawn skin over the seated
  // range (pelvis tilted back 0 to 40 degrees, the thigh 45 to 90 degrees from the vertical, abducted 0 and 20): the skin's lowest point lies about the hips level's back under the
  // hip joint whatever the hip's flexion, so a buttock shorter down the thigh than behind (a full body) sat too high on a flexed hip, by up to 2.5 cm
  const hips = m.sections.torso.hips
  const drop = Math.max(hips.back, hips.height - m.glutealFoldHeight)
  for (const side of ['L', 'R'] as const) {
    const hip = index.get(`hip${side}`)!
    add(`buttock${side}`, hip, ref(hip), [hips.breadth / 4, 0, 0], [0, drop, 0], [0, 0, hips.back])
  }
  // the hinge pins of the knees and the elbows and the balls of the ankles and the wrists, as the mannequin draws them: never wider than the limb beside them
  const smallest = (...sections: readonly { readonly breadth: number; readonly depth: number }[]): number => Math.min(...sections.flatMap((c) => [c.breadth, c.depth]))
  const joints = m.sections.joints
  for (const side of ['L', 'R'] as const) {
    const knee = index.get(`knee${side}`)!
    const kneeR = Math.min(joints.knee, smallest(m.sections.thigh.distal, m.sections.shank.proximal)) / 2
    add(`knee${side}`, knee, ref(knee), [(0.92 * Math.min(m.sections.thigh.distal.breadth, m.sections.shank.proximal.breadth)) / 2, 0, 0], [0, kneeR, 0], [0, 0, kneeR])
    const elbow = index.get(`elbow${side}`)!
    const elbowR = Math.min(joints.elbow, smallest(m.sections.upperArm.distal, m.sections.forearm.proximal)) / 2
    add(`elbow${side}`, elbow, ref(elbow), [(0.92 * Math.min(m.sections.upperArm.distal.breadth, m.sections.forearm.proximal.breadth)) / 2, 0, 0], [0, elbowR, 0], [0, 0, elbowR])
    const ankle = index.get(`ankle${side}`)!
    const ankleR = Math.min(joints.ankle, smallest(m.sections.shank.distal)) / 2
    add(`shank${side}`, ankle, ref(ankle), [ankleR, 0, 0], [0, ankleR, 0], [0, 0, ankleR])
    const wrist = index.get(`wrist${side}`)!
    const wristR = Math.min(joints.wrist, smallest(m.sections.forearm.distal)) / 2
    add(`forearm${side}`, wrist, ref(wrist), [wristR, 0, 0], [0, wristR, 0], [0, 0, wristR])
  }
  // the limbs: a ring across the segment at each station
  const LIMBS: readonly (readonly [LimbId, string])[] = [
    ['thigh', 'hip'],
    ['shank', 'knee'],
    ['upperArm', 'shoulder'],
    ['forearm', 'forearm'],
  ]
  for (const side of ['L', 'R'] as const) {
    const sign = side === 'L' ? 1 : -1
    for (const [limb, from] of LIMBS) {
      const j = index.get(`${from}${side}`)!
      const r = ref(j)
      const ex = endOffset[j * 3]!, ey = endOffset[j * 3 + 1]!, ez = endOffset[j * 3 + 2]!
      for (const station of ['proximal', 'mid', 'distal'] as const) {
        const section = m.sections[limb][station]
        const extents = extentsOf(limb, section)
        const medial = 'medial' in section && section.medial !== undefined ? -sign * section.medial : 0
        const part: GroundPart =
          limb === 'shank' && station === 'proximal' ? `knee${side}`
          : limb === 'thigh' && station === 'distal' ? `knee${side}`
          : limb === 'forearm' && station === 'proximal' ? `elbow${side}`
          : limb === 'upperArm' && station === 'distal' ? `elbow${side}`
          : `${limb}${side}`
        add(part, j, [r[0] + ex * section.at + medial, r[1] + ey * section.at, r[2] + ez * section.at], [extents.x / 2, 0, 0], [0, 0, extents.z / 2])
      }
    }
    // the palm: from the wrist to the knuckles, the hand's breadth front to back (the reference palm faces the thigh), its thickness across
    const wrist = index.get(`wrist${side}`)!
    const mcp = index.get(`middleMCP${side}`)!
    const w = ref(wrist)
    const k = ref(mcp)
    const hand = m.sections.hand
    add(`hand${side}`, wrist, [(w[0] + k[0]) / 2, (w[1] + k[1]) / 2, w[2]], [hand.thickness / 2, 0, 0], [0, Math.abs(k[1] - w[1]) / 2, 0], [0, 0, hand.breadth / 2])
    // a ball of the finger's breadth on every finger joint and fingertip
    for (const finger of ['thumb', 'index', 'middle', 'ring', 'little'] as const) {
      const joints = finger === 'thumb' ? ['thumbMCP', 'thumbIP'] : [`${finger}PIP`, `${finger}DIP`]
      const radius = (finger === 'thumb' ? hand.thumbBreadth : hand.fingerBreadth) / 2
      for (const id of joints) {
        const j = index.get(`${id}${side}`)!
        add(`fingers${side}`, j, ref(j), [radius, 0, 0], [0, radius, 0], [0, 0, radius])
      }
      const last = index.get(`${joints[joints.length - 1]!}${side}`)!
      const e = ref(last)
      add(`fingers${side}`, last, [e[0] + endOffset[last * 3]!, e[1] + endOffset[last * 3 + 1]!, e[2] + endOffset[last * 3 + 2]!], [radius, 0, 0], [0, radius, 0], [0, 0, radius])
    }
  }
  // the head: the shell's ellipsoid
  const head = shell.head
  add('head', head[0]!, [head[1]!, head[2]!, head[3]!], [head[4]!, 0, 0], [0, head[5]!, 0], [0, 0, head[6]!])
  return { skeleton, elements: Float64Array.from(rows), count: rows.length / ELEMENT_STRIDE }
}

const V = new Float64Array(3)

/** Rotates the vector at `v[k..k+2]` by the joint's posed orientation into `V` (read from the array: numbers passed to a call that is not inlined are boxed). */
const rotate = (posed: Pick<PosedSkeleton, 'position' | 'orientation'>, j: number, v: Float64Array, k: number): void => {
  const q = posed.orientation
  const qx = q[j * 4]!, qy = q[j * 4 + 1]!, qz = q[j * 4 + 2]!, qw = q[j * 4 + 3]!
  const x = v[k]!, y = v[k + 1]!, z = v[k + 2]!
  const tx = 2 * (qy * z - qz * y)
  const ty = 2 * (qz * x - qx * z)
  const tz = 2 * (qx * y - qy * x)
  V[0] = x + qw * tx + qy * tz - qz * ty
  V[1] = y + qw * ty + qz * tx - qx * tz
  V[2] = z + qw * tz + qx * ty - qy * tx
}

/**
 * The lowest point of element `e` of the posed body into `out` at `o` (x, y, z): the centre less each half axis by its share of the downward reach (an ellipsoid of world half
 * axes A, B, C reaches sqrt(Ay^2 + By^2 + Cy^2) below its centre, at C - sum(A Ay) / reach). Returns its y.
 */
export function lowestPointOf(volume: GroundVolume, posed: Pick<PosedSkeleton, 'position' | 'orientation'>, e: number, out: Float64Array, o: number): number {
  lowestInto(volume, posed, e, out, o)
  return out[o + 1]!
}

/** `lowestPointOf` without the returned number: the per-frame path reads the point from `out` (a number returned from a call that is not inlined is boxed: 16 bytes an element). */
function lowestInto(volume: GroundVolume, posed: Pick<PosedSkeleton, 'position' | 'orientation'>, e: number, out: Float64Array, o: number): void {
  const s = volume.elements
  const r = e * ELEMENT_STRIDE
  const j = s[r]!
  const p = posed.position
  rotate(posed, j, s, r + 1)
  let cx = p[j * 3]! + V[0]!, cy = p[j * 3 + 1]! + V[1]!, cz = p[j * 3 + 2]! + V[2]!
  rotate(posed, j, s, r + 4)
  const ax = V[0]!, ay = V[1]!, az = V[2]!
  rotate(posed, j, s, r + 7)
  const bx = V[0]!, by = V[1]!, bz = V[2]!
  rotate(posed, j, s, r + 10)
  const reach = Math.sqrt(ay * ay + by * by + V[1]! * V[1]!)
  if (reach > 1e-12) {
    cx -= (ax * ay + bx * by + V[0]! * V[1]!) / reach
    cz -= (az * ay + bz * by + V[2]! * V[1]!) / reach
  }
  cy -= reach
  out[o] = cx
  out[o + 1] = cy
  out[o + 2] = cz
}

/**
 * Writes the lowest y of the elements `elements` (every one when null) of the posed body into `lows`, one number per element of the volume: `lowestPointOf`'s y (the same bytes)
 * without the point. No allocation.
 */
export function lowsInto(volume: GroundVolume, posed: Pick<PosedSkeleton, 'position' | 'orientation'>, elements: Int32Array | null, lows: Float64Array): void {
  const s = volume.elements
  const q = posed.orientation
  const count = elements ? elements.length : volume.count
  for (let k = 0; k < count; k++) {
    const e = elements ? elements[k]! : k
    const r = e * ELEMENT_STRIDE
    const j = s[r]!
    const ay = turnedY(q, j, s, r + 4, 0), by = turnedY(q, j, s, r + 7, 0), cy = turnedY(q, j, s, r + 10, 0)
    lows[e] = posed.position[j * 3 + 1]! + turnedY(q, j, s, r + 1, 0) - Math.sqrt(ay * ay + by * by + cy * cy)
  }
}

/** Whether no element of `elements` goes under `floor` (a height) in the posed body: by `lowestPointOf`'s y, up to the first that does. No allocation. */
export function isOver(volume: GroundVolume, posed: PosedSkeleton, elements: Int32Array, floor: number): boolean {
  const s = volume.elements
  const q = posed.orientation
  for (let k = 0; k < elements.length; k++) {
    const r = elements[k]! * ELEMENT_STRIDE
    const j = s[r]!
    const ay = turnedY(q, j, s, r + 4, 0), by = turnedY(q, j, s, r + 7, 0), cy = turnedY(q, j, s, r + 10, 0)
    if (posed.position[j * 3 + 1]! + turnedY(q, j, s, r + 1, 0) - Math.sqrt(ay * ay + by * by + cy * cy) < floor) return false
  }
  return true
}

const LOW = new Float64Array(3)

/** The centre of element `e` of the posed body (a point fixed in the body, where its lowest point rolls as the element turns) into `out` at `o` (x, y, z). No allocation. */
export function centreInto(volume: GroundVolume, posed: PosedSkeleton, e: number, out: Float64Array, o: number): void {
  const s = volume.elements
  const r = e * ELEMENT_STRIDE
  const j = s[r]!
  const p = posed.position
  rotate(posed, j, s, r + 1)
  out[o] = p[j * 3]! + V[0]!
  out[o + 1] = p[j * 3 + 1]! + V[1]!
  out[o + 2] = p[j * 3 + 2]! + V[2]!
}

/** Moves the whole posed body over the floor by (dx, dz), and up by dy: every joint, every bone end, and the root the pose reads (`angles[0..2]`). No allocation. */
export function shiftBody(volume: GroundVolume, posed: PosedSkeleton, dx: number, dz: number, dy = 0): void {
  const { position, end, angles } = posed
  const count = volume.skeleton.count
  for (let i = 0; i < count; i++) {
    position[i * 3] = position[i * 3]! + dx
    position[i * 3 + 1] = position[i * 3 + 1]! + dy
    position[i * 3 + 2] = position[i * 3 + 2]! + dz
    end[i * 3] = end[i * 3]! + dx
    end[i * 3 + 1] = end[i * 3 + 1]! + dy
    end[i * 3 + 2] = end[i * 3 + 2]! + dz
  }
  angles[0] = angles[0]! + dx
  angles[1] = angles[1]! + dy
  angles[2] = angles[2]! + dz
}

/** Turns the whole posed body about the vertical through its root by `heading` radians: every joint, every bone end and every orientation (not the angles the pose reads). No allocation. */
export function turnBody(volume: GroundVolume, posed: PosedSkeleton, heading: number): void {
  const { position, end, orientation } = posed
  const root = volume.skeleton.index.get('pelvis')! * 3
  const x = position[root]!
  const z = position[root + 2]!
  const c = Math.cos(heading)
  const s = Math.sin(heading)
  const hw = Math.cos(heading / 2)
  const hy = Math.sin(heading / 2)
  for (let i = 0; i < volume.skeleton.count; i++) {
    for (let k = 0; k < 2; k++) {
      const at = k === 0 ? position : end
      const dx = at[i * 3]! - x
      const dz = at[i * 3 + 2]! - z
      at[i * 3] = x + dx * c + dz * s
      at[i * 3 + 2] = z - dx * s + dz * c
    }
    const qx = orientation[i * 4]!, qy = orientation[i * 4 + 1]!, qz = orientation[i * 4 + 2]!, qw = orientation[i * 4 + 3]!
    orientation[i * 4] = hw * qx + hy * qz
    orientation[i * 4 + 1] = hw * qy + hy * qw
    orientation[i * 4 + 2] = hw * qz - hy * qx
    orientation[i * 4 + 3] = hw * qw - hy * qy
  }
}

/** The bearing (radians about the vertical, 0 along +z) of the long axis of a posed body lying: from its pelvis to its neck. */
export function axisOf(volume: GroundVolume, posed: PosedSkeleton): number {
  const pelvis = volume.skeleton.index.get('pelvis')! * 3
  const neck = volume.skeleton.index.get('neck')! * 3
  return Math.atan2(posed.position[neck]! - posed.position[pelvis]!, posed.position[neck + 2]! - posed.position[pelvis + 2]!)
}

/** The lowest y of the posed body (every element), metres. */
export function lowestOf(volume: GroundVolume, posed: Pick<PosedSkeleton, 'position' | 'orientation'>): number {
  let lowest = Infinity
  for (let e = 0; e < volume.count; e++) {
    lowestInto(volume, posed, e, LOW, 0)
    if (LOW[1]! < lowest) lowest = LOW[1]!
  }
  return lowest
}

/**
 * Writes into `out` (one number per `GROUND_PARTS` entry) the lowest y of each part of the posed body, metres (`Infinity` for a part with no element).
 */
export function partHeights(volume: GroundVolume, posed: PosedSkeleton, out: Float64Array): void {
  out.fill(Infinity)
  const s = volume.elements
  for (let e = 0; e < volume.count; e++) {
    const y = lowestPointOf(volume, posed, e, LOW, 0)
    const part = s[e * ELEMENT_STRIDE + 13]!
    if (y < out[part]!) out[part] = y
  }
}

/**
 * Puts the posed body on the floor: moves it up or down so that its lowest point, over every element (the sole, the buttocks, the knees, the back, the hands, the head), rests on
 * y = 0. `posed` comes from `poseSkeleton(..., stand = false)`; `posed.angles[1]` takes the root height used. Returns the lift. No allocation.
 */
export function groundBody(volume: GroundVolume, posed: PosedSkeleton): number {
  const lift = -lowestOf(volume, posed)
  const { position, end, angles } = posed
  const count = volume.skeleton.count
  for (let i = 0; i < count; i++) {
    position[i * 3 + 1] = position[i * 3 + 1]! + lift
    end[i * 3 + 1] = end[i * 3 + 1]! + lift
  }
  angles[1] = angles[1]! + lift
  return lift
}

const S = new Float64Array(3)
/** The 8 points around an ellipse `supportPoints` reads. */
const RING_COS = Float64Array.from({ length: 8 }, (_, k) => Math.cos((k / 8) * 2 * Math.PI))
const RING_SIN = Float64Array.from({ length: 8 }, (_, k) => Math.sin((k / 8) * 2 * Math.PI))

/**
 * The points of the posed body within `band` metres of the floor, of the parts in `parts` (indices of `GROUND_PARTS`; all when null), as x, z pairs pushed to `out`: per element,
 * 8 points around each ellipse of two of its half axes. The support polygon is their convex hull. `lows` are the elements' lowest y when the caller has read them already
 * (`lowestPointOf`). Allocates (the check and the solver, never per frame).
 */
export function supportPoints(volume: GroundVolume, posed: PosedSkeleton, parts: readonly number[] | null, band: number, out: [number, number][], lows?: Float64Array): void {
  const s = volume.elements
  const p = posed.position
  for (let e = 0; e < volume.count; e++) {
    const r = e * ELEMENT_STRIDE
    if (lows && lows[e]! > band) continue
    if (parts && !parts.includes(s[r + 13]!)) continue
    if (lowestPointOf(volume, posed, e, S, 0) > band) continue
    const j = s[r]!
    rotate(posed, j, s, r + 1)
    const cx = p[j * 3]! + V[0]!, cy = p[j * 3 + 1]! + V[1]!, cz = p[j * 3 + 2]! + V[2]!
    out.push([S[0]!, S[2]!])
    for (const [u, w] of [[4, 7], [4, 10], [7, 10]] as const) {
      rotate(posed, j, s, r + u)
      const ax = V[0]!, ay = V[1]!, az = V[2]!
      rotate(posed, j, s, r + w)
      const bx = V[0]!, by = V[1]!, bz = V[2]!
      if (ax * ax + ay * ay + az * az === 0 || bx * bx + by * by + bz * bz === 0) continue
      for (let k = 0; k < 8; k++) {
        const c = RING_COS[k]!, sn = RING_SIN[k]!
        if (cy + c * ay + sn * by <= band) out.push([cx + c * ax + sn * bx, cz + c * az + sn * bz])
      }
    }
  }
}
