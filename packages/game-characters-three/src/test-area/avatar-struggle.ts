/**
 * A person held by one that bites (`undead_bite`): it leans back from the mouth with the neck drawn away, sinks on its knees to hold its ground and works at the other's ribs with one hand and
 * then the other. Laid over whatever the body does (`MannequinAvatar.setAction`), eased in and out, and let go for a moment when the person throws a blow of its own (`pause`).
 */
import { skeleton as pure } from '@adatechnology/game-characters'

import type { MannequinAvatar } from '../avatar/mannequin-avatar'

/** The middles of the two bodies while the mouth is at the neck (m): along the line between them, and how far the biter stands to the side the neck is bared on. */
export const HELD_CLOSE = { ahead: 0.4, aside: 0.07 } as const

/** Seconds to be seized and to be free again; one push of a hand, and how much of it is a slower sway of the whole body. Design values, no source. */
const EASE_IN = 0.22
const EASE_OUT = 0.35
const PUSH_SECONDS = 0.62
const SWAY_SECONDS = 1.7

const both = (angles: Readonly<Record<string, number>>): Record<string, number> => {
  const out: Record<string, number> = {}
  for (const [name, value] of Object.entries(angles)) {
    const [joint, axis] = name.split('.')
    out[`${joint}L.${axis}`] = out[`${joint}R.${axis}`] = value
  }
  return out
}
const HELD = {
  ...both({ 'shoulder.flexion': -12, 'shoulder.abduction': 22, 'elbow.flexion': 116, 'wrist.flexion': -25 }),
  'lumbar.flexion': -5, 'thoracic.flexion': -8, 'neck.flexion': -6, 'neck.lateralFlexion': 20, 'head.lateralFlexion': 8, 'neck.twist': 18, 'jaw.opening': 9,
  'hipL.flexion': 22, 'kneeL.flexion': 26, 'ankleL.dorsiflexion': 6, 'hipR.flexion': -8, 'kneeR.flexion': 20, 'ankleR.dorsiflexion': 14,
}
/** What a hand's push adds, and the sway. */
const pushOf = (side: 'L' | 'R'): Record<string, number> => ({ [`shoulder${side}.flexion`]: 26, [`elbow${side}.flexion`]: -34, 'thoracic.twist': side === 'L' ? -9 : 9, 'lumbar.twist': side === 'L' ? -4 : 4 })
const SWAY = { 'lumbar.lateralFlexion': 5, 'thoracic.lateralFlexion': 4, 'neck.lateralFlexion': 5, 'thoracic.flexion': -4, 'kneeL.flexion': 7, 'hipL.flexion': 5 }

export type AvatarStruggle = {
  /** Held another way now: it is dragged over to that pose. `byBoth`: one more has hold of it, and its arms are not its own any more. */
  to(pose: Float64Array, byBoth?: boolean): void
  /** Held from behind: it doubles over, swings round and drives the elbow of `side` back into it. Seconds till it lands. */
  breakBack(side: 'L' | 'R'): number
  /** Lets the arms go for `seconds`: the person strikes. */
  pause(seconds: number): void
  /** The hold is over: it eases back to what the body does. */
  end(): void
}

/** The pose a known bite wants of the one bitten (`BiteHold.victim`) and the side it is on: only the other forearm works (its upper arm is held), and nothing takes the skin from the mouth. */
export type StruggleBite = { readonly pose: Float64Array; readonly side: 'L' | 'R'; /** Both arms are held: only the head is its own to throw about. */ readonly isPinned?: boolean; /** Held by a leg: its arms and what they hold stay its own, to aim and to strike with. */ readonly isArmed?: boolean; /** Held from behind: the arm on the bite's side works back at the ribs of the one behind, and the body heaves under it. */ readonly isBehind?: boolean }
/** Pinned, the head goes from side to side, and the seconds it takes to be dragged to another pose. */
const TOSS = { 'neck.twist': 12, 'head.twist': 5, 'neck.lateralFlexion': 5, 'jaw.opening': 5 }
const TOSS_SECONDS = 0.95
const DRAGGED_IN = 0.55

/** The body heaves under the one on its back: little, the teeth are in it. */
const HEAVE = { 'lumbar.flexion': 4, 'thoracic.twist': 4, 'kneeL.flexion': 6, 'kneeR.flexion': 6 }
/** The elbow thrown back: drawn forward across the body, then back past the ribs with the trunk behind it. Said for the left. Seconds of the keys; design values, no source. */
const ELBOW_BACK = [
  { at: 0.2, angles: { 'shoulderL.flexion': 58, 'shoulderL.abduction': 14, 'elbowL.flexion': 96, 'thoracic.twist': -22, 'lumbar.twist': -5, 'lumbar.flexion': 26, 'thoracic.flexion': 16, 'neck.twist': 10, 'hipL.flexion': 42, 'kneeL.flexion': 44, 'ankleL.dorsiflexion': 16, 'hipR.flexion': 34, 'kneeR.flexion': 44, 'ankleR.dorsiflexion': 20, 'shoulderR.flexion': 30, 'elbowR.flexion': 90 } },
  { at: 0.36, angles: { 'shoulderL.flexion': -46, 'shoulderL.abduction': 34, 'elbowL.flexion': 124, 'thoracic.twist': 25, 'lumbar.twist': 5, 'lumbar.flexion': 6, 'thoracic.flexion': 4, 'neck.twist': 40, 'head.twist': 12, 'hipL.flexion': 18, 'kneeL.flexion': 26, 'ankleL.dorsiflexion': 10, 'hipR.flexion': 16, 'kneeR.flexion': 34, 'ankleR.dorsiflexion': 20, 'shoulderR.flexion': 34, 'shoulderR.abduction': 12, 'elbowR.flexion': 100 } },
  { at: 0.5, angles: { 'shoulderL.flexion': -38, 'shoulderL.abduction': 36, 'elbowL.flexion': 112, 'thoracic.twist': 25, 'lumbar.twist': 5, 'lumbar.flexion': 4, 'thoracic.flexion': 4, 'neck.twist': 40, 'head.twist': 12, 'hipL.flexion': 16, 'kneeL.flexion': 24, 'ankleL.dorsiflexion': 10, 'hipR.flexion': 14, 'kneeR.flexion': 30, 'ankleR.dorsiflexion': 18, 'shoulderR.flexion': 36, 'shoulderR.abduction': 12, 'elbowR.flexion': 100 } },
] as const
const ELBOW_LANDS = 0.36
const mirrored = (angles: Readonly<Record<string, number>>): Record<string, number> =>
  Object.fromEntries(Object.entries(angles).map(([name, value]) => {
    const [joint, axis] = name.split('.') as [string, string]
    if (/[LR]$/.test(joint)) return [`${joint.slice(0, -1)}${joint.endsWith('L') ? 'R' : 'L'}.${axis}`, value]
    return [name, axis === 'twist' || axis === 'lateralFlexion' ? -value : value]
  }))

