import type * as THREE_NS from 'three'

import type { AttachmentDef, MountKind } from '@adatechnology/game-weapons'

import { handgunPlace } from '../models/attachments/handgun-places'
import type { FramedModel } from '../models/attachments/mount-frames'
import { thumbHoldOf } from './sidearm-thumb'

/**
 * The hands with a handgun's accessories: the support hand takes a light, a laser, a suppressor or a dot sight from the pouch on the belt, brings it to its place and slides it on the rail, screws it
 * on the barrel or sets it on the slide; takes it off by the same way back; and turns it on and off with its thumb.
 */
type Three = typeof THREE_NS
type Triple = readonly [number, number, number]
export type AccessoryAction = 'fit' | 'remove' | 'press'
export type AccessoryPlace = 'rail' | 'muzzle' | 'optic'
export type AccessoryHold = `piece_${AccessoryPlace}` | `press_${AccessoryPlace}`
export const PLACE_OF: Readonly<Partial<Record<MountKind, AccessoryPlace>>> = { rail_bottom: 'rail', muzzle: 'muzzle', rail_top: 'optic' }
const MOUNT_OF: Readonly<Record<AccessoryPlace, MountKind>> = { rail: 'rail_bottom', muzzle: 'muzzle', optic: 'rail_top' }

/** The moments of putting one on, seconds: over the pouch, the hand closed on it, clear of the pouch, before its place, home, let go, the hand round the grip again. Taking it off runs back from the end. */
export const FITS = { over: 0.4, on: 0.52, clear: 0.7, before: 1.08, home: 1.5, let: 1.6, end: 2 } as const
/** Pushing the switch: the thumb on it, pushed, let go, back. */
export const PRESS = { on: 0.26, let: 0.42, end: 0.74, clicks: 0.34 } as const
/** Where the piece waits before it goes home: ahead along the barrel for the rail and the muzzle, over the slide for the sight, metres; the turns of the thread, and how far the wrist goes for each, radians. */
const BEFORE: Readonly<Record<AccessoryPlace, readonly [number, number, number]>> = { rail: [0.045, -0.004, 0], muzzle: [0.03, 0, 0], optic: [0.004, 0.045, 0] }
const THREAD = { turns: 3, wrist: 0.45 } as const
const PALM_HALF = 0.013

/** How the support hand holds each piece for a right-handed shooter, in the piece's frame (it runs along +x from the origin): the way its fingers point, the way its back faces and where along the piece the palm is. */
const HOLDS: Readonly<Record<AccessoryPlace, { readonly fingers: readonly [number, number, number]; readonly back: readonly [number, number, number]; readonly along: number }>> = {
  rail: { fingers: [0.348, -0.254, 0.902], back: [0.817, -0.389, -0.425], along: 0.49 },
  muzzle: { fingers: [0.332, 0.829, 0.45], back: [0.728, -0.528, 0.437], along: 0.34 },
  optic: { fingers: [0.066, 0.902, 0.426], back: [-0.064, 0.43, -0.901], along: 0.4 },
}

/** Where the gun is held for each to be put on: brought in to the chest, its muzzle up (`pitch`), leaning (`lean`) and turned across to the support side (`yaw`), radians; metres from the working shoulder as `HANDGUN_WORK`. */
export type GunDesk = { readonly across: number; readonly up: number; readonly ahead: number; readonly pitch: number; readonly lean: number; readonly yaw: number }
export const DESKS: Record<AccessoryPlace, GunDesk> = {
  rail: { across: 0.057, up: -0.087, ahead: 0.38, pitch: 0.735, lean: -0.194, yaw: 0.347 },
  muzzle: { across: 0.164, up: -0.204, ahead: 0.251, pitch: 0.548, lean: -0.161, yaw: 0.405 },
  optic: { across: 0.107, up: -0.036, ahead: 0.377, pitch: -0.2, lean: 0.317, yaw: 0.76 },
}

/** How far ahead of the gun's origin each place may be for the support arm to work there with the gun on its desk, metres; a gun whose place lies further ahead is brought back by the rest. */
const REACHED: Readonly<Record<AccessoryPlace, number>> = { rail: 0.125, muzzle: 0.21, optic: Infinity }
export const broughtBack = (place: AccessoryPlace, at: Triple): number => Math.max(0, at[0] - REACHED[place])

