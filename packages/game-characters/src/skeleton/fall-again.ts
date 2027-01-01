import type { CompiledSequence } from './demo-sequences'
import type { FallMotion } from './fall-motion'
import { fallMotionOf } from './falls'
import type { FallCause, FallPlan } from './falls'
import { groundOf, placeGroundFrame } from './ground/clips'
import type { GroundAnimation } from './ground/clips'
import { ELEMENT_STRIDE, lowestOf, lowestPointOf, lowsInto, partIndex, shiftBody } from './ground/volume'
import type { GroundVolume } from './ground/volume'
import { createPose, createPosedSkeleton, poseJoints, poseSkeleton } from './skeleton'
import type { PosedSkeleton, Skeleton } from './skeleton'

/**
 * A body struck while it gets up (owner, 2026-12-23: "quando a pessoa está subindo ele não tem interação com golpes"): with the hips still low it goes back down by the fall of what struck it (`fallOf`), joined at
 * the height its hips are at and blended from the pose it has, so nothing jumps; with the hips up it answers as a body on its feet.
 */

/**
 * CHOSEN: the share of the standing height of the hips from which a body getting up counts as on its feet (on the hands and knees, on one knee and in the squat they are under it, in the last push up over it); the
 * seconds the fall takes to come to its own speed (joined at full speed the body left the fist that struck it in a frame), and that speed as a share of the fall's taken standing (the way out of the pose it had and the legs folding are turned over it: at the whole of it a hip went faster than in that fall as the pelvis landed); the seconds its pose takes to go into the fall's (over less the way to that pose added to the fall's own turn: a hip went faster than in the fall taken standing); how upright (the cosine) the pelvis is, and over which share of its standing height, while the blow alone says which way the body goes down; the instants of a fall looked at to join it.
 */
export const FALL_AGAIN = { stands: 0.75, start: 0.25, pace: 0.8, blend: 0.85, upright: 0.6, seated: 0.35, samples: 48 } as const

const GRAVITY = 9.81
/** The steps a fall still to come is gone through in, seconds. */
const FORESEEN = 1 / 60

/** The height of the hips of a posed body, as a share of theirs standing. */
export const hipsShareOf = (skeleton: Skeleton, posed: PosedSkeleton): number => {
  const y = skeleton.index.get('pelvis')! * 3 + 1
  return posed.position[y]! / skeleton.reference[y]!
}

/** The height the pelvis' own axis (0 its left, 1 up, 2 its front) points to, -1 to 1. */
const rises = (skeleton: Skeleton, posed: PosedSkeleton, axis: 0 | 1 | 2): number => {
  const o = skeleton.index.get('pelvis')! * 4
  const [x, y, z, w] = [posed.orientation[o]!, posed.orientation[o + 1]!, posed.orientation[o + 2]!, posed.orientation[o + 3]!]
  return axis === 0 ? 2 * (x * y + w * z) : axis === 1 ? 1 - 2 * (x * x + z * z) : 2 * (y * z - w * x)
}

/**
 * The fall (its cause and `FallRequest.direction`) a body posed as it gets up goes back down by when `cause` throws it `way` (its own frame): the blow's with the trunk upright over its legs; else (seated on the floor too) to the side the trunk already
 * leans to, a body on its hands and knees never over onto its back: it goes flat on its front, the shove's fall whatever struck it (the only one that ends there).
 */
export const fallAgainBy = (skeleton: Skeleton, posed: PosedSkeleton, cause: FallCause, way: readonly [number, number]): { readonly cause: FallCause; readonly direction: readonly [number, number] } => {
  if (rises(skeleton, posed, 1) > FALL_AGAIN.upright && hipsShareOf(skeleton, posed) > FALL_AGAIN.seated) return { cause, direction: way }
  const front = rises(skeleton, posed, 2)
  const left = rises(skeleton, posed, 0)
  if (Math.abs(left) > Math.abs(front)) return { cause, direction: [left < 0 ? 1 : -1, 0] }
  return front > 0 ? { cause, direction: [0, -1] } : { cause: 'shove', direction: [0, 1] }
}

