import { groundOf } from './ground/clips'
import { ELEMENT_STRIDE, lowestOf, lowestPointOf, partIndex } from './ground/volume'
import type { GroundPart, GroundVolume } from './ground/volume'
import { limitsOf, turnBody } from './pose-mix'
import type { MixablePose } from './pose-mix'
import { createPose, createPosedSkeleton, poseSkeleton, poseSlot } from './skeleton'
import type { PosedSkeleton, Skeleton } from './skeleton'

/**
 * Limbs kept out of a wall the body goes over: each with the flesh it has round its bone, turned at its own joints until it lies on the wall instead of in it. The body stays where the movement has it.
 */

/** A wall across the way (z): its middle is `along` metres behind the body's place, `half` of its thickness, and how high it is. */
export type WallAcross = { readonly along: number; readonly half: number; readonly height: number }
/** Half of how thick a wall is that the dead go up and over (m): what every clip at a wall keeps its limbs out of. */
export const WALL_HALF = 0.122

/** A stretch of a limb and its flesh at either end, metres (the rings of `groundVolumeOf` on an adult, and what it wears: a boot, a trouser leg). */
type Stretch = readonly [from: string, to: string, atFrom: number, atTo: number]
const LEG: readonly Stretch[] = [['hip', 'knee', 0.095, 0.066], ['knee', 'ankle', 0.066, 0.052], ['ankle', 'toes', 0.052, 0.034]]
const ARM: readonly Stretch[] = [['shoulder', 'elbow', 0.052, 0.045], ['elbow', 'wrist', 0.045, 0.03], ['wrist', 'middleDIP', 0.03, 0.016]]
/** What gives way, and how readily. */
const LIMBS = [
  { stretches: LEG, joints: [['hip', 'flexion', 1], ['hip', 'abduction', 0.5], ['knee', 'flexion', 1], ['ankle', 'dorsiflexion', 0.6]] },
  { stretches: ARM, joints: [['shoulder', 'flexion', 1], ['shoulder', 'abduction', 0.7], ['elbow', 'flexion', 1], ['wrist', 'flexion', 0.5]] },
] as const
export const WALL_LIMBS = LIMBS.map(({ stretches }) => stretches)

/** Points looked at along a stretch. */
const LOOKS = 9
/** Rounds of turning and evening, looks at a frame in each, and frames to either side a turn is spread over: a limb is lifted ahead of the wall, not at it. */
const [ROUNDS, TRIES, SPREAD] = [10, 5, 7]
/** Degrees a joint turns at most in a look. */
const STRIDE = 9
/** Rounds of reaching ahead after them, and degrees a joint may be turned more in a frame than in the one beside it: each frame looked at alone, a limb goes past the face in one and over the top in the next. */
const [REACHES, HASTE] = [8, 4]

/** How deep the point (y, z) of a limb of `flesh` is in the wall, metres: the shortest way out of it, over the top or past a face. 0 outside. */
export const depthInWall = (y: number, z: number, flesh: number, wall: WallAcross): number => {
  const over = wall.height + flesh - y
  const past = wall.half + flesh - Math.abs(z + wall.along)
  return over <= 0 || past <= 0 ? 0 : Math.min(over, past)
}

/** What of a body lies on the top of a wall it goes over, each from one end to the other: the trunk, then each thigh. */
const LIES: readonly (readonly GroundPart[])[] = [['pelvis', 'trunk'], ['thighL', 'kneeL'], ['thighR', 'kneeR']]
/** Points looked at across the top. */
const ACROSS = 20

/** How far the posed body is over the top of `wall`, metres, by its flesh (of `lies`: how many of `LIES`): less than 0 when it is in it, Infinity when none of it is over the top. */
export const overTopOf = (volume: GroundVolume, posed: Pick<PosedSkeleton, 'position' | 'orientation'>, wall: WallAcross, lies = LIES.length): number => {
  let least = Infinity
  for (const parts of LIES.slice(0, lies)) {
    const known = new Set(parts.map(partIndex))
    const lows: (readonly [y: number, z: number])[] = []
    const point = new Float64Array(3)
    for (let e = 0; e < volume.count; e++) {
      if (!known.has(volume.elements[e * ELEMENT_STRIDE + ELEMENT_STRIDE - 1]!)) continue
      lowestPointOf(volume, posed, e, point, 0)
      lows.push([point[1]!, point[2]! + wall.along])
    }
    lows.sort((a, b) => a[1] - b[1])
    for (let n = 0; n <= ACROSS; n++) {
      const z = wall.half * ((2 * n) / ACROSS - 1)
      const next = lows.findIndex((low) => low[1] >= z)
      if (next <= 0) continue
      const [a, b] = [lows[next - 1]!, lows[next]!]
      least = Math.min(least, a[0] + ((b[0] - a[0]) * (z - a[1])) / Math.max(1e-6, b[1] - a[1]) - wall.height)
    }
  }
  return least
}

