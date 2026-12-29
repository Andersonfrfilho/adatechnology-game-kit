import { createFloorContact } from './floor-contact'
import { curveThrough } from './keyed-poses'
import { limitsOf, mixablePoseOf } from './pose-mix'
import type { MixablePose } from './pose-mix'
import { createPose, createPosedSkeleton, poseSkeleton, poseSlot } from './skeleton'
import type { Skeleton } from './skeleton'

/**
 * A dead body throws itself at what is within a stride and an arm of it: it stops, sinks over its feet with the arms drawn back, shoves off the back leg and comes down on the other a long stride
 * on, both hands out before it. What it does not get hold of it falls past: the hands close on nothing, the trunk goes on down over the front leg and it takes two more steps to be under itself again.
 *
 * The length and the time of the stride are a fencer's lunge: 1.02 to 1.17 m, 0.25 to 0.6 s (Univ. Konstanz CPA 3742; PLoS ONE 0171578, table 2). What it does with the trunk and the arms is a
 * design value: a fencer brakes on the front leg, this does not.
 */
type Angles = Readonly<Record<string, number>>

/** Seconds: it goes at `goes`, has hold of what is there from `reaches` to `misses`, and stands again at `seconds`. */
export const UNDEAD_LUNGE = { goes: 0.42, reaches: 0.6, misses: 0.92, seconds: 2.1 } as const

/** A leg of this length lifts its feet as high as the keys say; another's by its own. */
const LEG = 0.86
const alongOf = curveThrough([0, 0.3, 0.42, 0.52, 0.64, 0.78, 0.92, 1.1, 1.35, 1.65, 2.1], [0, -0.05, -0.04, 0.16, 0.56, 0.94, 1.14, 1.27, 1.38, 1.44, 1.46])
/** Metres ahead of where it stood by `seconds`, whatever its size: the crowd moves it by them. */
export const undeadLungeAt = (seconds: number): number => alongOf(Math.min(UNDEAD_LUNGE.seconds, Math.max(0, seconds)))

