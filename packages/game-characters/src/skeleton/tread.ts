import { createPosedSkeleton, poseSkeleton, poseSlot } from './skeleton'
import type { Side } from './joints'
import type { Skeleton } from './skeleton'

/**
 * The legs of a gait told by its feet: the ball of the foot that carries the body stays where it was set down while the body goes over it at one speed, and the other comes forward. Whatever the
 * trunk does (a hunch, a lurch, a hip that drops) is keyed freely: the hip, the knee and the ankle are solved to put the foot there, so nothing it does makes the feet slide. Lengths are shares of
 * the hip height, phases shares of the stride.
 */
export type TreadLeg = {
  /** When the foot is set down, and how long it carries the body. */
  readonly touchdown: number
  readonly duty: number
  /** Where the ball is set down, before the pelvis. */
  readonly ahead: number
  /** How high it goes as it comes forward: next to nothing for a leg that is dragged. */
  readonly lift: number
  /** Degrees the heel is up as the foot leaves the floor, and the toes point down as it comes forward. */
  readonly heelRise: number
  readonly droop: number
  /** A run: share of the floor's speed it leaves and lands with (default 1: it is laid down and taken up as the floor goes), and when in its way forward it is highest (default 0.5). */
  readonly carry?: number
  readonly peak?: number
}
export type Tread = {
  readonly L: TreadLeg
  readonly R: TreadLeg
  /** The way the body goes in a stride. */
  readonly stride: number
  /** How bent the legs that carry it are: the pelvis under the height of a straight leg; and how much it rises over each foot. */
  readonly sink: number
  readonly bob: number
  /** How far the pelvis goes to each side, over the foot that carries it (default 0). */
  readonly sway?: number
  /** The heel comes up as far as the ankle cannot bend under it, the ball of the foot where it is (a run on bent legs); left out, the ankle stays at its end. */
  readonly isHeelFree?: boolean
}

const SIDES: readonly Side[] = ['L', 'R']
const DEG = Math.PI / 180
const ROUNDS = 14
const PROBE = 0.2
/** Share of the stance over which the heel comes up at its end. */
const HEEL_SHARE = 0.35
/** Metres of a full step of the solver, and the pull that keeps each angle near the one before it. */
const DAMPING = 1e-7
/** Metres (a leg a little short of its place misses by less) the foot may miss its place by before the leg is asked from another start, and the starts (hip, knee, ankle, degrees): under the body, folded before it, behind it. */
const MISSED = 0.08
/** Degrees the heel comes up at a time and at the most, and what the foot may be off its place by for it. */
const [HEEL_STEP, HEEL_MOST, HEEL_MISS] = [5, 40, 0.01]
/** Degrees short of its end at which the ankle of a foot in the air is let go of. */
const HEEL_HANGS = 10
const WAYS_IN = [[20, 30, 5], [60, 90, 0], [-5, 50, -10]] as const
const smooth = (x: number): number => x * x * (3 - 2 * x)
const wrap = (x: number): number => ((x % 1) + 1) % 1

/** Where the ball of the foot is at `since` its touchdown (a share of the stride): before the pelvis, over the floor, and the pitch of the foot (degrees, toes down). */
export const treadAt = (leg: TreadLeg, stride: number, since: number): { readonly z: number; readonly up: number; readonly pitch: number } => {
  if (since < leg.duty) {
    const late = Math.max(0, (since / leg.duty - (1 - HEEL_SHARE)) / HEEL_SHARE)
    return { z: leg.ahead - stride * since, up: 0, pitch: leg.heelRise * smooth(late) }
  }
  const s = (since - leg.duty) / (1 - leg.duty)
  const swing = 1 - leg.duty
  // leaves and lands at the speed of the floor: a cubic with those slopes
  const [from, to, slope] = [leg.ahead - stride * leg.duty, leg.ahead, -stride * swing * (leg.carry ?? 1)]
  const h = s * s * (3 - 2 * s)
  const z = from + (to - from) * h + slope * (s * (1 - s) * (1 - s) - s * s * (1 - s))
  const risen = leg.peak === undefined ? s : s ** (Math.log(0.5) / Math.log(leg.peak))
  return { z, up: leg.lift * Math.sin(Math.PI * risen) ** 2, pitch: s < 0.4 ? leg.heelRise + (leg.droop - leg.heelRise) * smooth(s / 0.4) : leg.droop * (1 - smooth((s - 0.4) / 0.6)) }
}

