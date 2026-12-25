import type { PistolWhip } from '@adatechnology/game-weapons'

import type { GunDesk } from './sidearm-accessories'

/**
 * The blow with the butt of a handgun (`whipOf` of game-weapons): the hand goes up beside the head on its own side, the muzzle up and back, and comes down and ahead with the bottom of the grip
 * first. Everything is where the grip is from the working shoulder, as the other places a gun is worked at (`GunDesk`); the landing is worked out from the point the butt goes to.
 */
type Desk = { -readonly [K in keyof GunDesk]: GunDesk[K] }
/** Where the hand goes up to. */
const RAISED: GunDesk = { across: 0.02, up: 0.3, ahead: 0.08, pitch: 2.05, lean: -0.3, yaw: 0 }
/** ... for a blow to the belly. */
const RAISED_LOW: GunDesk = { across: -0.02, up: 0.01, ahead: 0.24, pitch: 1.3, lean: -0.9, yaw: -0.5 }
/** With nobody there the butt comes down here, metres ahead of the shoulder, and as high as the look goes. */
export const WHIP_AT_NOBODY = { across: 0.12, up: 0.04, ahead: 0.4, look: 0.35 } as const
/**
 * How the gun is turned as the butt lands, radians, with the bottom of the grip ahead of the hand: on a head the muzzle is up (`high`), on a belly it lies across before the body (`low`), the hand
 * turned palm down with it. `top` and `bottom`: how high over the shoulder the two are, metres. Found by a search over the three turns for what the wrist follows at each height: with the muzzle up all
 * the way down the hand turned 40 degrees in its grip.
 */
const LANDS = { high: { pitch: 1, lean: -0.4, yaw: 0.1 }, low: { pitch: 1.25, lean: -1.75, yaw: -0.3 }, top: 0.12, bottom: -0.34 } as const
/** The hand is drawn back off what it met, metres, in the first `within` of the way home: the gun turns on its way to the aim or the guard, and its muzzle would go through the body struck. */
const REBOUND = { back: 0.22, up: 0.04, within: 0.5 } as const
/** The trunk's part, radians: bent into it, turned back with the hand and round with the blow; `after`: it is still going this long past the landing, seconds, while the hand is stopped by what it met. */
const TRUNK = { lean: 0.34, back: 0.16, round: 0.28, after: 0.09 } as const
/** With nobody there nothing stops the hand: it runs on the way it was going and slows down, by e every this many seconds. */
const RUNS_ON = 0.022

const eased = (from: number, to: number, at: number): number => {
  const k = Math.min(1, Math.max(0, (at - from) / (to - from)))
  return k * k * (3 - 2 * k)
}
const KEYS = ['across', 'up', 'ahead', 'pitch', 'lean', 'yaw'] as const satisfies readonly (keyof GunDesk)[]

/** The place of the grip that puts the butt at a point: `across` (to the other side), `up` and `ahead` of the shoulder; `butt`: how far it is under the grip and behind it, all in the arm's proportion. */
export const whipLanding = (point: { readonly across: number; readonly up: number; readonly ahead: number }, butt: { readonly under: number; readonly behind: number }, into: Desk): GunDesk => {
  const down = Math.min(1, Math.max(0, (LANDS.top - point.up) / (LANDS.top - LANDS.bottom)))
  const turned = (key: 'pitch' | 'lean' | 'yaw'): number => LANDS.high[key] + (LANDS.low[key] - LANDS.high[key]) * down
  const pitch = turned('pitch'), lean = turned('lean'), yaw = turned('yaw')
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
export const whipDesk = (whip: PistolWhip, time: number, landing: GunDesk, into: Desk, isMet = true): GunDesk => {
  const share = swung(whip, time)
  // it lands twice as fast as its way over its time: from there on the same speed, dying away
  const past = isMet || time <= whip.lands ? 0 : ((2 * RUNS_ON) / (whip.lands - whip.raised)) * (1 - Math.exp(-(time - whip.lands) / RUNS_ON))
  // for a blow to the trunk the hand is not taken as high, and is half turned already
  const low = Math.min(1, Math.max(0, (LANDS.high.lean - landing.lean) / (LANDS.high.lean - LANDS.low.lean)))
  for (const key of KEYS) {
    const from = RAISED[key] + (RAISED_LOW[key] - RAISED[key]) * low
    into[key] = from + (landing[key] - from) * (key === 'up' || key === 'ahead' || key === 'across' ? share + past : share)
  }
  const back = eased(whip.off, whip.off + (whip.seconds - whip.off) * REBOUND.within, time)
  into.ahead -= REBOUND.back * back
  into.up += REBOUND.up * back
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
