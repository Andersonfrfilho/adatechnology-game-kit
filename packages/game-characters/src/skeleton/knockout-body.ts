import type { KNOCKOUT_CLIPS } from './falls'
import tracks from './knockout-bodies.json'

/** The points a body knocked down is known by, three numbers each (x, y, z) in this order: the middle of the head, the base of the neck, the pelvis, the joints of each arm and of each leg. */
export const KNOCKOUT_BODY_POINTS = ['head', 'neck', 'pelvis', 'shoulderL', 'elbowL', 'wristL', 'shoulderR', 'elbowR', 'wristR', 'kneeL', 'ankleL', 'kneeR', 'ankleR'] as const
/** The stature the tracks are of (metres): the points of another body are these by its own over it (within 4 cm for a woman of 1.60 m, lying). */
export const KNOCKOUT_BODY_STATURE = 1.75

/** The points at some seconds, in order: each row the second, then the points (metres, in the frame the body fell in: +x its left, +z its front, the floor at 0). Straight lines between two rows. */
export type BodyTrack = readonly (readonly number[])[]
/** A body knocked down to a side: from the second it is off its balance (the pelvis under 90 % of its standing height) until it lies still, and from the first second of its rise until it stands. */
export type KnockoutBody = { readonly fall: BodyTrack; readonly rise: BodyTrack }

/** The same track to the other side: across the body the other way, the left limbs the right ones. */
const mirrored = (track: BodyTrack): BodyTrack =>
  track.map((row) => [
    row[0]!,
    ...KNOCKOUT_BODY_POINTS.flatMap((id) => {
      const other = id.endsWith('L') ? `${id.slice(0, -1)}R` : id.endsWith('R') ? `${id.slice(0, -1)}L` : id
      const at = 1 + KNOCKOUT_BODY_POINTS.indexOf(other as (typeof KNOCKOUT_BODY_POINTS)[number]) * 3
      return [-row[at]!, row[at + 1]!, row[at + 2]!]
    }),
  ])

/**
 * Where each part of a body is while it falls, lies and rises from a knockout (`KNOCKOUT_CLIPS`), read from the motions the drawing plays: what a rule that owns the body's place (the crowd: its
 * rounds, its heap of bodies) reads without solving a clip. The feet stay where the body stood, so its pelvis comes to lie 0.6 to 0.7 m from there and its head 1.3 to 1.4.
 * `tests/skeleton-knockout-body.test.ts` solves the clips and fails when this is no longer where they are.
 */
export const KNOCKOUT_BODIES: Readonly<Record<keyof typeof KNOCKOUT_CLIPS, KnockoutBody>> = {
  back: tracks.back,
  left: tracks.left,
  right: { fall: mirrored(tracks.left.fall), rise: mirrored(tracks.left.rise) },
}

/** The points of `track` at `seconds` (held before its first row and past its last) into `out`. Allocates nothing. */
export const bodyTrackAt = (track: BodyTrack, seconds: number, out: Float64Array): void => {
  let next = 1
  while (next < track.length - 1 && track[next]![0]! < seconds) next++
  const from = track[next - 1]!
  const to = track[next]!
  const share = Math.min(1, Math.max(0, (seconds - from[0]!) / (to[0]! - from[0]!)))
  for (let k = 0; k < out.length; k++) out[k] = from[k + 1]! + (to[k + 1]! - from[k + 1]!) * share
}
