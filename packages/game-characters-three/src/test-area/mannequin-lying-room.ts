import { skeleton as pure } from '@adatechnology/game-characters'

/**
 * The room round a body lying for who punches it (owner: nothing goes through a body): where the player stands to get to a region with its legs out of who lies there, and the way it goes there by, off that body.
 * `groundStandOf` goes round its hips by a circle, which says nothing of the player's knees and feet.
 */

type Spot = readonly [number, number]
type Lying = { readonly skeleton: pure.Skeleton; readonly posed: pure.PosedSkeleton; readonly place: { readonly x: number; readonly z: number; readonly yaw: number } }

/** The places tried: this far from the region (metres), and this many ways round it. */
const NEAREST = 0.35
const FARTHEST = 0.75
const APART = 0.05
const ROUND = 24
/** Legs this little in the body are out of it, metres. */
export const LEGS_OUT = 0.005
/** So many places are looked at with the legs, the nearest first, and with none of them clear so many more, those off the body first: each costs about a millisecond. */
const LOOKED_AT = 24
const LOOKED_OFF = 8
/** A metre of the way counts as this much of the legs in the body, metres, when no place has them out. */
const WAY_COUNTS = 0.02
/** The player's middle keeps this far off the skin on its way, metres, or as near as it is or goes; read at the heights of a shin and of a knee. */
const WAY_CLEAR = 0.24
const HEIGHTS = [0.08, 0.2, 0.34] as const
/** A place this much over the body is looked at as if it were so many times farther. */
const OVER_COUNTS = 4
/** The ways tried off the straight one, degrees. */
const ASIDE = [0, 15, 30, 45, 60, 75, 90, 110] as const

/** This near to its place it goes in by no more than a little aside, metres and degrees. */
const STRAIGHT_IN = 0.12
const ASIDE_NEAR = [0, 15, 30, 45] as const
/** A way is tried by steps this long, up to so many: 1.1 m, metres. */
const WAY_STEP = 0.05
const WAY_STEPS = 22

export type LyingStand = {
  readonly from: Spot
  /** The region the fist goes to, over the floor (world). */
  readonly target: Spot
  /** The longest way, metres. */
  readonly max: number
  /** Whether the fist gets there from a place, and whether the player may stand there. */
  readonly reaches: (spot: Spot) => boolean
  readonly free: (spot: Spot) => boolean
  /** How far a place is from the skin of the body, metres, no more than `WAY_CLEAR`. */
  readonly clearOf: (spot: Spot) => number
  /** How deep the legs stay in the body from a place, metres. */
  readonly legsIn: (spot: Spot) => number
  /** The place it goes to without this, from which the fist gets there. */
  readonly straight: Spot | null
}

/** The place to strike from with the legs out of the body: `straight` when they are, else the nearest that has them out, else the one that leaves them the least in; null with none the fist gets there from. */
export const lyingStandOf = ({ from, target, max, reaches, free, clearOf, legsIn, straight }: LyingStand): { readonly spot: Spot; readonly legs: number } | null => {
  const wayTo = (spot: Spot): number => Math.hypot(spot[0] - from[0], spot[1] - from[1])
  let best: { readonly spot: Spot; readonly legs: number } | null = straight && { spot: straight, legs: legsIn(straight) }
  if (best && best.legs <= LEGS_OUT) return best
  const places: { readonly spot: Spot; readonly after: number }[] = []
  for (let far = NEAREST; far <= FARTHEST + 1e-9; far += APART) {
    for (let k = 0; k < ROUND; k++) {
      const way = (k / ROUND) * 2 * Math.PI
      const spot: Spot = [target[0] + Math.sin(way) * far, target[1] + Math.cos(way) * far]
      if (wayTo(spot) <= max) places.push({ spot, after: wayTo(spot) + OVER_COUNTS * (WAY_CLEAR - clearOf(spot)) })
    }
  }
  const seen = new Set<Spot>()
  /** The first place of `places` with the legs out, of the next `most` the fist gets there from. */
  const clearIn = (most: number): boolean => {
    let looked = 0
    for (const { spot } of places) {
      if (looked >= most) return false
      if (seen.has(spot)) continue
      seen.add(spot)
      if (!reaches(spot) || !free(spot)) continue
      looked++
      const legs = legsIn(spot)
      if (legs <= LEGS_OUT || !best || legs + WAY_COUNTS * wayTo(spot) < best.legs + WAY_COUNTS * wayTo(best.spot)) best = { spot, legs }
      if (legs <= LEGS_OUT) return true
    }
    return false
  }
  places.sort((a, b) => wayTo(a.spot) - wayTo(b.spot))
  if (!clearIn(LOOKED_AT)) {
    places.sort((a, b) => a.after - b.after)
    clearIn(LOOKED_OFF)
  }
  return best
}

