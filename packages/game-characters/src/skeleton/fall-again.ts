import type { CompiledSequence } from './demo-sequences'
import type { FallMotion } from './fall-motion'
import { fallMotionOf } from './falls'
import type { FallCause, FallPlan } from './falls'
import { groundOf, placeGroundFrame } from './ground/clips'
import type { GroundAnimation } from './ground/clips'
import { ELEMENT_STRIDE, lowsInto, shiftBody } from './ground/volume'
import type { GroundVolume } from './ground/volume'
import { createPose, createPosedSkeleton, poseJoints, poseSkeleton } from './skeleton'
import type { PosedSkeleton, Skeleton } from './skeleton'

/**
 * A body struck while it gets up (owner, 2026-12-23: "quando a pessoa está subindo ele não tem interação com golpes"): with the hips still low it goes back down by the fall of what struck it (`fallOf`), joined at
 * the height its hips are at and blended from the pose it has, so nothing jumps; with the hips up it answers as a body on its feet.
 */

/**
 * CHOSEN: the share of the standing height of the hips from which a body getting up counts as on its feet (on the hands and knees, on one knee and in the squat they are under it, in the last push up over it); the
 * seconds the fall takes to come to its own speed (joined at full speed the body left the fist that struck it in a frame); the seconds its pose takes to go into the fall's (over less the way to that pose added to the fall's own turn: a hip went faster than in the fall taken standing); how upright (the cosine) the pelvis is, and over which share of its standing height, while the blow alone says which way the body goes down; the instants of a fall looked at to join it.
 */
export const FALL_AGAIN = { stands: 0.75, start: 0.25, blend: 0.6, upright: 0.6, seated: 0.35, samples: 48 } as const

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

/** The joints of each limb that keep it off the floor under the hips: the ones that move, then the ones that go with them. */
const LIMBS = [['hipL', 'kneeL', 'ankleL', 'toesL'], ['hipR', 'kneeR', 'ankleR', 'toesR'], ['shoulderL', 'elbowL', 'forearmL', 'wristL'], ['shoulderR', 'elbowR', 'forearmR', 'wristR']] as const
/** CHOSEN: how the limbs are folded: the goes at it, the most an angle moves in one (degrees), what the slope is damped by (metres a degree), how deep is left (metres), the step the slopes are read with (degrees). */
const FOLD = { goes: 24, most: 6, damp: 0.0008, left: 0.002, step: 0.5 } as const

/**
 * Folds the legs and the arms of a pose until the hips can be as low as asked. Blended by its angles, a leg going from under the body to along the floor unfolds while it still points down, and stood the hips up on it by
 * 20 to 45 cm: a body falling folds instead.
 */
const createLimbFold = (skeleton: Skeleton, volume: GroundVolume): { readonly limbs: readonly (readonly number[])[]; fold(pose: Float64Array, height: number): void; /** How deep in the floor limb `n` of the pose is with its hips at `height`, metres. */ deepOf(n: number, pose: Float64Array, height: number): number } => {
  const posed = createPosedSkeleton(skeleton)
  const lows = new Float64Array(volume.count)
  const pelvis = skeleton.index.get('pelvis')! * 3 + 1
  const limbs = LIMBS.map((names) => {
    const joints = Int32Array.from(names, (name) => skeleton.index.get(name)!)
    const slots = [...joints.subarray(0, 2)].flatMap((j) => Array.from({ length: skeleton.slotCount[j]! }, (_, k) => ({ slot: skeleton.slot[j]! + k, min: skeleton.min[j * 3 + k]!, max: skeleton.max[j * 3 + k]! })))
    const elements = Int32Array.from(Array.from({ length: volume.count }, (_, e) => e).filter((e) => joints.includes(volume.elements[e * ELEMENT_STRIDE]!)))
    return { joints, slots, elements, one: elements.slice(0, 1), slopes: new Float64Array(slots.length) }
  })
  /** The lowest element of a limb as it is posed. */
  const lowestIn = (elements: Int32Array): number => {
    lowsInto(volume, posed, elements, lows)
    let lowest = elements[0]!
    for (let k = 1; k < elements.length; k++) if (lows[elements[k]!]! < lows[lowest]!) lowest = elements[k]!
    return lowest
  }
  const floorOf = (pose: Float64Array, height: number): number => {
    poseSkeleton(skeleton, pose, posed, false)
    return posed.position[pelvis]! - height
  }
  const fold = (pose: Float64Array, height: number): void => {
    const floor = floorOf(pose, height)
    for (const { joints, slots, elements, one, slopes } of limbs) {
      for (let go = 0; go < FOLD.goes; go++) {
        const lowest = lowestIn(elements)
        const deep = floor - lows[lowest]!
        if (deep < FOLD.left) break
        const was = lows[lowest]!
        one[0] = lowest
        let size = FOLD.damp * FOLD.damp
        for (let n = 0; n < slots.length; n++) {
          const { slot, min, max } = slots[n]!
          const angle = pose[slot]!
          pose[slot] = angle + FOLD.step
          poseJoints(skeleton, pose, posed, joints, 0, joints.length)
          lowsInto(volume, posed, one, lows)
          pose[slot] = angle
          const slope = (lows[lowest]! - was) / FOLD.step
          // at the end of its range it goes no farther
          slopes[n] = (slope > 0 && angle >= max) || (slope < 0 && angle <= min) ? 0 : slope
          size += slopes[n]! * slopes[n]!
        }
        for (let n = 0; n < slots.length; n++) {
          const { slot, min, max } = slots[n]!
          const by = Math.max(-FOLD.most, Math.min(FOLD.most, (slopes[n]! * deep) / size))
          pose[slot] = by > 0 ? Math.max(pose[slot]!, Math.min(max, pose[slot]! + by)) : Math.min(pose[slot]!, Math.max(min, pose[slot]! + by))
        }
        poseJoints(skeleton, pose, posed, joints, 0, joints.length)
      }
    }
  }
  const deepOf = (n: number, pose: Float64Array, height: number): number => {
    const floor = floorOf(pose, height)
    return Math.max(0, floor - lows[lowestIn(limbs[n]!.elements)]!)
  }
  return { limbs: limbs.map(({ slots }) => slots.map(({ slot }) => slot)), fold, deepOf }
}