export type AccessoryHoldAt = {
  readonly place: AccessoryPlace
  /** The hand on the piece, in the piece's own frame, and what its fingers close on there. */
  readonly piece: { readonly offset: THREE_NS.Vector3; readonly quaternion: THREE_NS.Quaternion }
  readonly solids: readonly { readonly center: Triple; readonly half: Triple; readonly axes: readonly [Triple, Triple, Triple] }[]
  /** The thumb on its switch, in the gun's frame; null: it has none. */
  readonly press: { readonly offset: THREE_NS.Vector3; readonly quaternion: THREE_NS.Quaternion; readonly at: THREE_NS.Vector3 } | null
}

/** The holds for every place the gun has, from the measures of what goes there (`defs`: the parts it takes). */
export const accessoryHoldsOf = (THREE: Three, model: FramedModel, defs: readonly AttachmentDef[], side: 'R' | 'L'): readonly AccessoryHoldAt[] =>
  (Object.keys(HOLDS) as AccessoryPlace[]).flatMap((place): AccessoryHoldAt[] => {
    const all = defs.filter((def) => def.mounts.includes(MOUNT_OF[place]) && def.dims)
    const at = all.length > 0 ? handgunPlace(THREE, model, MOUNT_OF[place]) : undefined
    if (!at) return []
    // one hold for all that goes there, closed on the largest
    const { length = 0, diameter = 0, width = diameter, height = diameter } = all.map((def) => def.dims!).reduce((most, dims) => (dims.length > most.length ? dims : most))
    const middle: readonly [number, number, number] = [length / 2, place === 'muzzle' ? 0 : ((place === 'optic' ? 1 : -1) * height) / 2, 0]
    const { fingers, back, along } = HOLDS[place]
    const placed = ([x, y, z]: readonly [number, number, number]): THREE_NS.Vector3 => new THREE.Vector3(x, y, side === 'R' ? z : -z)
    const x = placed(fingers).normalize()
    const up = placed(back)
    const y = up.addScaledVector(x, -up.dot(x)).normalize()
    const quaternion = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)))
    const offset = new THREE.Vector3(length * along, middle[1], 0).addScaledVector(y, height / 2 + PALM_HALF)
    const press = place === 'muzzle' ? null : (() => {
      const on = side === 'R' ? -1 : 1
      const [px, py] = at.position
      const point = place === 'rail' ? new THREE.Vector3(px + 0.002, py - height * 0.5 - 0.002, on * (width * 0.44 + 0.0135)) : new THREE.Vector3(px + length * 0.42, py + 0.0046, on * (width / 2 + 0.011))
      return { ...thumbHoldOf(THREE, point, place === 'rail' ? 'spur' : 'near', side), at: point }
    })()
    return [{ place, piece: { offset, quaternion }, solids: [{ center: middle, half: [length / 2, height / 2, width / 2], axes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]] }], press }]
  })

const eased = (from: number, to: number, at: number): number => {
  const k = Math.min(1, Math.max(0, (at - from) / (to - from)))
  return k * k * (3 - 2 * k)
}

/** Where the piece is from its place, `time` into putting it on: what is left of the way along the axis, its turn from home and the hand's about it. */
export const seating = (place: AccessoryPlace, time: number): { readonly left: number; readonly turn: number; readonly hand: number } => {
  const share = Math.min(1, Math.max(0, (time - FITS.before) / (FITS.home - FITS.before)))
  if (place !== 'muzzle') return { left: 1 - eased(0, 1, share), turn: 0, hand: 0 }
  // on to the thread, then turn after turn: the hand goes with it, lets it slip and comes back for the next
  const threaded = Math.max(0, (share - 0.25) / 0.75) * THREAD.turns
  const step = Math.min(THREAD.turns - 1, Math.floor(threaded)), part = Math.min(1, threaded - step)
  const goes = eased(0, 0.62, part), returns = eased(0.62, 1, part)
  const next = step < THREAD.turns - 1 ? 1 : 0
  return { left: 1 - 0.55 * eased(0, 0.25, share) - 0.45 * ((step + goes) / THREAD.turns), turn: (step + goes - THREAD.turns) * THREAD.wrist * 2, hand: threaded > 0 ? THREAD.wrist * ((2 * goes - 1) * (1 - returns) - returns * next) : -THREAD.wrist * eased(0, 0.25, share) }
}
export const beforePlace = (THREE: Three, place: AccessoryPlace): THREE_NS.Vector3 => new THREE.Vector3(...BEFORE[place])
