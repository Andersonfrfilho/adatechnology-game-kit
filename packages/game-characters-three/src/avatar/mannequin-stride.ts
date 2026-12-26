import { skeleton as pure } from '@adatechnology/game-characters'

/**
 * The player's step with a blow (owner, 2026-12-22: "com alguém ao alcance, o golpe sempre acerta"): `pure.strikeStepOf`, `pure.createStrikeStep` and `pure.createStepFeet` tied to the room that moves the
 * body. The caller says every frame how far the blow still is from landing (`left`) and which way; this one asks the room for the way, keeps the feet on the floor and gives the legs back.
 */

/** Who moves the body: the room's walk. */
export type StrideSource = {
  /** The longest step of a blow, metres (0: none). */
  readonly max: number
  /** Who it steps to is moving out of its way (a body getting up): held up now, the step goes on once it can. */
  readonly clears?: boolean
  /** Where the player's own keys ask to go over the floor (world, a unit vector, or zeros). */
  walk(): readonly [number, number]
  /** Moves the body over the floor by its own rules (walls, other bodies); how far it really went. */
  move(dx: number, dz: number): readonly [number, number]
}

/** A kick farther than this from landing, metres, is stepped in for before its clip starts: the standing foot has to be down before the other leaves the floor. */
export const KICK_STEP_FROM = 0.03
/** The seconds that step takes: a quick shuffle, longer for a longer way. */
const KICK_STEP_LEAST = 0.12
const KICK_STEP_PER_METRE = 0.35
/** With no wait, the foot a kick stands on is in its place this many seconds into the clip: before the other one is higher than it, or the body would sit on it as it goes. */
const PLANTED_BY = 0.07
/** Keys that point this much away from the target (the cosine) call the step off. */
const AWAY = -0.3
/** The body went less than this share of what was asked: something is in the way. */
const HELD_UP = 0.5
/** The room's own measure of the speed takes this long to forget the step, seconds: no gait is played for it. */
const FORGOTTEN = 0.4
/** The seconds the legs take to go to a gait the player starts. */
const TO_GAIT = 0.15

/** A clip under way slows to its wait over this long, and goes on from it over about this long (seconds); it always waits by this share of the time at least. */
const SLOWS_IN = 0.05
const GOES_ON_IN = 0.03
const SLOWEST_EASE = 0.4

/** The seconds a kick waits for the step in when its foot is `left` metres from landing, hurrying to make it in `most` (no faster than its shortest step). */
export const kickStepSecondsOf = (left: number, most = Infinity): number => (left < KICK_STEP_FROM ? 0 : Math.min(KICK_STEP_LEAST + KICK_STEP_PER_METRE * left, Math.max(KICK_STEP_LEAST, most)))

export type BlowStride = {
  /** A blow begins, its contact `contactIn` seconds away (`hold` of them before its clip starts); the feet are where `posed` was drawn, at `frame`. `left` and the unit `way` (world) as in `step`; `standing` is the foot a kick leaves on the floor: it steps while the clip waits, or not at all; `planted`: a kick laid from the standing foot (`KickLock`) has it step to its place as the clip begins, waiting or not; `going`: its clip is under way already (a kick turned into another), and slows to its wait in place of stopping dead. `clipFeet`: the feet are the clip's own (a body going far down with no step to make opens its stance as the clip does: over feet held where they stood the legs do not reach). `lift`: how high its feet go, metres. */
  begin(posed: pure.PosedSkeleton, frame: pure.StepFrame, contactIn: number, hold: number, left: number, way: readonly [number, number], standing?: pure.Side, clipFeet?: boolean, planted?: boolean, going?: boolean, lift?: number): void
  /** One frame of the way: the blow lacks `left` metres along `way`, its contact is `contactIn` seconds away (negative: over). */
  step(dt: number, contactIn: number, left: number, way: readonly [number, number]): void
  /** Lays the feet on `pose` (the body stood at `frame`, still to turn by `turn`), `left` and `way` as in `step`. */
  lay(pose: Float64Array, stand: boolean, frame: pure.StepFrame, turn: number, contactIn: number, left: number, way: readonly [number, number], dt: number): void
  /** How much of `dt` the blow's clip goes on by: none while the body steps in for a kick. */
  clockOf(dt: number): number
  /** The seconds the clip still waits. */
  readonly hold: number
  /** The body's place is moved by the step alone (not by the keys): no gait goes with it. */
  readonly quiet: boolean
  /** How far down the pelvis is for the open legs, metres. */
  readonly down: number
  /** No more step; the feet go to their places. */
  cancel(): void
  /** The body fell, or left the floor. */
  drop(): void
}

