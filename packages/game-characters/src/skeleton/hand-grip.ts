import { remembered } from './grip-memory'
import type { Side } from './joints'
import { createPose, createPosedSkeleton, poseSkeleton, poseSlot } from './skeleton'
import type { PosedSkeleton, Skeleton } from './skeleton'

/**
 * The hand of the pure skeleton as a grip sees it (PR 4 of the animation plan): where a `HandPose` of game-contracts (the frame every tool of the kit asks its hand for) sits on the
 * wrist joint, and how the fingers close on a round haft. Pure: no three.js. Numbers are measured on the skeleton's own reference pose and bones, never written by hand.
 */

type Vec3 = readonly [number, number, number]
type Frame = { readonly x: Vec3; readonly y: Vec3; readonly z: Vec3 }

/**
 * The axes of a `HandPose` (x from the wrist to the knuckles, y the back of the hand, z toward the little finger of a right hand and toward the thumb of a left one) in the wrist joint's
 * frame. The reference pose has the fingers hanging (x = down), the palm toward the thigh (y = away from the body: +x on the left, -x on the right) and the thumb forward, so z is
 * forward on the left hand and backward on the right one.
 */
export const HAND_FRAME: Readonly<Record<Side, Frame>> = {
  L: { x: [0, -1, 0], y: [1, 0, 0], z: [0, 0, 1] },
  R: { x: [0, -1, 0], y: [-1, 0, 0], z: [0, 0, -1] },
}