/** CHOSEN: the steps of the blend the folding is worked out at, how many times over (evened, it lets the limbs into the floor again), the share of it kept from a step to the next, over how many steps to each side it is evened, and over how many it comes in and goes. */
const FOLDS = { steps: 18, passes: 6, keep: 0.8, even: 3, ends: 3 } as const
/** What the limbs of the blended pose (`poseAt`, which answers how high its hips may be) are folded by, worked out all along the blend from a step to the next and evened, so no limb changes its mind in a frame: adds it to a pose. */
const foldsOf = (skeleton: Skeleton, volume: GroundVolume, height: number, poseAt: (seconds: number, out: Float64Array) => number): ((seconds: number, pose: Float64Array) => void) => {
  const { limbs, fold, deepOf } = createLimbFold(skeleton, volume)
  const step = FALL_AGAIN.blend / FOLDS.steps
  const plain = Array.from({ length: FOLDS.steps + 1 }, () => createPose(skeleton))
  const size = plain[0]!.length
  const most = new Float64Array(FOLDS.steps + 1).fill(height)
  for (let i = 1; i <= FOLDS.steps; i++) most[i] = Math.min(most[i - 1]!, poseAt(i * step, plain[i]!))
  const pose = createPose(skeleton)
  /** The folding worked out from one end of the blend to the other, and evened. */
  const folded = (first: number, way: 1 | -1): Float64Array => {
    const by = new Float64Array(size * (FOLDS.steps + 1))
    const even = new Float64Array(by.length)
    for (let pass = 0; pass < FOLDS.passes; pass++) {
      for (let i = first; i > 0 && i < FOLDS.steps; i += way) {
        for (let k = 0; k < size; k++) pose[k] = plain[i]![k]! + (pass > 0 ? even[i * size + k]! : by[(i - way) * size + k]! * FOLDS.keep)
        fold(pose, most[i]!)
        for (let k = 3; k < size; k++) by[i * size + k] = pose[k]! - plain[i]![k]!
      }
      for (let i = 1; i < FOLDS.steps; i++) {
        // as many steps to each side, fewer by the ends: none is folded at them
        const wide = Math.min(FOLDS.even, i, FOLDS.steps - i)
        for (let k = 3; k < size; k++) {
          let sum = 0
          for (let n = -wide; n <= wide; n++) sum += by[(i + n) * size + k]! * (wide + 1 - Math.abs(n))
          even[i * size + k] = (sum / (wide + 1) ** 2) * Math.min(1, i / FOLDS.ends, (FOLDS.steps - i) / FOLDS.ends)
        }
      }
    }
    return even
  }
  // a leg folded under the body from one end may be on the wrong side of it at the other: each limb takes the way that keeps it the more off the floor
  const even = folded(1, 1)
  const back = folded(FOLDS.steps - 1, -1)
  const deepIn = (folds: Float64Array, n: number): number => {
    let deep = 0
    for (let i = 1; i < FOLDS.steps; i++) {
      for (let k = 0; k < size; k++) pose[k] = plain[i]![k]! + folds[i * size + k]!
      deep += deepOf(n, pose, most[i]!)
    }
    return deep
  }
  limbs.forEach((slots, n) => {
    if (deepIn(back, n) < deepIn(even, n)) for (let i = 1; i < FOLDS.steps; i++) for (const slot of slots) even[i * size + slot] = back[i * size + slot]!
  })
  return (seconds, out) => {
    const x = seconds / step
    if (x <= 0 || x >= FOLDS.steps) return
    const i = Math.floor(x)
    for (let k = 3; k < size; k++) out[k] = out[k]! + even[i * size + k]! * (1 - x + i) + even[(i + 1) * size + k]! * (x - i)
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
export type FallAgain = { readonly motion: FallMotion; readonly at: number; readonly hips: readonly [number, number]; keep(seconds: number, posed: PosedSkeleton): void; /** What `keep` will do to the frame placed `posed` at `seconds`, still to come: it goes on falling from the last one kept. Nothing is kept by it. Answers the height of the hips that would be kept. */ foresee(seconds: number, posed: PosedSkeleton): number }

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
    return at + (t < FALL_AGAIN.start ? (t * t) / (2 * FALL_AGAIN.start) : t - FALL_AGAIN.start / 2)
  }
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
  const folds = foldsOf(skeleton, volume, height, (seconds, out) => {
    place(inner.sample(clock(at + seconds), sampled))
    blended(at + seconds, out)
    return height + (posed.position[p + 1]! - height) * shareAt(at + seconds)
  })
  const motion: FallMotion = {
    duration: inner.duration,
    settle: Math.max(inner.settle + FALL_AGAIN.start / 2, at + FALL_AGAIN.blend),
    progress: (seconds, out) => inner.progress(clock(seconds), out),
    sample(seconds, out) {
      const t = blended(seconds, out)
      folds(seconds - at, out)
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