export const createLyingRoom = () => {
  const skin = pure.createBodySkin()
  const clearOf = (x: number, z: number): number => Math.min(...HEIGHTS.map((y) => skin.distance(x, y, z, WAY_CLEAR)))
  /** The next `far` metres from `from` to `to`, `heading` the way of the step before (null: the first): as straight as leaves the player's middle as far off the skin as it is or goes, and never back. */
  const stepOff = (from: Spot, to: Spot, far: number, heading: number | null, free: (spot: Spot) => boolean): { readonly spot: Spot; readonly way: number } | null => {
    const keep = Math.min(WAY_CLEAR, clearOf(from[0], from[1]), clearOf(to[0], to[1])) - 1e-4
    const way = Math.atan2(to[0] - from[0], to[1] - from[1])
    const left = Math.hypot(to[0] - from[0], to[1] - from[1])
    let best: { readonly spot: Spot; readonly way: number } | null = null
    let most = -Infinity
    for (const aside of left < STRAIGHT_IN ? ASIDE_NEAR : ASIDE) {
      for (const side of aside === 0 ? [1] : [1, -1]) {
        const turned = way + (side * aside * Math.PI) / 180
        if (heading !== null && Math.cos(turned - heading) < 0) continue
        const spot: Spot = [from[0] + Math.sin(turned) * far, from[1] + Math.cos(turned) * far]
        const clear = clearOf(spot[0], spot[1])
        if (clear <= most || !free(spot)) continue
        most = clear
        best = { spot, way: turned }
      }
      if (most >= keep) return best
    }
    return best
  }
  return {
    /** The skin of `body` as it lies now. */
    skinOf({ skeleton, posed, place }: Lying): pure.BodySkin {
      skin.read({ skeleton, posed, frame: { x: place.x, y: 0, z: place.z, yaw: place.yaw } })
      return skin
    },
    /** How far `spot` is from the skin last read (`skinOf`), metres, no more than `WAY_CLEAR`. */
    clearOf: (spot: Spot): number => Math.min(WAY_CLEAR, clearOf(spot[0], spot[1])),
    /** The way from `from` to `to` off the skin last read, by where each step of it ends; null with none. `free`: whether the player may step from the second to the first. */
    wayOf(from: Spot, to: Spot, free: (spot: Spot, before: Spot) => boolean): readonly Spot[] | null {
      const way: Spot[] = []
      let at = from
      let heading: number | null = null
      for (let k = 0; k < WAY_STEPS; k++) {
        if (Math.hypot(to[0] - at[0], to[1] - at[1]) <= WAY_STEP) return [...way, to]
        const before = at
        const step = stepOff(at, to, WAY_STEP, heading, (spot) => free(spot, before))
        if (!step) return null
        at = step.spot
        heading = step.way
        way.push(at)
      }
      return null
    },
  }
}

/** Where a step of `far` metres from `from` along `way` ends. */
export const alongOf = (way: readonly Spot[], from: Spot, far: number): Spot => {
  const awayFrom = (spot: Spot): number => Math.hypot(spot[0] - from[0], spot[1] - from[1])
  let next = way.reduce((nearest, spot, k) => (awayFrom(spot) < awayFrom(way[nearest]!) ? k : nearest), 0)
  // the nearest of them is where it is, or behind it
  if (next < way.length - 1) next++
  let at = from
  let left = far
  for (; next < way.length; next++) {
    const [x, z] = way[next]!
    const apart = Math.hypot(x - at[0], z - at[1])
    if (apart > left) return [at[0] + ((x - at[0]) * left) / apart, at[1] + ((z - at[1]) * left) / apart]
    left -= apart
    at = [x, z]
  }
  return at
}
