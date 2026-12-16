import { compileSequence, samplePose } from '../demo-sequences'
import { clampedNames, createPose, createPosedSkeleton, poseSkeleton } from '../skeleton'
import type { Skeleton } from '../skeleton'
import { groundAnimationsOf, groundOf, placeGroundFrame } from './clips'
import type { GroundAnimation } from './clips'
import { GROUND_POSTURES } from './postures'
import { TOUCH_BAND, lowestOfParts, offSupport } from './solve'
import { ELEMENT_STRIDE, GROUND_PARTS, centreInto, lowestOf, partHeights, partIndex } from './volume'

/**
 * The check of the ground clips over a body (owner, 2026-12-15: "no floor penetration, contacts within tolerance, COM inside the support in the static frames, joint limits"):
 * every frame at `GROUND_CHECK_RATE` of every clip, posed and put on the floor as the mannequin plays it, reads
 * - floor: no part of the body under the floor (the lowest point of the volume at y = 0, within a micrometre);
 * - range: no joint angle clamped to its range;
 * - contact (static frames, the holds): every contact the posture declares within `TOUCH_BAND` of the floor;
 * - balance: in the static frames of a balanced posture, the centre of mass inside the support polygon of the parts it declares; in every other frame (the transitions, slow
 *   enough to be quasi-static), inside the support polygon of the parts on the floor in that frame;
 * - slide (every transition): a part that stays on the floor (within `TOUCH_BAND`) all through a transition carries weight, so its centre moves at most `SLIDE` over the floor.
 * A roll (a transition into a key that is `dynamic`) is not quasi-static: the body turns over its support, so its centre of mass leaves the support polygon and the parts on the floor change all the time. There the
 * balance and the slide do not apply, and the check is that the body rests on the floor in every frame (support: some part within `TOUCH_BAND` of it, none under it) and, in the keys, on the contacts the posture declares.
 * Each failure names the clip, the time, the check and what was measured.
 */
export type GroundFailure = { readonly clip: string; readonly t: number; readonly check: 'floor' | 'range' | 'contact' | 'balance' | 'slide' | 'support'; readonly what: string; readonly value: number; readonly limit: number }

export const GROUND_CHECK_RATE = 30
/** How far a part that stays on the floor all through a transition may move over it, metres (Perry: a loaded foot does not slide). */
export const SLIDE = 0.01
const P = new Float64Array(3)
/** The parts within `TOUCH_BAND` of the floor. */
const onFloor = (heights: Float64Array): number[] => {
  const out: number[] = []
  for (let part = 0; part < heights.length; part++) if (heights[part]! <= TOUCH_BAND) out.push(part)
  return out
}

