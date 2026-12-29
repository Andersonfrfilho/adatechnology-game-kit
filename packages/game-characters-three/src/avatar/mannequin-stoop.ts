import { skeleton as pure } from '@adatechnology/game-characters'

import { armLengthOf, palmReachOf } from './mannequin-shove-palms'

/**
 * The player's body going down for a punch aimed at the hips or a leg (owner, 2026-12-22: "eu mirei em baixo e não abaixamos para acertar lá"): `pure.createStrikeStoop` with a fist, the turn of the body to a
 * target beside it (the legs only bend that deep for what is in front) and the time the way down takes.
 */

/** A target this far to a side of the body's front is struck without turning to it, degrees: the shoulders do it. */
export const FACED = 12
/** The same of a punch thrown standing: the arm goes that far across the chest by itself (`STRIKE_AIM_CONE_ACROSS` is 45). Past it the body turns all the way: half a metre from a face the rear arm does not fold
 * to one still a little to its side. */
const FACED_STANDING = 25
/** The turn a body standing makes for a target `beside` radians to a side of its front (`FistStoop.face`): none for one nearly ahead. */
export const standingTurnOf = (beside: number): number => (Math.abs(beside) <= (FACED_STANDING * Math.PI) / 180 ? 0 : Math.sign(beside) * (Math.abs(beside) - (FACED * Math.PI) / 180))
/** The share of the way to the contact the turn takes, and the seconds it takes to turn back. */
const TURN_SHARE = 0.6
const TURN_BACK = 0.35
/**
 * A body walking round who it strikes leaves them to a side as the punch goes: how far there the arm still gets by itself, degrees, across its own chest and to its own side (its cone there is
 * `STRIKE_AIM_CONE`). The body turns by what is past it, from the first of it, no faster than this, degrees a second (somebody passed at half a metre goes round by some 65).
 */
const REACHED_ACROSS = 20
const REACHED_OWN = 45
const WALK_TURN = 180
/** Nearer than its own front foot a low target would be struck through the player's leg: this much of it is let go, metres. */
const TOO_NEAR = 0.05
/** CHOSEN: how much nearer than a fist both shoulders have to be for the two palms to get there, metres. */
const SQUARE = 0.06
/** So many of the last plans are kept (`FistStoop.shortOf`): those of one press. */
const LOOKED = 64
/** A target a metre away takes no more than this off what a punch lacks, metres; off how much too near it is, twice this. MEASURED: up to 1 and 1.35. */
const NEARER = 1.1
/** The same of what a punch at a body on the floor lacks when that is less than `LITTLE`, metres. MEASURED: of 12000 pairs up to 10 cm apart (5 bodies, 4 punches) none got there from where this says it does not. */
const NEARER_LITTLE = 0.8
const LITTLE = 0.2
/** A punch that stops this near its target gets to it, metres. MEASURED: at one straight behind it, up to 15 cm and past the front foot, it stops at most 6 mm farther (4716 tried, 5 bodies). */
const REACHED = 0.01
/** Lower than this there is nothing left of the stoop. */
const UPRIGHT = 1e-4

const smoothstep = (x: number): number => x * x * (3 - 2 * x)

/** What a fist needs of its clip to be planned (`FistOf`): its hand and its shoulder at the contact, the body's frame. */
type Fist = Pick<pure.StrikeFist, 'hand' | 'shoulder' | 'other'>

/** The seconds to the contact of a punch whose clip gets there in `contactIn`, thrown at `height` (metres over the floor): the body does not go down faster than it can (`pure.stoopSecondsOf`). */
export const stoopedContactOf = (skeleton: pure.Skeleton, fist: Fist, height: number, contactIn: number): number =>
  Math.max(contactIn, pure.stoopSecondsOf(skeleton, pure.stoopDepthOf(height, fist.shoulder[1]!)).down)

