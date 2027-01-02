import type { ToolHand } from '@adatechnology/game-contracts'
import type { LongGunDef } from '@adatechnology/game-weapons'

import { PUMP_CYCLE } from '../animation/cycle-clips'
import type { OnSidearmSound } from './sidearm-sound'
import { KNELT_ASIDE, KNELT_CLEAR, KNELT_POSES, LUNGE_ARMS, LUNGE_HEIGHTS, LUNGE_CLEAR, LUNGE_CLEAR_UPRIGHT, LUNGE_OVER_VEST, LUNGE_OVER_VEST_UPRIGHT, LUNGE_POSES, LUNGE_VEST_MOST, kneltLunge, lungeAt, lungeLanding, lungeLeads, lungeRoom } from './long-gun-lunge'
import type { LungeFootwork } from './long-gun-lunge'
import { GRIP_LOOKS, LONG_GUN_CLEAR, LONG_GUN_LEFT_POSES, LONG_GUN_POSES } from './long-gun-stance'
import type { LongGunPose } from './long-gun-stance'
import { VIEW_BLOW, VIEW_BLOW_CLEAR, VIEW_BLOW_HEIGHTS, VIEW_BLOW_POSES } from './long-gun-view-blow'

/**
 * What the hands do with a long gun besides firing and loading it: look it over, see whether it is loaded, work the forend by hand, set the safety and strike with the butt. All of it read from the
 * gun's contract (`LongGunDef`). The gun leaves the shoulder by the pose (`LONG_GUN_POSES`), with both hands on it; this module keeps the time of each and says where everything is.
 */
export type LongGunGesture = 'inspect' | 'check' | 'rack' | 'press' | 'safety_on' | 'safety_off' | 'whip'

/** The buttons the trigger finger goes to, by the names a digit's levers have (`HandDigit.levers`): the safety, and the release of the action before the trigger guard (it springs back). */
export type LongGunButton = 'safety' | 'lower'

type Key = { readonly at: number; readonly pose: LongGunPose }

const REST: LongGunPose = { across: 0, up: 0, ahead: 0, yaw: 0, pitch: 0, roll: 0 }
const KEYS = ['across', 'up', 'ahead', 'yaw', 'pitch', 'roll'] as const
const CLEAR_KEYS = [...KEYS, 'straight', 'hold', 'early'] as const

/** The moments of each, seconds. `release`: the finger on the release; `back`/`open`/`shut`/`home`: the forend starting back, back, starting forward, home. */
export const LONG_GUN_TIMES = {
  inspect: { seconds: 3.6, first: 0.45, hold: 1.55, second: 2.1, leave: 3.05 },
  check: { seconds: 2.7, there: 0.45, release: 0.55, back: 0.68, open: 0.98, shut: 1.85, home: 2.1, leave: 2.15 },
  rack: { seconds: 1.25, there: 0.3, release: 0.3, back: 0.42, open: 0.42 + PUMP_CYCLE.stroke, shut: 0.66, home: 0.66 + PUMP_CYCLE.stroke, leave: 0.85 },
  /** A light or a laser switched: the gun off the shoulder, the thumb or the fingers on it (`on`), pushed (`click`), let go (`let`) and back to the forend (`leave`). */
  press: { seconds: 1.5, there: 0.45, on: 0.62, click: 0.72, let: 0.8, leave: 0.95 },
  safety: { seconds: 0.8, on: 0.28, from: 0.32, to: 0.42, let: 0.5 },
} as const

