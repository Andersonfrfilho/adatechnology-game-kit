import { skeleton as pure } from '@adatechnology/game-characters'

import { stillBent } from './mannequin-hit-rising'

/**
 * Where the player's shove goes (owner, 2026-12-22: "socos por região, chutes e todos golpes manuais"): the aim picks the shoulders, the chest or the belly of the body in reach (its back when that is what
 * it shows) when the shove is thrown, and both palms arrive flat on it (`pure.createPalmPush`). A place the arms do not get to from where the bodies stand gives way to the next nearest to the aim.
 */

type Standing = { readonly skeleton: pure.Skeleton; readonly posed: pure.PosedSkeleton; readonly place: { readonly x: number; readonly z: number; readonly yaw: number } }
type Frame = { x: number; y: number; z: number; yaw: number }

/** The palms this near the place asked as it is looked for get there: the last centimetres are closed on the way (metres). */
const REACHED = 0.03
const EVERY_SIDE = 180
/** The arms gone no further than this from the clip toward the body: another posture taken here is not seen as a jump. */
const STILL_BY_THE_CLIP = 0.2
/** A shove down looks for its posture from this much of the way on. */
const PRESS_FROM = 0.02
/** The most the nearer palm may be from the skin of a body on the floor or getting up for the shove to count, metres. */
export const PALMS_ON = 0.03
/** CHOSEN: the same of the edges of the palm (its knuckles and its heel): they count only nearer the skin (on a body arched up off the floor a knuckle rested 13 mm from it, the middle 33 mm). */
const EDGES_ON = 0.015
/** The frame before the contact's stands for it when it was this near the contact, seconds: one of 15 a second. In a longer one the arms may still be on their way. */
const JUST_BEFORE = 0.07
const SIDES = ['L', 'R'] as const

type PalmMeasure = {
  readonly palms: pure.PalmPush
  /** The body that shoves, as posed, standing at `at`. */
  readonly posed: pure.PosedSkeleton
  readonly side: pure.Side
  readonly at: Frame
  /** The skin of the body shoved. */
  readonly skin: pure.BodySkin
}
const spotAt = new Float64Array(3)
/**
 * How far the hand of `side` is from the skin at its `spot` of the palm, metres, either way, however flat the body is there: `BodySkin.distance` says up to two and a half times what there is beside a flat
 * part, and grows that much faster too.
 */
const spotOffOf = ({ palms, posed, side, at, skin }: PalmMeasure, spot: pure.PalmSpot): number => {
  const under = palms.palmAt(posed, side, spotAt, spot)
  const c = Math.cos(at.yaw), s = Math.sin(at.yaw)
  const x = at.x + spotAt[0]! * c + spotAt[2]! * s, y = at.y + spotAt[1]!, z = at.z - spotAt[0]! * s + spotAt[2]! * c
  const e = 0.004
  const steep = Math.hypot(skin.distance(x + e, y, z) - skin.distance(x - e, y, z), skin.distance(x, y + e, z) - skin.distance(x, y - e, z), skin.distance(x, y, z + e) - skin.distance(x, y, z - e)) / (2 * e)
  return Math.abs(skin.distance(x, y, z) / Math.max(1, steep) - under)
}
/**
 * How far the palm is from the skin where it counts: its middle, or an edge nearly on it (on a body arched up off the floor a knuckle rests on it with the middle of the palm 3 cm over the hollow beside, and
 * the shove was not counted). Metres.
 */
export const palmOffOf = (measure: PalmMeasure): number => {
  let off = spotOffOf(measure, 'middle')
  for (const spot of pure.PALM_SPOTS) {
    if (spot === 'middle') continue
    const edge = spotOffOf(measure, spot)
    if (edge <= EDGES_ON) off = Math.min(off, edge)
  }
  return off
}

export type ShoveThrow<B extends Standing> = {
  /** Who shoves and its whole pose at the contact, as its clip has it. */
  readonly skeleton: pure.Skeleton
  readonly contactPose: Float64Array
  readonly body: B
  /** The eye and the way it looks (world). */
  readonly eye: ArrayLike<number>
  readonly look: ArrayLike<number>
  /** The way the body faces at the contact (radians, the body's yaw). */
  readonly front: number
}

