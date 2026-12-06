/**
 * Uses of an item in the hand that holds no liquid (spec 015 R5): eating with the hand, taking a pill, putting on a dressing, rubbing soap in. A use is keys of where the
 * item goes from the hand that holds it, in the frame of the eye (x to the right, y up, z back towards the eye; the mouth, measured on the body's own head (`avatar.mouth()` of game-characters-three), is `HAND_USE_MOUTH`: a bite, a pill or a swallow takes the item's end there, `entersTheMouth`), the same frame
 * as the fluid uses of game-fluids, so a host moves the hand and the item alike for both. `body` tells the body which arms take part. Engine-agnostic and pure:
 * the host reads `pose()` each frame and acts on the events (a bite shrinks the food, the end spends it). Data in `data/hand-uses.json`; a game adds its own.
 */
import type { WashSurface } from '@adatechnology/game-contracts'

import handUsesJson from './data/hand-uses.json'

/**
 * What happens at a key: a bite taken, a pill or a sip swallowed, the dressing pressed on, soap rubbed; a switch pressed (a flashlight), a flame struck (a lighter), a knob
 * turned and words spoken (a radio), a key turned in its lock. Washing: one `dose` of what the item spends taken (soap rubbed into the hands, shampoo poured in the
 * palm, toothpaste squeezed on the brush), foam left on the key's `surface` (`lather`), the surface held under the water (`rinse`), the foam of the mouth spat out
 * (`spit`) and the hands shaken dry (`dry`). Paper read before the eyes (`read`), a piece of clothing pulled on (`dress`), a device's button pressed (`press`).
 */
export type HandUseAction = 'bite' | 'swallow' | 'apply' | 'scrub' | 'switch' | 'ignite' | 'tune' | 'talk' | 'turn' | 'dose' | 'lather' | 'rinse' | 'spit' | 'dry' | 'read' | 'dress' | 'press'
/**
 * Which arms the use takes: the item to the `mouth`, both hands together in front of the body (`two_hands`), the one `hand` that holds it raised before the chest,
 * that arm stretched out to `reach` something ahead (a lock), the hand that holds it going over the other forearm, the chest and the belly (`body`, soap in the
 * shower), or both hands up rubbing the top of the head (`scalp`, shampoo).
 */
export type HandUseBody = 'mouth' | 'two_hands' | 'hand' | 'reach' | 'body' | 'scalp'

/** Where washing leaves foam or rinses it: the hands, the forearms, the chest and belly, the hair, the mouth, or the item itself (a toothbrush); the washing vocabulary of game-contracts. */
export type HandUseSurface = WashSurface

export interface HandUseKey {
  readonly t: number
  readonly position: readonly [number, number, number]
  readonly rotation: readonly [number, number, number]
  readonly action?: HandUseAction
  /** The item is at what the use reaches for at this key (a key in its lock): `aimHandUse` moves it there when the host has a target. */
  readonly reach?: boolean
  /** The surface a `lather`, `rinse`, `spit` or `dry` acts on; on a key without an action of a use worked against the body (`between: 'body'`), the surface the pose is on. */
  readonly surface?: HandUseSurface
}

export interface HandUseDef {
  readonly id: string
  readonly body: HandUseBody
  /**
   * `palms`: the thing is worked between both palms (soap rubbed into the hands, a dish held in one hand and scrubbed by the other). The keys then turn the pair of hands
   * from palms together before the chest (`PALMS_HAND` of game-player), whatever the thing's proportions, and the other hand faces the one that holds it across the thing.
   * `body`: the thing is worked between the palm that holds it and the body (soap over the other forearm, the chest and the belly). The keys turn the hand that holds it
   * from `PALMS_HAND` as with `palms`, so a key says which way the palm faces, whatever the thing's proportions; each key's `surface` says what the palm works there.
   * Absent: the keys turn the thing itself, and a `two_hands` use lays the other hand beside the holding one (a sheet read, a dressing).
   */
  readonly between?: 'palms' | 'body'
  readonly duration: number
  readonly keys: readonly HandUseKey[]
  readonly note?: string
}

