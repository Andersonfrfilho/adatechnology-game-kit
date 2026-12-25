import { skeleton as pure } from '@adatechnology/game-characters'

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
/** Hips lower than this share of standing as the shove is thrown: the body still straightens, and its place is looked for again if the palms stray. */
const UPRIGHT = 0.97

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
  /** Metres between the skin of the nearer palm and the body's (with somebody in reach the blow lands: one palm on the skin is one), after the last `lay`: negative pressed in. */
  readonly gap: number
  /** Takes the shove to its place on `pose`, at `weight` of the way from the clip (1 at the contact), `toContact` seconds from it (negative past it). Answers how far short of it the palms stop, metres. */
  lay(pose: Float64Array, stand: boolean | 'airborne', stands: Frame, weight: number, toContact: number): number
}

export const createShoveAim = <B extends Standing>(): { lock(thrown: ShoveThrow<B>): ShoveLock<B> } => {
  const aim = pure.createRegionAim()
  const skin = pure.createBodySkin()
  const made = new WeakMap<pure.Skeleton, pure.PalmPush>()
  const palm = new Float64Array(3)
  return {
    lock({ skeleton, contactPose, body, eye, look, front }) {
      let push = made.get(skeleton)
      if (!push) made.set(skeleton, (push = pure.createPalmPush(skeleton)))
      const palms = push
      // (one stood up from its rise by this press goes on straightening while the arms go)
      const straightening = pure.hipsShareOf(body.skeleton, body.posed) < UPRIGHT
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
      let gap = Infinity
      /** How far the palms were left the frame before, and the places looked for again since they strayed. */
      let strayed = 0
      let again = 0
      return {
        body,
        get place() {
          return place
        },
        get gap() {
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
          const c = Math.cos(at.yaw), s = Math.sin(at.yaw)
          gap = Infinity
          for (const side of ['L', 'R'] as const) {
            palms.palmAt(posed, side, palm)
            const far = skin.distance(at.x + palm[0]! * c + palm[2]! * s, at.y + palm[1]!, at.z - palm[0]! * s + palm[2]! * c)
            gap = Math.min(gap, far)
          }
          return short
        },
      }
    },
  }
}