/** The pace of the support arm home (`LongGunHandling.off`), from even (0) to eased at both ends (1): even, a man's elbow leapt 69 mm in a frame as it set off, all eased a woman's leapt 71 as the gun turned. */
const HOME_EASED = 0.75
/** How much of the gun's own stroke it takes to throw what was in the chamber. */
const THROWS_AT = 0.85
/** The last share of the gun's way home in which the body goes back to the stance with it: 0.3 s whatever the way took, the chest still stood up where the butt was already coming home, 10 mm into a woman's. */
const BODY_HOME = 0.75
/** A gesture given up (the trigger, a reload) goes back to the shoulder in this long, seconds. */
const GIVES_UP = 0.2
/** How far through the way home a butt stroke is when it passes where it was drawn: the muzzle comes back the way it went, clear of the head. */
const WHIP_BACK = 0.5
/** The share of the way home from which it goes into the guard instead: sooner, the wrist of the grip is turned past its end. And that of the way to where it is drawn by which it is out of one. */
const GUARD_FROM = 0.7, GUARD_TO = 0.5

const eased = (from: number, to: number, at: number): number => {
  const k = Math.min(1, Math.max(0, (at - from) / (to - from)))
  return k * k * (3 - 2 * k)
}

export interface LongGunHandling {
  readonly active: LongGunGesture | null
  readonly time: number
  readonly safe: boolean
  /** The gun's place off the shoulder, this frame. */
  readonly pose: LongGunPose
  /** How far it has left the shoulder, 0..1. */
  readonly away: number
  /** How far the gun is on its way from the shoulder to the gesture's own pose, 0..1, as its turn goes. */
  readonly there: number
  /** How far the gun is from being held as it was before it was worked or looked over, 0..1: the support arm goes back to how it held it by this (`HeldTool.offGrip`). A blow with the butt has its own way. */
  readonly off: number
  /** How far the forend is back by it, as a share of its stroke. */
  readonly stroke: number
  /** A round is shown in the chamber, this far out of it as a share of the stroke. */
  readonly seen: number
  /** How far the safety is pushed to safe, 0..1. */
  readonly safety: number
  /** How far the index is off the trigger, 0..1. */
  readonly clear: number
  readonly button: { readonly name: LongGunButton | null; readonly reach: number; readonly turned: number }
  /** How far the blow is on its way to what it meets, 0..1: the butt goes to the point struck by this much. */
  readonly strike: number
  /** The `update` the butt landed in. */
  readonly landed: boolean
  /** A blow is over what it met, or given up, and on its way back. */
  readonly comesBack: boolean
  /** How much of a blow is still, or again, where the gun was held before it, 0..1. */
  readonly resting: number
  /** The blow is struck out of a guard (`out`), or ends in one: the gun goes from there or to there before it has turned, not by the shoulder. */
  guards(way: 'out' | 'back'): void
  readonly trunk: { readonly lean: number; readonly turn: number }
  /** The forend has been worked by hand in this frame, once a stroke, with a round in the chamber or not. */
  readonly worked: boolean
  /** What the port throws this frame: a whole round racked out by hand, once. */
  readonly throws: boolean
  /** The legs' part in a blow that lunges, null in any other. */
  readonly footwork: LungeFootwork | null
  /** How the working arm is led in a blow that lunges (`HeldTool.led`), null in any other. */
  readonly led: { readonly angles: ArrayLike<number>; readonly share: number } | null
  /** Where a blow lands, metres: how high from the pocket, and how far ahead of where the body stands and to the working side (null: at nobody); `behind`: how far behind there the shoulders are, which it turns about; `knelt`: the blow is struck from the knee; `bulk`: how far what is worn stands off the chest (`HoldFrame.bulk`); `rises`: the look is up. */
  landsAt(up: number, at: { readonly ahead: number; readonly aside: number; readonly behind: number } | null, knelt: boolean, bulk?: number, rises?: boolean): void
  /** `lunges`: as seen from outside: a blow is the whole body's, with the feet free to step, and a look has its own poses (`HandledGun.looks`). */
  start(gesture: LongGunGesture, /** The chamber is empty. */ empty?: boolean, lunges?: boolean, /** What is pressed is on the support hand's own side of the gun. */ own?: boolean): boolean
  /** Given up: the gun goes back to the shoulder. */
  stop(): void
  lay(safe: boolean): void
  update(dt: number): void
}

