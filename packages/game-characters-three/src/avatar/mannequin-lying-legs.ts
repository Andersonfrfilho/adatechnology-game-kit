import { skeleton as pure } from '@adatechnology/game-characters'

/**
 * The player's legs out of who lies at its feet as it punches them there (owner: nothing goes through a body): `pure.createLegsClear` followed from frame to frame. The legs go out no faster than legs do, and go
 * back to the pose the same way once there is nobody to keep out of.
 */

/** How fast the body and a foot go out of the way, metres a second, and a foot turns on its ball, radians a second. CHOSEN. */
const BODY_SPEED = 2.5
const FOOT_SPEED = 5
const TURN_SPEED = 14
/** A foot lifts to keep up with the pose's own no faster than this, metres a second, and no frame counts for longer than this, seconds: on a slow one it would snap across. CHOSEN. */
const FOOT_KEEPS_UP = 7
const LONGEST_FRAME = 1 / 30
const SPEEDS = [BODY_SPEED, BODY_SPEED, BODY_SPEED, FOOT_SPEED, FOOT_SPEED, TURN_SPEED, FOOT_SPEED, FOOT_SPEED, FOOT_SPEED, TURN_SPEED, FOOT_SPEED] as const
/** The steps of the solve a frame takes: it goes on from the frame before. MEASURED on 144 punches of `mannequin-ground-punch-legs`: with 8 and with 16 one or two of them go deeper. */
const FRAME_PASSES = 12
/** The steps that find the stance of a place not stood at yet, and how many of them a frame takes: the frame of the punch itself has the punch to plan. */
const PLAN_PASSES = 6
const PLAN_A_FRAME = 2
/** The fist lands from where the punch was planned: the body is back there this long before the contact, seconds; it starts back at this share of its speed. CHOSEN. */
const SETTLES = 0.05
const BACK_BY = 0.7
/** The body stays there this long after the contact, seconds: the fist is read on the frame after it. CHOSEN. */
export const LANDS = 0.04
/** The most the body goes for an arm that would stop short, each way, metres. CHOSEN. */
const GIVEN_MOST = 0.15
/** The first numbers of a stance are the whole body's. */
const BODY = 3
/** And each leg has this many, its foot's first. */
const LEG = 4
/** How far its foot is held over the floor, in those. */
const LIFT = 3
/** A foot this high over the floor is on its way, metres. */
const IN_THE_AIR = 0.02
/** Standing where the legs are out of the body, each number of the stance goes no farther than this off the pose's own at the contact, metres and radians: from there on as far as who is struck, curling up, sends it. CHOSEN. */
const NEAR_AFTER = 0.06
/** With this much between the legs and the body lying there is nothing to do, metres. */
const ROOM = 0.012
/** The foot a kick stands on that begins this deep in the body comes out by its own step, the shortest way: turned aside it stays in it longer, metres. CHOSEN. */
const BEGINS_IN = 0.03
/** Less than this of a stance does not show, metres and radians. */
const NOTHING = 1e-5

export type LyingLegs = {
  /** One frame: takes the legs of `pose` (the body stood at `frame`) out of `other`, or back to the pose with null, a fist `contactIn` seconds from landing (-1: none); whether it touched the pose. `swings`: only a foot in the air goes (of that side alone, with one), the body and the foot on the floor stay. `beside`: the punch lands from a place with the legs out of it, they are back at the pose's own by then. `backIn`: with nobody to keep out of, the seconds they go back in (as fast as legs go when left out). */
  lay(pose: Float64Array, stand: boolean, other: pure.BodySkin | null, frame: pure.KickerFrame, contactIn: number, dt: number, swings?: boolean | pure.Side, beside?: boolean, backIn?: number): boolean
  /** A punch begins that lands with the body posed as `pose` at `frame`: where its feet go to be out of who lies there is looked for over the next frames. Null: over, or thrown at nobody lying, they go back to the pose's own. */
  plan(pose: Float64Array | null, frame?: pure.KickerFrame): void
  /** The arm of the punch about to land stops short, its shoulder (`x`, `y`, `z`) metres from where it goes (the body's frame) and `reach` its length: the body goes over the floor as far as the arm lacks, the feet where they are. Down only for what that does not give: bent as far as they go, the knees do not take it lower. */
  give(x: number, y: number, z: number, reach: number): void
  /**
   * The same before the arm is aimed, for what it lacks this very frame, laid on `pose` at once: read for the next frame alone, what is struck and the shoulder went on for one more, and a fist that lacked nothing the
   * frame before its contact stopped short. The body goes on by what its speed leaves of the frame (`dt`), the feet where they are; whether it went.
   */
  giveNow(pose: Float64Array, stand: boolean, x: number, y: number, z: number, reach: number, dt: number): boolean
  /** How deep the legs of the body `posed` at `frame` are in `other`, metres (`leg`: that one alone). */
  depth(posed: pure.PosedSkeleton, other: pure.BodySkin, frame: pure.KickerFrame, leg?: pure.Side): number
  /** The body fell or left the floor: nothing of it is left. */
  drop(): void
}

