import { crouchLegs } from './stance'
import { createPosedSkeleton, poseSkeleton, poseSlot } from './skeleton'
import type { Skeleton } from './skeleton'

/**
 * Moves of the whole body over the floor that are not a gait cycle: standing down into a crouch and up again, a jump, a landing (owner, 2026-12-17). The keys of the sequence carry the upper body, the arms and the
 * foot's own angles; the legs and the root are solved here for each body, from what the sequence says about its pelvis:
 *
 * - `drop`: how far the pelvis is lowered, as a share of the hip height (`crouchLegs`' `dropOfHipHeight`), and `reach`: how far the ankles are in front of the hips (hips back; negative: hips ahead of the feet).
 *   Knots `[t, value]` joined by a C1 cubic that is flat (zero speed) at every knot, except at the moments of a flight (below).
 * - `anchor`: the feet stay where they stand in the world, so the root moves over them (`start`: where they stand at the first key; `end`: at the last).
 * - `flight`: the body leaves the floor at `takeoff` and meets it again at `touchdown`. In the air the pelvis follows the ballistic parabola of `gravity` (the root height, `pose[1]`, is then the height of the
 *   lowest sole over the floor, and the sequence is posed with `poseSkeleton`'s `'airborne'` floor); the sole is on the floor in every key outside the flight. The take-off speed is whatever carries the pelvis
 *   from where the legs leave it at take-off to where they hold it at touch-down (`takeoffSpeed` fixes it instead, and the height the body starts from follows: a fall). The pelvis then has that speed at both
 *   ends: the drop's slope at take-off is the one that makes the pelvis rise at it (and at touch-down the one that meets it), and the reach's the one that makes the root move at `speed` metres a second.
 */
export type Motion = {
  readonly drop: readonly (readonly [number, number])[]
  readonly reach: readonly (readonly [number, number])[]
  readonly anchor?: 'start' | 'end'
  readonly flight?: Flight
}

export type Flight = {
  /** Seconds of the key at which the soles leave the floor, and of the key at which they meet it again. Both are keys of the sequence; a key twice at the same time (the same pose) lets the speeds differ either side of it. */
  readonly takeoff: number
  readonly touchdown: number
  /** m/s^2 (default 9.81). */
  readonly gravity?: number
  /** The pelvis' upward speed at take-off, m/s (default: whatever reaches the touch-down pose). Zero with `takeoff` 0 is a fall from where the body is let go. */
  readonly takeoffSpeed?: number
  /** The root's speed forward in the air, m/s (default 0). */
  readonly speed?: number
}

/** The gravity of a flight unless it says otherwise, m/s^2: every ballistic phase of the kit's moves (these motions and the obstacle moves' flights) falls by it. */
export const GRAVITY = 9.81

type Slopes = { readonly takeoffIn: number; readonly touchdownOut: number }

/** The value at `t` of the knots' cubic (flat at every knot but the two of the flight, which take the slopes given: the one into the take-off, the one out of the touch-down). */
const through = (knots: readonly (readonly [number, number])[], flight: Flight | undefined, slopes: Slopes, t: number): number => {
  const last = knots.length - 1
  if (t <= knots[0]![0]) return knots[0]![1]
  if (t >= knots[last]![0]) return knots[last]![1]
  let k = 0
  while (t >= knots[k + 1]![0]) k++
  const [t0, v0] = knots[k]!
  const [t1, v1] = knots[k + 1]!
  const m0 = flight && Math.abs(t0 - flight.touchdown) < 1e-9 ? slopes.touchdownOut : 0
  const m1 = flight && Math.abs(t1 - flight.takeoff) < 1e-9 ? slopes.takeoffIn : 0
  const h = t1 - t0
  const u = (t - t0) / h
  const u2 = u * u
  const u3 = u2 * u
  return (2 * u3 - 3 * u2 + 1) * v0 + (u3 - 2 * u2 + u) * h * m0 + (-2 * u3 + 3 * u2) * v1 + (u3 - u2) * h * m1
}

