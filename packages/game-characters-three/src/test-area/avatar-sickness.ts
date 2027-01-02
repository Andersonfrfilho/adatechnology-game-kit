/**
 * A person bitten where it does not kill at once (`skeleton.sickPosesOf`): first it holds the wound with a chill in it, then it is bent over and coughs, at the end its mind is gone, its arms hang and
 * its knees give under it. Laid over whatever the body does (`MannequinAvatar.setAction`); walking, it shows through the steps. When each comes is the infection's (`UNDEAD_INFECTION.accelerated`).
 */
import { skeleton as pure } from '@adatechnology/game-characters'

import type { MannequinAvatar } from '../avatar/mannequin-avatar'

/** Design values, no source: seconds it comes over in, how much of it a walking body shows, and how fast a clock put forward is caught up with (times). */
const COMES_IN = 1.6
const WALKING_SHARE = 0.35
const SHARE_EASE = 3
const CATCHES_UP = 1.8
/** Seconds between two fits of coughing, and of one. */
const COUGH = { every: 7.5, lasts: 1.5, beats: 3 } as const
/** Seconds between two times its knees give, and how long one takes. */
const BUCKLE = { every: 5.2, lasts: 1.3 } as const
const SWAY_SECONDS = [3.7, 5.3] as const

const smooth = (t: number): number => {
  const u = Math.min(1, Math.max(0, t))
  return u * u * (3 - 2 * u)
}
/** 0 to 1 and back in the first `lasts` of each `every` seconds. */
const burst = (seconds: number, { every, lasts }: { readonly every: number; readonly lasts: number }): number => {
  const t = (seconds % every) / lasts
  return t >= 1 ? 0 : Math.sin(Math.PI * t) ** 2
}

export type SicknessTimes = { readonly feverSeconds: number; readonly deliriumSeconds: number; readonly deathSeconds: number }
export type AvatarSickness = {
  /** Where it is: `seconds` since the bite. Put forward by much, the body goes there and does not jump. */
  at(seconds: number): void
  end(): void
}

export const createAvatarSickness = (avatar: Pick<MannequinAvatar, 'skeleton' | 'setAction' | 'locomotion'>, wound: { readonly site: pure.BittenSite; readonly side: 'L' | 'R' }, times: SicknessTimes): AvatarSickness => {
  const { skeleton } = avatar
  const [chill, bent, gone] = pure.sickPosesOf(skeleton, wound.site, wound.side) as [Float64Array, Float64Array, Float64Array]
  const poseOf = (angles: Readonly<Record<string, number>>): Float64Array => pure.ground.declaredPose(skeleton, angles)
  const swayAside = poseOf({ 'lumbar.lateralFlexion': 4, 'thoracic.lateralFlexion': 3, 'hipL.abduction': -2, 'hipR.abduction': 2, 'neck.lateralFlexion': -3 })
  const swayAhead = poseOf({ 'lumbar.flexion': 4, 'thoracic.flexion': 3, 'kneeL.flexion': 5, 'kneeR.flexion': 5, 'hipL.flexion': 3, 'hipR.flexion': 3 })
  const cough = poseOf({ 'thoracic.flexion': 13, 'lumbar.flexion': 7, 'neck.flexion': 12, 'jaw.opening': 10, 'kneeL.flexion': 6, 'kneeR.flexion': 6, 'hipL.flexion': 4, 'hipR.flexion': 4 })
  const buckle = poseOf({ 'hipL.flexion': 22, 'kneeL.flexion': 36, 'ankleL.dorsiflexion': 13, 'hipR.flexion': 14, 'kneeR.flexion': 24, 'ankleR.dorsiflexion': 10, 'thoracic.flexion': 9, 'neck.flexion': 9 })
  const shiver = poseOf({ 'elbowL.flexion': 1.6, 'elbowR.flexion': -1.6, 'wristL.flexion': 3, 'wristR.flexion': 3, 'thoracic.twist': 0.8, 'jaw.opening': 1.5, 'neck.twist': 1.2 })
  const { min, max } = pure.limitsOf(skeleton)
  let target = 0
  let seconds = 0
  let clock = 0
  let share = 0
  avatar.setAction((pose, dt) => {
    clock += dt
    seconds += Math.min(target - seconds, Math.max(dt * CATCHES_UP, (target - seconds) * Math.min(1, dt * CATCHES_UP)))
    const isStill = avatar.locomotion.id === 'idle'
    const wanted = isStill ? 1 : WALKING_SHARE
    share += (wanted - share) * Math.min(1, dt * SHARE_EASE)
    const toBent = smooth((seconds - times.feverSeconds * 0.5) / (times.feverSeconds * 0.9))
    const toGone = smooth((seconds - times.deliriumSeconds * 0.85) / ((times.deathSeconds - times.deliriumSeconds) * 0.6))
    const coughs = burst(clock, COUGH) * Math.max(0, Math.sin(clock * COUGH.beats * Math.PI * 2 / COUGH.lasts)) * toBent * (1 - 0.6 * toGone)
    const gives = burst(clock + 2, BUCKLE) * toGone
    const [aside, ahead] = SWAY_SECONDS.map((period, n) => Math.sin((clock / period) * Math.PI * 2 + n)) as [number, number]
    const swings = 0.35 + 0.65 * toBent + 0.9 * toGone
    const shakes = Math.sin(clock * 46) * (0.5 + 0.5 * Math.sin(clock * 1.9)) * (0.6 + 0.8 * toGone)
    for (let k = 0; k < pose.length; k++) {
      const from = chill[k]! + (bent[k]! - chill[k]!) * toBent
      const value = from + (gone[k]! - from) * toGone + swayAside[k]! * aside * swings + swayAhead[k]! * ahead * swings + cough[k]! * coughs + buckle[k]! * gives + shiver[k]! * shakes
      pose[k] = max[k]! > min[k]! ? Math.min(max[k]!, Math.max(min[k]!, value)) : value
    }
    return { weight: share * smooth(clock / COMES_IN), lids: 0.15 + 0.35 * toGone, takesArms: isStill }
  })
  return {
    at: (since) => void (target = Math.max(target, since)),
    end: () => avatar.setAction(null),
  }
}