/** The rotation on its way and its swing, written over every frame (`turnPelvis`). */
const TURNED = new Float64Array(4)
const SWING = new Float64Array(3)
/** The pelvis of `pose` (its three angles) turned `w` of the way, by the shortest turn, from the orientation `from` to `to`: its angles blended one by one stand a lying body up on the way. */
const turnPelvis = (skeleton: Skeleton, from: ArrayLike<number>, to: ArrayLike<number>, w: number, pose: Float64Array): void => {
  const pelvis = skeleton.index.get('pelvis')!
  const slot = skeleton.slot[pelvis]!
  const axes = pelvis * 9
  const o = pelvis * 4
  let dot = 0
  for (let k = 0; k < 4; k++) dot += from[k]! * to[o + k]!
  const side = dot < 0 ? -1 : 1
  const half = Math.acos(Math.min(1, Math.abs(dot)))
  const s = Math.sin(half)
  const a = s > 1e-6 ? Math.sin((1 - w) * half) / s : 1 - w
  const b = (s > 1e-6 ? Math.sin(w * half) / s : w) * side
  for (let k = 0; k < 4; k++) TURNED[k] = from[k]! * a + to[o + k]! * b
  const x = TURNED[0]!, y = TURNED[1]!, z = TURNED[2]!, r = TURNED[3]!
  // the swing, then the twist about the pelvis' own axis (`poseJoints`)
  const tx = skeleton.axis[axes + 6]!, ty = skeleton.axis[axes + 7]!, tz = skeleton.axis[axes + 8]!
  const along = x * tx + y * ty + z * tz
  const length = Math.hypot(along, r) || 1
  const twist = r < 0 ? -1 : 1
  const c = (r * twist) / length
  const back = (-along * twist) / length
  const cx = tx * back, cy = ty * back, cz = tz * back
  SWING[0] = r * cx + x * c + y * cz - z * cy
  SWING[1] = r * cy - x * cz + y * c + z * cx
  SWING[2] = r * cz + x * cy - y * cx + z * c
  const sw = r * c - x * cx - y * cy - z * cz
  const size = Math.hypot(SWING[0]!, SWING[1]!, SWING[2]!)
  const angle = size > 1e-9 ? (2 * Math.atan2(size, sw)) / size : 0
  for (let k = 0; k < 2; k++) {
    let turn = 0
    for (let n = 0; n < 3; n++) turn += SWING[n]! * skeleton.axis[axes + k * 3 + n]!
    pose[slot + k] = (turn * angle * 180) / Math.PI
  }
  pose[slot + 2] = (2 * Math.atan2(along * twist, r * twist) * 180) / Math.PI
}

/** The legs, by the joints each is folded by. The arms are left as they are: folded too they saved a centimetre in the mean, and brought the shoulder up against the hand on it. */
const LEGS = (['L', 'R'] as const).map((side) => ({ ball: `hip${side}`, hinge: `knee${side}` }))
/** The second angle of the hip, its abduction: a leg is folded outward by it, never across the other one. */
const ABDUCTION = 1
const TWIST = 2
/**
 * CHOSEN: how the legs are folded. The steps of the blend it is worked out at, how many times over (evened, it lets the limbs into the floor again), the share kept from a step to the next, over how many steps to each
 * side it is evened, over how many it comes in and goes, and the most the hip (its three angles together) or the knee turns in one, blend and all (degrees: more, and it turned faster than in the fall); the goes at a step, the most an angle moves in one (degrees), what the slope is damped by (metres a degree), how much less the thigh twists than it swings (twisted, a bent knee takes the shin through the other leg; not at all, and some legs find no way out), how deep is left, and how deep it may be before it is worked out from the other end too (metres).
 */
const FOLD = { steps: 18, passes: 12, keep: 0.49, even: 3, ends: 2, fast: 13, goes: 12, most: 8, damp: 0.003, twist: 0.4, left: 0.003, stuck: 0 } as const
const BUTTOCKS = [partIndex('buttockL'), partIndex('buttockR')]
const DEGREE = Math.PI / 180
const LOWEST = new Float64Array(3)
const NO_FOLD = { left: 0, late: 0, lay: (): void => undefined }

