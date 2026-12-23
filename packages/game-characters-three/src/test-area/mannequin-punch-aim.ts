import { skeleton as pure } from '@adatechnology/game-characters'
import type { FightZone } from '@adatechnology/game-player'

/**
 * Where the player's punches go (owner, 2026-12-22: "é por região mesmo"; with somebody in reach a blow always lands): when a punch is thrown, the aim picks the body and the region of it
 * (`pure.createRegionAim`) among those the punch takes (`pure.punchRegionsOf`), and both are kept until the punch ends; the point on the region follows the body.
 */

/** A body as the aim needs it: its object is kept from frame to frame, `place` is where it stands now. */
type Standing = { readonly skeleton: pure.Skeleton; readonly posed: pure.PosedSkeleton; readonly place: { readonly x: number; readonly z: number; readonly yaw: number } }
type Frame = { x: number; y: number; z: number; yaw: number }

/** How far to each side of the player's front a punch finds a body, degrees; at the contact the point may have gone `PUNCH_DRIFT` further. */
export const PUNCH_OPENING = 50
export const PUNCH_DRIFT = 25
/** A body whose face looks at least this much toward the fist (the cosine) is hit on the face, else on the side of the head it shows. */
const FACE_SHOWS = 0.3
const EVERY_SIDE = 180
/** The arm surely gets to what is this much inside its reach (metres): the knuckles stop on the skin, not in it, and the body breathes and sways until the contact. */
const REACH_SPARE = 0.02

/** The vitals' zone of a punch to `region`: the chest counts as the ribs (the same cage), a shoulder or an upper arm as a limb (the thigh's numbers). */
export const punchZoneOf = (region: pure.AimRegion): FightZone => {
  const answer = pure.punchAnswerOf(region)
  if (answer === 'leg' || region.startsWith('upperArm')) return 'thigh'
  return answer === 'head' || answer === 'stomach' ? answer : 'ribs'
}

export type PunchLock<B extends Standing> = {
  readonly body: B
  readonly region: pure.AimRegion
  readonly answer: pure.PunchAnswer
  readonly zone: FightZone
  /** Whether the arm gets to it from where the body stands (false: it is thrown at a body a little too far, which may come nearer). */
  readonly inReach: boolean
  /** The region under the aim when it asks the body to stoop (`pure.PUNCH_STOOP_REGIONS`), else null: `region` is this one once the body can go down for it (`stoopedLockOf`). */
  readonly stoopFor: pure.AimRegion | null
  readonly aimed: pure.AimBody
  /** The way the player's body faces at the contact (radians, the body's yaw). */
  readonly front: number
}

/** The same punch with the body going down for it: at the region under the aim itself. */
export const stoopedLockOf = <B extends Standing>(lock: PunchLock<B>, region: pure.AimRegion): PunchLock<B> => ({ ...lock, region, answer: pure.punchAnswerOf(region), zone: punchZoneOf(region), inReach: true })

export type PunchThrow<B extends Standing> = {
  readonly strike: string
  readonly bodies: readonly B[]
  /** The eye and the way it looks (world). */
  readonly eye: ArrayLike<number>
  readonly look: ArrayLike<number>
  /** The fist's shoulder at the contact (world), the player's front (radians, the body's) and how far the knuckles go from the shoulder. */
  readonly shoulder: ArrayLike<number>
  readonly yaw: number
  readonly arm: number
  /** How much farther than the arm a body is still thrown at (metres): it or the player may come nearer before the contact. */
  readonly extra: number
  /** The side of a body turned to `yaw` that faces the fist (+1 its left), and whether its head is within the fist's height. */
  readonly sideOf: (yaw: number) => number
  readonly headInReach: (body: B) => boolean
}

export type PunchAim<B extends Standing> = {
  /** The body and the region a punch thrown now goes to; null with nobody in reach (it goes in the air) or for a blow that is not a punch. */
  lock(thrown: PunchThrow<B>): PunchLock<B> | null
  /** The point of the region locked as its body stands now, on the side facing `shoulder` (world), `skin` metres out of its surface, into `out`. */
  follow(lock: PunchLock<B>, shoulder: ArrayLike<number>, skin: number, out: Float64Array): void
  /** Where a punch to the trunk stops on the body's low guard: the forearm across from the fist of `hand`, at the height of the region (`pure.lowBlockPointOf`). */
  onLowGuard(lock: PunchLock<B>, hand: 'L' | 'R', shoulder: ArrayLike<number>, skin: number, out: Float64Array): void
  /** Whether the blow lands on the face (`strikeLandingOf`) and not on the back or the side of the head: the region is the head and the body looks toward `shoulder`. */
  onFace(lock: PunchLock<B>, shoulder: ArrayLike<number>): boolean
}

/** In the third person the line is read from this far behind the shoulder (metres): about where the camera is. */
const BEHIND = 2
/**
 * Where the line of the aim starts, into `out`: the view's eye; in the third person, on the line of the crosshair (through `target`, what it is on: `ModuleHost.aimTarget`, parallel to the look), `BEHIND` the
 * shoulder. That line is brought sideways to the player's own: the camera is 0.9 m to the side of the player, so within a fist's reach the crosshair is never on the body in front, always beside it, and the
 * region would be the arm of that side at every height. The crosshair says how high the blow goes, the way the player faces to which side.
 */
