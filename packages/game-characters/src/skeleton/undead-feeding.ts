import { createFloorContact } from './floor-contact'
import { limitsOf, mixablePoseOf } from './pose-mix'
import type { MixablePose } from './pose-mix'
import { createPose, createPosedSkeleton, poseSkeleton, poseSlot } from './skeleton'
import type { Skeleton } from './skeleton'

/**
 * A dead body on its knees over one that lies there, eating it: its hands go in, its face after them, its teeth shut, the whole trunk throws itself back till the piece comes off, and it chews what it has with its hands at its
 * mouth before it goes down again. Design values, no source: made to read as an animal at a carcass, never as a person at a table.
 */

type Angles = Readonly<Record<string, number>>
type Part = 'trunk' | 'head' | 'arms'

/** Seconds of one round; when its teeth shut, when the piece comes off, and how far before its knees what it eats is (m). */
export const UNDEAD_FEEDING = { seconds: 3.4, shuts: 0.72, rips: 1.12, ahead: 0.46 } as const

const LEGS: Angles = { 'hipL.abduction': 14, 'hipR.abduction': 9, 'kneeL.flexion': 138, 'kneeR.flexion': 131, 'ankleL.dorsiflexion': -40, 'ankleR.dorsiflexion': -34 }
/** Seconds each part comes behind the trunk. */
const BEHIND: Readonly<Record<Part, number>> = { trunk: 0, arms: 0.05, head: 0.09 }
/** Its trunk from the upright (degrees), and with it the thighs, which stay under it. */
const LEAN: readonly (readonly [at: number, degrees: number])[] = [[0, 60], [0.45, 80], [0.72, 86], [0.86, 83], [1.12, 34], [1.4, 27], [2.1, 36], [2.6, 39], [3.1, 54], [3.4, 60]]
/** What is over that in each part, by the second. */
const KEYS: readonly { readonly at: number; readonly part: Part; readonly angles: Angles }[] = [
  { at: 0, part: 'trunk', angles: { 'lumbar.flexion': 22, 'thoracic.flexion': 24, 'thoracic.twist': -6, 'thoracic.lateralFlexion': 4 } },
  { at: 0.5, part: 'trunk', angles: { 'lumbar.flexion': 30, 'thoracic.flexion': 34, 'thoracic.twist': 5, 'thoracic.lateralFlexion': -3 } },
  { at: 0.86, part: 'trunk', angles: { 'lumbar.flexion': 31, 'thoracic.flexion': 36, 'thoracic.twist': 8, 'thoracic.lateralFlexion': -5 } },
  { at: 1.12, part: 'trunk', angles: { 'lumbar.flexion': 8, 'thoracic.flexion': 6, 'thoracic.twist': -16, 'thoracic.lateralFlexion': 8 } },
  { at: 1.5, part: 'trunk', angles: { 'lumbar.flexion': 16, 'thoracic.flexion': 22, 'thoracic.twist': -9, 'thoracic.lateralFlexion': 6 } },
  { at: 2.5, part: 'trunk', angles: { 'lumbar.flexion': 18, 'thoracic.flexion': 26, 'thoracic.twist': 3, 'thoracic.lateralFlexion': -4 } },
  { at: 3.4, part: 'trunk', angles: { 'lumbar.flexion': 22, 'thoracic.flexion': 24, 'thoracic.twist': -6, 'thoracic.lateralFlexion': 4 } },

  { at: 0, part: 'head', angles: { 'neck.flexion': -6, 'neck.twist': 6, 'neck.lateralFlexion': 5, 'head.flexion': -4, 'jaw.opening': 12 } },
  { at: 0.55, part: 'head', angles: { 'neck.flexion': 16, 'neck.twist': -12, 'neck.lateralFlexion': -8, 'head.flexion': 2, 'jaw.opening': 34 } },
  { at: 0.72, part: 'head', angles: { 'neck.flexion': 24, 'neck.twist': -14, 'neck.lateralFlexion': -10, 'head.flexion': 6, 'jaw.opening': 3 } },
  { at: 0.88, part: 'head', angles: { 'neck.flexion': 18, 'neck.twist': 16, 'neck.lateralFlexion': 10, 'head.flexion': 2, 'jaw.opening': 2 } },
  { at: 1.12, part: 'head', angles: { 'neck.flexion': -30, 'neck.twist': -20, 'neck.lateralFlexion': -12, 'head.flexion': -14, 'jaw.opening': 3 } },
  { at: 1.5, part: 'head', angles: { 'neck.flexion': 2, 'neck.twist': -8, 'neck.lateralFlexion': 9, 'head.flexion': 4, 'jaw.opening': 16 } },
  { at: 2.5, part: 'head', angles: { 'neck.flexion': 6, 'neck.twist': 10, 'neck.lateralFlexion': -7, 'head.flexion': 6, 'jaw.opening': 12 } },
  { at: 3.4, part: 'head', angles: { 'neck.flexion': -6, 'neck.twist': 6, 'neck.lateralFlexion': 5, 'head.flexion': -4, 'jaw.opening': 12 } },

  // one hand digs while the other holds it down
  { at: 0, part: 'arms', angles: { 'shoulderL.flexion': 62, 'shoulderL.abduction': 20, 'elbowL.flexion': 58, 'wristL.flexion': 30, 'shoulderR.flexion': 78, 'shoulderR.abduction': 14, 'elbowR.flexion': 34, 'wristR.flexion': 42 } },
  { at: 0.5, part: 'arms', angles: { 'shoulderL.flexion': 74, 'shoulderL.abduction': 24, 'elbowL.flexion': 40, 'wristL.flexion': 46, 'shoulderR.flexion': 66, 'shoulderR.abduction': 20, 'elbowR.flexion': 60, 'wristR.flexion': 34 } },
  { at: 0.86, part: 'arms', angles: { 'shoulderL.flexion': 76, 'shoulderL.abduction': 26, 'elbowL.flexion': 44, 'wristL.flexion': 50, 'shoulderR.flexion': 72, 'shoulderR.abduction': 18, 'elbowR.flexion': 52, 'wristR.flexion': 48 } },
  { at: 1.14, part: 'arms', angles: { 'shoulderL.flexion': 44, 'shoulderL.abduction': 24, 'elbowL.flexion': 92, 'wristL.flexion': 38, 'shoulderR.flexion': 34, 'shoulderR.abduction': 30, 'elbowR.flexion': 104, 'wristR.flexion': 30 } },
  { at: 1.55, part: 'arms', angles: { 'shoulderL.flexion': 84, 'shoulderL.abduction': 10, 'elbowL.flexion': 134, 'wristL.flexion': 26, 'shoulderR.flexion': 92, 'shoulderR.abduction': 8, 'elbowR.flexion': 136, 'wristR.flexion': 34 } },
  { at: 2.5, part: 'arms', angles: { 'shoulderL.flexion': 74, 'shoulderL.abduction': 12, 'elbowL.flexion': 124, 'wristL.flexion': 36, 'shoulderR.flexion': 88, 'shoulderR.abduction': 9, 'elbowR.flexion': 134, 'wristR.flexion': 40 } },
  { at: 3.4, part: 'arms', angles: { 'shoulderL.flexion': 62, 'shoulderL.abduction': 20, 'elbowL.flexion': 58, 'wristL.flexion': 30, 'shoulderR.flexion': 78, 'shoulderR.abduction': 14, 'elbowR.flexion': 34, 'wristR.flexion': 42 } },
]
/** Its jaws while it chews: from, until (s), how wide (degrees) and how many times a second. */
const CHEWS = { from: 1.4, until: 3, opens: 9, beats: 2.3 } as const

