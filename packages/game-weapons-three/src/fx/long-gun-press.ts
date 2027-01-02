import type * as THREE_NS from 'three'

import type { AttachmentDef, MountKind } from '@adatechnology/game-weapons'

import { mountFrame } from '../models/attachments/mount-frames'
import type { FramedModel } from '../models/attachments/mount-frames'
import { LONG_GUN_TIMES } from './long-gun-handling'
import type { LongGunHandling } from './long-gun-handling'

/**
 * The support hand switching a light or a laser on a long gun on and off: it leaves the forend, puts its thumb on the tail cap, pushes, and goes back. The gun leaves the
 * shoulder for it (the gesture `press` of `LongGunHandling`, which keeps its time and clicks); the light changes at the push, which whoever draws the gun reads off `time`.
 */
type Three = typeof THREE_NS
type Frame = { readonly position: THREE_NS.Vector3; readonly quaternion: THREE_NS.Quaternion }
type Switch = { readonly at: THREE_NS.Vector3; /** On the side the support hand comes from. */ readonly isOwn: boolean }
type Place = 'rail_bottom' | 'rail_left' | 'rail_right'
const keyOf = (place: string, id: string): string => `${place}:${id}`
const PLACES: readonly Place[] = ['rail_bottom', 'rail_left', 'rail_right']

/** A tube clamp puts an accessory half its length ahead of the place (`fitAttachmentModels`); the switch is this far ahead of its rear end; how far the thumb pushes, metres. */
const CAP = 0.008
/** A digit comes this far off the switch before it pushes it, out to the support side of the gun: what is seen of a press by a hand that is already there, metres. */
const TAP = 0.018
/** How far ahead of the palm the digits are that do it, along the barrel: the hand of the forend is slid until they are at the switch, metres. */
const DIGITS_AHEAD = 0.03
const LENGTH = 0.08
/** An accessory's body stands this far off its mount (`buildLaser`, `buildLight`), and is this thick when its data does not say, metres. */
const STANDS = 0.004
const THICK = 0.025
/**
 * The end of the thumb of the hand closed on the forend, in that hand's frame (`z` toward the thumb), metres. A switch on the support hand's own side has no finger at it, they go round the other: the hand
 * goes up that side of the gun with its palm to it, the thumb along the barrel onto the rear end.
 */
const THUMB = { x: 0.088, y: -0.014, z: 0.044 } as const
/** How far off the straight way the palm goes round the corner of the forend to that side and back, metres. */
const ROUND = 0.03

const eased = (from: number, to: number, at: number): number => {
  const k = Math.min(1, Math.max(0, (at - from) / (to - from)))
  return k * k * (3 - 2 * k)
}

export const createLongGunPress = (THREE: Three, model: FramedModel, side: 'R' | 'L', defs: readonly AttachmentDef[], gestures: LongGunHandling) => {
  const T = LONG_GUN_TIMES.press
  /** The support side of the gun: the left of a right-handed shooter. */
  const own = side === 'R' ? -1 : 1
  const switched = defs.filter((def) => def.light || def.laser)
  /** Where the switch of each accessory is on the gun, by its mount and its id; null under the barrel, where the thumb of the forend hand is at it already and the hand is not slid. */
  const switches = new Map(PLACES.flatMap((place) => switched.filter((def) => def.mounts.includes(place as MountKind)).flatMap((def): [string, Switch | null][] => {
    const frame = mountFrame(model, place), key = keyOf(place, def.id)
    if (!frame) return []
    if (place === 'rail_bottom') return [[key, null]]
    const { length = LENGTH, diameter = THICK, height } = def.dims ?? {}
    const middle = frame.position[0] + (model.parts.places?.[place]?.clamp ? length / 2 : 0)
    // a flat box has its button on its face, near the middle (`buildAimingLaser`); a tube has it on its rear end
    const at = height === undefined ? { x: middle - length / 2 + CAP, out: diameter / 2 + STANDS } : { x: middle, out: height }
    return [[key, { at: new THREE.Vector3(at.x, frame.position[1], frame.position[2] + frame.side * at.out), isOwn: frame.side === own }]]
  })))
  const target = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() }
  const on = new THREE.Vector3()
  const inverse = new THREE.Quaternion(), turned = new THREE.Quaternion(), aligned = new THREE.Quaternion(), thumb = new THREE.Vector3(), ahead = new THREE.Vector3(1, 0, 0)
  /** The hand with its thumb's end on a switch on its own side, `short` of it, in the gun's frame, from how it holds the forend (`target`, the same frame): into `target`, by `share` of the way. */
  const toOwn = (at: THREE_NS.Vector3, short: number, share: number): void => {
    turned.setFromAxisAngle(ahead, (-own * Math.PI) / 2).multiply(target.quaternion)
    // the palm is flat to the side of the gun now: turned in its own plane until the thumb lies along the barrel
    thumb.set(THUMB.x, THUMB.y, -own * THUMB.z).applyQuaternion(turned).setZ(0).normalize()
    turned.premultiply(aligned.setFromUnitVectors(thumb, ahead))
    thumb.set(THUMB.x, THUMB.y, -own * THUMB.z).applyQuaternion(turned)
    on.copy(at).sub(thumb)
    on.x -= short
    target.position.lerp(on, share)
    // round the corner of the forend, not through it
    const round = ROUND * Math.sin(Math.PI * share) * Math.SQRT1_2
    target.position.y -= round
    target.position.z += own * round
    target.quaternion.slerp(turned, share)
  }
  let asked: Switch | null | undefined
  let off = 0
  /** The switch being worked, while the hands are at it. */
  const current = (): Switch | null | undefined => (gestures.active === 'press' ? asked : undefined)
  return {
    get active(): 'press' | null {
      return current() === undefined ? null : 'press'
    },
    /** How far the hand is off the forend, up its own side of the gun, 0..1. */
    get off(): number {
      return current()?.isOwn ? off : 0
    },
    /** Seconds into it: the light changes at `LONG_GUN_TIMES.press.click`. */
    get time(): number {
      return gestures.time
    },
    start(mount: string, id: string): boolean {
      const to = switches.get(keyOf(mount, id))
      if (to === undefined || !gestures.start('press', false, false, to?.isOwn)) return false
      asked = to
      return true
    },
    /** The support hand's place this frame for a gun that lies at `gun`, its forend hand at `forend`; null while nothing is being switched. */
    support(gun: Frame, forend: Frame): Frame | null {
      const at = current()
      if (at === undefined) return null
      // gone with the gesture when it is given up
      const share = Math.min(gestures.away, eased(T.there / 2, T.on, gestures.time) * (1 - eased(T.let, (T.leave + T.seconds) / 2, gestures.time)))
      off = share
      // off the switch as it gets there, in on it at the click, off again as it lets go
      const short = TAP * (1 - eased(T.on, T.click, gestures.time) * (1 - eased(T.click, T.let, gestures.time)))
      inverse.copy(gun.quaternion).invert()
      target.position.copy(forend.position).sub(gun.position).applyQuaternion(inverse)
      target.quaternion.copy(forend.quaternion).premultiply(inverse)
      if (at?.isOwn) toOwn(at.at, short, share)
      else {
        target.position.x += at === null ? 0 : (at.at.x - DIGITS_AHEAD - target.position.x) * share
        target.position.z += own * short * share
      }
      target.position.applyQuaternion(gun.quaternion).add(gun.position)
      target.quaternion.premultiply(gun.quaternion)
      return target
    },
  }
}
