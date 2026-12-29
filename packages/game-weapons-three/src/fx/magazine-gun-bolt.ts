/**
 * The bolt of a gun fed by magazines worked by hand, outside of a reload: the moments of the support hand and of the handle, seconds. Drawn all the way and let go (`rack`), drawn a little to look into the
 * chamber and ridden home (`check`), drawn and hung in its notch (`hold_open`), slapped off it (`let_go`), and the tap under the magazine with a rack after it that clears a stoppage (`clear`).
 * The order is the manuals' (spec 033, `fatos/fatos-modernas.md`); the times are CHOSEN.
 */
export type BoltAction = 'rack' | 'check' | 'hold_open' | 'let_go' | 'clear'
export type BoltPlace = 'grip' | 'handle' | 'slap' | 'tap'

type Key = {
  readonly at: number
  readonly hand: BoltPlace
  /** The handle and the bolt with it: back and turned into the notch, 0..1. Left out: home. */
  readonly drawn?: number
  readonly turned?: number
  /** The hand off the place it goes to, along the way it comes by, metres (a slap, a tap). */
  readonly off?: number
  /** The handle goes to this key's place without the hand: it was let go. */
  readonly springs?: true
}

/** The way back of a chamber looked into, share of the bolt's: enough brass in the port, and the round still in its chamber. */
export const CHECK_DRAWN = 0.28
const SLAP_OFF = 0.05
const TAP_OFF = 0.07

/** A tap leaves the hand on its way to the handle. */
const KEYS: Readonly<Record<BoltAction, readonly Key[]>> = {
  rack: [
    { at: 0, hand: 'grip' }, { at: 0.3, hand: 'handle' }, { at: 0.36, hand: 'handle' }, { at: 0.52, hand: 'handle', drawn: 1 }, { at: 0.56, hand: 'handle', drawn: 1 },
    { at: 0.6, hand: 'handle', springs: true }, { at: 0.95, hand: 'grip' },
  ],
  check: [
    { at: 0, hand: 'grip' }, { at: 0.4, hand: 'handle' }, { at: 0.46, hand: 'handle' }, { at: 0.72, hand: 'handle', drawn: CHECK_DRAWN }, { at: 1.6, hand: 'handle', drawn: CHECK_DRAWN }, { at: 1.8, hand: 'handle' }, { at: 1.84, hand: 'handle' },
    { at: 2.2, hand: 'grip' },
  ],
  hold_open: [
    { at: 0, hand: 'grip' }, { at: 0.3, hand: 'handle' }, { at: 0.36, hand: 'handle' }, { at: 0.54, hand: 'handle', drawn: 1 }, { at: 0.64, hand: 'handle', drawn: 1, turned: 1 }, { at: 0.7, hand: 'handle', drawn: 1, turned: 1 },
    { at: 1.05, hand: 'grip', drawn: 1, turned: 1 },
  ],
  let_go: [
    // up by the handle, where the elbow is under the hand, and over it from there: straight from the forend the elbow went 20 cm over the shoulder
    { at: 0, hand: 'grip', drawn: 1, turned: 1 }, { at: 0.26, hand: 'handle', drawn: 1, turned: 1 }, { at: 0.44, hand: 'slap', off: SLAP_OFF, drawn: 1, turned: 1 }, { at: 0.52, hand: 'slap', drawn: 1, turned: 1 }, { at: 0.56, hand: 'slap', springs: true },
    { at: 0.72, hand: 'handle' }, { at: 0.95, hand: 'grip' },
  ],
  clear: [
    { at: 0, hand: 'grip' }, { at: 0.24, hand: 'tap', off: TAP_OFF }, { at: 0.31, hand: 'tap' }, { at: 0.36, hand: 'tap' }, { at: 0.66, hand: 'handle' }, { at: 0.7, hand: 'handle' }, { at: 0.85, hand: 'handle', drawn: 1 }, { at: 0.88, hand: 'handle', drawn: 1 },
    { at: 0.92, hand: 'handle', springs: true }, { at: 1.2, hand: 'grip' },
  ],
}

export interface BoltWork {
  readonly from: BoltPlace
  readonly to: BoltPlace
  /** The hand's share of the way between the two. */
  share: number
  drawn: number
  turned: number
  /** Where the hand has the handle: back where it let go of it, when that springs home. */
  held: number
  off: number
}

const eased = (from: number, to: number, at: number): number => {
  const k = Math.min(1, Math.max(0, (at - from) / (to - from)))
  return k * k * (3 - 2 * k)
}

export const boltSeconds = (action: BoltAction): number => KEYS[action].at(-1)!.at
/** When the round leaves the port, the handle is heard, the bolt goes home, and the hand hits; seconds, Infinity where it does not. */
export const boltMoments = (action: BoltAction): { readonly pulls: number; readonly throws: number; readonly home: number; readonly hits: number; readonly hung: number } => {
  const keys = KEYS[action]
  const when = (of: (key: Key, before: Key | undefined) => boolean): number => keys.find((key, i) => of(key, keys[i - 1]))?.at ?? Infinity
  const starts = (of: (key: Key, before: Key | undefined) => boolean): number => { const i = keys.findIndex((key, k) => of(key, keys[k - 1])); return i > 0 ? keys[i - 1]!.at : Infinity }
  const back = (key: Key, before: Key | undefined): boolean => (key.drawn ?? 0) > (before?.drawn ?? 0) && before !== undefined
  const pulls = starts(back), full = when((key, before) => back(key, before) && key.drawn === 1)
  return {
    pulls, throws: full < Infinity ? pulls + (full - pulls) * 0.8 : Infinity,
    home: when((key, before) => (key.drawn ?? 0) === 0 && (before?.drawn ?? 0) > 0),
    hits: when((key) => (key.hand === 'slap' || key.hand === 'tap') && !key.off),
    hung: when((key, before) => key.turned === 1 && before !== undefined && (before.turned ?? 0) === 0),
  }
}

/** Where the hand and the handle are `time` into an action. */
export const boltAt = (action: BoltAction, time: number): BoltWork => {
  const keys = KEYS[action]
  let next = 1
  while (next < keys.length - 1 && time > keys[next]!.at) next++
  const a = keys[next - 1]!, b = keys[next]!, share = eased(a.at, b.at, time)
  const between = (from = 0, to = 0): number => from + (to - from) * share
  // let go, it stays where the hand left it until the hand is off to its next place
  const left = a.springs ? (keys[next - 2]?.drawn ?? 0) : null
  return { from: a.hand, to: b.hand, share, drawn: between(a.drawn, b.drawn), turned: between(a.turned, b.turned), held: left ?? (b.springs ? a.drawn ?? 0 : between(a.drawn, b.drawn)), off: between(a.off, b.off) }
}