/** Solves the legs and the root of every key of `poses` (at `times`, legs straight as the keys have them) for the body: see `Motion`. */
export const shapeMotion = (skeleton: Skeleton, motion: Motion, times: Float64Array, poses: readonly Float64Array[]): void => {
  const n = poses.length
  const hip = skeleton.measures.hipHeight
  const pelvis = skeleton.index.get('pelvis')!
  const balls = [skeleton.index.get('toesL')!, skeleton.index.get('toesR')!] as const
  const posed = createPosedSkeleton(skeleton)
  const work = new Float64Array(skeleton.poseSize)
  /** The pelvis' height over the lowest sole and the balls of the feet's distance forward of the root (the toes joints: a foot with the heel up turns on them), the pose with its root at the origin. */
  const read = (pose: Float64Array): { height: number; ball: number } => {
    work.set(pose)
    work[0] = 0
    work[1] = 0
    work[2] = 0
    poseSkeleton(skeleton, work, posed, true)
    return { height: posed.position[pelvis * 3 + 1]!, ball: (posed.position[balls[0] * 3 + 2]! + posed.position[balls[1] * 3 + 2]!) / 2 }
  }
  /** The key at `t` seconds: the first of two there (a break of the speed, `Flight`) for the take-off, the last for the touch-down. */
  const keyAt = (t: number, last: boolean): number => {
    const keys = Array.from(times, (time, k) => (Math.abs(time - t) < 1e-9 ? k : -1)).filter((k) => k >= 0)
    if (keys.length === 0) throw new Error(`motion: no key at ${t} s`)
    return last ? keys[keys.length - 1]! : keys[0]!
  }
  const { flight } = motion
  const none: Slopes = { takeoffIn: 0, touchdownOut: 0 }
  let dropSlopes = none
  let reachSlopes = none
  let pelvisAt: (t: number) => number = () => 0
  let kA = -1
  let kB = -1
  // the ankle angle of a key is the foot's pitch in the world (toes up positive): the pelvis' lean pitches the legs, and a foot flat on the floor has the ankle take it back
  const lean = poseSlot(skeleton, 'pelvis', 'flexion')
  const ankleSlots = [poseSlot(skeleton, 'ankleL', 'dorsiflexion'), poseSlot(skeleton, 'ankleR', 'dorsiflexion')] as const
  for (const pose of poses) for (const slot of ankleSlots) pose[slot] = pose[slot]! + pose[lean]!
  const standing = poses.map((pose) => read(pose).height)
  if (flight) {
    kA = keyAt(flight.takeoff, false)
    kB = keyAt(flight.touchdown, true)
    const g = flight.gravity ?? GRAVITY
    const span = flight.touchdown - flight.takeoff
    const heightA = standing[kA]! - through(motion.drop, flight, none, flight.takeoff) * hip
    const heightB = standing[kB]! - through(motion.drop, flight, none, flight.touchdown) * hip
    // the take-off speed that brings the pelvis from where the legs leave it to where they hold it at the touch-down (or the one given, and the pelvis starts from where that speed puts it)
    const up = flight.takeoffSpeed ?? (heightB - heightA) / span + (g * span) / 2
    const start = flight.takeoffSpeed === undefined ? heightA : heightB - up * span + (g * span * span) / 2
    const down = up - g * span
    // the pelvis' height is the straight-legged one less the drop: its slope at the take-off is the speed it must have there (the heel's own rise aside), and likewise at the touch-down
    const rise = (k: number): number => (k > 0 ? (standing[k]! - standing[k - 1]!) / (times[k]! - times[k - 1]!) : 0)
    const fall = (k: number): number => (k < n - 1 ? (standing[k + 1]! - standing[k]!) / (times[k + 1]! - times[k]!) : 0)
    dropSlopes = { takeoffIn: (rise(kA) - up) / hip, touchdownOut: (fall(kB) - down) / hip }
    const speed = flight.speed ?? 0
    reachSlopes = { takeoffIn: -speed / hip, touchdownOut: -speed / hip }
    pelvisAt = (t) => start + up * (t - flight.takeoff) - (g * (t - flight.takeoff) ** 2) / 2
  }
  poses.forEach((pose, k) => {
    const drop = through(motion.drop, flight, dropSlopes, times[k]!)
    const reach = through(motion.reach, flight, reachSlopes, times[k]!)
    // a leg is left straight where the pose asks for none of it (the solver keeps a straight leg a little bent, as a leg at full stretch has no one place for its knee)
    if (Math.abs(drop) > 1e-9 || Math.abs(reach) > 1e-9) crouchLegs(skeleton, { dropOfHipHeight: drop, reachOfHipHeight: reach, stepScale: 1, pitchScale: 1 }, [pose, pose.slice()])
  })
  const state = poses.map((pose) => read(pose))
  // the root: its height is the lowest sole's over the floor (zero in contact), the pelvis on the parabola in the air; the feet stay where they stand, the root moving over them
  const airborne = (k: number): boolean => !!flight && (times[k]! > flight.takeoff + 1e-9 || (flight.takeoffSpeed !== undefined && times[k]! >= flight.takeoff - 1e-9)) && times[k]! < flight.touchdown - 1e-9
  const anchor = motion.anchor === 'end' ? state[n - 1]!.ball : state[0]!.ball
  const speed = flight?.speed ?? 0
  const takeoffZ = flight ? state[0]!.ball - state[kA]!.ball : 0
  const touchdownZ = flight ? takeoffZ + speed * (flight.touchdown - flight.takeoff) : 0
  poses.forEach((pose, k) => {
    const t = times[k]!
    pose[0] = 0
    pose[1] = airborne(k) ? Math.max(0, pelvisAt(t) - state[k]!.height) : 0
    if (!flight || t <= flight.takeoff + 1e-9) pose[2] = anchor - state[k]!.ball
    else if (t < flight.touchdown - 1e-9) pose[2] = takeoffZ + speed * (t - flight.takeoff)
    else pose[2] = touchdownZ + state[kB]!.ball - state[k]!.ball
  })
}
