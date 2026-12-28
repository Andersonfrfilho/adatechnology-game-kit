import type { CompiledSequence } from './demo-sequences'
import type { FallMotion } from './fall-motion'
import { fallMotionOf } from './falls'
import type { FallCause, FallPlan } from './falls'
import { groundOf, placeGroundFrame } from './ground/clips'
import type { GroundAnimation } from './ground/clips'
import { shiftBody } from './ground/volume'
import { createPose, createPosedSkeleton, poseSkeleton } from './skeleton'
import type { PosedSkeleton, Skeleton } from './skeleton'

/**
 * A body struck while it gets up (owner, 2026-12-23: "quando a pessoa está subindo ele não tem interação com golpes"): with the hips still low it goes back down by the fall of what struck it (`fallOf`), joined at
 * the height its hips are at and blended from the pose it has, so nothing jumps; with the hips up it answers as a body on its feet.
 */

/**
 * CHOSEN: the share of the standing height of the hips from which a body getting up counts as on its feet (on the hands and knees, on one knee and in the squat they are under it, in the last push up over it); the
 * seconds the fall takes to come to its own speed (joined at full speed the body left the fist that struck it in a frame); the seconds its pose takes to go into the fall's (over less the way to that pose added to the fall's own turn: a hip went faster than in the fall taken standing); how upright (the cosine) the pelvis is, and over which share of its standing height, while the blow alone says which way the body goes down; the instants of a fall looked at to join it.
 */
export const FALL_AGAIN = { stands: 0.75, start: 0.25, blend: 0.7, upright: 0.6, seated: 0.35, samples: 48 } as const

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
  /** When its clock is at the pelvis' landing: from then on the body is down (at once where it was past it already). */
  const left = Math.max(0, inner.landed - at)
  const landed = at + (left < FALL_AGAIN.start / 2 ? Math.sqrt(2 * FALL_AGAIN.start * left) : left + FALL_AGAIN.start / 2)
  const motion: FallMotion = {
    duration: inner.duration,
    landed,
    settle: Math.max(inner.settle + FALL_AGAIN.start / 2, at + FALL_AGAIN.blend),
    progress: (seconds, out) => inner.progress(clock(seconds), out),
    sample(seconds, out) {
      const t = inner.sample(clock(seconds), out)
      const u = Math.min(1, Math.max(0, (seconds - at) / FALL_AGAIN.blend))
      const w = u * u * (3 - 2 * u)
      if (w < 1) {
        poseSkeleton(skeleton, out, own, false)
        for (let k = 3; k < out.length; k++) out[k] = from[k]! + (out[k]! - from[k]!) * w
        turnPelvis(skeleton, turned, own.orientation, w, out)
      }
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