/** The turn of `HAND_FRAME` as a unit quaternion (x, y, z, w): hand-local to wrist-joint frame. */
export const handFrameQuaternion = (side: Side): [number, number, number, number] => {
  const { x, y, z } = HAND_FRAME[side]
  // rotation matrix with the three axes as columns
  const m00 = x[0], m10 = x[1], m20 = x[2]
  const m01 = y[0], m11 = y[1], m21 = y[2]
  const m02 = z[0], m12 = z[1], m22 = z[2]
  const trace = m00 + m11 + m22
  if (trace > 0) {
    const s = 0.5 / Math.sqrt(trace + 1)
    return [(m21 - m12) * s, (m02 - m20) * s, (m10 - m01) * s, 0.25 / s]
  }
  if (m00 > m11 && m00 > m22) {
    const s = 2 * Math.sqrt(1 + m00 - m11 - m22)
    return [0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]
  }
  if (m11 > m22) {
    const s = 2 * Math.sqrt(1 + m11 - m00 - m22)
    return [(m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s]
  }
  const s = 2 * Math.sqrt(1 + m22 - m00 - m11)
  return [(m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s]
}

/** From the wrist joint to the middle of the palm along the hand's x, metres: half the way to the middle knuckle (the palm's `HandPose.position`). */
export const palmOfWrist = (skeleton: Skeleton, side: Side): number => {
  const wrist = skeleton.index.get(`wrist${side}`)!
  return Math.hypot(skeleton.endOffset[wrist * 3]!, skeleton.endOffset[wrist * 3 + 1]!, skeleton.endOffset[wrist * 3 + 2]!) / 2
}

/** What a closed fist is made of: a round haft along the hand's z, its axis through `along` from the palm's middle toward the fingers and `depth` out of the palm, `half` its radius. */
export type Haft = { readonly along: number; readonly depth: number; readonly half: number }

/** The angles a closed hand takes: the pose slots and their values (degrees), for `applyClosure`. */
export type Closure = {
  readonly slots: Int32Array
  readonly angles: Float64Array
  /** The finger and thumb joints a bone of which already touched or lay inside the haft when the joint was still open: nothing could be closed further there (names, empty when the haft fits). */
  readonly blocked: readonly string[]
  /** Per digit (index, middle, ring, little, thumb), the gap from its last bone to the haft once closed, metres (0 = touching; the thickest haft leaves the fingers short of the palm). */
  readonly gaps: Readonly<Record<string, number>>
}

const DIGITS = ['index', 'middle', 'ring', 'little', 'thumb'] as const
const FINGER_STEP = 1
/** Radius of a bone as the mannequin draws it (`FINGER_OF_BREADTH`, `THUMB_OF_BREADTH`): the share of the breadth its loft takes. */
const FINGER_OF_BREADTH = 0.95
const THUMB_OF_BREADTH = 0.96

/** The 2D distance (in the plane across the haft) from the point (cx, cy) to the segment a-b. */
const distanceToSegment = (cx: number, cy: number, ax: number, ay: number, bx: number, by: number): number => {
  const dx = bx - ax
  const dy = by - ay
  const length2 = dx * dx + dy * dy
  const t = length2 > 1e-18 ? Math.max(0, Math.min(1, ((cx - ax) * dx + (cy - ay) * dy) / length2)) : 0
  return Math.sqrt((cx - ax - dx * t) ** 2 + (cy - ay - dy * t) ** 2)
}

/**
 * How a hand closes on a round haft: each digit, joint by joint from the knuckle out, flexes from open until its bone (and the straight bones beyond it, which a closing joint carries
 * first) would touch the haft, so the fingers wrap it and never go through it. The pose of the arm does not matter (the hand is measured at the reference pose, in its own frame), so
 * this is made once per hand, haft and body, not per frame. A digit whose first bone already lies in the haft is left open at that joint and named in `blocked`.
 */
export const closureOf = (skeleton: Skeleton, side: Side, haft: Haft): Closure => {
  const pose = createPose(skeleton)
  const posed = createPosedSkeleton(skeleton)
  const hand = skeleton.measures.sections.hand
  const wrist = skeleton.index.get(`wrist${side}`)!
  const palm = palmOfWrist(skeleton, side)
  const centre = [skeleton.reference[wrist * 3]!, skeleton.reference[wrist * 3 + 1]! - palm, skeleton.reference[wrist * 3 + 2]!]
  // the hand's frame at the reference pose: x = down, y = out (+x on the left), z along HAND_FRAME; a point's coordinates in it, from the palm's middle
  const { x: ax, y: ay, z: az } = HAND_FRAME[side]
  const at = (source: Float64Array, joint: number): [number, number, number] => {
    const d = [source[joint * 3]! - centre[0]!, source[joint * 3 + 1]! - centre[1]!, source[joint * 3 + 2]! - centre[2]!]
    return [d[0]! * ax[0] + d[1]! * ax[1] + d[2]! * ax[2], d[0]! * ay[0] + d[1]! * ay[1] + d[2]! * ay[2], d[0]! * az[0] + d[1]! * az[1] + d[2]! * az[2]]
  }
  const cx = haft.along
  const cy = -haft.depth
  const slots: number[] = []
  const angles: number[] = []
  const blocked: string[] = []
  const gaps: Record<string, number> = {}
  for (const digit of DIGITS) {
    const names = digit === 'thumb' ? ['thumbCMC', 'thumbMCP', 'thumbIP'] : [`${digit}MCP`, `${digit}PIP`, `${digit}DIP`]
    const joints = names.map((name) => skeleton.index.get(`${name}${side}`)!)
    const radius = (digit === 'thumb' ? (hand.thumbBreadth * THUMB_OF_BREADTH) / 2 : (hand.fingerBreadth * FINGER_OF_BREADTH) / 2) + haft.half
    // the joints' own slots in the order they close, from the knuckle out (the thumb's root bends out of the palm, its abduction stays as the pose has it)
    poseSkeleton(skeleton, pose, posed, false)
    const closing: { slot: number; max: number; joint: number; name: string }[] = []
    names.forEach((name, k) => {
      const axes = skeleton.defs[joints[k]!]!.axes
      const order = ['flexion']
      for (const axisName of order) {
        const axisIndex = axes.findIndex((a) => a.name === axisName)
        closing.push({ slot: poseSlot(skeleton, `${name}${side}`, axisName), max: skeleton.max[joints[k]! * 3 + axisIndex]!, joint: k, name: `${name}${side}.${axisName}` })
      }
    })
    const clearance = (from: number): number => {
      // the bones from joint `from` on, as they are posed now
      poseSkeleton(skeleton, pose, posed, false, joints)
      let least = Infinity
      for (let k = from; k < 3; k++) {
        const a = at(posed.position, joints[k]!)
        const b = k < 2 ? at(posed.position, joints[k + 1]!) : at(posed.end, joints[k]!)
        least = Math.min(least, distanceToSegment(cx, cy, a[0], a[1], b[0], b[1]) - radius)
      }
      return least
    }
    for (const step of closing) {
      let last = 0
      let hit = -1
      for (let angle = FINGER_STEP; angle <= step.max; angle += FINGER_STEP) {
        pose[step.slot] = angle
        if (clearance(step.joint) < 0) {
          hit = angle
          break
        }
        last = angle
      }
      if (hit >= 0) {
        // between the last clear angle and the first one in the haft
        let low = last
        let high = hit
        for (let i = 0; i < 12; i++) {
          const mid = (low + high) / 2
          pose[step.slot] = mid
          if (clearance(step.joint) < 0) high = mid
          else low = mid
        }
        last = low
      }
      pose[step.slot] = last
      if (last === 0 && hit === FINGER_STEP) blocked.push(step.name)
      slots.push(step.slot)
      angles.push(last)
    }
    poseSkeleton(skeleton, pose, posed, false)
    const tip = at(posed.end, joints[2]!)
    const prior = at(posed.position, joints[2]!)
    gaps[digit] = Math.max(0, distanceToSegment(cx, cy, prior[0], prior[1], tip[0], tip[1]) - radius)
  }
  return { slots: Int32Array.from(slots), angles: Float64Array.from(angles), blocked, gaps }
}

/** A round bone (or a bar) as another hand meets it: the segment `a`-`b` and its radius, metres, in the frame of a hand from the middle of its palm. */
export type Capsule = { readonly a: Vec3; readonly b: Vec3; readonly radius: number }

const jointNamesOf = (digit: (typeof DIGITS)[number]): string[] => (digit === 'thumb' ? ['thumbCMC', 'thumbMCP', 'thumbIP'] : [`${digit}MCP`, `${digit}PIP`, `${digit}DIP`])

/** Reads the bones of one digit in the frame of its hand (the arm at the reference pose), from the knuckle out: what stays the same from one pose to the next is found once. */
const digitReader = (skeleton: Skeleton, side: Side, digit: (typeof DIGITS)[number]): ((posed: PosedSkeleton) => Capsule[]) => {
  const hand = skeleton.measures.sections.hand
  const wrist = skeleton.index.get(`wrist${side}`)! * 3
  const { x, y, z } = HAND_FRAME[side]
  const fromX = skeleton.reference[wrist]!, fromY = skeleton.reference[wrist + 1]!, fromZ = skeleton.reference[wrist + 2]!, palm = palmOfWrist(skeleton, side)
  const at = (source: Float64Array, joint: number): Vec3 => {
    const dx = source[joint * 3]! - fromX, dy = source[joint * 3 + 1]! - fromY + palm, dz = source[joint * 3 + 2]! - fromZ
    return [dx * x[0] + dy * x[1] + dz * x[2], dx * y[0] + dy * y[1] + dz * y[2], dx * z[0] + dy * z[1] + dz * z[2]]
  }
  const radius = digit === 'thumb' ? (hand.thumbBreadth * THUMB_OF_BREADTH) / 2 : (hand.fingerBreadth * FINGER_OF_BREADTH) / 2
  const [first, second, third] = jointNamesOf(digit).map((name) => skeleton.index.get(`${name}${side}`)!) as [number, number, number]
  return ({ position, end }) => {
    const middle = at(position, second), last = at(position, third)
    return [{ a: at(position, first), b: middle, radius }, { a: middle, b: last, radius }, { a: last, b: at(end, third), radius }]
  }
}
const digitCapsules = (skeleton: Skeleton, side: Side, digit: (typeof DIGITS)[number], posed: PosedSkeleton): Capsule[] => digitReader(skeleton, side, digit)(posed)

/** A hand closed as `closures` say, as round bones in its own frame: the digits and the palm (a bar from the wrist to each knuckle). What the other hand closes over. */
export const handCapsules = (skeleton: Skeleton, side: Side, closures: readonly Closure[], wanted: (digit: (typeof DIGITS)[number]) => boolean = () => true): Capsule[] => {
  const pose = createPose(skeleton)
  const posed = createPosedSkeleton(skeleton)
  for (const closure of closures) applyClosure(closure, pose)
  poseSkeleton(skeleton, pose, posed, false)
  const palm = palmOfWrist(skeleton, side)
  return DIGITS.flatMap((digit) => {
    const bones = digitCapsules(skeleton, side, digit, posed)
    const palmBar = digit === 'thumb' ? [] : [{ a: [-palm * 0.6, 0, bones[0]!.a[2] * 0.7] as const, b: bones[0]!.a, radius: skeleton.measures.sections.hand.thickness / 2 }]
    return [...(wanted(digit) ? bones : []), ...palmBar]
  })
}

/** Where the end of a digit is with the hand closed as `closures` say, in the hand's own frame. */
export const digitTipOf = (skeleton: Skeleton, side: Side, digit: (typeof DIGITS)[number], closures: readonly Closure[]): Vec3 => {
  const pose = createPose(skeleton)
  const posed = createPosedSkeleton(skeleton)
  for (const closure of closures) applyClosure(closure, pose)
  poseSkeleton(skeleton, pose, posed, false)
  return digitCapsules(skeleton, side, digit, posed).at(-1)!.b
}

/** The least distance between the skins of two capsules, metres (negative: one is in the other). */
export const capsuleGap = (p: Capsule, q: Capsule): number => {
  const ux = p.b[0] - p.a[0], uy = p.b[1] - p.a[1], uz = p.b[2] - p.a[2]
  const vx = q.b[0] - q.a[0], vy = q.b[1] - q.a[1], vz = q.b[2] - q.a[2]
  const wx = p.a[0] - q.a[0], wy = p.a[1] - q.a[1], wz = p.a[2] - q.a[2]
  const a = ux * ux + uy * uy + uz * uz, b = ux * vx + uy * vy + uz * vz, c = vx * vx + vy * vy + vz * vz
  const d = ux * wx + uy * wy + uz * wz, e = vx * wx + vy * wy + vz * wz
  const det = a * c - b * b
  let s = det > 1e-12 ? share01((b * e - c * d) / det) : 0
  const t = c > 1e-12 ? share01((b * s + e) / c) : 0
  s = a > 1e-12 ? share01((b * t - d) / a) : 0
  const x = wx + ux * s - vx * t, y = wy + uy * s - vy * t, z = wz + uz * s - vz * t
  return Math.sqrt(x * x + y * y + z * z) - p.radius - q.radius
}
const share01 = (value: number): number => Math.max(0, Math.min(1, value))

/** A block another hand or a tool is made of, in the frame of a hand from the middle of its palm: its middle, its half sizes and its three axes (unit). Metres. */
export type Block = { readonly center: Vec3; readonly half: Vec3; readonly axes: readonly [Vec3, Vec3, Vec3] }
/** What a digit is kept out of: a bone of the other hand or a part of the tool. */
export type HandSolid = Capsule | Block

/** Points along a bone the distance to a block is taken at. */
const BONE_SAMPLES = 5
/**
 * The least distance between the skin of a bone and a solid, metres (negative: it is in it). `within`: how near it has to be for the distance to matter; a solid whose round hull is farther answers
 * with the distance to that hull (at least `within`, no more than the real one), which is most of the solids of a tool most of the time.
 */
export const solidGap = (bone: Capsule, solid: HandSolid, within = Infinity): number => {
  if (!('half' in solid)) return capsuleGap(bone, solid)
  const { a, b, radius } = bone
  const { center, half, axes } = solid
  const x = a[0] - center[0], y = a[1] - center[1], z = a[2] - center[2]
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]
  if (within !== Infinity) {
    const mx = x + dx / 2, my = y + dy / 2, mz = z + dz / 2
    const hull = Math.sqrt(mx * mx + my * my + mz * mz) - Math.sqrt(dx * dx + dy * dy + dz * dz) / 2 - Math.sqrt(half[0] * half[0] + half[1] * half[1] + half[2] * half[2]) - radius
    if (hull >= within) return hull
  }
  const [i, j, k] = axes
  const fromI = x * i[0] + y * i[1] + z * i[2], fromJ = x * j[0] + y * j[1] + z * j[2], fromK = x * k[0] + y * k[1] + z * k[2]
  const alongI = dx * i[0] + dy * i[1] + dz * i[2], alongJ = dx * j[0] + dy * j[1] + dz * j[2], alongK = dx * k[0] + dy * k[1] + dz * k[2]
  let least = Infinity
  for (let sample = 0; sample < BONE_SAMPLES; sample++) {
    const t = sample / (BONE_SAMPLES - 1)
    const pastI = Math.abs(fromI + alongI * t) - half[0], pastJ = Math.abs(fromJ + alongJ * t) - half[1], pastK = Math.abs(fromK + alongK * t) - half[2]
    const outside = (pastI > 0 ? pastI * pastI : 0) + (pastJ > 0 ? pastJ * pastJ : 0) + (pastK > 0 ? pastK * pastK : 0)
    least = Math.min(least, outside > 0 ? Math.sqrt(outside) : Math.max(pastI, pastJ, pastK))
  }
  return least - radius
}

/** How far a hand may be moved to seat it, metres, what a metre of it costs against being in a solid, and the first step of the search. */
const SEAT_MOST = 0.03
const SEAT_COST = 0.02
const SEAT_STEP = 0.008
/**
 * The least move (in the hand's frame, metres) that takes a hand's bones out of `solids`: a palm asked for in a grip, or a knuckle in the trigger guard, is put beside it. The bones stay as
 * they are closed: the caller closes them again where the hand ends. A digit closed until it touches is seated: asked for more room, the hand would creep off it at every closing.
 */
export const seatHand = (bones: readonly Capsule[], solids: readonly HandSolid[]): Vec3 => {
  const [x, y, z] = remembered(null, 'seat', [[bones.length]], [...bones, ...solids], () => ({ slots: new Int32Array(0), angles: Float64Array.from(moveClear(bones, solids)), blocked: [], gaps: {} })).angles as unknown as Vec3
  return [x, y, z]
}

const moveClear = (bones: readonly Capsule[], solids: readonly HandSolid[]): Vec3 => {
  const move: [number, number, number] = [0, 0, 0]
  const near = solids.filter((solid) => bones.some((bone) => solidGap(bone, solid, SEAT_MOST) < SEAT_MOST))
  const cost = (): number => {
    let sum = SEAT_COST * (move[0] ** 2 + move[1] ** 2 + move[2] ** 2)
    if (Math.hypot(...move) > SEAT_MOST) return Infinity
    for (const { a, b, radius } of bones) {
      const moved: Capsule = { a: [a[0] + move[0], a[1] + move[1], a[2] + move[2]], b: [b[0] + move[0], b[1] + move[1], b[2] + move[2]], radius }
      for (const solid of near) sum += Math.min(0, solidGap(moved, solid, 0)) ** 2
    }
    return sum
  }
  let best = cost()
  for (let step = SEAT_STEP; step > 0.0002; step /= 2) {
    for (let better = true, rounds = 0; better && rounds < 12; rounds++) {
      better = false
      for (let axis = 0; axis < 3; axis++) for (const way of [step, -step]) {
        const before = move[axis]!
        move[axis] = before + way
        const now = cost()
        if (now < best - 1e-12) {
          best = now
          better = true
        } else move[axis] = before
      }
    }
  }
  return move
}

/**
 * How a hand closes over what is there (the other hand on a grip, the grip itself), given as solids in its own frame: each digit flexes joint by joint from the knuckle out until it
 * touches one, so it lies on them and goes through none. Made once per hold, not per frame. A digit already in one when open stays open there and is named in `blocked`.
 */
export const closeOver = (skeleton: Skeleton, side: Side, obstacles: readonly HandSolid[], digits: readonly (typeof DIGITS)[number][] = DIGITS): Closure =>
  remembered(skeleton, `${side}:${digits.join()}`, [], obstacles, () => closeDigits(skeleton, side, obstacles, digits))

const closeDigits = (skeleton: Skeleton, side: Side, obstacles: readonly HandSolid[], digits: readonly (typeof DIGITS)[number][]): Closure => {
  const pose = createPose(skeleton)
  const posed = createPosedSkeleton(skeleton)
  const slots: number[] = []
  const angles: number[] = []
  const blocked: string[] = []
  const gaps: Record<string, number> = {}
  for (const digit of digits) {
    // only what the digit can touch, however it bends, stops it
    poseSkeleton(skeleton, pose, posed, false)
    const bonesIn = digitReader(skeleton, side, digit)
    const open = bonesIn(posed)
    const long = open.reduce((sum, { a, b }) => sum + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), 0)
    const reach: Capsule = { a: open[0]!.a, b: open[0]!.a, radius: long + open[0]!.radius * DRUM_OF_RADIUS }
    const near = obstacles.filter((obstacle) => solidGap(reach, obstacle, 0) < 0)
    const bent = jointNamesOf(digit).map((name) => skeleton.index.get(`${name}${side}`)!)
    const clearance = (from: number, among: readonly HandSolid[] = near): number => {
      poseSkeleton(skeleton, pose, posed, false, bent)
      const bones = bonesIn(posed)
      // the joints past the first are drums whose rim stands out of the finger
      const drums = bones.slice(1).map(({ a, radius }): Capsule => ({ a, b: a, radius: radius * DRUM_OF_RADIUS }))
      let least = Infinity
      for (const bone of [...bones.slice(from), ...drums.slice(Math.max(0, from - 1))]) for (const obstacle of among) least = Math.min(least, solidGap(bone, obstacle, least))
      return least
    }
    const joints = jointNamesOf(digit).map((name) => {
      const joint = skeleton.index.get(`${name}${side}`)!
      return { id: `${name}${side}.flexion`, slot: poseSlot(skeleton, `${name}${side}`, 'flexion'), max: skeleton.max[joint * 3 + skeleton.defs[joint]!.axes.findIndex((axis) => axis.name === 'flexion')]! }
    })
    // the whole digit curls at once until it touches (its tendons bend every joint), then what is past the touch goes on closing
    const curl = (angle: number): void => joints.forEach(({ slot, max }, k) => { pose[slot] = Math.min(max, angle * CURL[k]!) })
    if (clearance(0) >= 0) {
      let angle = 0
      while (angle < CURL_MOST) {
        curl(angle + CLOSE_STEP)
        if (clearance(0) < 0) break
        angle += CLOSE_STEP
      }
      curl(angle)
    }
    joints.forEach(({ id, slot, max }, k) => {
      let angle = pose[slot]!
      if (clearance(k) < 0) blocked.push(id)
      else {
        while (angle < max) {
          pose[slot] = Math.min(max, angle + CLOSE_STEP)
          if (clearance(k) < 0) break
          angle = pose[slot]!
        }
      }
      pose[slot] = angle
      slots.push(slot)
      angles.push(angle)
    })
    gaps[digit] = Math.max(0, clearance(0, obstacles))
  }
  return { slots: Int32Array.from(slots), angles: Float64Array.from(angles), blocked, gaps }
}
const CLOSE_STEP = 2
/** How much each joint bends of a digit's curl, from the knuckle out, and the most it curls, degrees. */
const CURL = [0.8, 1, 0.65] as const
const CURL_MOST = 110
/** The rim of a finger joint's drum against the finger's radius (drawn 9.5 mm round and 8.8 to each side on a finger of 9). */
const DRUM_OF_RADIUS = 1.35