/** Turns the frames beside one that is turned most by `slot` nearly as much, so that it is on its way before it and back after it: no frame is turned less. The ends stay as they are. */
const reachAhead = (turns: readonly Float64Array[], slot: number): void => {
  const last = turns.length - 1
  const follow = (k: number, beside: number): void => {
    const [own, other] = [turns[k]![slot]!, turns[beside]![slot]!]
    if (Math.abs(other) - HASTE > Math.abs(own) || (own * other < 0 && Math.abs(other) > Math.abs(own))) turns[k]![slot] = Math.sign(other) * Math.max(0, Math.abs(other) - HASTE)
  }
  for (let k = 1; k < last; k++) follow(k, k - 1)
  for (let k = last - 1; k > 0; k--) follow(k, k + 1)
}

/** Turns the limbs of `frames`, one movement, out of the wall each has at that moment (`wallAt`). In place. */
export const keepOffWall = (skeleton: Skeleton, frames: readonly MixablePose[], wallAt: (k: number) => WallAcross): void => {
  const { min, max } = limitsOf(skeleton)
  const posed = createPosedSkeleton(skeleton)
  const angles = createPose(skeleton)
  const walls = frames.map((_, k) => wallAt(k))
  const build = (frame: MixablePose): void => {
    poseSkeleton(skeleton, angles, posed, false)
    const [q, p] = [frame.orientation, frame.position]
    turnBody(posed, skeleton.count, q[0]!, q[1]!, q[2]!, q[3]!, p[0]!, p[1]!, p[2]!)
  }
  const load = (frame: MixablePose, turned: Float64Array): void => {
    for (let slot = 0; slot < angles.length; slot++) angles[slot] = frame.angles[slot]! + turned[slot]!
    for (let slot = 0; slot < 3; slot++) angles[slot] = 0
    for (let n = 0; n < skeleton.slotCount[0]!; n++) angles[skeleton.slot[0]! + n] = 0
    build(frame)
  }
  const turns = frames.map(() => createPose(skeleton))
  const limbs = (['L', 'R'] as const).flatMap((side) => LIMBS.map(({ stretches, joints }) => ({
    stretches: stretches.map(([from, to, a, b]) => [skeleton.index.get(from + side)! * 3, skeleton.index.get(to + side)! * 3, a, b] as const),
    slots: joints.map(([joint, axis]) => poseSlot(skeleton, joint + side, axis)),
    gives: joints.map(([, , gives]) => gives as number),
    slope: new Float64Array(joints.length),
  })))
  /** How much of the limb is in the wall: the depths of its points, summed as squares. */
  const inside = (limb: (typeof limbs)[number], wall: WallAcross): number => {
    let sum = 0
    const at = posed.position
    for (const [a, b, atFrom, atTo] of limb.stretches) for (let n = 0; n <= LOOKS; n++) {
      const share = n / LOOKS
      sum += depthInWall(at[a + 1]! + (at[b + 1]! - at[a + 1]!) * share, at[a + 2]! + (at[b + 2]! - at[a + 2]!) * share, atFrom + (atTo - atFrom) * share, wall) ** 2
    }
    return sum
  }
  for (let round = 0; round < ROUNDS + REACHES; round++) {
    frames.forEach((frame, k) => {
      const turned = turns[k]!
      load(frame, turned)
      for (const limb of limbs) for (let look = 0; look < TRIES; look++) {
        const sum = inside(limb, walls[k]!)
        if (sum < 1e-8) break
        let steep = 1e-9
        limb.slots.forEach((slot, n) => {
          const was = angles[slot]!
          const way = was + 1 > max[slot]! ? -1 : 1
          angles[slot] = was + way
          build(frame)
          limb.slope[n] = ((inside(limb, walls[k]!) - sum) / way) * limb.gives[n]!
          angles[slot] = was
          steep += limb.slope[n]! ** 2
        })
        limb.slots.forEach((slot, n) => {
          const turn = Math.min(STRIDE, Math.max(-STRIDE, (-sum * limb.slope[n]! * limb.gives[n]!) / steep))
          const to = Math.min(Math.max(max[slot]!, angles[slot]!), Math.max(Math.min(min[slot]!, angles[slot]!), angles[slot]! + turn))
          turned[slot] = turned[slot]! + to - angles[slot]!
          angles[slot] = to
        })
        build(frame)
      }
    })
    // the last look is not evened: what is out stays out
    if (round === ROUNDS + REACHES - 1) break
    if (round >= ROUNDS - 1) {
      for (const { slots } of limbs) for (const slot of slots) reachAhead(turns, slot)
      continue
    }
    const was = turns.map((turned) => Float64Array.from(turned))
    turns.forEach((turned, k) => {
      // the ends of the movement stay as they are
      const wide = Math.min(SPREAD, k, turns.length - 1 - k)
      for (const { slots } of limbs) for (const slot of slots) {
        let [sum, weights] = [0, 0]
        for (let n = k - wide; n <= k + wide; n++) {
          const weight = 1 + Math.cos((Math.PI * (n - k)) / (wide + 1))
          sum += was[n]![slot]! * weight
          weights += weight
        }
        turned[slot] = sum / weights
      }
    })
  }
  frames.forEach((frame, k) => {
    if (turns[k]!.every((turn) => turn === 0)) return
    load(frame, turns[k]!)
    frame.position.set(posed.position)
    frame.orientation.set(posed.orientation)
    for (const { slots } of limbs) for (const slot of slots) frame.angles[slot] = angles[slot]!
    // a limb taken off the wall may have been the lowest of it: what mixes it with another pose goes by that
    frame.low = lowestOf(groundOf(skeleton).volume, posed)
  })
}