export type ShoveLock<B extends Standing> = {
  readonly body: B
  /** Where the palms go: the place under the aim, or the nearest to it the arms get to once that is known. */
  readonly place: pure.PushPlace
  /** It counts only with a palm on the skin (`gap`), the other as near as it gets: a body on the floor, getting up, or stood up from its rise by this press. */
  readonly onSkin: boolean
  /** Metres between the skin of the nearer palm and the body's (with somebody in reach the blow lands: one palm on the skin is one), after the last `lay`: negative pressed in; with `onSkin`, how far off it either way, and past the contact the least of that and of the frame before it (`JUST_BEFORE`). */
  readonly gap: number
  /** Takes the shove to its place on `pose`, at `weight` of the way from the clip (1 at the contact), `toContact` seconds from it (negative past it). Answers how far short of it the palms stop, metres. */
  lay(pose: Float64Array, stand: boolean | 'airborne', stands: Frame, weight: number, toContact: number, dt: number): number
}

/** A shove of a body on the floor or getting up: the player goes down to it (`FistStoop`), and both palms to its skin about the region its lock is at (`PunchLock`). `risen` is one stood up from its rise by the press: the player stands, and the palms follow its trunk as it straightens. */
export type ShoveDown<B extends Standing> = {
  readonly skeleton: pure.Skeleton
  readonly contactPose: Float64Array
  readonly body: B
  readonly place: pure.PushPlace
  /** The point of the region the palms go about (world) and the body as it is by the contact, asked every frame; false when it is not there any more. */
  readonly point: (out: Float64Array) => boolean
  readonly posed: () => pure.PosedSkeleton
  /** The body as this frame draws it, `dt` seconds on from how it was read: it moves after who shoves does. */
  readonly next: (dt: number) => pure.PosedSkeleton
}

