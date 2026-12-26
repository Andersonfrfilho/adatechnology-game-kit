import { skeleton as pure } from '@adatechnology/game-characters'

/**
 * The player's legs out of who lies at its feet as it punches them there (owner: nothing goes through a body): `pure.createLegsClear` followed from frame to frame. The legs go out no faster than legs do, and go
 * back to the pose the same way once there is nobody to keep out of.
 */

/** How fast the body and a foot go out of the way, metres a second, and a foot turns on its ball, radians a second. CHOSEN. */
const BODY_SPEED = 2.5
const FOOT_SPEED = 5
const TURN_SPEED = 14
const SPEEDS = [BODY_SPEED, BODY_SPEED, BODY_SPEED, FOOT_SPEED, FOOT_SPEED, TURN_SPEED, FOOT_SPEED, FOOT_SPEED, FOOT_SPEED, TURN_SPEED, FOOT_SPEED] as const
/** The steps of the solve a frame takes: it goes on from the frame before. */
const FRAME_PASSES = 4
/** The steps that find the stance of a place not stood at yet. */
const PLAN_PASSES = 6
/** The fist lands from where the punch was planned: the body is back there this long before the contact, seconds; it starts back at this share of its speed. CHOSEN. */
const SETTLES = 0.05
const BACK_BY = 0.7
/** The most the body goes for an arm that would stop short, each way, metres. CHOSEN. */
const GIVEN_MOST = 0.15
/** The first numbers of a stance are the whole body's. */
const BODY = 3
/** Less than this of a stance does not show, metres and radians. */
const NOTHING = 1e-5

export type LyingLegs = {
  /** One frame: takes the legs of `pose` (the body stood at `frame`) out of `other`, or back to the pose with null, a fist `contactIn` seconds from landing (negative: none); whether it touched the pose. */
  lay(pose: Float64Array, stand: boolean, other: pure.BodySkin | null, frame: pure.KickerFrame, contactIn: number, dt: number): boolean
  /** How deep the legs would stay in `other` with the body posed as `pose` at `frame`, the feet gone to where they are out, metres. */
  left(pose: Float64Array, other: pure.BodySkin, frame: pure.KickerFrame): number
  /** The stance of the last `left` is the one the feet go to for the punch that begins; false: over, they go back to the pose's own. */
  plan(kept: boolean): void
  /** The arm of the punch about to land is `short` metres of where it goes, along the unit `way` (the body's frame): the body goes there, the feet where they are. */
  give(short: number, way: ArrayLike<number>): void
  /** The body fell or left the floor: nothing of it is left. */
  drop(): void
}

export const createLyingLegs = (skeleton: pure.Skeleton): LyingLegs => {
  const legs = pure.createLegsClear(skeleton)
  const shown = pure.createStance()
  const within = pure.createStance()
  const tried = pure.createStance()
  const planned = pure.createStance()
  const STANCE = shown.length
  /** Where the body goes for the arm to get there (x, z, up). */
  const given = new Float64Array(BODY)
  return {
    lay(pose, stand, other, frame, contactIn, dt) {
      for (let k = 0; k < STANCE; k++) within[k] = SPEEDS[k]! * dt
      if (contactIn <= 0) given.fill(0)
      const bodyMost = contactIn > 0 ? BODY_SPEED * BACK_BY * Math.max(0, contactIn - SETTLES) : Infinity
      // back for the fist whatever the legs lose by it: the feet make up for it
      for (let k = 0; k < BODY; k++) {
        planned[k] = given[k]!
        const to = Math.max(given[k]! - bodyMost, Math.min(given[k]! + bodyMost, shown[k]!))
        shown[k] = shown[k]! - Math.max(-within[k]!, Math.min(within[k]!, shown[k]! - to))
      }
      if (other) legs.solve(pose, stand, other, frame, shown, FRAME_PASSES, false, within, planned, bodyMost)
      else for (let k = 0; k < STANCE; k++) shown[k] = shown[k]! - Math.max(-within[k]!, Math.min(within[k]!, shown[k]!))
      let most = 0
      for (let k = 0; k < STANCE; k++) most = Math.max(most, Math.abs(shown[k]!))
      if (most < NOTHING) return false
      legs.lay(pose, stand, shown)
      return true
    },
    left(pose, other, frame) {
      tried.fill(0)
      return legs.solve(pose, true, other, frame, tried, PLAN_PASSES, true)
    },
    give(short, way) {
      const by = [way[0]!, way[2]!, Math.min(0, way[1]!)]
      for (let k = 0; k < BODY; k++) given[k] = Math.max(-GIVEN_MOST, Math.min(GIVEN_MOST, given[k]! + short * by[k]!))
    },
    plan(kept) {
      given.fill(0)
      if (kept) planned.set(tried)
      else planned.fill(0)
    },
    drop() {
      shown.fill(0)
      given.fill(0)
      planned.fill(0)
    },
  }
}