export type FistStoop = {
  /**
   * Whether the body gets the fist to `target` (the body's frame, turned to it) by going down: how far it stops from it, metres; Infinity when the legs do not go there or it is under the body itself. On a body
   * lying (`floor`) the legs always end before the whole depth, and the trunk folds for the rest: only what the fist lacks counts.
   */
  shortOf(fist: Fist, contactPose: Float64Array, target: ArrayLike<number>, floor?: boolean): number
  /** Whether a punch `shortOf` already looked at says one at `target` stops farther than `within` metres from it: a target that much nearer still lacks the rest. False says nothing. */
  lacks(fist: Fist, contactPose: Float64Array, target: ArrayLike<number>, within: number): boolean
  /** The body at the contact of a punch at `target` (the body's frame, still to turn to it) once down for it, into `out`; the turn it makes to it, radians. */
  downAt(fist: Fist, contactPose: Float64Array, target: ArrayLike<number>, out: Float64Array): number
  /** A punch begins at `target` (the body's frame as the room has it turned), `contactIn` seconds of its clip from its contact and `recoverIn` from there to its end; the body goes down `later` seconds after it, and it lands as much later. */
  begin(fist: pure.StrikeFist, contactPose: Float64Array, target: ArrayLike<number>, contactIn: number, recoverIn: number, yaw: number, later?: number): void
  /** A punch thrown standing begins at `target`: the body only turns to it, when it is well to a side. `near`: a kick at somebody within its room, whose leg has no way across to a side: turned to it from less. */
  face(target: ArrayLike<number>, contactIn: number, yaw: number, near?: boolean): void
  /** The blow `face` turned for lands this many seconds later (its clip waits for the step): the body faces its target until then. */
  wait(seconds: number): void
  /** The target of a punch thrown walking with `hand` stands at `bearing` from the body now (world, radians), told every frame until it lands: the body turns by what is past the arm's own reach there. */
  follow(bearing: number, hand: 'L' | 'R'): void
  /** The radians `face` would turn the body by to `target`. */
  turnTo(target: ArrayLike<number>): number
  /** The punch was cut short, or the next one stands: the body comes up from where it is. */
  release(): void
  /** The body fell or left the floor: nothing of the stoop is left. */
  drop(): void
  /** Advances the turn, the room having the body at `yaw`; the radians it is turned from there now. A body turned to its target keeps facing it while the view moves. */
  turn(dt: number, yaw: number): number
  /** The radians it is turned from the room's yaw now. */
  readonly turned: number
  /** The radians the turn still has to go, to the target or back. */
  readonly turnLeft: number
  /** The way the body will face at the contact (world, radians) with the room turning it to `yaw`. */
  facesFrom(yaw: number): number
  /** Lays the body going down on `pose`, `target` as it is now (null: the punch is over); the punch's fist with the body down (`FightArms.aim`), null when it is over. */
  lay(pose: Float64Array, stand: boolean | 'airborne', target: ArrayLike<number> | null, dt: number): pure.StrikeFist | null
  /** How fast the punch's clip runs until its contact (1 its own time): it waits for the body. */
  readonly rate: number
  /** The body is down, going down or coming up. */
  readonly active: boolean
  readonly depth: number
  /** The pose of the blow begun at its contact, the body down for it as deep as planned, into `out`: how far the body goes down is known before it does. The depth laid there (0 for a blow that needs none, however low the body still is from the one before). */
  lowest(out: Float64Array): number
}