/** A push over its half of the beat (-1 to 1): it starts from rest and ends at rest. */
const easedPush = (beat: number): number => {
  const u = Math.max(0, beat)
  return u * u * (3 - 2 * u)
}

export const createAvatarStruggle = (avatar: Pick<MannequinAvatar, 'skeleton' | 'setAction'>, bite?: StruggleBite): AvatarStruggle => {
  const poseOf = (angles: Readonly<Record<string, number>>): Float64Array => pure.ground.declaredPose(avatar.skeleton, angles)
  const armOf = (side: 'L' | 'R'): Record<string, number> => (bite?.isPinned || (bite?.side === side) !== (bite?.isBehind === true) ? {} : bite ? { [`shoulder${side}.flexion`]: 4, [`elbow${side}.flexion`]: -30 } : pushOf(side))
  const [left, right, sway] = [armOf('L'), armOf('R'), bite?.isBehind ? HEAVE : bite ? {} : SWAY].map(poseOf) as [Float64Array, Float64Array, Float64Array]
  const held = Float64Array.from(bite?.pose ?? poseOf(HELD))
  const toss = poseOf(TOSS)
  const before = Float64Array.from(held)
  let next: Float64Array | null = null
  let dragged = 0
  let isPinned = bite?.isPinned === true
  let seconds = 0
  let weight = 0
  let pausedFor = 0
  let isOver = false
  let blow: { readonly keys: readonly { readonly at: number; readonly pose: Float64Array }[]; time: number; readonly from: Float64Array } | null = null
  const last = Float64Array.from(held)
  avatar.setAction((pose, dt) => {
    seconds += dt
    pausedFor = Math.max(0, pausedFor - dt)
    weight = isOver || pausedFor > 0 ? Math.max(0, weight - dt / EASE_OUT) : Math.min(1, weight + dt / EASE_IN)
    if (isOver && weight === 0) avatar.setAction(null)
    if (next) {
      dragged = Math.min(1, dragged + dt / DRAGGED_IN)
      const w = dragged * dragged * (3 - 2 * dragged)
      for (let k = 0; k < held.length; k++) held[k] = before[k]! + (next[k]! - before[k]!) * w
      if (dragged === 1) next = null
    }
    const tossed = isPinned ? 0.7 * Math.sin((seconds / TOSS_SECONDS) * Math.PI * 2) + 0.3 * Math.sin((seconds / TOSS_SECONDS) * Math.PI * 4.7) : 0
    const hands = isPinned ? 0 : 1
    const beat = Math.sin((seconds / PUSH_SECONDS) * Math.PI)
    const swing = Math.sin((seconds / SWAY_SECONDS) * Math.PI * 2)
    const [pushL, pushR] = [easedPush(beat), easedPush(-beat)]
    for (let k = 0; k < pose.length; k++) pose[k] = held[k]! + (left[k]! * pushL + right[k]! * pushR) * hands + sway[k]! * swing + toss[k]! * tossed
    if (blow) {
      blow.time += dt
      const { keys, time } = blow
      const n = keys.findIndex(({ at }) => time < at)
      const to = n < 0 ? keys[keys.length - 1]! : keys[n]!
      const [from, start] = n < 0 ? [to.pose, 0] : n === 0 ? [blow.from, 0] : [keys[n - 1]!.pose, keys[n - 1]!.at]
      const u = n < 0 ? 1 : (time - start) / (to.at - start)
      const w = u * u * (3 - 2 * u)
      for (let k = 0; k < pose.length; k++) pose[k] = from[k]! + (to.pose[k]! - from[k]!) * w
    } else last.set(pose)
    return { weight: weight * weight * (3 - 2 * weight), lids: 0, takesArms: !isOver && pausedFor === 0 && !(bite?.isArmed && !isPinned) }
  })
  return {
    to(pose, byBoth = true) {
      before.set(held)
      next = pose
      dragged = 0
      isPinned = isPinned || byBoth
    },
    breakBack(side) {
      blow = { keys: ELBOW_BACK.map(({ at, angles }) => ({ at, pose: poseOf(side === 'L' ? angles : mirrored(angles)) })), time: 0, from: Float64Array.from(last) }
      return ELBOW_LANDS
    },
    pause: (length) => void (pausedFor = Math.max(pausedFor, length)),
    end: () => void (isOver = true),
  }
}
