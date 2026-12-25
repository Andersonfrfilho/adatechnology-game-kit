import type { skeleton as pure } from '@adatechnology/game-characters'

/**
 * Where a punch goes on a body getting up (owner: with somebody in reach the blow always lands): from the press to the contact its hips go up to 30 cm, so the region and its point are read off the body as it will be
 * when the fist is there, as the kicks do (`createRisingAim`). First the region under the aim, then the other bare ones, from where the player gets by stepping straight in; with none, from the nearest place beside it
 * (the body comes at the player too: over its own feet no fist goes down); last, a region under another part, which then takes the fist.
 */

type Spot = readonly [number, number]

export type RisingPunchPlan = {
  /** The region under the aim, and every one a fist may go to. */
  readonly marked: pure.AimRegion
  readonly all: readonly pure.AimRegion[]
  /** The seconds the blow's own clip takes to its contact, and the ones it takes going down to `height` metres over the floor. */
  readonly least: number
  /** What is best left of the arm's reach at the contact, metres. */
  readonly spare: number
  readonly secondsTo: (height: number) => number
  /** The regions bare `ahead` seconds from now, the nearest to the aim first, and the point of one then (world, into `out`). */
  readonly bareIn: (ahead: number) => readonly pure.AimRegion[]
  readonly pointIn: (region: pure.AimRegion, ahead: number, out: Float64Array) => void
  /** Whether the fist gets to `at` stepping straight in (`spare`: with this much of its reach left, metres); and the place beside the player it gets to `region` from, null with none. */
  readonly reaches: (at: Float64Array, spare: number) => boolean
  readonly standFor: (region: pure.AimRegion, ahead: number, at: Float64Array) => Spot | null
}
export type RisingPunch = { readonly region: pure.AimRegion; /** Seconds to the contact. */ readonly contactIn: number; readonly stand?: Spot }

/** Two times to the contact this near are the same one, seconds. */
const SAME = 1 / 240
const TIMES = 4

/** The region of a body getting up a punch thrown now goes to, its point at the contact in `at`; null with none the fist gets to. */
export const risingPunchOf = ({ marked, all, least, spare, secondsTo, bareIn, pointIn, reaches, standFor }: RisingPunchPlan, at: Float64Array): RisingPunch | null => {
  /** The seconds to the contact at `region`: how far down it is then says how long the body takes to go down for it. */
  const meet = (region: pure.AimRegion): number => {
    let ahead = least
    for (let i = 0; i < TIMES; i++) {
      pointIn(region, ahead, at)
      const next = secondsTo(at[1]!)
      if (Math.abs(next - ahead) < SAME) return ahead
      ahead = next
    }
    pointIn(region, ahead, at)
    return ahead
  }
  const straight = (regions: readonly pure.AimRegion[], left: number): RisingPunch | null => {
    for (const region of regions) {
      const contactIn = meet(region)
      if (reaches(at, left)) return { region, contactIn }
    }
    return null
  }
  const found = bareIn(meet(marked))
  const bare = found.includes(marked) ? [marked, ...found.filter((region) => region !== marked)] : found
  const covered = all.filter((region) => !bare.includes(region))
  const first = straight(bare, spare) ?? straight(bare, spare / 2) ?? straight(covered, spare)
  if (first) return first
  for (const region of bare) {
    const contactIn = meet(region)
    const stand = standFor(region, contactIn, at)
    if (stand) return { region, contactIn, stand }
  }
  return straight(bare, 0) ?? straight(covered, 0)
}

/** The places tried beside the player: how far apart along the way and how many ways round, metres. */
const BESIDE = 0.1
const WAYS = 12
/** The nearest place within `max` metres of `from` that `takes` accepts, the ways tried from the one that leads away from `middle`. */
export const besideOf = ({ from, middle, max, takes }: { readonly from: Spot; readonly middle: Spot; readonly max: number; readonly takes: (spot: Spot) => boolean }): Spot | null => {
  const out = Math.atan2(from[0] - middle[0], from[1] - middle[1])
  for (let far = BESIDE; far <= max + 1e-6; far += BESIDE)
    for (let k = 0; k < WAYS; k++) {
      const way = out + ((k % 2 === 1 ? 1 : -1) * Math.ceil(k / 2) * 2 * Math.PI) / WAYS
      const spot: Spot = [from[0] + Math.sin(way) * far, from[1] + Math.cos(way) * far]
      if (takes(spot)) return spot
    }
  return null
}