/** A leg as it is folded: its joints that carry something the floor can touch, those elements, and the angles that move. */
type Leg = { readonly joints: Int32Array; readonly elements: Int32Array; readonly moves: readonly { readonly joint: number; readonly k: number; readonly slot: number; readonly min: number; readonly max: number }[] }
/** The angles of a leg that turn one joint, in its `moves`: the hip's and the knee's. */
const TURNS = [[0, 1, 2], [3]] as const
const LEGS_OF = new WeakMap<Skeleton, readonly Leg[]>()
const legsOf = (skeleton: Skeleton, volume: GroundVolume): readonly Leg[] => {
  const known = LEGS_OF.get(skeleton)
  if (known) return known
  const { parent, index, slot, min, max } = skeleton
  const jointOf = (e: number): number => volume.elements[e * ELEMENT_STRIDE]!
  const hangsFrom = (joint: number, from: number): boolean => joint === from || (parent[joint]! >= 0 && hangsFrom(parent[joint]!, from))
  const legs = LEGS.map(({ ball, hinge }) => {
    const from = index.get(ball)!
    // (the buttock hangs from the hip and hardly moves with the thigh: it is of the trunk)
    const elements = Int32Array.from(Array.from({ length: volume.count }, (_, e) => e).filter((e) => hangsFrom(jointOf(e), from) && !BUTTOCKS.includes(volume.elements[e * ELEMENT_STRIDE + ELEMENT_STRIDE - 1]!)))
    const joints = Int32Array.from(parent, (_, j) => j).filter((j) => hangsFrom(j, from) && elements.some((e) => hangsFrom(jointOf(e), j)))
    const moved = [[from, 3], [index.get(hinge)!, 1]] as const
    return { joints, elements, moves: moved.flatMap(([joint, count]) => Array.from({ length: count }, (_, k) => ({ joint, k, slot: slot[joint]! + k, min: min[joint * 3 + k]!, max: max[joint * 3 + k]! }))) }
  })
  LEGS_OF.set(skeleton, legs)
  return legs
}

/** The body at each step of the blend, of its skeleton: posed afresh by each fall. */
const BODIES_OF = new WeakMap<Skeleton, readonly PosedSkeleton[]>()
const bodiesOf = (skeleton: Skeleton): readonly PosedSkeleton[] => {
  const known = BODIES_OF.get(skeleton)
  if (known) return known
  const bodies = Array.from({ length: FOLD.steps }, () => createPosedSkeleton(skeleton))
  BODIES_OF.set(skeleton, bodies)
  return bodies
}

/**
 * What the legs are folded by along the blend of a fall joined on its way, for its hips to be as low as they may (`most`, at each step's pose of `plain`, which has the end too). Blended by its angles, a leg going from under the
 * body to along the floor unfolds while it still points down, and stood the hips up on it by 20 to 45 cm: a body falling folds instead. `lay` adds it to a pose; `left` is how far a leg still lifts the hips from the lowest they have been and `late` how far above `most` it holds them, metres.
 */
