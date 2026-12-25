import type { AimBody, AimRegion } from './aim-region'
import type { BodySkin } from './body-skin'
import { EMPTY_HAND_ULNAR, steadyWrist } from './empty-hand'
import { palmOfWrist } from './hand-grip'
import { createReachSolver } from './interaction/reach'
import type { ReachPoint } from './interaction/reach'
import type { Side } from './joints'
import type { KickerFrame } from './planted-kick'
import { createPose, poseSlot } from './skeleton'
import type { PosedSkeleton, Skeleton } from './skeleton'

/**
 * A shove with both palms on the part of the body it is aimed at (owner, 2026-12-22: "socos por região, chutes e todos golpes manuais"): the shoulders, the chest or the belly, or the back at the same heights
 * when the body has its back turned. The trunk leans and the arms go until each palm is flat on the skin; the legs stay as the clip has them. What is laid on the pose is the difference from the clip's own
 * contact by the weight of the moment, so the clip's timing and its way stay.
 */
export type PushPlace = 'shoulders' | 'chest' | 'belly'

/** The regions the aim picks a shove's place among; an aim elsewhere (the head, a leg) goes to the nearest of them. */
export const PUSH_REGIONS: readonly AimRegion[] = ['upperArmL', 'upperArmR', 'chest', 'ribsL', 'ribsR', 'stomach', 'pelvis']
export const pushPlaceOf = (region: AimRegion): PushPlace => (region === 'upperArmL' || region === 'upperArmR' ? 'shoulders' : region === 'stomach' || region === 'pelvis' ? 'belly' : 'chest')

/** How far to each side of the middle the palms land, as a share of half the breadth of the shoulders (shoulder joint to shoulder joint), and of the way from the hips up to the shoulders how high. All CHOSEN. */
export const PUSH_PLACES: Readonly<Record<PushPlace, { readonly across: number; readonly height: number }>> = {
  shoulders: { across: 0.82, height: 0.94 },
  chest: { across: 0.5, height: 0.74 },
  belly: { across: 0.45, height: 0.38 },
}

/** How the posture of the contact is found. All CHOSEN. */
export type PalmPushConfig = {
  /** The steps of the solve as the shove begins, and each frame it is followed. */
  readonly planSteps: number
  readonly frameSteps: number
  /** How much the turn of the hand counts against the place of the palm: flat on the skin, the fingers up. */
  readonly flat: number
  readonly upright: number
  /** What is left between the palm and the skin, metres. */
  readonly skin: number
}
export const PALM_PUSH_DEFAULTS: PalmPushConfig = { planSteps: 24, frameSteps: 6, flat: 0.2, upright: 0.06, skin: 0.002 }

export type PalmPush = {
  /** A shove starts: `contactPose` is its clip's whole pose at the contact (copied). */
  begin(contactPose: Float64Array): void
  /**
   * How far the farther palm stays from `place` of `other` (its `skin` read by the caller), the body that shoves standing at `frame` as at the contact (metres): the posture found, some milliseconds. `keep`
   * makes it the shove's.
   */
  attempt(place: PushPlace, other: AimBody, skin: BodySkin, frame: KickerFrame): number
  keep(): void
  /**
   * Takes the shove of `pose` to `place` of `other` (its `skin` read by the caller) by `weight` (0 the clip's, 1 the palms on it), the body that shoves standing at `frame`. `follow` false (after the contact)
   * goes back from the posture it had. Answers how far the farther palm is from where it was asked to be (metres).
   */
  lay(pose: Float64Array, place: PushPlace, other: AimBody, skin: BodySkin, frame: KickerFrame, weight: number, follow?: boolean): number
  /** The middle of the palm's skin of `side` on the body posed as `posed` (its own frame), into `out`. */
  palmAt(posed: PosedSkeleton, side: Side, out: Float64Array): void
}

const SIDES = ['L', 'R'] as const
/** The points of a hand the solve reads: the palm's skin, one behind it (the palm flat), one toward the fingers (the hand upright), and the ones only kept out of the other body. */
const PER_HAND = 7
/** From the palm to the point behind it, metres. */
const BEHIND = 0.1
/** The search for the skin ahead of a palm: from this far before the middle of the other body to this far past it, and how near counts as on it (metres). */
const BEFORE = 0.5
const PAST = 0.15
const TOUCH = 5e-4
/** With no skin ahead the palm goes in toward the middle by this share, this many times. */
const INWARD = 0.6
const TRIES = 5
/** A posture this near is taken as it is (metres). */
const ENOUGH = 0.008
/** The elbows bent back, to look for a posture from (degrees). */
const FOLDED: Readonly<Record<string, number>> = { 'shoulder.flexion': 10, 'shoulder.abduction': 35, 'elbow.flexion': 125, 'wrist.flexion': -60 }