const smooth = (t: number): number => {
  const u = Math.min(1, Math.max(0, t))
  return u * u * (3 - 2 * u)
}

/** One round of it, over and over: it begins as it ends. `isMirrored`: the other hand digs. */
export const undeadFeedingOf = (skeleton: Skeleton, samplesPerSecond = 30, isMirrored = false): { readonly frames: readonly MixablePose[]; readonly duration: number } => {
  const { seconds } = UNDEAD_FEEDING
  const count = Math.round(seconds * samplesPerSecond) + 1
  const { min, max } = limitsOf(skeleton)
  const liftOf = createFloorContact(skeleton)
  const posed = createPosedSkeleton(skeleton)
  const slotOf = (name: string): number => {
    const [joint, axis] = name.split('.') as [string, string]
    const side = joint.slice(-1)
    const own = isMirrored && (side === 'L' || side === 'R') ? `${joint.slice(0, -1)}${side === 'L' ? 'R' : 'L'}` : joint
    return poseSlot(skeleton, own, axis)
  }
  const signOf = (name: string): number => (isMirrored && /\.(twist|lateralFlexion)$/.test(name) ? -1 : 1)
  const tracks = (['trunk', 'head', 'arms'] as const).flatMap((part) => {
    const keys = KEYS.filter((key) => key.part === part)
    return Object.keys(keys[0]!.angles).map((name) => ({ slot: slotOf(name), behind: BEHIND[part], keys: keys.map(({ at, angles }) => [at, angles[name]! * signOf(name)] as const) }))
  })
  const valueAt = (keys: readonly (readonly [number, number])[], t: number): number => {
    const at = ((t % seconds) + seconds) % seconds
    const next = keys.findIndex(([when]) => when > at)
    const [[from, was], [to, will]] = [keys[next - 1]!, keys[next]!]
    return was + (will - was) * smooth((at - from) / (to - from))
  }
  const legs = Object.entries(LEGS).map(([name, value]) => [slotOf(name), value] as const)
  const [pelvis, hipL, hipR, jaw] = ['pelvis.flexion', 'hipL.flexion', 'hipR.flexion', 'jaw.opening'].map(slotOf) as [number, number, number, number]
  const frames = Array.from({ length: count }, (_, k): MixablePose => {
    const t = (k / (count - 1)) * seconds
    const angles = createPose(skeleton)
    for (const [slot, value] of legs) angles[slot] = value
    for (const { slot, behind, keys } of tracks) angles[slot] = valueAt(keys, t - behind)
    const lean = valueAt(LEAN, t)
    angles[pelvis] = lean * 0.72
    // the thighs lean on under it: it sits back on its heels as it goes up
    angles[hipL] = lean * 0.72 + 38
    angles[hipR] = lean * 0.72 + 31
    const chews = smooth((t - CHEWS.from) / 0.25) * (1 - smooth((t - CHEWS.until) / 0.25))
    angles[jaw] = angles[jaw]! + CHEWS.opens * chews * Math.sin(t * CHEWS.beats * Math.PI * 2)
    for (let n = 0; n < angles.length; n++) if (max[n]! > min[n]!) angles[n] = Math.min(max[n]!, Math.max(min[n]!, angles[n]!))
    poseSkeleton(skeleton, angles, posed, false)
    const frame = mixablePoseOf(skeleton, posed)
    const lift = liftOf(frame, { armL: false, armR: false, legL: false, legR: false })
    for (let n = 1; n < frame.position.length; n += 3) frame.position[n] = frame.position[n]! + lift
    frame.low = 0
    return frame
  })
  return { frames, duration: seconds }
}