/** A point a digit's tip is laid on, in the hand's frame (`HAND_FRAME`) from the middle of the palm, metres: a trigger, the side of a frame. */
export type DigitTarget = { readonly digit: (typeof DIGITS)[number]; readonly at: Vec3; /** Laid along a line (unit, hand-local) that ends at `at`, as far up it as the digit reaches. */ readonly along?: Vec3 }

/** What a degree away from the joint's rest costs against the tip's distance (metres squared per degree squared): of the ways to a point, the one nearest the rest. */
const REST_COST = 8e-9
/** What a bone inside a solid costs against the tip's distance (both metres squared), harder at each pass (a hard wall at once stops the search where it first touches), the skin's distance a digit keeps from it, and how far a digit's bones may travel, metres. */
const INSIDE_COST = [2, 40, 400] as const
const DIGIT_CLEAR = 0.001
const DIGIT_REACH = 0.09
/** What a round hull is taken larger by, metres, for its rounding never to skip a solid that touches. */
const HULL_SLACK = 1e-6
/** A digit that ends farther than this from its point did not come to it, metres. */
const DIGIT_THERE = 0.045
/** The bends a digit's search round solids starts from (its first two joints, degrees), and how many of them are followed down. */
const SEED_FIRST = [0, 20, 40, 60] as const
const SEED_SECOND = [20, 50, 80] as const
const SEEDS_TRIED = 4
/** The last joint of a finger bends with the one before it (one tendon works both). */
const TIP_FOLLOWS = 0.5