export const createPalmPush = (skeleton: Skeleton, config: PalmPushConfig = PALM_PUSH_DEFAULTS): PalmPush => {
  const reference = (id: string): readonly [number, number, number] => {
    const j = skeleton.index.get(id)! * 3
    return [skeleton.reference[j]!, skeleton.reference[j + 1]!, skeleton.reference[j + 2]!]
  }
  const half = skeleton.measures.sections.hand.thickness / 2
  // in the reference pose the arms hang with the palms to the thighs
  const pointsOf = (side: Side): readonly ReachPoint[] => {
    const wrist = reference(`wrist${side}`)
    const inward = side === 'L' ? -1 : 1
    const palm = palmOfWrist(skeleton, side)
    const at = (x: number, y: number): ReachPoint => ({ joint: `wrist${side}`, at: [wrist[0] + inward * x, wrist[1] - y, wrist[2]] })
    return [at(half, palm), at(half - BEHIND, palm), at(half, 2 * palm), { joint: `middleDIP${side}`, at: reference(`middleDIP${side}`) }, { joint: `wrist${side}`, at: wrist }, { joint: `elbow${side}`, at: reference(`elbow${side}`) }, { joint: `indexMCP${side}`, at: reference(`indexMCP${side}`) }]
  }
  const points = SIDES.flatMap(pointsOf)
  const radii = [half, half, half, skeleton.measures.sections.hand.fingerBreadth / 2, half, half * 2, half]
  const names = [
    ...['lumbar.flexion', 'lumbar.twist', 'thoracic.flexion', 'thoracic.twist'],
    ...SIDES.flatMap((side) => [`clavicle${side}.protraction`, `shoulder${side}.flexion`, `shoulder${side}.abduction`, `shoulder${side}.internalRotation`, `elbow${side}.flexion`, `forearm${side}.pronation`, `wrist${side}.flexion`, `wrist${side}.radialDeviation`]),
  ]
  const solver = createReachSolver(steadyWrist(skeleton, EMPTY_HAND_ULNAR), names, points, SIDES.flatMap((_, k) => [3, 4, 5, 6].map((n) => k * PER_HAND + n)))
  const { slots } = solver
  const weights = Float64Array.from(points, (_, k) => [1, config.flat, config.upright, 0, 0, 0, 0][k % PER_HAND]!)
  const targets = new Float64Array(points.length * 3)
  const placed = new Float64Array(points.length * 3)
  const clip = createPose(skeleton)
  const goal = createPose(skeleton)
  const trial = createPose(skeleton)
  const best = createPose(skeleton)
  const free = weights.map((w, k) => (k % PER_HAND === 0 ? w : 0))
  let volume: BodySkin | null = null
  let c = 1, s = 0, fx = 0, fy = 0, fz = 0
  const distance = (x: number, y: number, z: number): number => volume!.distance(fx + x * c + z * s, fy + y, fz - x * s + z * c)
  const depthOf = (x: number, y: number, z: number, point: number): number => Math.max(0, radii[point % PER_HAND]! - distance(x, y, z))
  const middle = new Float64Array(9)

  /** The middle of the hips and of the shoulders of `other` in the frame of who shoves, and the way across its shoulders. */
  const readTrunk = (other: AimBody): void => {
    const p = other.posed.position
    const oc = Math.cos(other.frame.yaw), os = Math.sin(other.frame.yaw)
    const write = (l: number, r: number, wl: number, wr: number, at: number): void => {
      const x = p[l]! * wl + p[r]! * wr, y = p[l + 1]! * wl + p[r + 1]! * wr, z = p[l + 2]! * wl + p[r + 2]! * wr
      // a place (the weights add up to 1) is moved with the body, a way (to 0) only turned
      const share = wl + wr
      const wx = x * oc + z * os + (other.frame.x - fx) * share, wz = -x * os + z * oc + (other.frame.z - fz) * share
      middle[at] = wx * c - wz * s
      middle[at + 1] = y + (other.frame.y - fy) * share
      middle[at + 2] = wx * s + wz * c
    }
    const j = (id: string): number => other.skeleton.index.get(id)! * 3
    write(j('hipL'), j('hipR'), 0.5, 0.5, 0)
    write(j('shoulderL'), j('shoulderR'), 0.5, 0.5, 3)
    write(j('shoulderL'), j('shoulderR'), 0.5, -0.5, 6)
  }
  /** Where each palm goes on `place`: straight ahead of who shoves, on each side of the middle of the other body, the skin that is met there. */
  const readTargets = (place: PushPlace): void => {
    const { across, height } = PUSH_PLACES[place]
    const [x, y, z] = [0, 1, 2].map((k) => middle[k]! + (middle[3 + k]! - middle[k]!) * height) as [number, number, number]
    const far = Math.hypot(x, z) || 1
    const dx = x / far, dz = z / far
    // the breadth it shows: all of it from the front, its depth from the side
    const breadth = Math.max(Math.abs(middle[6]! * dz - middle[8]! * dx), 0.45 * Math.hypot(middle[6]!, middle[8]!))
    SIDES.forEach((side, k) => {
      let off = (side === 'L' ? 1 : -1) * across * breadth
      for (let turn = 0; turn < TRIES; turn++, off *= INWARD) {
        const sx = x + dz * off, sz = z - dx * off
        let along = -Math.min(BEFORE, far)
        let d = Infinity
        while (along < PAST && d > TOUCH) {
          d = distance(sx + dx * along, y, sz + dz * along)
          along += Math.max(d, TOUCH)
        }
        if (d > TOUCH && turn < TRIES - 1) continue
        const px = sx + dx * along, pz = sz + dz * along
        const e = 0.004
        let nx = distance(px + e, y, pz) - distance(px - e, y, pz), ny = distance(px, y + e, pz) - distance(px, y - e, pz), nz = distance(px, y, pz + e) - distance(px, y, pz - e)
        const length = Math.hypot(nx, ny, nz) || 1
        nx /= length
        ny /= length
        nz /= length
        const o = k * PER_HAND * 3
        const palm = palmOfWrist(skeleton, side)
        const at = [px + nx * config.skin, y + ny * config.skin, pz + nz * config.skin] as const
        targets.set(at, o)
        targets.set([at[0] + nx * BEHIND, at[1] + ny * BEHIND, at[2] + nz * BEHIND], o + 3)
        // up along the skin
        const up = Math.sqrt(Math.max(1e-6, 1 - ny * ny))
        targets.set([at[0] - (nx * ny * palm) / up, at[1] + up * palm, at[2] - (nz * ny * palm) / up], o + 6)
        break
      }
    })
  }
  const stand = (skin: BodySkin, frame: KickerFrame): void => {
    volume = skin
    c = Math.cos(frame.yaw)
    s = Math.sin(frame.yaw)
    fx = frame.x
    fy = frame.y
    fz = frame.z
  }
  const shortOf = (pose: Float64Array): number => {
    solver.pointsOf(pose, placed)
    let far = 0
    for (let o = 0; o < placed.length; o += PER_HAND * 3) far = Math.max(far, Math.hypot(placed[o]! - targets[o]!, placed[o + 1]! - targets[o + 1]!, placed[o + 2]! - targets[o + 2]!))
    return far
  }
  const FOLDED_SLOTS = SIDES.flatMap((side) => Object.entries(FOLDED).map(([axis, angle]) => {
    const [joint, name] = axis.split('.') as [string, string]
    return [poseSlot(skeleton, `${joint}${side}`, name), angle] as const
  }))
  return {
    begin(contactPose) {
      clip.set(contactPose)
      goal.set(contactPose)
    },
    attempt(place, other, skin, frame) {
      stand(skin, frame)
      readTrunk(other)
      readTargets(place)
      let least = Infinity
      // from the clip's own arms, then from the elbows bent back: near a body the way to it is not the straight one
      for (const folded of [false, true]) {
        trial.set(clip)
        if (folded) for (const [slot, angle] of FOLDED_SLOTS) trial[slot] = angle
        // the palms' place first, then flat on it and the arms out of the body
        solver.solve(trial, targets, free, clip, undefined, config.planSteps)
        solver.solve(trial, targets, weights, clip, depthOf, config.planSteps)
        const short = shortOf(trial)
        if (short >= least) continue
        least = short
        best.set(trial)
        if (short < ENOUGH) break
      }
      return least
    },
    keep: () => void goal.set(best),
    lay(pose, place, other, skin, frame, weight, follow = true) {
      stand(skin, frame)
      if (follow) {
        readTrunk(other)
        readTargets(place)
        solver.solve(goal, targets, weights, clip, depthOf, config.frameSteps)
      }
      for (const slot of slots) pose[slot] = pose[slot]! + weight * (goal[slot]! - clip[slot]!)
      return shortOf(goal)
    },
    palmAt(posed, side, out) {
      const w = skeleton.index.get(`wrist${side}`)!
      const { at } = points[SIDES.indexOf(side) * PER_HAND]!
      const [qx, qy, qz, qw] = [0, 1, 2, 3].map((n) => posed.orientation[w * 4 + n]!) as [number, number, number, number]
      const [x, y, z] = [0, 1, 2].map((n) => at[n]! - skeleton.reference[w * 3 + n]!) as [number, number, number]
      const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x)
      out[0] = posed.position[w * 3]! + x + qw * tx + qy * tz - qz * ty
      out[1] = posed.position[w * 3 + 1]! + y + qw * ty + qz * tx - qx * tz
      out[2] = posed.position[w * 3 + 2]! + z + qw * tz + qx * ty - qy * tx
    },
  }
}