export const createFistStoop = (skeleton: pure.Skeleton): FistStoop => {
  const made = pure.createStrikeStoop(skeleton)
  let trial: pure.StrikeStoop | null = null
  const points: Partial<Record<'L' | 'R', pure.interaction.ReachPoint>> = {}
  const pointOf = (hand: 'L' | 'R'): pure.interaction.ReachPoint => {
    const j = skeleton.index.get(`middleMCP${hand}`)! * 3
    const r = skeleton.reference
    return (points[hand] ??= { joint: `middleMCP${hand}`, at: [r[j]!, r[j + 1]!, r[j + 2]!] })
  }
  /** What a blow of both palms loses of the arm's reach to its wrists, and to the trunk that turns no shoulder toward it. */
  const bentOf = (fist: Fist): number => (fist.other ? armLengthOf(skeleton, fist.hand) - palmReachOf(skeleton, fist.hand) + SQUARE : 0)
  const faced = new Float64Array(3)
  /** The turn that leaves `target` in front, within `left` degrees of it, radians (positive to the left, as the root's yaw), and `target` in the frame turned by it, into `faced`. */
  const faceOf = (target: ArrayLike<number>, within = FACED, left = FACED): number => {
    const beside = Math.atan2(target[0]!, target[2]!)
    const free = (within * Math.PI) / 180
    const angle = Math.abs(beside) <= free ? 0 : Math.sign(beside) * (Math.abs(beside) - (left * Math.PI) / 180)
    const c = Math.cos(angle), s = Math.sin(angle)
    faced[0] = target[0]! * c - target[2]! * s
    faced[1] = target[1]!
    faced[2] = target[0]! * s + target[2]! * c
    return angle
  }
  /** Where the target of a blow that needed no turn stood from the body as it began (world, radians), or null. */
  let ahead: number | null = null
  let rate = 1
  /** The body stays up this long yet, its feet on their way (`begin`'s `later`). */
  let upFor = 0
  let active = false
  /** What the blow was planned from. */
  let begun: Omit<Parameters<pure.StrikeStoop['begin']>[0], 'contactIn' | 'recoverIn' | 'planned'> | null = null
  /** The fist of the punch as its clip has it, and with the body down. */
  let thrown: pure.StrikeFist | null = null
  let down: { readonly hand: 'L' | 'R'; readonly guard: Float64Array; readonly knuckle: Float64Array; readonly shoulder: Float64Array; readonly other?: Float64Array } | null = null
  let turnFrom = 0, turnTo = 0, turnNow = 0, turnT = 1, turnSeconds = TURN_BACK, turnBackIn = 0
  /** The yaw (world) the turn goes to while the punch is on its way; null with none to make. */
  let facing: number | null = null
  /** The target a walking punch follows this frame, and the turn made for it so far, over the other one. */
  let followed: { readonly bearing: number; readonly across: 1 | -1 } | null = null
  let walkTurn = 0
  const turnToward = (angle: number, seconds: number): void => {
    turnFrom = turnNow
    turnTo = angle
    turnT = 0
    turnSeconds = Math.max(1e-3, seconds)
  }
  const release = (): void => {
    made.release()
    rate = 1
    turnBackIn = 0
    facing = ahead = null
    if (turnTo !== 0) turnToward(0, TURN_BACK)
  }

  // a press plans the same punch at places round the body, and again as it begins: the last plans are kept
  const looked = Array.from({ length: LOOKED }, (): { pose: Float64Array | null; palms: boolean; hand: 'L' | 'R'; floor: boolean; at: Float64Array; short: number; near: number; room: number; plan: pure.StoopPlanned | null } => ({ pose: null, palms: false, hand: 'L', floor: false, at: new Float64Array(3), short: 0, near: 0, room: 0, plan: null }))
  let next = 0
  const awayFrom = ({ at }: (typeof looked)[number], nearer = NEARER): number => nearer * Math.hypot(faced[0]! - at[0]!, faced[1]! - at[1]!, faced[2]! - at[2]!)
  const isOf = (seen: (typeof looked)[number], fist: Fist, contactPose: Float64Array): boolean => seen.pose === contactPose && seen.hand === fist.hand && seen.palms === (fist.other !== undefined)

  /** Whether `faced` is on the way from the body to the target of `seen`, nearer by no more than the room that one had. */
  const isBehind = ({ at, room }: (typeof looked)[number]): boolean => {
    const flat = Math.hypot(at[0]!, at[2]!), nearer = flat - Math.hypot(faced[0]!, faced[2]!)
    return at[1] === faced[1] && nearer > 0 && nearer <= room && Math.abs(at[0]! * faced[2]! - at[2]! * faced[0]!) < 1e-9 * flat
  }
  /** The plan of that very punch at `faced`, or undefined with none kept. */
  const plannedOf = (fist: Fist, contactPose: Float64Array): pure.StoopPlanned | undefined =>
    looked.find((seen) => isOf(seen, fist, contactPose) && seen.at[0] === faced[0] && seen.at[1] === faced[1] && seen.at[2] === faced[2])?.plan ?? undefined
  /** Plans the punch at `faced` on a body standing, kept. */
  const tryPlan = (fist: Fist, contactPose: Float64Array, floor: boolean): number => {
    trial ??= pure.createStrikeStoop(skeleton)
    const plan = trial.begin({ point: pointOf(fist.hand), contactPose, target: faced, contactIn: 1, recoverIn: 1, bent: bentOf(fist), planned: plannedOf(fist, contactPose) })
    const short = (plan.fits || floor) && plan.nearBy <= TOO_NEAR ? plan.shortBy : Infinity
    const seen = looked[next]!
    next = (next + 1) % LOOKED
    Object.assign(seen, { pose: contactPose, palms: fist.other !== undefined, hand: fist.hand, floor, short, near: plan.nearBy, room: plan.roomBy, plan: trial.planned() })
    seen.at.set(faced)
    return short
  }
  /** The body standing again for the next plan. */
  const standTrial = (): void => {
    trial!.release()
    trial!.step(10)
  }

  return {
    lacks(fist, contactPose, target, within) {
      faceOf(target)
      return looked.some((seen) => isOf(seen, fist, contactPose) && seen.floor && seen.short < Infinity && seen.short - awayFrom(seen, seen.short < LITTLE ? NEARER_LITTLE : NEARER) > within)
    },
    shortOf(fist, contactPose, target, floor = false) {
      faceOf(target)
      const known = looked.find((seen) => isOf(seen, fist, contactPose) && seen.floor === floor && seen.at[0] === faced[0] && seen.at[1] === faced[1] && seen.at[2] === faced[2])
      if (known) return known.short
      // (nor does a target too near for the arm to fold stop being so any sooner)
      if (looked.some((seen) => isOf(seen, fist, contactPose) && seen.near - 2 * awayFrom(seen) > TOO_NEAR)) return Infinity
      // straight behind one it gets to, and not too near for it: the arm folds
      const farther = looked.find((seen) => isOf(seen, fist, contactPose) && seen.floor === floor && seen.short <= REACHED && isBehind(seen))
      if (farther) return farther.short
      const short = tryPlan(fist, contactPose, floor)
      standTrial()
      return short
    },
    downAt(fist, contactPose, target, out) {
      const angle = faceOf(target)
      tryPlan(fist, contactPose, true)
      trial!.step(1)
      out.set(contactPose)
      trial!.apply(out, true)
      standTrial()
      return angle
    },
    begin(fist, contactPose, target, contactIn, recoverIn, yaw, later = 0) {
      thrown = fist
      ahead = null
      down = { hand: fist.hand, guard: new Float64Array(3), knuckle: new Float64Array(3), shoulder: new Float64Array(3), ...(fist.other ? { other: new Float64Array(3) } : {}) }
      const downIn = stoopedContactOf(skeleton, fist, target[1]!, contactIn)
      const seconds = later + downIn
      upFor = later
      const angle = faceOf(target)
      begun = { point: pointOf(fist.hand), contactPose, target: faced.slice(), bent: bentOf(fist) }
      const { depth } = made.begin({ ...begun, contactIn: downIn, recoverIn: Math.max(recoverIn, pure.stoopSecondsOf(skeleton, pure.stoopDepthOf(target[1]!, fist.shoulder[1]!)).up), planned: plannedOf(fist, contactPose) })
      active = depth > 0
      rate = contactIn / seconds
      turnToward(angle, seconds * TURN_SHARE)
      facing = angle === 0 ? null : yaw + angle
      turnBackIn = seconds
    },
    face(target, contactIn, yaw, near = false) {
      release()
      const angle = faceOf(target, near ? FACED : FACED_STANDING, 0)
      turnToward(angle, contactIn * TURN_SHARE)
      facing = angle === 0 ? null : yaw + angle
      ahead = angle === 0 ? yaw + Math.atan2(target[0]!, target[2]!) : null
      turnBackIn = contactIn
    },
    wait(seconds) {
      if (turnBackIn > 0) turnBackIn += seconds
    },
    follow(bearing, hand) {
      followed = { bearing, across: hand === 'R' ? 1 : -1 }
    },
    turnTo: (target) => faceOf(target, FACED_STANDING, 0),
    release,
    drop() {
      made.release()
      made.step(10)
      upFor = 0
      active = false
      rate = 1
      facing = ahead = null
      turnFrom = turnTo = turnNow = turnBackIn = walkTurn = 0
      followed = null
      turnT = 1
    },
    turn(dt, yaw) {
      if (turnBackIn > 0 && (turnBackIn -= dt) <= 0) {
        facing = ahead = null
        turnToward(0, TURN_BACK)
      }
      if (ahead !== null) {
        // the room turns the body to the view as it strikes: away from who it strikes, it turns back to them
        const off = Math.atan2(Math.sin(ahead - yaw), Math.cos(ahead - yaw))
        if (Math.abs(off) > (FACED_STANDING * Math.PI) / 180) {
          facing = ahead
          ahead = null
          turnToward(facing - yaw, turnBackIn * TURN_SHARE)
        }
      }
      if (facing !== null) turnTo = Math.atan2(Math.sin(facing - yaw), Math.cos(facing - yaw))
      turnT = Math.min(1, turnT + dt / turnSeconds)
      turnNow = turnFrom + (turnTo - turnFrom) * smoothstep(turnT)
      let past = 0
      if (followed) {
        const off = followed.bearing - yaw - turnTo
        const beside = Math.atan2(Math.sin(off), Math.cos(off))
        past = Math.sign(beside) * Math.max(0, Math.abs(beside) - ((beside * followed.across > 0 ? REACHED_ACROSS : REACHED_OWN) * Math.PI) / 180)
        followed = null
      }
      const most = (WALK_TURN * Math.PI * dt) / 180
      walkTurn += Math.min(most, Math.max(-most, past - walkTurn))
      return turnNow + walkTurn
    },
    facesFrom: (yaw) => facing ?? (ahead !== null && Math.abs(Math.atan2(Math.sin(ahead - yaw), Math.cos(ahead - yaw))) > (FACED_STANDING * Math.PI) / 180 ? ahead : yaw),
    lay(pose, stand, target, dt) {
      if (target) {
        // where it will be once the turn is made: the plan is for the body facing it
        const left = turnTo - turnNow
        const c = Math.cos(left), s = Math.sin(left)
        faced[0] = target[0]! * c - target[2]! * s
        faced[1] = target[1]!
        faced[2] = target[0]! * s + target[2]! * c
        made.retarget(faced)
      }
      made.step(Math.max(0, dt - upFor))
      upFor = Math.max(0, upFor - dt)
      const laid = made.apply(pose, stand)
      if (!laid && !target && made.depth < UPRIGHT) active = false
      if (!target || !thrown || !down) return null
      made.carry(thrown.guard, down.guard)
      down.knuckle.set(made.contact)
      down.shoulder.set(made.root)
      // the other hand of a blow of both, beside the first as its clip has the two
      if (down.other && thrown.other) for (let c = 0; c < 3; c++) down.other[c] = made.contact[c]! + thrown.other[c]! - thrown.knuckle[c]!
      return down
    },
    get turned() {
      return turnNow + walkTurn
    },
    get turnLeft() {
      return turnTo - turnNow
    },
    get rate() {
      return rate
    },
    get active() {
      return active
    },
    get depth() {
      return made.depth
    },
    lowest(out) {
      if (!begun) return 0
      trial ??= pure.createStrikeStoop(skeleton)
      trial.begin({ ...begun, contactIn: 1, recoverIn: 1, planned: made.planned() })
      trial.step(1)
      out.set(begun.contactPose)
      trial.apply(out, true)
      const { depth } = trial
      standTrial()
      return depth
    },
  }
}