/** An action reached: which one, and the share of the use's actions done with it (the third bite of three is 1). */
export interface HandUseEvent {
  readonly action: HandUseAction
  readonly share: number
  /** The key's surface, when it names one. */
  readonly surface?: HandUseSurface
}

export interface HandUsePlayer {
  readonly def: HandUseDef
  readonly time: number
  readonly done: boolean
  /** Where the item is now, from the hand's rest: position in the eye's frame and rotation as Euler XYZ. */
  pose(): { position: [number, number, number]; rotation: [number, number, number] }
  /** Advances the use; answers the actions reached in this step. */
  update(dt: number): HandUseEvent[]
  cancel(): void
}

/** The hand a use is played with: the data is written for the right hand; a left-handed player (or the other hand) plays its mirror image. */
export type HandUseSide = 'R' | 'L'

export const HAND_USES: readonly HandUseDef[] = handUsesJson as unknown as readonly HandUseDef[]

/** The hand use with that id, among `defs`. */
export const handUseOf = (id: string, defs: readonly HandUseDef[] = HAND_USES): HandUseDef | undefined => defs.find((def) => def.id === id)

/**
 * Where the shoulder of the hand that reaches sits, in the eye's frame (x right, y up, z back toward the eye), metres: an adult's right shoulder is some 17 cm to the
 * side of the eyes, 24 cm under them and a little behind. The reach is measured from it, not from the eye: a hand reaches farther forward and down than up.
 */
export const HAND_USE_SHOULDER: readonly [number, number, number] = [0.17, -0.24, 0.04]
/** The shoulder of each hand in the eye's frame: the left one is the right one across the eye's middle plane (x = 0). */
export const HAND_USE_SHOULDERS: Readonly<Record<HandUseSide, readonly [number, number, number]>> = {
  R: HAND_USE_SHOULDER,
  L: [-HAND_USE_SHOULDER[0], HAND_USE_SHOULDER[1], HAND_USE_SHOULDER[2]],
}
/** The arm's length from the shoulder to the middle of what the hand grips, metres (an adult's arm, the hand closed round a handle). */
export const HAND_USE_ARM = 0.66

/** The mouth of the body in the eye's frame (x right, y up, z back toward the eye), metres: some 6 cm under the eyes and a little behind the plane of the eyes; the head's own measure, which the room's test holds the data to. */
export const HAND_USE_MOUTH: readonly [number, number, number] = [0, -0.062, 0.014]

/** The actions that put the item into the mouth: a bite, a swallow. */
const INTO_THE_MOUTH: ReadonlySet<HandUseAction> = new Set(['bite', 'swallow'])
/** The actions that work the item inside the mouth when their surface is the mouth: a toothbrush scrubbing (`lather`) and the foam spat out round it (`spit`). */
const IN_THE_MOUTH: ReadonlySet<HandUseAction> = new Set(['lather', 'spit'])
/**
 * Whether a use puts the item into the mouth (a bite or a swallow, or a thing worked in the mouth: a toothbrush scrubbing the teeth): then its keys name where the item's end goes (the end out of the fist on the thumb's side, game-player `useEndOf`), not its
 * middle, so a long thing and a short one both meet the lips with that end and the fist stays back by the thing's own length.
 */
export const entersTheMouth = (def: { readonly keys: readonly { readonly action?: string; readonly surface?: string }[] }): boolean =>
  def.keys.some((key) => key.action !== undefined && (INTO_THE_MOUTH.has(key.action as HandUseAction) || (key.surface === 'mouth' && IN_THE_MOUTH.has(key.action as HandUseAction))))

/** A key seen in the mirror across the eye's middle plane (x = 0): the position's x changes side, and so do the turns about y and z (a turn about x, nodding, stays). */
/** What a key of any use played by the hand needs to be seen in the mirror: the hand uses here and the liquid uses of game-fluids share this frame. */
export type MirrorableKey = { readonly position: readonly [number, number, number]; readonly rotation: readonly [number, number, number] }
const mirrorKey = <TKey extends MirrorableKey>(key: TKey): TKey => ({
  ...key,
  position: [-key.position[0], key.position[1], key.position[2]],
  rotation: [key.rotation[0], -key.rotation[1], -key.rotation[2]],
})