const foldsOf = (skeleton: Skeleton, volume: GroundVolume, plain: readonly Float64Array[], most: ArrayLike<number>): { readonly left: number; readonly late: number; lay(seconds: number, pose: Float64Array): void } => {
  const { parent, index, axis, slot, slotCount } = skeleton
  const lows = new Float64Array(volume.count)
  const pelvis = index.get('pelvis')! * 3 + 1
  const limbs = legsOf(skeleton, volume)
  const lowestIn = (posed: PosedSkeleton, elements: Int32Array): number => {
    lowsInto(volume, posed, elements, lows)
    let lowest = elements[0]!
    for (let k = 1; k < elements.length; k++) if (lows[elements[k]!]! < lows[lowest]!) lowest = elements[k]!
    return lowest
  }
  // the body of each step, posed once: the legs alone are posed again
  const bodies = bodiesOf(skeleton)
  bodies.forEach((posed, i) => poseSkeleton(skeleton, plain[i]!, posed, false))
  const floors = bodies.map((posed, i) => posed.position[pelvis]! - most[i]!)
  const slopes = new Float64Array(4)
  /** How high the lowest point (`LOWEST`) of a limb goes by the degree of one of its angles. */
  const slopeOf = (posed: PosedSkeleton, joint: number, k: number): number => {
    const o = joint * 9
    let [x, y, z] = [axis[o + k * 3]!, axis[o + k * 3 + 1]!, axis[o + k * 3 + 2]!]
    const ball = slotCount[joint]! > 1
    if (ball && k < 2) {
      // a swing is one turn about the sum of its two axes: what a bit more of one of them turns it by
      const [a, b] = [posed.angles[slot[joint]!]! * DEGREE, posed.angles[slot[joint]! + 1]! * DEGREE]
      const [vx, vy, vz] = [a * axis[o]! + b * axis[o + 3]!, a * axis[o + 1]! + b * axis[o + 4]!, a * axis[o + 2]! + b * axis[o + 5]!]
      const angle = Math.hypot(vx, vy, vz)
      if (angle > 1e-6) {
        const [nx, ny, nz] = [vx / angle, vy / angle, vz / angle]
        const s = Math.sin(angle) / angle, c = (1 - Math.cos(angle)) / angle
        const along = (1 - s) * (nx * x + ny * y + nz * z)
        ;[x, y, z] = [s * x + along * nx + c * (ny * z - nz * y), s * y + along * ny + c * (nz * x - nx * z), s * z + along * nz + c * (nx * y - ny * x)]
      }
    }
    // the twist turns with the joint, the rest with what it hangs from
    const q = (ball && k === 2 ? joint : parent[joint]!) * 4
    const [qx, qy, qz, qw] = [posed.orientation[q]!, posed.orientation[q + 1]!, posed.orientation[q + 2]!, posed.orientation[q + 3]!]
    const [tx, ty, tz] = [2 * (qy * z - qz * y), 2 * (qz * x - qx * z), 2 * (qx * y - qy * x)]
    const wx = x + qw * tx + qy * tz - qz * ty
    const wz = z + qw * tz + qx * ty - qy * tx
    return (wz * (LOWEST[0]! - posed.position[joint * 3]!) - wx * (LOWEST[2]! - posed.position[joint * 3 + 2]!)) * DEGREE
  }
  /** Poses a limb of step `i` as `pose` has it; answers how deep it is and leaves its lowest element in `low`. */
  let low = 0
  const deepOf = ({ joints, elements }: Leg, pose: Float64Array, i: number): number => {
    poseJoints(skeleton, pose, bodies[i]!, joints, 0, joints.length)
    low = lowestIn(bodies[i]!, elements)
    return floors[i]! - lows[low]!
  }
  /** Folds a limb of `pose`, at step `i`, off the floor. From under the body it may go a while for nothing before it finds the way out: a go worth nothing does not end it, one that moves nothing does. */
  const fold = (limb: Leg, pose: Float64Array, i: number): void => {
    const { moves } = limb
    let deep = deepOf(limb, pose, i)
    for (let go = 0; go < FOLD.goes && deep > FOLD.left; go++) {
      lowestPointOf(volume, bodies[i]!, low, LOWEST, 0)
      let size = FOLD.damp * FOLD.damp
      moves.forEach(({ joint, k, slot: at, min: least, max: far }, n) => {
        const slope = slopeOf(bodies[i]!, joint, k) * (k === TWIST ? FOLD.twist : 1)
        // at the end of its range it goes no farther
        slopes[n] = (slope > 0 && pose[at]! >= far) || (slope < 0 && (pose[at]! <= least || k === ABDUCTION)) ? 0 : slope
        size += slopes[n]! * slopes[n]!
      })
      let still = true
      moves.forEach(({ slot: at, k, min: least, max: far }, n) => {
        const was = pose[at]!
        const by = Math.max(-FOLD.most, Math.min(FOLD.most, (slopes[n]! * deep * (k === TWIST ? FOLD.twist : 1)) / size))
        pose[at] = by > 0 ? Math.max(pose[at]!, Math.min(far, pose[at]! + by)) : Math.min(pose[at]!, Math.max(least, pose[at]! + by))
        still &&= pose[at] === was
      })
      if (still) return
      deep = deepOf(limb, pose, i)
    }
  }
  const { steps } = FOLD
  const pose = createPose(skeleton)
  const by = new Float64Array(4 * (steps + 1))
  /** The folding of a limb worked out from one end of the blend to the other, and evened; how deep the limb still goes at each step, in all, and at the most. */
  const folded = (limb: Leg, way: 1 | -1): { readonly even: Float64Array; readonly deep: Float64Array; readonly sum: number; readonly most: number } => {
    const { moves } = limb
    const even = new Float64Array(by.length)
    by.fill(0)
    for (let pass = 0; pass < FOLD.passes; pass++) {
      for (let i = way > 0 ? 1 : steps - 1; i > 0 && i < steps; i += way) {
        pose.set(plain[i]!)
        moves.forEach(({ slot: at }, n) => (pose[at] = pose[at]! + (pass > 0 ? even[i * 4 + n]! : by[(i - way) * 4 + n]! * FOLD.keep)))
        fold(limb, pose, i)
        moves.forEach(({ slot: at }, n) => (by[i * 4 + n] = pose[at]! - plain[i]![at]!))
      }
      for (let i = 1; i < steps; i++) {
        // as many steps to each side, fewer by the ends: none is folded at them
        const wide = Math.min(FOLD.even, i, steps - i)
        for (let n = 0; n < moves.length; n++) {
          let sum = 0
          for (let m = -wide; m <= wide; m++) sum += by[(i + m) * 4 + n]! * (wide + 1 - Math.abs(m))
          even[i * 4 + n] = (sum / (wide + 1) ** 2) * Math.min(1, i / FOLD.ends, (steps - i) / FOLD.ends)
        }
      }
      for (const go of [1, -1]) {
        for (let i = go > 0 ? 1 : steps - 1; i > 0 && i < steps; i += go) {
          for (const turn of TURNS) {
            const plainly = (n: number): number => plain[i]![moves[n]!.slot]! - plain[i - go]![moves[n]!.slot]!
            const by = turn.map((n) => plainly(n) + even[i * 4 + n]! - even[(i - go) * 4 + n]!)
            const size = Math.hypot(...by)
            if (size > FOLD.fast) turn.forEach((n, x) => (even[i * 4 + n] = even[(i - go) * 4 + n]! + (by[x]! * FOLD.fast) / size - plainly(n)))
          }
        }
      }
    }
    const deep = new Float64Array(steps)
    let sum = 0
    let deepest = 0
    for (let i = 1; i < steps; i++) {
      pose.set(plain[i]!)
      moves.forEach(({ slot: at }, n) => (pose[at] = pose[at]! + even[i * 4 + n]!))
      deep[i] = Math.max(0, deepOf(limb, pose, i))
      sum += deep[i]!
      deepest = Math.max(deepest, deep[i]!)
    }
    return { even, deep, sum, most: deepest }
  }
  const lifts = new Float64Array(steps)
  const kept = limbs.flatMap((limb) => {
    if (!floors.some((floor, i) => i > 0 && floor - lows[lowestIn(bodies[i]!, limb.elements)]! > FOLD.left)) return []
    let best = folded(limb, 1)
    // a leg folded under the body from one end may be on the wrong side of it at the other
    if (best.most > FOLD.stuck) {
      const back = folded(limb, -1)
      if (back.sum < best.sum) best = back
    }
    for (let i = 1; i < steps; i++) lifts[i] = Math.max(lifts[i]!, best.deep[i]!)
    return [{ even: best.even, slots: limb.moves.map(({ slot: at }) => at) }]
  })
  if (kept.length === 0) return NO_FOLD
  // hips that only go down slower than they may are not lifted
  let left = 0
  let late = 0
  let lowest = most[0]!
  for (let i = 1; i < steps; i++) {
    const height = most[i]! + lifts[i]!
    lowest = Math.min(lowest, height)
    left = Math.max(left, height - lowest)
    late = Math.max(late, lifts[i]!)
  }
  return {
    left,
    late,
    lay(seconds, out) {
      const x = (seconds * steps) / FALL_AGAIN.blend
      if (x <= 0 || x >= steps) return
      const i = Math.floor(x)
      for (const { even, slots } of kept) for (let n = 0; n < slots.length; n++) out[slots[n]!] = out[slots[n]!]! + even[i * 4 + n]! * (1 - x + i) + even[(i + 1) * 4 + n]! * (x - i)
    },
  }
}

