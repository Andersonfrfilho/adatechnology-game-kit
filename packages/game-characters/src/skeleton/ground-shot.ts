import type { Skeleton } from './skeleton'
import { poseSlot } from './skeleton'

/**
 * A body on the floor taking a round (owner, 2026-12-23: "quando atiro nele no chão não tem reação"): the part hit jerks and the rest follows it, laid over the lying pose, and it settles
 * again. Another thing than a kick there (`layGroundKickReaction`): quicker, and only the part hit moves far. Angles are degrees; the numbers are CHOSEN (no capture of it).
 */

export type GroundShotRegion = 'head' | 'trunk' | 'armL' | 'armR' | 'legL' | 'legR'

/** Seconds: `rise` to the top of the jerk, gone at `seconds` after a joint starts. */
export const GROUND_SHOT = { rise: 0.05, seconds: 0.75 } as const

/** What each joint does (`joint.axis`; both sides for a joint of two, `near` and `far` for the limb hit and the other) and how long after the round it starts: the jerk runs out from the part hit. */
type Jerk = { readonly slot: string; readonly degrees: number; readonly after: number; readonly side?: 'near' | 'far' }
export const GROUND_SHOT_REACTION: Readonly<Record<'head' | 'trunk' | 'arm' | 'leg', readonly Jerk[]>> = {
  head: [
    { slot: 'head.twist', degrees: 12, after: 0 },
    { slot: 'neck.twist', degrees: 24, after: 0.01 },
    { slot: 'neck.flexion', degrees: 10, after: 0.02 },
    { slot: 'thoracic.flexion', degrees: 6, after: 0.05 },
    { slot: 'shoulder.flexion', degrees: 10, after: 0.07 },
    { slot: 'elbow.flexion', degrees: 16, after: 0.1 },
    { slot: 'knee.flexion', degrees: 8, after: 0.12 },
  ],
  trunk: [
    { slot: 'thoracic.flexion', degrees: 13, after: 0 },
    { slot: 'lumbar.flexion', degrees: 15, after: 0.01 },
    { slot: 'lumbar.lateralFlexion', degrees: 7, after: 0.01 },
    { slot: 'neck.flexion', degrees: 16, after: 0.04 },
    { slot: 'hip.flexion', degrees: 22, after: 0.05 },
    { slot: 'shoulder.flexion', degrees: 16, after: 0.05 },
    { slot: 'knee.flexion', degrees: 30, after: 0.08 },
    { slot: 'elbow.flexion', degrees: 32, after: 0.09 },
  ],
  arm: [
    { slot: 'elbow.flexion', degrees: 42, after: 0, side: 'near' },
    { slot: 'shoulder.flexion', degrees: 24, after: 0.02, side: 'near' },
    { slot: 'thoracic.flexion', degrees: 6, after: 0.05 },
    { slot: 'neck.flexion', degrees: 8, after: 0.07 },
  ],
  leg: [
    { slot: 'knee.flexion', degrees: 44, after: 0, side: 'near' },
    { slot: 'hip.flexion', degrees: 32, after: 0.02, side: 'near' },
    { slot: 'lumbar.flexion', degrees: 8, after: 0.05 },
    { slot: 'neck.flexion', degrees: 9, after: 0.08 },
    { slot: 'knee.flexion', degrees: 12, after: 0.09, side: 'far' },
  ],
}

/** Seconds from the round until every joint is back. */
export const GROUND_SHOT_SECONDS = GROUND_SHOT.seconds + Math.max(...Object.values(GROUND_SHOT_REACTION).flatMap((jerks) => jerks.map(({ after }) => after)))

const smooth = (u: number): number => u * u * (3 - 2 * u)
const weightOf = (t: number): number =>
  t <= 0 || t >= GROUND_SHOT.seconds ? 0 : t < GROUND_SHOT.rise ? smooth(t / GROUND_SHOT.rise) : 1 - smooth((t - GROUND_SHOT.rise) / (GROUND_SHOT.seconds - GROUND_SHOT.rise))

/**
 * Lays the jerk of a round in `region`, `t` seconds after it, over `pose`: `side` is the side of the body it came from (+1 its left, -1 its right), `strength` 0 to 1. The skeleton's ranges hold
 * it when the pose is posed.
 */
export const layGroundShotReaction = (skeleton: Skeleton, pose: Float64Array, region: GroundShotRegion, side: number, t: number, strength: number): void => {
  const limb = region.startsWith('arm') || region.startsWith('leg')
  const hit = limb ? region.slice(-1) : ''
  for (const { slot, degrees, after, side: of } of GROUND_SHOT_REACTION[(limb ? region.slice(0, 3) : region) as keyof typeof GROUND_SHOT_REACTION]) {
    const weight = weightOf(t - after) * strength
    if (weight <= 0) continue
    const [joint, axis] = slot.split('.') as [string, string]
    const signed = axis === 'twist' || axis === 'lateralFlexion' ? -degrees * (side < 0 ? -1 : 1) : degrees
    const put = (id: string): void => {
      if (skeleton.index.has(id)) pose[poseSlot(skeleton, id, axis)]! += signed * weight
    }
    if (skeleton.index.has(joint)) put(joint)
    else {
      if (of !== 'far' || hit !== 'L') if (of !== 'near' || hit === 'L') put(`${joint}L`)
      if (of !== 'far' || hit !== 'R') if (of !== 'near' || hit === 'R') put(`${joint}R`)
    }
  }
}