/**
 * The use as played by the hand `side`: the data as it is for the right hand, its mirror image for the left one (a left-handed player, or the item in the other hand).
 * Every use has both versions, so a body never plays a right-hand motion with its left hand.
 */
export const handUseForSide = <TDef extends { readonly keys: readonly MirrorableKey[] }>(def: TDef, side: HandUseSide): TDef =>
  side === 'R' ? def : { ...def, keys: def.keys.map(mirrorKey) }

/**
 * The use with its `reach` keys moved onto `target` (a point in the eye's frame, as the keys are: a lock seen ahead, the stream under a tap), kept within the arm's
 * length of the shoulder of the hand that plays it (`HAND_USE_SHOULDERS[side]`, `HAND_USE_ARM`; `def` already in that hand's version, `handUseForSide`); the keys keep how they lay around the first reach key, so a key still goes in, turns and comes out.
 * Without reach keys the use is returned as it is.
 */
export const aimHandUse = (def: HandUseDef, target: readonly [number, number, number], side: HandUseSide = 'R'): HandUseDef => {
  const anchor = def.keys.find((key) => key.reach)
  if (!anchor) return def
  const [sx, sy, sz] = HAND_USE_SHOULDERS[side]
  const length = Math.hypot(target[0] - sx, target[1] - sy, target[2] - sz)
  const k = length > HAND_USE_ARM ? HAND_USE_ARM / length : 1
  const reached = [sx + (target[0] - sx) * k, sy + (target[1] - sy) * k, sz + (target[2] - sz) * k] as const
  const shift = [reached[0] - anchor.position[0], reached[1] - anchor.position[1], reached[2] - anchor.position[2]] as const
  const moved = (key: HandUseKey): HandUseKey => ({ ...key, position: [key.position[0] + shift[0], key.position[1] + shift[1], key.position[2] + shift[2]] })
  return { ...def, keys: def.keys.map((key) => (key.reach ? moved(key) : key)) }
}

const lerp = (a: readonly number[], b: readonly number[], k: number): [number, number, number] => [
  a[0]! + (b[0]! - a[0]!) * k,
  a[1]! + (b[1]! - a[1]!) * k,
  a[2]! + (b[2]! - a[2]!) * k,
]

/** Plays a hand use: the pose between its keys, and its actions as the time passes them. */
export const createHandUse = (def: HandUseDef): HandUsePlayer => {
  const keys = [...def.keys].sort((a, b) => a.t - b.t)
  const actions = keys.filter((key) => key.action !== undefined)
  let time = 0
  let reached = 0
  let done = keys.length === 0 || def.duration <= 0
  const pose = (): { position: [number, number, number]; rotation: [number, number, number] } => {
    const first = keys[0]
    if (!first) return { position: [0, 0, 0], rotation: [0, 0, 0] }
    let index = 0
    while (index + 1 < keys.length && keys[index + 1]!.t <= time) index++
    const a = keys[index]!
    const b = keys[Math.min(index + 1, keys.length - 1)]!
    const k = b.t > a.t ? Math.min(1, Math.max(0, (time - a.t) / (b.t - a.t))) : 1
    return { position: lerp(a.position, b.position, k), rotation: lerp(a.rotation, b.rotation, k) }
  }
  return {
    def,
    get time() {
      return time
    },
    get done() {
      return done
    },
    pose,
    update(dt) {
      if (done) return []
      time = Math.min(def.duration, time + Math.max(0, dt))
      const events: HandUseEvent[] = []
      while (reached < actions.length && actions[reached]!.t <= time) {
        reached++
        const key = actions[reached - 1]!
        events.push({ action: key.action!, share: reached / actions.length, ...(key.surface ? { surface: key.surface } : {}) })
      }
      done = time >= def.duration
      return events
    },
    cancel() {
      done = true
    },
  }
}