/** How far (radians, about the vertical) a ground clip has the body turned in `posed` from its pose alone (`pose`): what a rise that rolled over has turned it by. */
export const turnedInClipOf = (skeleton: Skeleton, pose: Float64Array, posed: PosedSkeleton): number => {
  const own = createPosedSkeleton(skeleton)
  poseSkeleton(skeleton, pose, own, false)
  const o = skeleton.index.get('pelvis')! * 4
  const a = own.orientation
  const b = posed.orientation
  const w = b[o + 3]! * a[o + 3]! + b[o]! * a[o]! + b[o + 1]! * a[o + 1]! + b[o + 2]! * a[o + 2]!
  const y = -b[o + 3]! * a[o + 1]! + b[o + 1]! * a[o + 3]! - b[o + 2]! * a[o]! + b[o]! * a[o + 2]!
  return 2 * Math.atan2(y, w)
}

/** A fall joined on its way: its motion, when it is joined (seconds into it), where that frame has the pelvis on the floor (x, z of the body's frame), and `keep`, which holds a frame placed (`posed`) to the way the fall alone takes the pelvis over the floor (the hands and the feet a clip holds are elsewhere in the pose the body comes from), dropping no faster than it falls. */
export type FallAgain = { readonly motion: FallMotion; readonly at: number; readonly hips: readonly [number, number]; /** How far a leg still lifts the hips on the way, from the lowest they have been, metres. To diagnose and to test by: nothing in the game reads it, nor `late`. */ readonly left: number; /** How far above where they may be a leg holds the hips, metres: high, they stop on the way down. */ readonly late: number; keep(seconds: number, posed: PosedSkeleton): void; /** What `keep` will do to the frame placed `posed` at `seconds`, still to come: it goes on falling from the last one kept. Nothing is kept by it. Answers the height of the hips that would be kept. */ foresee(seconds: number, posed: PosedSkeleton): number }