export const aimEyeOf = (eye: ArrayLike<number>, look: ArrayLike<number>, shoulder: ArrayLike<number>, target: ArrayLike<number> | null, out: Float64Array): void => {
  for (let c = 0; c < 3; c++) out[c] = eye[c]!
  if (!target) return
  let along = BEHIND
  for (let c = 0; c < 3; c++) along += (target[c]! - shoulder[c]!) * look[c]!
  for (let c = 0; c < 3; c++) out[c] = target[c]! - look[c]! * along
  // the way to the right of the look, along the floor
  const flat = Math.hypot(look[0]!, look[2]!) || 1
  const rx = -look[2]! / flat, rz = look[0]! / flat
  const beside = (out[0]! - eye[0]!) * rx + (out[2]! - eye[2]!) * rz
  out[0] = out[0]! - rx * beside
  out[2] = out[2]! - rz * beside
}

/** What the aim may be at: a forearm or a hand hanging by the hips is no target of a punch, nor is a foot (it goes for the shin above it). */
const AIMED = pure.AIM_REGIONS.filter((region) => !region.startsWith('forearm') && !region.startsWith('hand'))

export const createPunchAim = <B extends Standing>(): PunchAim<B> => {
  const aim = pure.createRegionAim()
  const follower = pure.createRegionAim()
  const only: pure.AimBody[] = []
  const regionOnly: pure.AimRegion[] = []
  const LOOK = [0, 0, 1]
  const LOCAL = new Float64Array(6)

  const frameNow = (lock: PunchLock<B>): Frame => {
    const frame = lock.aimed.frame as Frame
    const { x, z, yaw } = lock.body.place
    frame.x = x
    frame.z = z
    frame.yaw = yaw
    return frame
  }
  const contactOf = (lock: PunchLock<B>, shoulder: ArrayLike<number>): pure.AimedRegion => {
    frameNow(lock)
    only[0] = lock.aimed
    regionOnly[0] = lock.region
    // every distance and every side: the region is there whatever the body did since
    return follower.pick(only, { eye: shoulder, look: LOOK, origin: shoulder, yaw: 0, opening: EVERY_SIDE, max: Infinity, regions: regionOnly })!
  }

  return {
    lock(thrown) {
      const { strike, eye, look, shoulder, yaw, extra } = thrown
      const arm = thrown.arm - REACH_SPARE
      const either = pure.punchRegionsOf(strike, 1)
      if (!either) return null
      const both = [...new Set([...either, ...pure.punchRegionsOf(strike, -1)!])]
      const seen = thrown.bodies.map((body): pure.AimBody => ({ skeleton: body.skeleton, posed: body.posed, frame: { x: body.place.x, y: 0, z: body.place.z, yaw: body.place.yaw } }))
      const pick = (bodies: readonly pure.AimBody[], regions: readonly pure.AimRegion[] | undefined, max: number, opening = PUNCH_OPENING): { readonly body: pure.AimBody; readonly region: pure.AimRegion; readonly inReach: boolean } | null => {
        aim.reset()
        const found = aim.pick(bodies, { eye, look, origin: shoulder, yaw, opening, max, regions })
        return found && { body: found.body, region: found.region, inReach: found.inReach }
      }
      // the arm's own reach first: with a body there the punch lands on it, on a region the arm gets to
      const near = pick(seen, both, arm)
      const who = near?.inReach ? near : pick(seen, both, arm + extra)
      if (!who) return null
      const body = thrown.bodies[seen.indexOf(who.body)]!
      const allowed = (regions: readonly pure.AimRegion[]): readonly pure.AimRegion[] => (thrown.headInReach(body) ? regions : regions.filter((region) => pure.punchAnswerOf(region) !== 'head'))
      const natural = allowed(pure.punchRegionsOf(strike, thrown.sideOf(body.place.yaw))!)
      // the regions of the punch on the side it comes from; the far side only when the arm gets to nothing else. The body is in front: any part of it is, up to where the contact is still taken
      let region = who.region
      let inReach = false
      for (const [regions, max] of [[natural, arm], [allowed(both), arm], [natural, arm + extra]] as const) {
        const found = pick([who.body], regions, max, PUNCH_OPENING + PUNCH_DRIFT / 3)
        if (found) region = found.region
        if (found?.inReach) {
          // found only past the arm: thrown at it all the same, not promised
          inReach = max === arm
          break
        }
      }
      const under = pick([who.body], AIMED, Infinity, EVERY_SIDE)!.region
      const low = under === 'footL' ? 'shinL' : under === 'footR' ? 'shinR' : under
      return { body, region, answer: pure.punchAnswerOf(region), zone: punchZoneOf(region), inReach, stoopFor: pure.PUNCH_STOOP_REGIONS.includes(low) ? low : null, aimed: who.body, front: yaw }
    },
    follow(lock, shoulder, skin, out) {
      const { point, normal } = contactOf(lock, shoulder)
      for (let c = 0; c < 3; c++) out[c] = point[c]! + normal[c]! * skin
    },
    onLowGuard(lock, hand, shoulder, skin, out) {
      const height = contactOf(lock, shoulder).point[1]!
      const { x, z, yaw } = frameNow(lock)
      const c = Math.cos(yaw), s = Math.sin(yaw)
      const dx = shoulder[0]! - x, dz = shoulder[2]! - z
      pure.lowBlockPointOf(lock.body.skeleton, lock.body.posed, hand === 'R' ? 'L' : 'R', height, dx * c - dz * s, shoulder[1]!, dx * s + dz * c, skin, LOCAL)
      out[0] = x + LOCAL[0]! * c + LOCAL[2]! * s
      out[1] = LOCAL[1]!
      out[2] = z - LOCAL[0]! * s + LOCAL[2]! * c
    },
    onFace(lock, shoulder) {
      if (lock.region !== 'head') return false
      const { x, z, yaw } = lock.body.place
      const dx = shoulder[0]! - x, dz = shoulder[2]! - z
      return dx * Math.sin(yaw) + dz * Math.cos(yaw) >= FACE_SHOWS * Math.hypot(dx, dz)
    },
  }
}