/** Sets the legs of every key of a cycle (`poses`, at `phases` of the stride) to `tread`. The hips' abduction keyed says how wide each foot is set down. */
export const treadLegs = (skeleton: Skeleton, tread: Tread, phases: readonly number[], poses: readonly Float64Array[]): void => {
  const posed = createPosedSkeleton(skeleton)
  const hip = skeleton.measures.hipHeight
  const pelvis = skeleton.index.get('pelvis')! * 3
  const straight = new Float64Array(skeleton.poseSize)
  poseSkeleton(skeleton, straight, posed, false)
  const standing = posed.position[pelvis + 1]! - posed.position[skeleton.index.get('toesL')! * 3 + 1]!
  for (const side of SIDES) {
    const leg = tread[side]
    const joints = ([['hip', 'flexion'], ['knee', 'flexion'], ['ankle', 'dorsiflexion'], ['hip', 'abduction']] as const).map(([joint, axis]) => {
      const id = `${joint}${side}`
      const at = skeleton.index.get(id)!
      const slot = poseSlot(skeleton, id, axis)
      const n = at * 3 + slot - skeleton.slot[at]!
      return { slot, lo: skeleton.min[n]!, hi: skeleton.max[n]! }
    })
    const toes = poseSlot(skeleton, `toes${side}`, 'extension')
    const toesAt = skeleton.index.get(`toes${side}`)!
    const toesEnd = skeleton.max[toesAt * 3 + toes - skeleton.slot[toesAt]!]!
    const ball = toesAt * 3
    const foot = skeleton.index.get(`ankle${side}`)! * 4
    const read = (pose: Float64Array, out: Float64Array): void => {
      poseSkeleton(skeleton, pose, posed, false)
      const [x, y, z, w] = [posed.orientation[foot]!, posed.orientation[foot + 1]!, posed.orientation[foot + 2]!, posed.orientation[foot + 3]!]
      out[0] = posed.position[ball + 2]! - posed.position[pelvis + 2]!
      out[1] = posed.position[pelvis + 1]! - posed.position[ball + 1]!
      // in metres, as the rest: the pitch of the foot times about half its length
      out[2] = 0.1 * Math.asin(Math.max(-1, Math.min(1, 2 * (y * z - w * x))))
      out[3] = posed.position[ball]! - posed.position[pelvis]!
    }
    // the width it is set down at: the mean of the keys'
    let wide = 0
    const now = new Float64Array(4)
    for (const pose of poses) {
      read(pose, now)
      wide += now[3]! / poses.length
    }
    const order = poses.slice(0, -1).map((_, i) => i).sort((a, b) => wrap(phases[a]! - leg.touchdown) - wrap(phases[b]! - leg.touchdown))
    const answer = [20, 25, 5, poses[0]![joints[3]!.slot]!]
    const target = new Float64Array(4)
    const probe = new Float64Array(4)
    for (const i of order) {
      const pose = poses[i]!
      const place = treadAt(leg, tread.stride, wrap(phases[i]! - leg.touchdown))
      // highest over each foot, lowest while both are down
      const mid = Math.cos(4 * Math.PI * (phases[i]! - (tread.L.touchdown + tread.L.duty / 2)))
      target[0] = place.z * hip
      target[1] = standing - (tread.sink + (tread.bob * (1 - mid)) / 2 + place.up) * hip
      target[2] = -0.1 * place.pitch * DEG
      // over the foot that carries it, the pelvis goes to its side: +x is the left
      const over = (tread.sway ?? 0) * hip * Math.cos(2 * Math.PI * (phases[i]! - (tread.L.touchdown + tread.L.duty / 2)))
      pose[0] = over
      target[3] = wide - over
      // the toes stay level under a heel that is up
      pose[toes] = place.pitch
      const solveFrom = (start: readonly number[]): number => {
        joints.forEach(({ slot }, n) => (pose[slot] = start[n]!))
        for (let round = 0; round < ROUNDS; round++) {
          read(pose, now)
          const jacobian = joints.map(({ slot, hi }) => {
            const saved = pose[slot]!
            // a joint at its end is asked the other way: past it the body does not move, and it would never leave there (the walks of the slow dead were drawn and approved with theirs at it)
            const by = tread.isHeelFree && saved + PROBE > hi ? -PROBE : PROBE
            pose[slot] = saved + by
            read(pose, probe)
            pose[slot] = saved
            return Array.from(probe, (value, m) => (value - now[m]!) / by)
          })
          const step = leastSquares(jacobian, Array.from(target, (value, m) => value - now[m]!))
          joints.forEach(({ slot, lo, hi }, n) => (pose[slot] = Math.min(hi, Math.max(lo, pose[slot]! + Math.max(-12, Math.min(12, step[n]!))))))
        }
        read(pose, now)
        return Math.hypot(...target.map((value, m) => value - now[m]!))
      }
      // from where the leg was; caught against the end of a joint it finds no way from there, and the other ways in are tried: the one that puts the foot nearest stays
      let best = solveFrom(answer)
      if (best > MISSED) {
        let kept = joints.map(({ slot }) => pose[slot]!)
        for (const [hipAt, kneeAt, ankleAt] of WAYS_IN) {
          const miss = solveFrom([hipAt, kneeAt, ankleAt, answer[3]!])
          if (miss >= best - MISSED / 2) continue
          best = miss
          kept = joints.map(({ slot }) => pose[slot]!)
        }
        joints.forEach(({ slot }, n) => (pose[slot] = kept[n]!))
      }
      if (tread.isHeelFree) {
        const ankle = joints[2]!
        // under its weight an ankle goes to its end; in the air nothing bends it that far
        const end = ankle.hi - (wrap(phases[i]! - leg.touchdown) > leg.duty ? HEEL_HANGS : 1)
        for (let more = HEEL_STEP; more <= HEEL_MOST && pose[ankle.slot]! > end; more += HEEL_STEP) {
          const kept = joints.map(({ slot }) => pose[slot]!)
          target[2] = -0.1 * (place.pitch + more) * DEG
          pose[toes] = Math.min(toesEnd, place.pitch + more)
          const miss = solveFrom(kept)
          if (miss <= best + HEEL_MISS) continue
          joints.forEach(({ slot }, n) => (pose[slot] = kept[n]!))
          pose[toes] = Math.min(toesEnd, place.pitch + more - HEEL_STEP)
          break
        }
      }
      joints.forEach(({ slot }, n) => (answer[n] = pose[slot]!))
    }
    // in the air nothing holds the foot: the angles go smoothly from key to key there
    const count = poses.length - 1
    const isFree = (i: number): boolean => wrap(phases[((i % count) + count) % count]! - leg.touchdown) > leg.duty
    for (let pass = 0; pass < 2; pass++) {
      for (const slot of [...joints.map((joint) => joint.slot), toes]) {
        const kept = poses.map((pose) => pose[slot]!)
        for (let i = 0; i < count; i++) if (isFree(i) && isFree(i - 1) && isFree(i + 1)) poses[i]![slot] = (kept[(i + count - 1) % count]! + 2 * kept[i]! + kept[(i + 1) % count]!) / 4
      }
    }
    for (const slot of [0, ...joints.map((joint) => joint.slot), toes]) poses[poses.length - 1]![slot] = poses[0]![slot]!
  }
}

/** The damped least-squares step of the four angles (`columns`: what a degree of each does to the four readings). */
const leastSquares = (columns: readonly (readonly number[])[], miss: readonly number[]): number[] => {
  const n = columns.length
  const rows = columns.map((a, i) => [...columns.map((b, j) => a.reduce((sum, value, m) => sum + value * b[m]!, i === j ? DAMPING : 0)), a.reduce((sum, value, m) => sum + value * miss[m]!, 0)])
  for (let c = 0; c < n; c++) {
    let best = c
    for (let r = c + 1; r < n; r++) if (Math.abs(rows[r]![c]!) > Math.abs(rows[best]![c]!)) best = r
    ;[rows[c], rows[best]] = [rows[best]!, rows[c]!]
    for (let r = 0; r < n; r++) {
      if (r === c) continue
      const share = rows[r]![c]! / rows[c]![c]!
      for (let k = c; k <= n; k++) rows[r]![k]! -= share * rows[c]![k]!
    }
  }
  return rows.map((row, i) => row[n]! / row[i]!)
}