/** The fall `plan` (its clip `animation`, compiled: `compiled`) of a body that is at `pose` with its hips at `height` metres: joined where the fall has them that low, no earlier than `least` seconds into it. */
export const fallAgainOf = (
  skeleton: Skeleton,
  fall: { readonly plan: FallPlan; readonly animation: GroundAnimation; readonly compiled: CompiledSequence; readonly seed: number },
  pose: ArrayLike<number>,
  height: number,
  least: number,
): FallAgain => {
  const inner = fallMotionOf(skeleton, fall.plan, fall.compiled, true, fall.seed)
  const sampled = createPose(skeleton)
  const posed = createPosedSkeleton(skeleton)
  const volume = groundOf(skeleton).volume
  const p = skeleton.index.get('pelvis')! * 3
  const place = (t: number): void => {
    poseSkeleton(skeleton, sampled, posed, false)
    placeGroundFrame(volume, fall.animation, t, posed)
  }
  let at = Math.min(least, inner.duration)
  for (let i = 0; i <= FALL_AGAIN.samples; i++) {
    at = Math.max(least, (inner.duration * i) / FALL_AGAIN.samples)
    place(inner.sample(at, sampled))
    if (posed.position[p + 1]! <= height) break
  }
  const hips = [posed.position[p]!, posed.position[p + 2]!] as const
  const from = Float64Array.from(pose)
  // the root is the clip's: the body's place puts it where the body is
  for (let k = 0; k < 3; k++) from[k] = sampled[k]!
  poseSkeleton(skeleton, from, posed, false)
  const pelvis = skeleton.index.get('pelvis')! * 4
  const turned = posed.orientation.slice(pelvis, pelvis + 4)
  const own = createPosedSkeleton(skeleton)
  /** The fall's own clock: from still to its speed over `start`. */
  const clock = (seconds: number): number => {
    const t = Math.max(0, seconds - at)
    return at + FALL_AGAIN.pace * (t < FALL_AGAIN.start ? (t * t) / (2 * FALL_AGAIN.start) : t - FALL_AGAIN.start / 2)
  }
  /** When its clock is at the pelvis' landing: from then on the body is down (at once where it was past it already). */
  const left = Math.max(0, inner.landed - at) / FALL_AGAIN.pace
  const landed = at + (left < FALL_AGAIN.start / 2 ? Math.sqrt(2 * FALL_AGAIN.start * left) : left + FALL_AGAIN.start / 2)
  /** The share of the fall's own pose `seconds` into it. */
  const shareAt = (seconds: number): number => {
    const u = Math.min(1, Math.max(0, (seconds - at) / FALL_AGAIN.blend))
    return u * u * (3 - 2 * u)
  }
  /** The pose at `seconds` before its limbs are folded; answers the clip's time. */
  const blended = (seconds: number, out: Float64Array): number => {
    const t = inner.sample(clock(seconds), out)
    const w = shareAt(seconds)
    if (w < 1) {
      poseSkeleton(skeleton, out, own, false)
      for (let k = 3; k < out.length; k++) out[k] = from[k]! + (out[k]! - from[k]!) * w
      turnPelvis(skeleton, turned, own.orientation, w, out)
    }
    return t
  }
  /** The blend step by step, and how high its hips may be: never higher than before, nor than between where they were and where the fall has them. */
  const plain = Array.from({ length: FOLD.steps + 1 }, () => createPose(skeleton))
  const most = new Float64Array(FOLD.steps).fill(height)
  for (let i = 1; i < FOLD.steps; i++) {
    const seconds = at + (i * FALL_AGAIN.blend) / FOLD.steps
    blended(seconds, plain[i]!)
    // (`own` has the fall's pose alone: how high its hips are on the floor)
    most[i] = Math.min(most[i - 1]!, height + (own.position[p + 1]! - lowestOf(volume, own) - height) * shareAt(seconds))
  }
  plain[0]!.set(from)
  blended(at + FALL_AGAIN.blend, plain[FOLD.steps]!)
  const folds = foldsOf(skeleton, volume, plain, most)
  const motion: FallMotion = {
    duration: inner.duration,
    landed,
    settle: Math.max(at + (inner.settle - at) / FALL_AGAIN.pace + FALL_AGAIN.start / 2, at + FALL_AGAIN.blend),
    progress: (seconds, out) => inner.progress(clock(seconds), out),
    sample(seconds, out) {
      const t = blended(seconds, out)
      folds.lay(seconds - at, out)
      return t
    },
  }
  /** The last frame kept: when, the height of the hips and how fast they went down. */
  const kept = { last: at, y: height, speed: 0 }
  const ahead = { last: at, y: height, speed: 0 }
  const overTheWay = (seconds: number, drawn: PosedSkeleton): void => {
    if (seconds - at >= FALL_AGAIN.blend) return
    place(inner.sample(clock(seconds), sampled))
    shiftBody(volume, drawn, posed.position[p]! - drawn.position[p]!, posed.position[p + 2]! - drawn.position[p + 2]!)
  }
  const raise = (drawn: PosedSkeleton, lift: number): void => {
    if (lift <= 0) return
    for (let j = 0; j < skeleton.count; j++) {
      drawn.position[j * 3 + 1] = drawn.position[j * 3 + 1]! + lift
      drawn.end[j * 3 + 1] = drawn.end[j * 3 + 1]! + lift
    }
    drawn.angles[1] = drawn.angles[1]! + lift
  }
  /** One step of the way down of `hip`, to `seconds`, where the clip has the hips `placed` high: how high they are. */
  const drop = (hip: { last: number; y: number; speed: number }, seconds: number, placed: number): number => {
    // the arms and the knees that held it up fold faster than it falls
    const dt = Math.max(0, seconds - hip.last)
    const falls = hip.y - hip.speed * dt - (GRAVITY * dt * dt) / 2
    const y = Math.max(placed, falls)
    // held, it goes on as fast as a body falling does at the end of the frame, not at its mean
    if (dt > 0) {
      hip.speed = placed < falls ? hip.speed + GRAVITY * dt : Math.max(0, Math.min((hip.y - y) / dt, hip.speed + GRAVITY * dt))
      // (between the pose it comes from and the fall's the legs may straighten: that is no height it falls from, and a body curled up is not hung from it)
      hip.y = Math.min(hip.y, y)
    }
    hip.last = Math.max(hip.last, seconds)
    return y
  }
  /** How high the clip has the hips so many `FORESEEN` after the join: worked out once, the first time each is asked for. */
  const heights: number[] = []
  const heightAt = (step: number): number => {
    let known = heights[step]
    if (known === undefined) {
      const t = motion.sample(at + step * FORESEEN, seen)
      poseSkeleton(skeleton, seen, seenPosed, false)
      placeGroundFrame(volume, fall.animation, t, seenPosed)
      heights[step] = known = seenPosed.position[p + 1]!
    }
    return known
  }
  const seen = createPose(skeleton)
  const seenPosed = createPosedSkeleton(skeleton)
  return {
    motion,
    at,
    hips,
    left: folds.left,
    late: folds.late,
    keep(seconds, drawn) {
      overTheWay(seconds, drawn)
      const placed = drawn.position[p + 1]!
      raise(drawn, drop(kept, seconds, placed) - placed)
    },
    foresee(seconds, drawn) {
      overTheWay(seconds, drawn)
      // step by step: the clip may lift the hips on the way, and they come down again from there
      Object.assign(ahead, kept)
      for (let step = Math.floor((kept.last - at) / FORESEEN) + 1; at + step * FORESEEN < seconds; step++) drop(ahead, at + step * FORESEEN, heightAt(step))
      const placed = drawn.position[p + 1]!
      raise(drawn, drop(ahead, seconds, placed) - placed)
      return ahead.y
    },
  }
}
