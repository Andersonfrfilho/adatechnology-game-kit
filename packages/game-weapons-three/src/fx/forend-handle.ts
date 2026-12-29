import type * as THREE_NS from 'three'
import { HAND_PALM } from '@adatechnology/game-contracts'

import type { ForendGrip } from '../models/types'
import type { Hold } from './hold-types'

type Three = typeof THREE_NS
type Frame = { readonly position: THREE_NS.Vector3; readonly quaternion: THREE_NS.Quaternion }

/**
 * The left hand round the vertical handle of a forend (`ForendGrip`), from flat on its left side with the fingers ahead: turned about the handle (`turn`), against the forearm that comes from out to the side, the fingers
 * slanted along it (`cant`), as the forearm comes up from under it, radians; the middle of the palm this share of the handle's length down it. Found by search on the
 * drawn hands: the least the wrists bend at the three aims.
 */
export const FOREND_HANDLE = { turn: -0.25, cant: -0.2, down: 0.45 } as const

/** How far the shoulder of the support hand goes forward to the handle, 0..1 of the most (`HeldTool.reaching`): it is one place, there is no holding it nearer. */
export const HANDLE_REACHING = 1
/** Off the shoulder the handle comes in to this share of that arm's length: held at the whole of it, the elbow straight, the hand shook about the handle. */
export const HANDLE_WITHIN = 0.965

/**
 * With the butt in the shoulder the gun does not come in to a short arm: the body turns to it, the shoulder of the support side ahead, by what the arm is short of the handle and no more (turned farther the gun lies in the breast).
 * `most`: radians; `gain`: radians a second for each metre short.
 */
const HANDLE_TURN = { most: 0.15, gain: 12 } as const

/** The body's turn to the handle: `short`, metres the handle is past the arm (under zero, within it). */
export const createHandleTurn = (): { update(dt: number, short: number): number } => {
  let turn = 0
  return { update: (dt, short) => (turn = Math.max(0, Math.min(HANDLE_TURN.most, turn + Math.max(-HANDLE_TURN.most, short) * HANDLE_TURN.gain * dt))) }
}

/** The name of the support hand's hold under the receiver, and how far round the gun it goes to it from the handle, metres. */
export const UNDER_RECEIVER = 'receiver'
export const UNDER_ROUND = 0.07
/** How much of the way its fingers open at the blow, where the wrist ends short of the turn. */
export const UNDER_OPENS = 0.6

/** The section of the handle `down` from its top, between the two drawn on either side of it. */
const sectionAt = (sections: ForendGrip['sections'], down: number): ForendGrip['sections'][number] => {
  const next = Math.max(1, sections.findIndex((section) => section.down >= down))
  const a = sections[next - 1]!, b = sections[next]!
  const k = Math.min(1, Math.max(0, (down - a.down) / (b.down - a.down)))
  const between = (of: 'back' | 'front' | 'halfWidth'): number => a[of] + (b[of] - a[of]) * k
  return { down, back: between('back'), front: between('front'), halfWidth: between('halfWidth') }
}

/** The hand on the handle and the handle in it, measured on the part. `fist`: how far along the fingers a bar of that half thickness lies (`fistRound`). */
export const handleHold = (THREE: Three, grip: ForendGrip, flat: THREE_NS.Quaternion, fist: (half: number) => { readonly along: number }): { readonly anchor: NonNullable<Hold['left']>; readonly haft: NonNullable<Hold['leftHaft']> } => {
  const { turn, cant, down } = FOREND_HANDLE
  const { back: rear, front, halfWidth } = sectionAt(grip.sections, grip.length * down)
  const about = (x: number, y: number, z: number, angle: number): THREE_NS.Quaternion => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(x, y, z), angle)
  const quaternion = about(0, 1, 0, turn).multiply(flat).multiply(about(0, 1, 0, cant))
  const back = new THREE.Vector3(0, 1, 0).applyQuaternion(quaternion), fingers = new THREE.Vector3(1, 0, 0).applyQuaternion(quaternion)
  // half the handle's oval, across the palm
  const half = Math.hypot(((front - rear) / 2) * back.x, halfWidth * back.z)
  const { along } = fist(half), depth = half + HAND_PALM.halfThickness
  const axis = new THREE.Vector3((front + rear) / 2, -grip.length * down, 0)
  return { anchor: { part: grip.pivot, offset: axis.addScaledVector(back, depth).addScaledVector(fingers, -along), quaternion }, haft: { along, depth, half } }
}

/**
 * Seconds the support hand takes from one grip to another as a part that changes it goes on or comes off, the share of them its fingers take to open, and how far round the gun it goes on its way, metres; `leaves`: how far they are still closed as it sets off (closed altogether, the hand would turn about the new grip for what the arm is short of).
 */
const HANDOVER = { seconds: 0.4, opens: 0.3, round: 0.05, leaves: 0.98 } as const

const eased = (k: number): number => k * k * (3 - 2 * k)

/** The support hand going from where another tool of the same gun had it to its grip on this one. */
export interface SupportHandover {
  /** The fingers on their way: open, then closed on the new grip; undefined with no way to go. */
  readonly fingers: { readonly from: string; readonly to: string; readonly share: number } | undefined
  /** From there (the gun's frame); a hand that is already at `grip` has no way to go. */
  start(from: Frame, grip: Frame, /** The way it comes to that grip from, a unit in the gun's frame: a handle from its side, a forend from under it. */ away: readonly [number, number, number]): void
  update(dt: number): void
  /** Takes the place of the hand on its grip (`at`, body space) back to where it is on its way. */
  lay(gun: Frame, at: { position: THREE_NS.Vector3; quaternion: THREE_NS.Quaternion }): void
}

export const createSupportHandover = (THREE: Three): SupportHandover => {
  const position = new THREE.Vector3(), quaternion = new THREE.Quaternion(), was = new THREE.Vector3(), way = new THREE.Vector3(), turned = new THREE.Quaternion()
  const fingers = { from: 'free', to: 'grip', share: 0 }
  let time = Infinity
  return {
    get fingers() {
      if (time >= HANDOVER.seconds) return undefined
      const k = time / HANDOVER.seconds
      fingers.share = k < HANDOVER.opens ? HANDOVER.leaves - HANDOVER.leaves * eased(k / HANDOVER.opens) : eased((k - HANDOVER.opens) / (1 - HANDOVER.opens))
      return fingers
    },
    start(from, grip, away) {
      if (from.position.distanceTo(grip.position) < 1e-3) return
      position.copy(from.position)
      way.fromArray(away)
      quaternion.copy(from.quaternion)
      time = 0
    },
    update(dt) {
      if (time < HANDOVER.seconds) time += dt
    },
    lay(gun, at) {
      if (time >= HANDOVER.seconds) return
      const k = eased(time / HANDOVER.seconds)
      was.copy(position)
      was.applyQuaternion(gun.quaternion).add(gun.position)
      at.position.lerpVectors(was, at.position, k).addScaledVector(was.copy(way).applyQuaternion(gun.quaternion), HANDOVER.round * Math.sin(Math.PI * k))
      at.quaternion.copy(turned.multiplyQuaternions(gun.quaternion, quaternion).slerp(at.quaternion, k))
    },
  }
}