/** How much of its stretched length a digit laid along something uses: straight, not strained. */
const LAID_STRETCH = 0.94
/** Brings `wanted` back along `line` (unit) to where the digit of `joints` (its base first) reaches it; the nearest point of the line when none of it is in reach. */
const slideIntoReach = (skeleton: Skeleton, rest: PosedSkeleton, joints: readonly number[], wanted: number[], line: readonly number[]): void => {
  const base = joints[0]! * 3
  const last = joints[joints.length - 1]!
  let length = Math.hypot(...[0, 1, 2].map((k) => rest.end[last * 3 + k]! - rest.position[last * 3 + k]!))
  for (let i = 1; i < joints.length; i++) length += Math.hypot(...[0, 1, 2].map((k) => skeleton.reference[joints[i]! * 3 + k]! - skeleton.reference[joints[i - 1]! * 3 + k]!))
  const from = [0, 1, 2].map((k) => wanted[k]! - skeleton.reference[base + k]!)
  const ahead = from.reduce((sum, value, k) => sum + value * line[k]!, 0)
  const aside = from.reduce((sum, value) => sum + value * value, 0) - ahead * ahead
  const reached = Math.sqrt(Math.max(0, (length * LAID_STRETCH) ** 2 - aside))
  const back = Math.max(0, ahead - reached)
  for (let k = 0; k < 3; k++) wanted[k]! -= back * line[k]!
}