/** Checks one ground clip on one body; returns the failures (empty when it holds). */
export function checkGroundAnimation(skeleton: Skeleton, animation: GroundAnimation): GroundFailure[] {
  const failures: GroundFailure[] = []
  const { volume, posture } = groundOf(skeleton)
  const compiled = compileSequence(skeleton, animation)
  const pose = createPose(skeleton)
  const posed = createPosedSkeleton(skeleton)
  const keys = animation.keys
  const frames = Math.ceil(animation.duration * GROUND_CHECK_RATE)
  // per part: the elements, and over the current transition whether it stayed on the floor, where its centre started and how far it went
  const elements = GROUND_PARTS.map((_, part) => Array.from({ length: volume.count }, (_, e) => e).filter((e) => volume.elements[e * ELEMENT_STRIDE + 13] === part))
  const heights = new Float64Array(GROUND_PARTS.length)
  const centre = (part: number): [number, number] => {
    let x = 0
    let z = 0
    for (const e of elements[part]!) {
      centreInto(volume, posed, e, P, 0)
      x += P[0]!
      z += P[2]!
    }
    return [x / elements[part]!.length, z / elements[part]!.length]
  }
  let segment = -1
  let segmentRolls = false
  let stayed: boolean[] = []
  let from: [number, number][] = []
  let went: number[] = []
  const closeSegment = (t: number): void => {
    stayed.forEach((on, part) => {
      if (on && !segmentRolls && went[part]! > SLIDE) failures.push({ clip: animation.id, t, check: 'slide', what: GROUND_PARTS[part]!, value: went[part]!, limit: SLIDE })
    })
  }
  for (let f = 0; f <= frames; f++) {
    // the last frame a hair before the end: the player loops at the duration
    const t = Math.min(f / GROUND_CHECK_RATE, animation.duration - 1e-6)
    samplePose(compiled, t, pose)
    const clamped = poseSkeleton(skeleton, pose, posed, false)
    placeGroundFrame(volume, animation, t, posed)
    // the transition this frame is in: the posture key it ends at (past its in-betweens), as the player finds the key
    let k = 1
    while (k < keys.length - 1 && t > keys[k]!.t) k++
    while (k < keys.length - 1 && keys[k]!.between) k++
    partHeights(volume, posed, heights)
    if (k !== segment) {
      if (segment >= 0) closeSegment(t)
      segment = k
      segmentRolls = keys[k]!.dynamic
      stayed = GROUND_PARTS.map((_, part) => elements[part]!.length > 0)
      from = GROUND_PARTS.map((_, part) => (elements[part]!.length > 0 ? centre(part) : [0, 0]))
      went = GROUND_PARTS.map(() => 0)
    }
    for (let part = 0; part < GROUND_PARTS.length; part++) {
      if (!stayed[part]) continue
      if (heights[part]! > TOUCH_BAND) {
        stayed[part] = false
        continue
      }
      const [x, z] = centre(part)
      went[part] = Math.max(went[part]!, Math.hypot(x - from[part]![0], z - from[part]![1]))
    }
    const lowest = lowestOf(volume, posed)
    if (lowest < -1e-6) failures.push({ clip: animation.id, t, check: 'floor', what: 'lowest point', value: lowest, limit: 0 })
    if (clamped > 0) failures.push({ clip: animation.id, t, check: 'range', what: clampedNames(skeleton, posed).join(','), value: clamped, limit: 0 })
    // a static frame: inside a hold (between a key and the end of its hold)
    const held = keys.find((k) => k.holdUntil > k.t && t >= k.t && t <= k.holdUntil)
    if (!held) {
      if (keys[k]!.dynamic) {
        if (onFloor(heights).length === 0) failures.push({ clip: animation.id, t, check: 'support', what: 'no part on the floor', value: Math.min(...heights), limit: TOUCH_BAND })
        continue
      }
      const outside = offSupport(volume, posed, onFloor(heights))
      if (outside > 0) failures.push({ clip: animation.id, t, check: 'balance', what: 'transition: centre of mass', value: outside, limit: 0 })
      continue
    }
    const solved = posture(held.posture)
    const spec = GROUND_POSTURES[held.posture](skeleton.measures)[solved.variant]!
    for (const entry of spec.touch ?? []) {
      const parts = (typeof entry === 'string' ? [entry] : entry).map(partIndex)
      const gap = lowestOfParts(volume, posed, parts, P)
      if (gap > TOUCH_BAND) failures.push({ clip: animation.id, t, check: 'contact', what: `${held.posture}: ${typeof entry === 'string' ? entry : entry.join('|')}`, value: gap, limit: TOUCH_BAND })
    }
    if (spec.balance) {
      const outside = offSupport(volume, posed, (spec.touch ?? []).flatMap((entry) => (typeof entry === 'string' ? [entry] : entry).map(partIndex)))
      if (outside > 0) failures.push({ clip: animation.id, t, check: 'balance', what: `${held.posture}: centre of mass`, value: outside, limit: 0 })
    }
  }
  closeSegment(animation.duration)
  return failures
}

/** Every ground clip on one body. */
export const checkGround = (skeleton: Skeleton): GroundFailure[] => groundAnimationsOf(skeleton).flatMap((animation) => checkGroundAnimation(skeleton, animation))

/** One line per failure, for a test's message. */
export const groundFailureLine = (body: string, f: GroundFailure): string => `${body} ${f.clip} t=${f.t.toFixed(2)} ${f.check} ${f.what}: ${f.value.toFixed(4)} (limit ${f.limit})`
