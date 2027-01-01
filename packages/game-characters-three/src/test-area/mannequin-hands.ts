import type { BodyCapabilities, SegmentSide } from '@adatechnology/game-characters'

import type { THREE_NS, Three } from '../three'
import type { MannequinAvatar } from '../avatar/mannequin-avatar'

/**
 * What the hands of a wounded body may do (owner, 2026-12-27: a wound in a hand or an arm changes what it holds). The rule is the SDK's (`createWoundCapabilities`); this is the one place it is read for the hands: the
 * guns, the blows and the grabs all ask it.
 */
export type HandsUse = {
  /** Both hands hold and both arms raise: what takes two hands can be used. */
  readonly both: boolean
  /** The hand holds and its arm raises: it helps the other one, strikes, pushes, takes hold of someone. */
  works(side: SegmentSide): boolean
  /** A gun stays in that hand: it holds, and one of the two hands at least can work a gun. One that takes both (`GunnerGun.bothHands`) stays only with both. */
  keeps(side: SegmentSide, bothHands?: boolean): boolean
  /** Shake of what that arm aims, 0 to 1. */
  shake(side: SegmentSide): number
  /** Share of the grip left in the hands on a gun: that hand's, or the mean of the two. */
  strength(side: SegmentSide, hands: 1 | 2): number
}

/** Read live: `capabilities` is the body's one object for its life. */
export const handsUseOf = (capabilities: BodyCapabilities): HandsUse => {
  const { hands, arms } = capabilities
  return {
    get both() {
      return capabilities.reload === 'both'
    },
    works: (side) => hands[side].canHold && arms[side].canRaise,
    keeps: (side, bothHands) => (bothHands ? capabilities.reload === 'both' : hands[side].canHold && capabilities.reload !== 'none'),
    shake: (side) => arms[side].aimShake,
    strength: (side, count) => (count === 1 ? hands[side].strength : (hands.L.strength + hands.R.strength) / 2),
  }
}

/** The blow both palms are in. */
const BOTH_ARMS = 'shove_two_hands'
const STRAIGHTS = ['jab', 'punch_right'] as const
/** The blow a body throws when `asked` is: the same one while its arm works, the straight of the other arm, or null with no arm for it. `handOf`: the hand each blow is thrown with. */
export const blowByArms = (hands: HandsUse, asked: string, handOf: (id: string) => SegmentSide | undefined): string | null => {
  if (hands.both) return asked
  const side = handOf(asked)
  // (no blow of the hands: a kick)
  if (side === undefined) return asked
  if (asked === BOTH_ARMS) return null
  if (hands.works(side)) return asked
  return STRAIGHTS.find((id) => {
    const by = handOf(id)
    return by !== undefined && by !== side && hands.works(by)
  }) ?? null
}

/** How far the muzzle of an arm that shakes all it can goes to a side and up, radians; how fast the shake comes and goes, 1/s; and the turns of it a second. CHOSEN. */
const SHAKE = { across: 0.04, up: 0.05, rate: 5, turns: [1.7, 4.3, 2.3, 5.1] } as const
/** How far off the aim the rounds of an arm that shakes by `share` go, degrees (`WeaponStance.unsteadyDeg`): as far as its muzzle does, by tenths. */
export const unsteadyOf = (share: number): number => Math.round((SHAKE.up * share * 1800) / Math.PI) / 10
/** Under this much of it there is none. */
const STEADY = 0.002
export type AimShake = {
  /** The turn of the gun about its grip this frame (`FirearmInHand.strain`), null while it is steady. */
  readonly now: { readonly by: THREE_NS.Vector3; readonly turn: THREE_NS.Quaternion } | null
  /** Once a frame, toward `asked` (0 to 1). */
  step(dt: number, asked: number): void
}

/** The aim of a hurt arm: the gun shakes about the grip, not the eyes. */
export const createAimShake = (THREE: Three): AimShake => {
  const strain = { by: new THREE.Vector3(), turn: new THREE.Quaternion() }
  const angles = new THREE.Euler()
  let share = 0, t = 0
  const wave = (a: number, b: number): number => 0.7 * Math.sin(a * 2 * Math.PI * t) + 0.3 * Math.sin(b * 2 * Math.PI * t)
  return {
    get now() {
      return share > STEADY ? strain : null
    },
    step(dt, asked) {
      share += (asked - share) * (1 - Math.exp(-SHAKE.rate * dt))
      if (share <= STEADY) {
        t = 0
        return
      }
      t += dt
      const [a, b, c, d] = SHAKE.turns
      strain.turn.setFromEuler(angles.set(SHAKE.up * share * wave(a, b), SHAKE.across * share * wave(c, d), 0))
    },
  }
}

/** A gun let go of: where it is and how it goes, in the world. */
export type DroppedGun = { readonly weapon: string; readonly at: THREE_NS.Vector3; readonly turned: THREE_NS.Quaternion; readonly velocity: THREE_NS.Vector3; readonly spin: THREE_NS.Vector3 }
/** A gun rolls about its barrel this fast as the fingers open under it, rad/s: enough to land on its side even from the hand of a body that lies. CHOSEN. */
const ROLLS = 4
/** A gun a hurt hand lets go of: from where it is drawn now it falls. */
export const letFall = (THREE: Three, weapon: string, model: THREE_NS.Object3D): DroppedGun => {
  const at = new THREE.Vector3(), turned = new THREE.Quaternion()
  model.updateWorldMatrix(true, false)
  model.matrixWorld.decompose(at, turned, new THREE.Vector3())
  return { weapon, at, turned, velocity: new THREE.Vector3(), spin: new THREE.Vector3(ROLLS, 0, 0).applyQuaternion(turned) }
}

/** The hand the body's blow `id` is thrown with; undefined for one of no hand (a kick). */
export const handOfBlow = ({ fight }: Pick<MannequinAvatar, 'fight'>, id: string): SegmentSide | undefined => {
  // (its clip may not have been read yet)
  fight.phasesOf(id)
  return fight.fistOf(id)?.hand
}
/** The arm of the blow playing still does it: one hurt on its way lands nothing. */
export const armArrives = (hands: HandsUse | null, avatar: Pick<MannequinAvatar, 'fight'>, id = avatar.fight.strike): boolean => {
  if (!hands || hands.both || id === null) return true
  const side = handOfBlow(avatar, id)
  return side === undefined || (id === BOTH_ARMS ? false : hands.works(side))
}
