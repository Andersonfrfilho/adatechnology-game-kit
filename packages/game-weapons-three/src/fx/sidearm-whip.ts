import type { PistolWhip } from '@adatechnology/game-weapons'

import type { GunDesk } from './sidearm-accessories'

/**
 * The blow with the butt of a handgun (`whipOf` of game-weapons): the hand goes up beside the head on its own side, the muzzle up and back, and comes down and ahead with the bottom of the grip
 * first. Everything is where the grip is from the working shoulder, as the other places a gun is worked at (`GunDesk`); the landing is worked out from the point the butt goes to.
 */
type Desk = { -readonly [K in keyof GunDesk]: GunDesk[K] }
type Turned = { readonly pitch: number; readonly lean: number; readonly yaw: number }
type Way = { /** The point struck it was found for, from the working shoulder. */ readonly across: number; readonly up: number; /** Where the hand is taken first. */ readonly raised: GunDesk; /** How the gun is turned as the butt lands. */ readonly lands: Turned }
/**
 * What the hand does for each place of the body: a blow goes as the ways nearest its point do, by how near they are. Each was found by a search over its nine numbers on the drawn body (a man with a
 * Beretta 92FS, a woman with a Colt Python) for: the gun out of the striker's own head and chest, the wrist well inside its range, and the bottom of the grip going in first, along the way it moves.
 */
const WAYS: readonly Way[] = [
  // the head
  { across: 0.18, up: 0.2, raised: { across: -0.02, up: 0.34, ahead: 0.02, pitch: 2.26, lean: -0.33, yaw: 0.51 }, lands: { pitch: 0.92, lean: -0.39, yaw: 0.29 } },
  // the chest
  { across: 0.18, up: -0.04, raised: { across: -0.17, up: 0.10, ahead: 0.03, pitch: 2.04, lean: -0.46, yaw: 0.93 }, lands: { pitch: 0.53, lean: 0.08, yaw: 1.60 } },
  // the ribs of the other hand's side
  { across: 0.3, up: -0.19, raised: { across: -0.11, up: -0.11, ahead: 0.07, pitch: 0.30, lean: -0.27, yaw: 0.04 }, lands: { pitch: 1.19, lean: -2.20, yaw: -0.07 } },
  // the ribs of the hand's own side
  { across: 0.06, up: -0.19, raised: { across: -0.14, up: -0.00, ahead: 0.05, pitch: 0.77, lean: -0.55, yaw: -0.51 }, lands: { pitch: 1.47, lean: -1.78, yaw: -0.44 } },
  // the belly
  { across: 0.18, up: -0.2, raised: { across: -0.15, up: -0.06, ahead: 0.04, pitch: 0.43, lean: -0.50, yaw: -0.37 }, lands: { pitch: 1.42, lean: -2.40, yaw: -0.26 } },
]
/** How far from its own point a way still counts as much as at it, metres. */
const WAY_NEAR = 0.03
/** With nobody there the butt comes down here, metres ahead of the shoulder, and as high as the look goes. */
export const WHIP_AT_NOBODY = { across: 0.12, up: 0.04, ahead: 0.4, look: 0.35 } as const
/** The hand is drawn back off what it met, metres, in the first `within` of the way home: the gun turns on its way to the aim or the guard, and its muzzle would go through the body struck. */
const REBOUND = { back: 0.27, up: 0.1, pitch: 1.5, within: 0.5 } as const
/** The trunk's part, radians: bent into it, turned back with the hand and round with the blow; `after`: it is still going this long past the landing, seconds, while the hand is stopped by what it met. */
const TRUNK = { lean: 0.34, back: 0.16, round: 0.28, after: 0.09 } as const
/** With nobody there nothing stops the hand: it runs on the way it was going and slows down, by e every this many seconds. */
const RUNS_ON = 0.026

const eased = (from: number, to: number, at: number): number => {
  const k = Math.min(1, Math.max(0, (at - from) / (to - from)))
  return k * k * (3 - 2 * k)
}
const KEYS = ['across', 'up', 'ahead', 'pitch', 'lean', 'yaw'] as const satisfies readonly (keyof GunDesk)[]