/** How high the hips are, of what they are standing. */
const HIPS: readonly (readonly [number, number])[] = [[0, 0.97], [0.24, 0.86], [0.42, 0.83], [0.54, 0.9], [0.68, 0.88], [0.84, 0.8], [1.02, 0.78], [1.3, 0.84], [1.65, 0.93], [2.1, 0.96]]
/** Each foot: where its ankle is ahead, how high over standing, and how far its heel is up (degrees), by the second. The back one is the left. */
type Track = readonly (readonly [at: number, ahead: number, up: number, heel: number])[]
const LEFT: Track = [
  [0, -0.2, 0, 0], [0.42, -0.2, 0.01, 8], [0.56, -0.18, 0.05, 36], [0.64, 0.03, 0.14, 58], [0.71, 0.3, 0.2, 54], [0.78, 0.6, 0.2, 36], [0.92, 1.08, 0.1, 8], [1.02, 1.32, 0, 0], [1.3, 1.32, 0, 0], [1.48, 1.34, 0.02, 12], [2.1, 1.36, 0, 0],
]
const RIGHT: Track = [
  [0, 0.1, 0, 0], [0.4, 0.1, 0, 0], [0.5, 0.36, 0.1, 6], [0.6, 0.84, 0.09, -8], [0.68, 1.04, 0, 0], [1.04, 1.04, 0.01, 10], [1.14, 1.12, 0.09, 26], [1.28, 1.46, 0.06, 4], [1.38, 1.58, 0, 0], [2.1, 1.58, 0, 0],
]
type Part = 'trunk' | 'head' | 'arms'
/** Seconds each part comes behind the hips. */
const BEHIND: Readonly<Record<Part, number>> = { trunk: 0, arms: 0.03, head: 0.05 }
const KEYS: readonly { readonly at: number; readonly part: Part; readonly angles: Angles }[] = [
  { at: 0, part: 'trunk', angles: { 'pelvis.flexion': 8, 'lumbar.flexion': 12, 'thoracic.flexion': 14, 'thoracic.twist': 4, 'thoracic.lateralFlexion': 5 } },
  { at: 0.38, part: 'trunk', angles: { 'pelvis.flexion': 24, 'lumbar.flexion': 26, 'thoracic.flexion': 24, 'thoracic.twist': -14, 'thoracic.lateralFlexion': -4 } },
  { at: 0.58, part: 'trunk', angles: { 'pelvis.flexion': 34, 'lumbar.flexion': 6, 'thoracic.flexion': -2, 'thoracic.twist': 8, 'thoracic.lateralFlexion': 3 } },
  { at: 0.76, part: 'trunk', angles: { 'pelvis.flexion': 36, 'lumbar.flexion': 10, 'thoracic.flexion': 6, 'thoracic.twist': 12, 'thoracic.lateralFlexion': 4 } },
  { at: 1.04, part: 'trunk', angles: { 'pelvis.flexion': 46, 'lumbar.flexion': 28, 'thoracic.flexion': 26, 'thoracic.twist': 16, 'thoracic.lateralFlexion': 9 } },
  { at: 1.4, part: 'trunk', angles: { 'pelvis.flexion': 24, 'lumbar.flexion': 24, 'thoracic.flexion': 26, 'thoracic.twist': -6, 'thoracic.lateralFlexion': -7 } },
  { at: 1.75, part: 'trunk', angles: { 'pelvis.flexion': 9, 'lumbar.flexion': 16, 'thoracic.flexion': 18, 'thoracic.twist': -5, 'thoracic.lateralFlexion': -3 } },
  { at: 2.1, part: 'trunk', angles: { 'pelvis.flexion': 6, 'lumbar.flexion': 12, 'thoracic.flexion': 14, 'thoracic.twist': 2, 'thoracic.lateralFlexion': 4 } },

  // its face stays on its prey, whatever the trunk does
  { at: 0, part: 'head', angles: { 'neck.flexion': 0, 'neck.twist': 6, 'neck.lateralFlexion': 12, 'head.flexion': -4, 'jaw.opening': 8 } },
  { at: 0.38, part: 'head', angles: { 'neck.flexion': -34, 'neck.twist': 10, 'neck.lateralFlexion': 14, 'head.flexion': -16, 'jaw.opening': 14 } },
  { at: 0.58, part: 'head', angles: { 'neck.flexion': -24, 'neck.twist': -4, 'neck.lateralFlexion': -4, 'head.flexion': -10, 'jaw.opening': 36 } },
  { at: 0.8, part: 'head', angles: { 'neck.flexion': -20, 'neck.twist': -6, 'neck.lateralFlexion': -8, 'head.flexion': -10, 'jaw.opening': 38 } },
  { at: 0.94, part: 'head', angles: { 'neck.flexion': -4, 'neck.twist': -6, 'neck.lateralFlexion': -8, 'head.flexion': 4, 'jaw.opening': 2 } },
  { at: 1.12, part: 'head', angles: { 'neck.flexion': 26, 'neck.twist': -10, 'neck.lateralFlexion': -14, 'head.flexion': 12, 'jaw.opening': 8 } },
  { at: 1.5, part: 'head', angles: { 'neck.flexion': 12, 'neck.twist': 14, 'neck.lateralFlexion': 12, 'head.flexion': 6, 'jaw.opening': 16 } },
  { at: 2.1, part: 'head', angles: { 'neck.flexion': 0, 'neck.twist': 4, 'neck.lateralFlexion': 10, 'head.flexion': -4, 'jaw.opening': 8 } },

  // never the two alike: the right is out first and higher
  { at: 0, part: 'arms', angles: { 'shoulderL.flexion': 14, 'shoulderL.abduction': 12, 'elbowL.flexion': 28, 'wristL.flexion': 24, 'shoulderR.flexion': 24, 'shoulderR.abduction': 14, 'elbowR.flexion': 38, 'wristR.flexion': 30 } },
  { at: 0.38, part: 'arms', angles: { 'shoulderL.flexion': -30, 'shoulderL.abduction': 30, 'elbowL.flexion': 82, 'wristL.flexion': -22, 'shoulderR.flexion': -14, 'shoulderR.abduction': 34, 'elbowR.flexion': 98, 'wristR.flexion': -30 } },
  { at: 0.5, part: 'arms', angles: { 'shoulderL.flexion': 26, 'shoulderL.abduction': 32, 'elbowL.flexion': 78, 'wristL.flexion': -30, 'shoulderR.flexion': 62, 'shoulderR.abduction': 26, 'elbowR.flexion': 66, 'wristR.flexion': -34 } },
  { at: 0.66, part: 'arms', angles: { 'shoulderL.flexion': 108, 'shoulderL.abduction': 18, 'elbowL.flexion': 26, 'wristL.flexion': -26, 'shoulderR.flexion': 126, 'shoulderR.abduction': 12, 'elbowR.flexion': 14, 'wristR.flexion': -18 } },
  { at: 0.8, part: 'arms', angles: { 'shoulderL.flexion': 112, 'shoulderL.abduction': 8, 'elbowL.flexion': 22, 'wristL.flexion': 10, 'shoulderR.flexion': 122, 'shoulderR.abduction': 4, 'elbowR.flexion': 18, 'wristR.flexion': 16 } },
  { at: 1.02, part: 'arms', angles: { 'shoulderL.flexion': 66, 'shoulderL.abduction': 4, 'elbowL.flexion': 70, 'wristL.flexion': 40, 'shoulderR.flexion': 84, 'shoulderR.abduction': 2, 'elbowR.flexion': 52, 'wristR.flexion': 44 } },
  { at: 1.32, part: 'arms', angles: { 'shoulderL.flexion': 34, 'shoulderL.abduction': 30, 'elbowL.flexion': 34, 'wristL.flexion': 20, 'shoulderR.flexion': 30, 'shoulderR.abduction': 12, 'elbowR.flexion': 24, 'wristR.flexion': 34 } },
  { at: 1.7, part: 'arms', angles: { 'shoulderL.flexion': 8, 'shoulderL.abduction': 16, 'elbowL.flexion': 22, 'wristL.flexion': 22, 'shoulderR.flexion': 30, 'shoulderR.abduction': 18, 'elbowR.flexion': 44, 'wristR.flexion': 26 } },
  { at: 2.1, part: 'arms', angles: { 'shoulderL.flexion': 14, 'shoulderL.abduction': 12, 'elbowL.flexion': 28, 'wristL.flexion': 24, 'shoulderR.flexion': 24, 'shoulderR.abduction': 14, 'elbowR.flexion': 38, 'wristR.flexion': 30 } },
]
const STRADDLE = 5
/** Metres from the ankle to the tip of the foot, which stays on the floor as the heel goes up. */
const BALL = 0.17
const DEG = 180 / Math.PI
/** Shares of a leg's length: from which on it straightens ever less, and what it never goes past. A foot asked for out of reach leaves the floor, it does not lock the knee and snap it loose. */
const [EASES, STRAIGHT] = [0.985, 0.998]
const reachOf = (far: number, length: number): number => {
  const [free, left] = [EASES * length, (STRAIGHT - EASES) * length]
  return far <= free ? far : free + left * (1 - Math.exp((free - far) / left))
}