export const createLyingLegs = (skeleton: pure.Skeleton): LyingLegs => {
  const legs = pure.createLegsClear(skeleton)
  const isPosed = (stance: pure.LegStance): boolean => stance.every((number) => Math.abs(number) < NOTHING)
  const shown = pure.createStance()
  const within = pure.createStance()
  const tried = pure.createStance()
  const planned = pure.createStance()
  /** How far each number may be from where it was planned: the feet anywhere, but for one that stays on the floor. */
  const near = pure.createStance().fill(Infinity)
  const STANCE = shown.length
  const posed = pure.createPosedSkeleton(skeleton)
  const toes = [skeleton.index.get('toesL')! * 3 + 1, skeleton.index.get('toesR')! * 3 + 1] as const
  const planPose = pure.createPose(skeleton)
  /** A pose with a stance laid on it, to be measured. */
  const laidPose = pure.createPose(skeleton)
  /** Where the pose had each foot the frame before (x, y, z), none yet or after a break. */
  const feet = new Float64Array(6).fill(NaN)
  /** Where the punch lands from, null once its stance is found; the steps taken to it. */
  let planAt: pure.KickerFrame | null = null
  let passes = 0
  /** The punch began this very frame: the legs wait for the next. */
  let began = false
  /** The kick playing began with the foot it stands on in the body (`BEGINS_IN`); null until that is known. */
  let beganIn: boolean | null = null
  /** How deep `stance` leaves the legs of `pose` in `other` (`leg`: that one alone). */
  const depthWith = (stance: pure.LegStance, pose: Float64Array, stand: boolean, other: pure.BodySkin, frame: pure.KickerFrame, leg?: pure.Side): number => {
    laidPose.set(pose)
    legs.lay(laidPose, stand, stance)
    return legs.depth(laidPose, stand, other, frame, 0, leg)
  }
  /** One frame of the look for the stance the punch lands with. */
  const look = (other: pure.BodySkin, at: pure.KickerFrame): void => {
    legs.solve(planPose, true, other, at, tried, PLAN_A_FRAME, true)
    passes += PLAN_A_FRAME
    if (passes < PLAN_PASSES) return
    planned.set(tried)
    planAt = null
  }
  /** Where the body goes for the arm to get there (x, z, up). */
  const given = new Float64Array(BODY)
  /** How far the body went this frame, each way, and what `giveNow` adds to it. */
  const went = new Float64Array(BODY)
  const added = pure.createStance()
  /** Reads `given` for an arm `reach` long, its shoulder (`x`, `y`, `z`) from where it goes. */
  const readGiven = (x: number, y: number, z: number, reach: number): void => {
    const flat = Math.hypot(x, z) || 1
    const go = Math.max(0, flat - Math.sqrt(Math.max(0, reach * reach - y * y))) / flat
    // (over the floor from where the legs took it, and back down toward where the punch was planned, half of it a frame while it lacks)
    const to = [shown[0]! + x * go, shown[1]! + z * go, y + reach < 0 ? y + reach : shown[2]! / 2]
    for (let k = 0; k < BODY; k++) given[k] = Math.max(-GIVEN_MOST, Math.min(GIVEN_MOST, to[k]!))
  }
  return {
    lay(pose, stand, around, frame, contactIn, dt, swings = false, beside = false, backIn = 0) {
      const alone = typeof swings === 'string' ? swings : undefined
      if (alone && around) beganIn ??= depthWith(shown, pose, stand, around, frame, alone) > BEGINS_IN
      const other = alone && beganIn ? null : around
      const seconds = Math.min(dt, LONGEST_FRAME)
      for (let k = 0; k < STANCE; k++) within[k] = SPEEDS[k]! * seconds
      const landing = contactIn > -LANDS
      if (!landing) given.fill(0)
      if (planAt && other && !began) look(other, planAt)
      pure.poseSkeleton(skeleton, pose, posed, stand)
      for (const [leg, foot] of toes.entries()) {
        let far = 0
        for (let c = 0; c < 3; c++) {
          const at = posed.position[foot - 1 + c]!
          far += (at - feet[leg * 3 + c]!) ** 2
          feet[leg * 3 + c] = at
        }
        if (far > 0 && contactIn > 0) within[BODY + leg * LEG + LIFT] = Math.max(within[BODY + leg * LEG + LIFT]!, Math.min(Math.sqrt(far), FOOT_KEEPS_UP * seconds))
      }
      for (let k = BODY; k < STANCE; k++) {
        const leg = Math.floor((k - BODY) / LEG)
        const foot = toes[leg]!
        const stays = swings === (leg === 0 ? 'R' : 'L') || (swings && posed.position[foot]! - skeleton.reference[foot]! < IN_THE_AIR)
        // (the foot a kick stands on stays where it is until it steps)
        near[k] = stays ? (alone === (leg === 0 ? 'L' : 'R') && other ? Math.abs(shown[k]! - planned[k]!) : 0) : beside ? Math.max(NEAR_AFTER, SPEEDS[k]! * BACK_BY * Math.max(contactIn - SETTLES, -contactIn)) : Infinity
      }
      const bodyMost = swings ? 0 : landing ? BODY_SPEED * BACK_BY * Math.max(0, contactIn - SETTLES) : Infinity
      // back for the fist whatever the legs lose by it: the feet make up for it
      for (let k = 0; k < BODY; k++) {
        near[k] = bodyMost
        planned[k] = given[k]!
        const to = Math.max(given[k]! - bodyMost, Math.min(given[k]! + bodyMost, shown[k]!))
        went[k] = -Math.max(-within[k]!, Math.min(within[k]!, shown[k]! - to))
        shown[k] = shown[k]! + went[k]!
      }
      if (beside && other && isPosed(shown) && legs.depth(pose, stand, other, frame, ROOM) === 0) return false
      if (other && began) began = false
      else if (other) legs.solve(pose, stand, other, frame, shown, FRAME_PASSES, false, within, planned, near)
      else {
        const share = backIn > dt ? dt / backIn : 1
        for (let k = 0; k < STANCE; k++) shown[k] = shown[k]! - Math.max(-within[k]!, Math.min(within[k]!, shown[k]! * share))
      }
      let most = 0
      for (let k = 0; k < STANCE; k++) most = Math.max(most, Math.abs(shown[k]!))
      if (most < NOTHING) return false
      legs.lay(pose, stand, shown)
      return true
    },
    give: readGiven,
    giveNow(pose, stand, x, y, z, reach, dt) {
      readGiven(x, y, z, reach)
      // (not up yet: over what lies there the shoulder would be farther from it)
      given[2] = Math.min(given[2]!, shown[2]!)
      const most = BODY_SPEED * Math.min(dt, LONGEST_FRAME)
      added.fill(0)
      for (let k = 0; k < BODY; k++) added[k] = Math.max(-most - went[k]!, Math.min(most - went[k]!, given[k]! - shown[k]!))
      if (isPosed(added)) return false
      // (a foot is laid from the body: it stays by going back as far)
      for (const foot of [BODY, BODY + LEG]) for (let k = 0; k < 2; k++) added[foot + k] = -added[k]!
      legs.lay(pose, stand, added)
      for (let k = 0; k < STANCE; k++) shown[k] = shown[k]! + added[k]!
      for (let k = 0; k < BODY; k++) went[k] = went[k]! + added[k]!
      return true
    },
    plan(pose, frame) {
      given.fill(0)
      planned.fill(0)
      tried.fill(0)
      beganIn = null
      passes = 0
      planAt = pose && frame ? frame : null
      began = planAt !== null
      if (pose) planPose.set(pose)
    },
    depth: (body, other, frame, leg) => legs.depthOf(body, other, frame, leg),
    drop() {
      went.fill(0)
      feet.fill(NaN)
      shown.fill(0)
      given.fill(0)
      planned.fill(0)
      planAt = null
      began = false
      beganIn = null
    },
  }
}