/** What the gestures read of a gun: any can be looked over; only one whose contract says how is checked, racked and struck with by these (a gun fed by magazines has its own handle). */
export type HandledGun = Pick<LongGunDef, 'inspect'> & Partial<Pick<LongGunDef, 'check' | 'butt'>> & { /** The hand is round a pistol grip, not along the wrist of the stock. */ readonly upright?: boolean; /** The shoulder it is in, the right one when left out. */ readonly side?: ToolHand; /** The poses it is looked over in, `roll` positive with the ejection side up; left out: those of its sides (`LONG_GUN_POSES`). As seen from outside, and from its own eyes. */ readonly looks?: Readonly<Record<'outside' | 'view', readonly [LongGunPose, LongGunPose]>> }
/** Metres between the hands up to which the poses of `GRIP_LOOKS` keep the support hand under the mouth. */
const LOOKS_APART = 0.31
/** Radians the grip leans on the most upright of them. */
const LOOKS_RAKE = 0.36
/** A gun fed by magazines is looked over on the side of its ejection port, on the right, and then on the other, where its selector is: whichever hand is on the grip, one of them is that hand's own (`GRIP_LOOKS`). */
export const fedHandled = (side: ToolHand, held: keyof typeof GRIP_LOOKS, /** Metres the support hand is ahead of the one on the grip. */ apart = 0, /** Radians the grip leans. */ rake = LOOKS_RAKE): HandledGun => {
  const upright = Math.max(0, LOOKS_RAKE - rake)
  // farther ahead than that, the support hand is raised with the muzzle: the gun goes down by as much; and round a grip more upright than theirs the wrist ends its turn sooner: the gun is turned that much less, about its own side
  const fitted = (pose: LongGunPose): LongGunPose => ({ ...pose, up: pose.up - Math.max(0, apart - LOOKS_APART) * Math.sin(pose.pitch), pitch: pose.pitch - upright * Math.cos(pose.roll), yaw: pose.yaw - upright * Math.sin(pose.roll) })
  const inTurn = ({ own, far }: (typeof GRIP_LOOKS)['under']['outside']): readonly [LongGunPose, LongGunPose] => (side === 'L' ? [{ ...fitted(far), roll: -far.roll }, { ...fitted(own), roll: -own.roll }] : [fitted(own), fitted(far)])
  const looks = GRIP_LOOKS[held]
  return { inspect: { sides: ['ejection', 'loading'] }, looks: { outside: inTurn(looks.outside), view: inTurn(looks.view) } }
}