export const createShoveAim = <B extends Standing>(): { lock(thrown: ShoveThrow<B>): ShoveLock<B>; down(thrown: ShoveDown<B>): ShoveLock<B>; risen(thrown: ShoveThrow<B> & Pick<ShoveDown<B>, 'next'>): ShoveLock<B> } => {
  const aim = pure.createRegionAim()
  const skin = pure.createBodySkin()
  /** The skin of the body a shove goes down to, as it is by the contact. */
  const then = pure.createBodySkin()
  const made = new WeakMap<pure.Skeleton, pure.PalmPush>()
  const palm = new Float64Array(3)
  const palmsOf = (skeleton: pure.Skeleton): pure.PalmPush => {
    let push = made.get(skeleton)
    if (!push) made.set(skeleton, (push = pure.createPalmPush(skeleton)))
    return push
  }
  /** How far the palm of `side` of a body posed as `posed` at `at` is from the skin read last, metres. */
  const palmGapOf = (palms: pure.PalmPush, posed: pure.PosedSkeleton, side: pure.Side, at: Frame): number => {
    palms.palmAt(posed, side, palm)
    const c = Math.cos(at.yaw), s = Math.sin(at.yaw)
    return skin.distance(at.x + palm[0]! * c + palm[2]! * s, at.y + palm[1]!, at.z - palm[0]! * s + palm[2]! * c)
  }
  const down = ({ skeleton, contactPose, body, place, point, posed: posedThen, next }: ShoveDown<B>): ShoveLock<B> => {
      const palms = palmsOf(skeleton)
      const posed = pure.createPosedSkeleton(skeleton)
      const at = new Float64Array(3)
      let begun = false
      /** Where who shoves stood as it was laid last; the gap is measured from it when asked. */
      const stoodBy: Frame = { x: 0, y: 0, z: 0, yaw: 0 }
      let gap = Infinity
      let measured = true
      /** The gap in the frame before the contact's, once that one is laid, and how long before the contact each frame was. */
      let arrived = Infinity
      let ahead = Infinity
      const gapNow = (): number => {
        if (measured) return gap
        gap = Infinity
        for (const side of SIDES) gap = Math.min(gap, palmOffOf({ palms, posed, side, at: stoodBy, skin }))
        measured = true
        return gap
      }
      return {
        body,
        onSkin: true,
        place,
        get gap() {
          return Math.min(arrived, gapNow())
        },
        lay(pose, stand, stands, weight, toContact, dt) {
          if (!begun) palms.begin(contactPose)
          begun = true
          // the contact is anywhere in its frame, and in a long one the palms are off again by the end of it: on the skin the frame before, they arrived
          if (toContact <= 0 && ahead > 0 && ahead <= JUST_BEFORE) arrived = gapNow()
          ahead = toContact
          const { x, z, yaw } = body.place
          const stood = { x, y: 0, z, yaw }
          skin.read({ skeleton: body.skeleton, posed: next(dt), frame: stood })
          // (in the frame of the contact too: the first one past it is where the palms are read)
          const landing = toContact > -dt && point(at)
          if (landing) then.read({ skeleton: body.skeleton, posed: posedThen(), frame: stood })
          // (not before the arms leave the clip: the body is still far over it)
          const short = weight > PRESS_FROM ? palms.press(pose, landing ? at : null, then, skin, stands, weight) : Infinity
          pure.poseSkeleton(skeleton, pose, posed, stand)
          Object.assign(stoodBy, stands)
          measured = false
          return short
        },
      }
  }
  return {
    down,
    risen({ skeleton, contactPose, body, eye, look, next }) {
      const seen: pure.AimBody = { skeleton: body.skeleton, posed: body.posed, frame: { x: body.place.x, y: 0, z: body.place.z, yaw: body.place.yaw } }
      aim.reset()
      const place = pure.pushPlaceOf(aim.pick([seen], { eye, look, origin: eye, yaw: 0, opening: EVERY_SIDE, max: Infinity, regions: pure.PUSH_REGIONS })!.region)
      const joint = (id: string): number => body.skeleton.index.get(id)! * 3
      const low = [joint('hipL'), joint('hipR')], high = [joint('shoulderL'), joint('shoulderR')]
      const { height } = pure.PUSH_PLACES[place]
      // the middle of the trunk at the height of the place, wherever the body went on to
      const point = (out: Float64Array): boolean => {
        const p = body.posed.position
        const [x, y, z] = [0, 1, 2].map((n) => ((p[low[0]! + n]! + p[low[1]! + n]!) * (1 - height) + (p[high[0]! + n]! + p[high[1]! + n]!) * height) / 2) as [number, number, number]
        const c = Math.cos(body.place.yaw), s = Math.sin(body.place.yaw)
        out.set([body.place.x + x * c + z * s, y, body.place.z - x * s + z * c])
        return true
      }
      return down({ skeleton, contactPose, body, place, point, posed: () => body.posed, next })
    },
    lock({ skeleton, contactPose, body, eye, look, front }) {
      const palms = palmsOf(skeleton)
      // (one stood up from its rise by this press goes on straightening while the arms go: its place is looked for again if the palms stray)
      const straightening = stillBent(body)
      const frame: Frame = { x: body.place.x, y: 0, z: body.place.z, yaw: body.place.yaw }
      const seen: pure.AimBody = { skeleton: body.skeleton, posed: body.posed, frame }
      // the places, the nearest to the aim first
      const places: pure.PushPlace[] = []
      let left = [...pure.PUSH_REGIONS]
      while (left.length > 0) {
        aim.reset()
        const place = pure.pushPlaceOf(aim.pick([seen], { eye, look, origin: eye, yaw: 0, opening: EVERY_SIDE, max: Infinity, regions: left })!.region)
        places.push(place)
        left = left.filter((region) => pure.pushPlaceOf(region) !== place)
      }
      const posed = pure.createPosedSkeleton(skeleton)
      let begun = false
      let tried = 0
      let settled = false
      let place = places[0]!
      let least = Infinity
      let since = 0
      let before = 0
      const stoodBy: Frame = { x: 0, y: 0, z: 0, yaw: 0 }
      let gap = Infinity
      let measured = true
      /** How far the palms were left the frame before, and the places looked for again since they strayed. */
      let strayed = 0
      let again = 0
      return {
        body,
        onSkin: false,
        get place() {
          return place
        },
        get gap() {
          if (!measured) {
            gap = Infinity
            for (const side of SIDES) gap = Math.min(gap, palmGapOf(palms, posed, side, stoodBy))
            measured = true
          }
          return gap
        },
        lay(pose, stand, at, weight, toContact) {
          if (!begun) palms.begin(contactPose)
          begun = true
          frame.x = body.place.x
          frame.z = body.place.z
          frame.yaw = body.place.yaw
          skin.read(seen)
          const landing = toContact >= 0
          // one try a frame, before the arms leave the clip
          if (!settled) {
            const short = palms.attempt(places[tried]!, seen, skin, { ...at, yaw: front })
            if (short < least) {
              least = short
              place = places[tried]!
              palms.keep()
            }
            settled = short <= REACHED || ++tried >= places.length
            since = weight
          } else if (landing && straightening && before <= STILL_BY_THE_CLIP && strayed > REACHED) {
            // the body went on since the posture was found (it straightens, turns): looked for again from where it is
            const short = palms.attempt(places[again % places.length]!, seen, skin, { ...at, yaw: front })
            if (short < strayed) {
              strayed = short
              place = places[again % places.length]!
              palms.keep()
            }
            again++
          }
          const w = !settled ? 0 : landing && weight >= before ? Math.max(0, Math.min(1, (weight - since) / Math.max(1e-6, 1 - since))) : weight
          before = weight
          const short = palms.lay(pose, place, seen, skin, at, w, landing && settled)
          strayed = short
          pure.poseSkeleton(skeleton, pose, posed, stand)
          Object.assign(stoodBy, at)
          measured = false
          return short
        },
      }
    },
  }
}