/**
 * The angles that lay a digit's tip on a point (the index on the trigger, the thumb along the frame): every axis of the digit's joints within its range, the tip's distance least. Made
 * once per hand, like `closureOf`, and none of its bones in `obstacles` (it stops short of a point it cannot reach round them); written after it, over the angles the closed fist gave that digit. `gaps` holds how far the tip stays from its point.
 */
export const digitTo = (skeleton: Skeleton, side: Side, target: DigitTarget, obstacles: readonly HandSolid[] = []): Closure =>
  remembered(skeleton, `${side}${target.digit}`, [target.at, target.along], obstacles, () => layDigit(skeleton, side, target, obstacles))

const layDigit = (skeleton: Skeleton, side: Side, { digit, at: target, along }: DigitTarget, obstacles: readonly HandSolid[]): Closure => {
  const pose = createPose(skeleton)
  const posed = createPosedSkeleton(skeleton)
  const wrist = skeleton.index.get(`wrist${side}`)!
  const { x: ax, y: ay, z: az } = HAND_FRAME[side]
  const palm = palmOfWrist(skeleton, side)
  const wanted = [0, 1, 2].map((k) => skeleton.reference[wrist * 3 + k]! - (k === 1 ? palm : 0) + target[0] * ax[k]! + target[1] * ay[k]! + target[2] * az[k]!)
  const names = digit === 'thumb' ? ['thumbCMC', 'thumbMCP', 'thumbIP'] : [`${digit}MCP`, `${digit}PIP`, `${digit}DIP`]
  const tip = skeleton.index.get(`${names[2]}${side}`)!
  const bent = names.map((name) => skeleton.index.get(`${name}${side}`)!)
  poseSkeleton(skeleton, pose, posed, false)
  if (along) {
    const line = [0, 1, 2].map((k) => along[0] * ax[k]! + along[1] * ay[k]! + along[2] * az[k]!)
    slideIntoReach(skeleton, posed, bent, wanted, line)
  }
  const free: { slot: number; min: number; max: number }[] = []
  names.forEach((name) => {
    const joint = skeleton.index.get(`${name}${side}`)!
    skeleton.defs[joint]!.axes.forEach((axis, k) => free.push({ slot: poseSlot(skeleton, `${name}${side}`, axis.name), min: skeleton.min[joint * 3 + k]!, max: skeleton.max[joint * 3 + k]! }))
  })
  const follower = digit === 'thumb' ? null : free.pop()!
  const gap = (): number => {
    if (follower) pose[follower.slot] = Math.min(follower.max, Math.max(follower.min, pose[free[free.length - 1]!.slot]! * TIP_FOLLOWS))
    poseSkeleton(skeleton, pose, posed, false, bent)
    return Math.hypot(posed.end[tip * 3]! - wanted[0]!, posed.end[tip * 3 + 1]! - wanted[1]!, posed.end[tip * 3 + 2]! - wanted[2]!)
  }
  const bonesIn = digitReader(skeleton, side, digit)
  // only what the digit can reach is worth asking about
  const near = obstacles.filter((solid) => bonesIn((gap(), posed)).some((bone) => solidGap(bone, solid, DIGIT_REACH) < DIGIT_REACH))
  // the round hull of each (its middle and radius): what a bone is far from is most of a tool, thousands of times a digit
  const hulls = Float64Array.from(near.flatMap((solid) => ('half' in solid ? [...solid.center, Math.hypot(...solid.half)] : [...[0, 1, 2].map((k) => (solid.a[k]! + solid.b[k]!) / 2), Math.hypot(...[0, 1, 2].map((k) => solid.b[k]! - solid.a[k]!)) / 2 + solid.radius])))
  let hardness: number = INSIDE_COST[0]
  /** Past `most` it stops counting: no term is under zero, so what is left only adds. */
  const inside = (most: number): number => {
    if (!near.length || hardness === 0) return 0
    let sum = 0
    for (const bone of bonesIn(posed)) {
      const { a, b, radius } = bone
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, mz = (a[2] + b[2]) / 2
      const round = Math.sqrt((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 + (b[2] - a[2]) ** 2) / 2 + radius + DIGIT_CLEAR + HULL_SLACK
      for (let i = 0, k = 0; i < near.length; i++, k += 4) {
        const dx = mx - hulls[k]!, dy = my - hulls[k + 1]!, dz = mz - hulls[k + 2]!, apart = round + hulls[k + 3]!
        if (dx * dx + dy * dy + dz * dz > apart * apart) continue
        const deep = solidGap(bone, near[i]!, DIGIT_CLEAR) - DIGIT_CLEAR
        if (deep < 0) sum += deep * deep
      }
      if (sum * hardness > most) break
    }
    return sum * hardness
  }
  const cost = (most = Infinity): number => {
    const away = gap() ** 2
    if (away > most) return away
    let bent = 0
    for (const { slot } of free) bent += REST_COST * pose[slot]! ** 2
    return away + inside(most - away) + bent
  }
  const limited = (value: number, { min, max }: { min: number; max: number }): number => Math.min(max, Math.max(min, value))
  /** Down the slope from the pose as it is; what it costs there. Each round that gained tries its whole move once more: joints that must turn together (round a bar) go on together. */
  const settle = (): number => {
    let best = cost()
    for (let step = 16; step > 0.05; step /= 2) {
      for (let moved = true, rounds = 0; moved && rounds < 40; rounds++) {
        moved = false
        const from = free.map(({ slot }) => pose[slot]!)
        for (const axis of free) {
          for (const way of [step, -step]) {
            const before = pose[axis.slot]!
            pose[axis.slot] = limited(before + way, axis)
            const now = cost(best)
            if (now < best - 1e-12) {
              best = now
              moved = true
            } else pose[axis.slot] = before
          }
        }
        if (!moved) break
        const reached = free.map(({ slot }) => pose[slot]!)
        free.forEach((axis, k) => { pose[axis.slot] = limited(2 * reached[k]! - from[k]!, axis) })
        const now = cost(best)
        if (now < best - 1e-12) best = now
        else free.forEach(({ slot }, k) => { pose[slot] = reached[k]! })
      }
    }
    return best
  }
  // round the solids there is more than one way to a point (over a trigger guard's bar or under it): from the straight digit and from the bent ones that start nearest it
  const bends = obstacles.length ? free.filter(({ slot }) => names.some((name) => poseSlot(skeleton, `${name}${side}`, 'flexion') === slot)) : []
  const starts = [free.map(() => 0)]
  if (bends.length >= 2) for (const first of SEED_FIRST) for (const second of SEED_SECOND) starts.push(free.map(({ slot, min, max }) => Math.min(max, Math.max(min, slot === bends[0]!.slot ? first : slot === bends[1]!.slot ? second : 0))))
  const put = (angles: readonly number[]): void => free.forEach(({ slot }, k) => { pose[slot] = angles[k]! })
  const ranked = starts.map((angles) => { put(angles); return { angles, at: cost() } }).sort((a, b) => a.at - b.at).slice(0, obstacles.length ? SEEDS_TRIED : 1)
  if (near.length) {
    // and from the tip already on the point, the bones then pushed out of what they are in: the way in none of the others may lead to
    put(ranked[0]!.angles)
    hardness = 0
    settle()
    ranked.unshift({ angles: free.map(({ slot }) => pose[slot]!), at: 0 })
  }
  let found = { at: Infinity, there: false, angles: starts[0]! }
  for (const { angles } of ranked) {
    put(angles)
    let at = Infinity
    for (const hard of near.length ? INSIDE_COST : [0]) {
      hardness = hard
      at = settle()
    }
    // a way that ends far from the point (a thumb on the wrong side of a grip) is taken only when there is no other, however free it lies
    const there = gap() < DIGIT_THERE
    if (there === found.there ? at < found.at : there) found = { at, there, angles: free.map(({ slot }) => pose[slot]!) }
  }
  put(found.angles)
  const left = gap()
  const slots = [...free, ...(follower ? [follower] : [])].map(({ slot }) => slot)
  return { slots: Int32Array.from(slots), angles: Float64Array.from(slots, (slot) => pose[slot]!), blocked: [], gaps: { [digit]: left } }
}

/** Writes a closure's angles into a pose (`closeHand` of a frame). No allocation. */
export const applyClosure = (closure: Closure, pose: Float64Array, share = 1): void => {
  for (let i = 0; i < closure.slots.length; i++) pose[closure.slots[i]!] = closure.angles[i]! * share
}

/**
 * The wrist joint a `HandPose` asks for: its orientation (hand-local to the body's frame, times the inverse of `HAND_FRAME`) and where it stands, the palm's middle `palmOfWrist` back
 * along the hand's x. `position` and `quaternion` in the frame of the posed skeleton (its root, not the world); written into `outPosition` and `outQuaternion`. No allocation.
 */
export const wristOfHand = (palm: number, side: Side, position: Vec3, quaternion: readonly [number, number, number, number], outPosition: Float64Array, outQuaternion: Float64Array): void => {
  const f = FRAME_QUATERNION[side]
  // Qw = Qh * conj(Qf)
  const [hx, hy, hz, hw] = quaternion
  const fx = -f[0], fy = -f[1], fz = -f[2], fw = f[3]
  const qx = hw * fx + hx * fw + hy * fz - hz * fy
  const qy = hw * fy - hx * fz + hy * fw + hz * fx
  const qz = hw * fz + hx * fy - hy * fx + hz * fw
  const qw = hw * fw - hx * fx - hy * fy - hz * fz
  outQuaternion[0] = qx
  outQuaternion[1] = qy
  outQuaternion[2] = qz
  outQuaternion[3] = qw
  // the palm's middle is (0, -palm, 0) from the wrist in the joint's frame: rotate it by Qw and take it from the palm's middle
  const px = 0
  const py = -palm
  const tx = 2 * (qy * 0 - qz * py)
  const ty = 2 * (qz * px - qx * 0)
  const tz = 2 * (qx * py - qy * px)
  outPosition[0] = position[0] - (px + qw * tx + qy * tz - qz * ty)
  outPosition[1] = position[1] - (py + qw * ty + qz * tx - qx * tz)
  outPosition[2] = position[2] - (0 + qw * tz + qx * ty - qy * tx)
}

const FRAME_QUATERNION: Readonly<Record<Side, readonly [number, number, number, number]>> = { L: handFrameQuaternion('L'), R: handFrameQuaternion('R') }