/** The frames of it, the hips over the body's place, which `undeadLungeAt` moves on. `isMirrored`: it goes off the other leg. */
export const undeadLungeOf = (skeleton: Skeleton, samplesPerSecond = 30, isMirrored = false): { readonly frames: readonly MixablePose[]; readonly duration: number } => {
  const { seconds } = UNDEAD_LUNGE
  const count = Math.ceil(seconds * samplesPerSecond) + 1
  const { min, max } = limitsOf(skeleton)
  const posed = createPosedSkeleton(skeleton)
  const liftOf = createFloorContact(skeleton)
  const placeOf = (joint: string): readonly [number, number, number] => {
    const at = skeleton.index.get(joint)! * 3
    return [posed.position[at]!, posed.position[at + 1]!, posed.position[at + 2]!]
  }
  poseSkeleton(skeleton, createPose(skeleton), posed, false)
  const [hip, knee, ankle, root] = [placeOf('hipL'), placeOf('kneeL'), placeOf('ankleL'), placeOf('pelvis')]
  const [thigh, shank] = [hip[1] - knee[1], knee[1] - ankle[1]]
  const scale = (thigh + shank) / LEG
  const sideOf = (joint: string): string => (isMirrored && /[LR]$/.test(joint) ? `${joint.slice(0, -1)}${joint.endsWith('L') ? 'R' : 'L'}` : joint)
  const slotOf = (name: string): number => {
    const [joint, axis] = name.split('.') as [string, string]
    return poseSlot(skeleton, sideOf(joint), axis)
  }
  const tracks = (['trunk', 'head', 'arms'] as const).flatMap((part) => {
    const keys = KEYS.filter((key) => key.part === part)
    return Object.keys(keys[0]!.angles).map((name) => ({
      slot: slotOf(name),
      behind: BEHIND[part],
      valueAt: curveThrough(keys.map(({ at }) => at), keys.map(({ angles }) => angles[name]! * (isMirrored && /\.(twist|lateralFlexion)$/.test(name) ? -1 : 1))),
    }))
  })
  const hipsAt = curveThrough(HIPS.map(([at]) => at), HIPS.map(([, share]) => share))
  const feet = ([['L', LEFT], ['R', RIGHT]] as const).map(([side, track]) => {
    const curve = (n: 1 | 2 | 3) => curveThrough(track.map(([at]) => at), track.map((key) => key[n]))
    return { joint: sideOf(`hip${side}`), ahead: curve(1), up: curve(2), heel: curve(3), hip: slotOf(`hip${side}.flexion`), spread: slotOf(`hip${side}.abduction`), knee: slotOf(`knee${side}.flexion`), ankle: slotOf(`ankle${side}.dorsiflexion`) }
  })
  const pelvis = slotOf('pelvis.flexion')
  const fitted = (slot: number, value: number): number => (max[slot]! > min[slot]! ? Math.min(max[slot]!, Math.max(min[slot]!, value)) : value)
  const frames = Array.from({ length: count }, (_, k): MixablePose => {
    const t = Math.min(seconds, k / samplesPerSecond)
    const angles = createPose(skeleton)
    for (const { slot, behind, valueAt } of tracks) angles[slot] = fitted(slot, valueAt(Math.max(0, t - behind)))
    for (const { spread } of feet) angles[spread] = STRADDLE
    // the trunk alone first, for where it leaves the hips
    poseSkeleton(skeleton, angles, posed, false)
    const pelvisAt = placeOf('pelvis')
    const high = ankle[1] + (root[1] - ankle[1]) * hipsAt(t)
    for (const foot of feet) {
      const from = placeOf(foot.joint)
      const down = high + from[1] - pelvisAt[1] - ankle[1] - Math.max(foot.up(t), BALL * Math.sin(Math.max(0, foot.heel(t)) / DEG)) * scale
      const ahead = foot.ahead(t) - undeadLungeAt(t) - (from[2] - pelvisAt[2])
      const reach = reachOf(Math.hypot(down, ahead), thigh + shank)
      const bend = Math.PI - Math.acos(Math.max(-1, Math.min(1, (thigh * thigh + shank * shank - reach * reach) / (2 * thigh * shank))))
      const forward = Math.atan2(ahead, down) + Math.asin((shank * Math.sin(bend)) / reach)
      angles[foot.hip] = fitted(foot.hip, forward * DEG + angles[pelvis]!)
      angles[foot.knee] = fitted(foot.knee, bend * DEG)
      angles[foot.ankle] = fitted(foot.ankle, (bend - forward) * DEG - foot.heel(t))
    }
    poseSkeleton(skeleton, angles, posed, false)
    const frame = mixablePoseOf(skeleton, posed)
    const now = skeleton.index.get('pelvis')! * 3
    const [x, z] = [frame.position[now]!, frame.position[now + 2]!]
    const y = frame.position[now + 1]! - high
    for (let n = 0; n < frame.position.length; n += 3) {
      frame.position[n] = frame.position[n]! - x
      frame.position[n + 1] = frame.position[n + 1]! - y
      frame.position[n + 2] = frame.position[n + 2]! - z
    }
    // an ankle that bends no farther leaves the toes in the floor: up by that much, never down
    const lift = Math.max(0, liftOf(frame, { armL: false, armR: false, legL: false, legR: false }))
    for (let n = 1; n < frame.position.length; n += 3) frame.position[n] = frame.position[n]! + lift
    frame.low = 0
    return frame
  })
  return { frames, duration: seconds }
}