export const createLongGunHandling = (def: HandledGun, sound?: OnSidearmSound): LongGunHandling => {
  let active: LongGunGesture | null = null
  let time = 0
  let safe = false
  let empty = false
  let weight = 1
  let givenUp = false
  let landed = false
  let throws = false
  let worked = false
  let there = 0
  const pose = { ...REST }
  const trunk = { lean: 0, turn: 0 }
  const footwork: LungeFootwork = { turn: 0, ahead: 0, drop: 0, stride: 0, out: 0, back: 0, follow: 0, kneels: false, level: 0 }
  const landing = { ...LUNGE_POSES.high }
  const led = { angles: LUNGE_ARMS.standing as ArrayLike<number>, share: 0 }
  let lunging = false, knelt = false
  let pressesOwn = false, rises = false
  let room = 1, height = 1, under = 0, aside = 0, bulk = 0
  const guarded = { out: false, back: false }
  const button = { name: null as LongGunButton | null, reach: 0, turned: 0 }

  const overWorn = { ...LUNGE_CLEAR }
  const lungeClear = (): typeof LUNGE_CLEAR => {
    if (knelt) return KNELT_CLEAR
    const bare = def.upright ? LUNGE_CLEAR_UPRIGHT : LUNGE_CLEAR, over = def.upright ? LUNGE_OVER_VEST_UPRIGHT : LUNGE_OVER_VEST
    for (const key of CLEAR_KEYS) overWorn[key] = bare[key] + over[key] * bulk
    return overWorn
  }
  const blowPoses = (): typeof LUNGE_POSES => (!lunging ? VIEW_BLOW_POSES : knelt ? KNELT_POSES : LUNGE_POSES)
  const keysOf = (gesture: LongGunGesture): readonly Key[] => {
    const P = def.side === 'L' ? { ...LONG_GUN_POSES, ...LONG_GUN_LEFT_POSES } : LONG_GUN_POSES
    if (gesture === 'inspect') {
      const T = LONG_GUN_TIMES.inspect
      const [one, two] = def.looks?.[lunging ? 'outside' : 'view'] ?? def.inspect.sides.map((name) => P[name])
      return [{ at: 0, pose: REST }, { at: T.first, pose: one! }, { at: T.hold, pose: one! }, { at: T.second, pose: two! }, { at: T.leave, pose: two! }, { at: T.seconds, pose: REST }]
    }
    if (gesture === 'check' || gesture === 'rack' || gesture === 'press') {
      const T = LONG_GUN_TIMES[gesture]
      const there = gesture === 'press' && pressesOwn ? P.pressOwn : P[gesture]
      return [{ at: 0, pose: REST }, { at: T.there, pose: there }, { at: T.leave, pose: there }, { at: T.seconds, pose: REST }]
    }
    if (gesture === 'whip') {
      const { raised, lands, off, seconds } = def.butt!
      const { drawn } = blowPoses(), struck = landing
      return [{ at: 0, pose: REST }, { at: raised, pose: drawn }, { at: lands, pose: struck }, { at: off, pose: struck }, { at: off + (seconds - off) * WHIP_BACK, pose: drawn }, { at: seconds, pose: REST }]
    }
    return []
  }
  const endOf = (gesture: LongGunGesture): number => (gesture === 'whip' ? def.butt!.seconds : gesture === 'safety_on' || gesture === 'safety_off' ? LONG_GUN_TIMES.safety.seconds : LONG_GUN_TIMES[gesture].seconds)
  const place = (): void => {
    for (const key of KEYS) pose[key] = 0
    there = 0
    if (!active) return
    const keys = keysOf(active)
    let next = 1
    while (next < keys.length - 1 && time > keys[next]!.at) next++
    const from = keys[next - 1], to = keys[next]
    if (!from || !to) return
    const span = to.at - from.at, leaving = from.pose === REST, seating = to.pose === REST
    const way = active === 'whip' ? (lunging ? lungeClear() : VIEW_BLOW_CLEAR) : LONG_GUN_CLEAR
    const { straight, hold } = way
    const by = (leaving ? to.pose : from.pose).clear ?? way
    // a gun with looks of its own, shorter than a 12 gauge, is turned and moved as one from the shoulder: turned later, all in a fifth of a second, the wrists lag behind the gun
    const asOne = def.looks !== undefined
    const late = asOne ? 0 : hold * span
    const strikes = active === 'whip' && lunging && next === 2
    const clock = strikes ? from.at + span * Math.max(0, (time - from.at) / span) ** lungeClear().early : time
    const turned = eased(from.at + (leaving ? late : 0), to.at - (seating ? late : 0), clock)
    // at the shoulder's end of a leg the gun is off the pocket along a straight line: nothing turns while the butt is in it
    const off = asOne ? 0 : leaving ? eased(from.at, from.at + straight * span, time) : seating ? 1 - eased(to.at - straight * span, to.at, time) : 0
    there = (leaving ? turned : seating ? 1 - turned : 1) * weight
    for (const key of KEYS) {
      const clear = by[key] * off
      pose[key] = ((leaving ? clear : from.pose[key]) * (1 - turned) + (seating ? clear : to.pose[key]) * turned) * weight
    }
  }
  /** The forend's share of its stroke in a gesture that moves it. */
  const strokeAt = (): number => {
    if (active !== 'check' && active !== 'rack') return 0
    const T = LONG_GUN_TIMES[active]
    const far = active === 'check' ? def.check!.open : 1
    return far * (eased(T.back, T.open, time) - eased(T.shut, T.home, time)) * weight
  }
  const awayAt = (): number => {
    if (!active || active === 'safety_on' || active === 'safety_off') return 0
    const end = endOf(active)
    return eased(0, active === 'whip' ? 0.3 : active === 'inspect' ? LONG_GUN_TIMES.inspect.first : LONG_GUN_TIMES[active].there, time) * (1 - eased(end - (active === 'whip' ? 0.3 : (end - LONG_GUN_TIMES[active].leave) * BODY_HOME), end, time)) * weight
  }
  const cue = (at: number, before: number, id: Parameters<OnSidearmSound>[0]): void => {
    if (before < at && time >= at) sound?.(id, { lead: 0 })
  }

  return {
    pose,
    trunk,
    button,
    get active() {
      return active
    },
    get time() {
      return time
    },
    get safe() {
      return safe
    },
    get away() {
      return awayAt()
    },
    get there() {
      return there
    },
    get off() {
      if (!active || active === 'whip' || active === 'safety_on' || active === 'safety_off') return 0
      const T = LONG_GUN_TIMES[active]
      const left = Math.min(1, Math.max(0, (T.seconds - time) / (T.seconds - T.leave)))
      return eased(0, active === 'inspect' ? LONG_GUN_TIMES.inspect.first : LONG_GUN_TIMES[active].there, time) * (left + (left * left * (3 - 2 * left) - left) * HOME_EASED) * weight
    },
    get stroke() {
      return strokeAt()
    },
    get seen() {
      if (empty || (active !== 'check' && active !== 'rack')) return 0
      // racked by hand it is in sight until it is thrown out of the port
      const T = LONG_GUN_TIMES.rack
      return active === 'rack' && time >= T.back + (T.open - T.back) * THROWS_AT ? 0 : strokeAt()
    },
    get safety() {
      return active === 'safety_on' || active === 'safety_off' ? button.turned : safe ? 1 : 0
    },
    get clear() {
      if (!active || active === 'safety_on' || active === 'safety_off') return 0
      const end = endOf(active)
      return eased(0, 0.2, time) * (1 - eased(end - 0.2, end, time)) * weight
    },
    get strike() {
      if (active !== 'whip') return 0
      const { raised, lands, off, seconds } = def.butt!
      return Math.min(1, Math.max(0, (time - raised) / (lands - raised))) ** 2 * (1 - eased(off, lunging ? off + (seconds - off) * WHIP_BACK : seconds, time)) * weight
    },
    get landed() {
      return landed
    },
    get comesBack() {
      return active === 'whip' && (givenUp || time > def.butt!.off)
    },
    get resting() {
      if (active !== 'whip') return 0
      const { raised, off, seconds } = def.butt!
      const out = guarded.out ? 1 - eased(0, raised * GUARD_TO, time) : 0, back = guarded.back ? eased(off + (seconds - off) * GUARD_FROM, seconds, time) : 0
      // out of a guard that is gone by then it comes back by its own way alone: mixed with what was left of the guard, the gun leapt 35 degrees in the frame that ran out in
      return Math.max(time < off ? (guarded.out ? out : 1 - awayAt()) : back, 1 - weight)
    },
    guards(way) {
      // too near the shoulder it ends there
      if (way === 'out' || awayAt() === 1) guarded[way] = true
    },
    get worked() {
      return worked
    },
    get throws() {
      return throws
    },
    get footwork() {
      return active === 'whip' && lunging ? footwork : null
    },
    get led() {
      if (active !== 'whip' || !lunging) return null
      led.angles = knelt ? LUNGE_ARMS.knelt : LUNGE_ARMS.standing
      led.share = lungeLeads(def.butt!, time) * weight
      return led
    },
    landsAt(up, at, isKnelt, stands = 0, isUp = false) {
      rises = isUp
      bulk = Math.min(stands, LUNGE_VEST_MOST)
      knelt = isKnelt
      const most = knelt ? KNELT_ASIDE : Math.PI
      aside = at ? Math.max(-most, Math.min(most, Math.atan2(at.aside, at.ahead + at.behind))) : 0
      height = lungeLanding(blowPoses(), up, aside, landing, lunging ? undefined : VIEW_BLOW_HEIGHTS)
      room = at ? lungeRoom(at.ahead) : 1
      under = Math.max(0, LUNGE_HEIGHTS.low - up)
    },
    start(gesture, isEmpty = false, lunges = false, own = false) {
      if (active) return false
      if (gesture === 'safety_on' ? safe : gesture === 'safety_off' ? !safe : false) return false
      guarded.out = guarded.back = false
      active = gesture
      time = 0
      weight = 1
      givenUp = false
      empty = isEmpty
      lunging = lunges
      pressesOwn = own
      return true
    },
    stop() {
      givenUp = active !== null
    },
    lay(next) {
      safe = next
    },
    update(dt) {
      landed = false
      throws = worked = false
      trunk.lean = trunk.turn = 0
      button.name = null
      button.reach = button.turned = 0
      if (!active) return
      const before = time
      time += dt
      if (givenUp) weight = Math.max(0, weight - dt / GIVES_UP)
      if (active === 'safety_on' || active === 'safety_off') {
        const T = LONG_GUN_TIMES.safety
        button.name = 'safety'
        button.reach = eased(0, T.on, time) * (1 - eased(T.let, T.seconds, time))
        const gone = eased(T.from, T.to, time)
        button.turned = active === 'safety_on' ? gone : 1 - gone
        if (time >= T.to) safe = active === 'safety_on'
        cue(T.to, before, 'light_click')
      }
      if (active === 'check' || active === 'rack') {
        const T = LONG_GUN_TIMES[active]
        button.name = 'lower'
        button.reach = eased(0.1, T.release, time) * (1 - eased(T.back + 0.1, T.back + 0.3, time))
        button.turned = eased(T.release - 0.05, T.release + 0.05, time)
        cue(T.back, before, 'pump_back')
        cue(T.shut, before, 'pump_forward')
        const at = T.back + (T.open - T.back) * THROWS_AT
        worked = active === 'rack' && !givenUp && before < at && time >= at
        throws = worked && !empty
      }
      if (active === 'press') cue(LONG_GUN_TIMES.press.click, before, 'light_click')
      if (active === 'whip') {
        const { raised, lands, off, seconds } = def.butt!
        cue(raised, before, 'pistol_swing')
        landed = !givenUp && before < lands && time >= lands
        if (lunging) {
          // from the knee it is the trunk that turns, and short of its turn by what the blow goes to the working side, the drawn stock was 111 mm in the chest
          lungeAt(def.butt!, time, weight, room, height, under, knelt ? Math.min(0, aside) : aside, footwork, trunk)
          footwork.kneels = knelt
          if (knelt) kneltLunge(footwork, trunk)
        } else {
          const goes = eased(raised * 0.8, lands + 0.08, time), home = 1 - eased(off + 0.05, seconds * 0.95, time)
          trunk.lean = VIEW_BLOW.trunk.lean * goes * home * weight
          trunk.turn = (-VIEW_BLOW.trunk.back * eased(0, raised, time) * (1 - goes) + VIEW_BLOW.trunk.round * goes) * home * weight
        }
      }
      place()
      // an aim up is left as the gun goes: taken back before the gun is home, the stock turned up with it went 34 mm into the trunk
      if (lunging && active === 'whip' && rises) footwork.level = there
      if (time >= endOf(active) || weight === 0) {
        active = null
        time = 0
        place()
      }
    },
  }
}