/** The place of the grip that puts the butt at a point: `across` (to the other side), `up` and `ahead` of the shoulder; `butt`: how far it is under the grip and behind it, all in the arm's proportion. `raised`: where the hand goes first for it. */
export const whipLanding = (point: { readonly across: number; readonly up: number; readonly ahead: number }, butt: { readonly under: number; readonly behind: number }, into: Desk, raised: Desk): GunDesk => {
  let pitch = 0, lean = 0, yaw = 0, sum = 0
  for (const key of KEYS) raised[key] = 0
  for (const way of WAYS) {
    const share = 1 / ((way.across - point.across) ** 2 + (way.up - point.up) ** 2 + WAY_NEAR ** 2) ** 4
    sum += share
    for (const key of KEYS) raised[key] += way.raised[key] * share
    pitch += way.lands.pitch * share
    lean += way.lands.lean * share
    yaw += way.lands.yaw * share
  }
  for (const key of KEYS) raised[key] /= sum
  pitch /= sum
  lean /= sum
  yaw /= sum
  // the butt from the grip with the muzzle up by `pitch`: up and ahead of the grip as the hand's own frame has them
  const up = -butt.under * Math.cos(pitch) - butt.behind * Math.sin(pitch)
  const ahead = butt.under * Math.sin(pitch) - butt.behind * Math.cos(pitch)
  // leaned over about the way ahead, then turned across
  const side = -up * Math.sin(lean)
  const high = up * Math.cos(lean)
  into.across = point.across - (side * Math.cos(yaw) + ahead * Math.sin(yaw))
  into.up = point.up - high
  into.ahead = point.ahead - (ahead * Math.cos(yaw) - side * Math.sin(yaw))
  into.pitch = pitch
  into.lean = lean
  into.yaw = yaw
  return into
}

/** How far the gun has left the aim for the blow, 0..1. */
export const whipShare = (whip: PistolWhip, time: number): number => eased(0, whip.raised * 0.85, time) * (1 - eased(whip.off, whip.seconds, time))
/** How far on its way down the hand is, 0..1: it lands at its fastest. */
const swung = ({ raised, lands }: PistolWhip, time: number): number => Math.min(1, Math.max(0, (time - raised) / (lands - raised))) ** 2

/** Where the gun is `time` seconds into it, into `into`. `isMet`: somebody is there to stop the hand. */
export const whipDesk = (whip: PistolWhip, time: number, raised: GunDesk, landing: GunDesk, into: Desk, isMet = true): GunDesk => {
  const share = swung(whip, time)
  // it lands twice as fast as its way over its time: from there on the same speed, dying away
  const past = isMet || time <= whip.lands ? 0 : ((2 * RUNS_ON) / (whip.lands - whip.raised)) * (1 - Math.exp(-(time - whip.lands) / RUNS_ON))
  for (const key of KEYS) {
    const from = raised[key]
    into[key] = from + (landing[key] - from) * (key === 'up' || key === 'ahead' || key === 'across' ? share + past : share)
  }
  const back = eased(whip.off, whip.off + (whip.seconds - whip.off) * REBOUND.within, time)
  into.ahead -= REBOUND.back * back
  into.up += REBOUND.up * back
  // muzzle up on the way, as the guard has it: levelled there it would swing through who was struck
  into.pitch += (REBOUND.pitch - into.pitch) * back
  into.lean -= into.lean * back
  return into
}

/** What the trunk does with it: bent forward by `lean`, and turned by `turn` with the working shoulder ahead (behind when negative), radians. */
export const whipTrunk = (whip: PistolWhip, time: number, into: { lean: number; turn: number }): void => {
  const { raised, lands, off, seconds } = whip
  // the hips and the chest start before the hand does
  const goes = eased(raised * 0.75, lands + TRUNK.after, time), back = 1 - eased(off + TRUNK.after / 2, seconds * 0.97, time)
  into.lean = TRUNK.lean * goes * back
  into.turn = (-TRUNK.back * eased(0, raised * 0.8, time) * (1 - goes) + TRUNK.round * goes) * back
}