export const createBlowStride = (skeleton: pure.Skeleton, source: () => StrideSource | null): BlowStride => {
  const way = pure.createStrikeStep()
  let made: pure.StepFeet | null = null
  let total = 0
  let hold = 0
  /** The seconds of a step before a kick's clip (0: a punch steps as it is thrown). */
  let before = 0
  let quiet = 0
  let eased = false
  /** The seconds waited by a clip that slows to it. */
  let waited = 0
  const walks = (): boolean => {
    const [x, z] = source()?.walk() ?? [0, 0]
    return x !== 0 || z !== 0
  }
  return {
    begin(posed, frame, contactIn, wait, left, toward, standing, clipFeet = false, planted = false, going = false, lift?: number) {
      eased = going
      waited = 0
      way.begin(source()?.max ?? 0)
      hold = wait
      before = wait
      total = contactIn
      if (!source() || walks()) return
      if (clipFeet) return made?.release(TO_GAIT)
      made ??= pure.createStepFeet(skeleton)
      made.begin(posed, frame, left > 0 ? toward : [Math.sin(frame.yaw), Math.cos(frame.yaw)], standing && wait <= 0 && !planted ? null : standing, planted && wait <= 0 ? PLANTED_BY : undefined, going, lift)
    },
    step(dt, contactIn, left, toward) {
      const from = source()
      quiet = Math.max(0, quiet - dt)
      if (!from || contactIn <= 0) return way.cancel()
      const [kx, kz] = from.walk()
      if (kx * toward[0] + kz * toward[1] < AWAY) way.cancel()
      if (kx !== 0 || kz !== 0) made?.release(TO_GAIT)
      // a kick's step is over before its clip starts; a punch's, just before its contact
      const go = way.advance(left, (total - contactIn + dt) / Math.max(dt, before > 0 ? before : total - pure.STRIKE_STEP.ready), dt)
      if (go <= 0) return
      const [x, z] = from.move(toward[0] * go, toward[1] * go)
      const went = x * toward[0] + z * toward[1]
      if (went < go * HELD_UP && !from.clears) way.cancel()
      way.stopped(go - went)
      quiet = FORGOTTEN
    },
    lay(pose, stand, frame, turn, contactIn, left, toward, dt) {
      if (!made?.active) return
      const go = Math.min(left, way.spare)
      made.lay(pose, stand, frame, { x: frame.x + toward[0] * go, z: frame.z + toward[1] * go, yaw: frame.yaw + turn }, hold > 0 ? hold / pure.STRIKE_STEP.landed : contactIn, dt)
    },
    clockOf(dt) {
      waited += dt
      const share = eased ? Math.max(SLOWEST_EASE, Math.min(1, waited / SLOWS_IN, hold / GOES_ON_IN)) : 1
      const waits = Math.min(hold, dt * share)
      hold -= waits
      return dt - waits
    },
    get hold() {
      return hold
    },
    get quiet() {
      return quiet > 0 && !walks()
    },
    get down() {
      return made?.active ? made.down : 0
    },
    cancel: () => way.cancel(),
    drop() {
      way.cancel()
      hold = 0
      made?.drop()
    },
  }
}
