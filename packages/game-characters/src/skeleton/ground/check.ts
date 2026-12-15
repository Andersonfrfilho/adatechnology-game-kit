import { compileSequence, samplePose } from '../demo-sequences'
import { clampedNames, createPose, createPosedSkeleton, poseSkeleton } from '../skeleton'
import type { Skeleton } from '../skeleton'
import { groundAnimationsOf, groundOf } from './clips'
import type { GroundAnimation } from './clips'
import { GROUND_POSTURES } from './postures'
import { TOUCH_BAND, lowestOfParts, offSupport } from './solve'
import { groundBody, lowestOf, partIndex } from './volume'

/**
 * The check of the ground clips over a body (owner, 2026-12-15: "no floor penetration, contacts within tolerance, COM inside the support in the static frames, joint limits"):
 * every frame at `GROUND_CHECK_RATE` of every clip, posed and put on the floor as the mannequin plays it, reads
 * - floor: no part of the body under the floor (the lowest point of the volume at y = 0, within a micrometre);
 * - range: no joint angle clamped to its range;
 * - contact (static frames, the holds): every contact the posture declares within `TOUCH_BAND` of the floor;
 * - balance (static frames of a balanced posture): the centre of mass inside the support polygon of the touching parts.
 * Each failure names the clip, the time, the check and what was measured.
 */
export type GroundFailure = { readonly clip: string; readonly t: number; readonly check: 'floor' | 'range' | 'contact' | 'balance'; readonly what: string; readonly value: number; readonly limit: number }

export const GROUND_CHECK_RATE = 30
const P = new Float64Array(3)

/** Checks one ground clip on one body; returns the failures (empty when it holds). */
export function checkGroundAnimation(skeleton: Skeleton, animation: GroundAnimation): GroundFailure[] {
  const failures: GroundFailure[] = []
  const { volume, posture } = groundOf(skeleton)
  const compiled = compileSequence(skeleton, animation)
  const pose = createPose(skeleton)
  const posed = createPosedSkeleton(skeleton)
  const keys = animation.keys
  const frames = Math.ceil(animation.duration * GROUND_CHECK_RATE)
  for (let f = 0; f <= frames; f++) {
    // the last frame a hair before the end: the player loops at the duration
    const t = Math.min(f / GROUND_CHECK_RATE, animation.duration - 1e-6)
    samplePose(compiled, t, pose)
    const clamped = poseSkeleton(skeleton, pose, posed, false)
    groundBody(volume, posed)
    const lowest = lowestOf(volume, posed)
    if (lowest < -1e-6) failures.push({ clip: animation.id, t, check: 'floor', what: 'lowest point', value: lowest, limit: 0 })
    if (clamped > 0) failures.push({ clip: animation.id, t, check: 'range', what: clampedNames(skeleton, posed).join(','), value: clamped, limit: 0 })
    // a static frame: inside a hold (between a key and the end of its hold)
    const held = keys.find((k) => k.holdUntil > k.t && t >= k.t && t <= k.holdUntil)
    if (!held) continue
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
  return failures
}

/** Every ground clip on one body. */
export const checkGround = (skeleton: Skeleton): GroundFailure[] => groundAnimationsOf(skeleton).flatMap((animation) => checkGroundAnimation(skeleton, animation))

/** One line per failure, for a test's message. */
export const groundFailureLine = (body: string, f: GroundFailure): string => `${body} ${f.clip} t=${f.t.toFixed(2)} ${f.check} ${f.what}: ${f.value.toFixed(4)} (limit ${f.limit})`
