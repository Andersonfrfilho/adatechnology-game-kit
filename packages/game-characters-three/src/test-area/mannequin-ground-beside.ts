import { skeleton as pure } from '@adatechnology/game-characters'

/**
 * Where the player goes to punch a region of a body lying so that its own legs are out of that body (owner: nothing goes through a body): chosen as the punch is thrown, as a kick's standing leg is
 * (`groundStandOf`), and held until it is over. The body goes down the same way whichever side it comes from, so it is planned once for the height of the region and only its place round the region is looked for.
 */

type Spot = readonly [number, number]

/** The places tried round the region, and the reaches they are tried at: the arm at the plan's longest first, then this much nearer, metres. */
const AROUND = 40
const NEARER = [0, 0.05, 0.1] as const
/** The farthest and the nearest a region is struck from, and how fine the longest is looked for, metres. */
const FARTHEST = 0.95
const NEAREST = 0.35
const REACH_STEP = 0.05
/** The heights of a region planned apart, metres, and from which to which of them a body lying has its regions. */
const HEIGHT_STEP = 0.04
const LOWEST = 2
const HIGHEST = 8
/** The skin of the body is this much off the leg where it does not cost, metres; a metre of a leg in it costs as many metres of way. CHOSEN. */
const LEG_ROOM = 0.05
const LEG_COST = 25
/** No more than this in the room left to the skin the legs are out of the body, metres. */
const STILL_CLEAR = 0.04
/** A place this much too near the hips is taken off them, metres: the reach left makes up for it. */
const ASIDE = 0.06
const CLEAR = 1e-5
/** So many of the best places are looked at whole. */
const LOOKED = 4

export type GroundBesideThrow = {
  /** The player, and the region (world). */
  readonly from: Spot
  readonly at: ArrayLike<number>
  /** The way the player's body faces as it throws the punch, radians, and the degrees off its front it leaves what it turned to. */
  readonly yaw: number
  readonly faced: number
  /** The height the player stands at, and how far it may go, metres. */
  readonly floor: number
  readonly max: number
  readonly lying: pure.BodySkin
  readonly strike: string
  /** The pose of the strike standing at its contact, the same object for as long as it is that one: its plans are kept by it. */
  readonly contactPose: Float64Array
  /** The body down for that punch at `target` (its own frame, it turned to it), or null when the fist does not get there with some of its reach left. */
  readonly downAt: (strike: string, target: readonly [number, number, number]) => Float64Array | null
  /** The hips of the body lying (world) and how near them nobody goes, metres. */
  readonly middle: Spot
  readonly apart: number
  readonly free: (spot: Spot) => boolean
  /** Whether the region is in the view from an eye there (world), the body down for the punch; left out, it is wherever the body is. */
  readonly sees?: ((eye: readonly [number, number, number]) => boolean) | undefined
  /** Whether the fist gets to the region, bare, from there. */
  readonly reaches: (spot: Spot) => boolean
}

/** `clear`: the legs are out of the body there; else it is the place they are least in it. `seen`: the region is in the view from there (leaning over it the player would strike under its own view). */
export type GroundBeside = { readonly spot: Spot; readonly clear: boolean; readonly seen: boolean }

/** What is planned of a punch at a height: the reach being tried, the poses found at it, and whether it is done (with none: the fist gets to nothing so low). */
type Down = { reach: number; readonly poses: [Float64Array, Float64Array][]; done: boolean }
type Planned = Pick<GroundBesideThrow, 'strike' | 'contactPose' | 'faced' | 'downAt'>

export type GroundBesideAim = {
  /** The place for a punch, or null with none it gets to the region from: looked for a piece at a time, so that it may be ready before the press. */
  search(thrown: GroundBesideThrow): Generator<undefined, GroundBeside | null>
  /** One step of the plans of `strikes` at every height, for the press not to make them; false with nothing left to plan. */
  warm(strikes: readonly Planned[]): boolean
}

export const createGroundBeside = (skeleton: pure.Skeleton): GroundBesideAim => {
  const legs = pure.createLegsClear(skeleton)
  const posed = pure.createPosedSkeleton(skeleton)
  const eye = skeleton.index.get('eyeL')! * 3
  /** The eye of the body in `pose`, standing at `frame` (world). */
  const eyeAt = (pose: Float64Array, { x, y, z, yaw }: pure.KickerFrame): readonly [number, number, number] => {
    pure.poseSkeleton(skeleton, pose, posed, true)
    const c = Math.cos(yaw), s = Math.sin(yaw)
    const ex = posed.position[eye]!, ez = posed.position[eye + 2]!
    return [x + ex * c + ez * s, y + posed.position[eye + 1]!, z - ex * s + ez * c]
  }
  const plans = new WeakMap<Float64Array, Map<number, Down>>()
  const planOf = (contactPose: Float64Array, level: number): Down => {
    const levels = plans.get(contactPose) ?? new Map<number, Down>()
    plans.set(contactPose, levels)
    const known = levels.get(level)
    if (known) return known
    const made: Down = { reach: FARTHEST, poses: [], done: false }
    levels.set(level, made)
    return made
  }
  /** One reach tried: the longest first, then the nearer ones from it. */
  const tryOne = (down: Down, level: number, { strike, faced, downAt }: Planned): void => {
    const reach = down.reach - (NEARER[down.poses.length] ?? 0)
    const poseAt = (side: number): Float64Array | null => downAt(strike, [side * Math.sin(faced) * reach, level * HEIGHT_STEP, Math.cos(faced) * reach])
    const left = poseAt(1)
    const right = left && poseAt(-1)
    if (left && right) down.poses.push([left, right])
    else if (down.poses.length === 0) down.reach -= REACH_STEP
    down.done = down.poses.length === NEARER.length || (down.poses.length > 0 && !right) || down.reach < NEAREST
  }
  const warm: GroundBesideAim['warm'] = (strikes) => {
    for (const strike of strikes) for (let level = LOWEST; level <= HIGHEST; level++) {
      const down = planOf(strike.contactPose, level)
      if (down.done) continue
      tryOne(down, level, strike)
      return true
    }
    return false
  }
  function* search(thrown: GroundBesideThrow): Generator<undefined, GroundBeside | null> {
    const { from, at, yaw, faced, floor, max, lying, contactPose, middle, apart, free, sees, reaches } = thrown
    const level = Math.round((at[1]! - floor) / HEIGHT_STEP)
    const down = planOf(thrown.contactPose, level)
    while (!down.done) {
      tryOne(down, level, thrown)
      yield
    }
    const straight = Math.atan2(at[0]! - from[0], at[2]! - from[1])
    const spots: { readonly spot: Spot; readonly pose: Float64Array; readonly frame: pure.KickerFrame; readonly cost: number; readonly inside: number }[] = []
    for (const [k, sides] of down.poses.entries()) {
      const reach = down.reach - NEARER[k]!
      const frames = sides.map((): { spot: Spot; frame: pure.KickerFrame }[] => [])
      for (let i = 0; i < AROUND; i++) {
        const toward = straight + (i * 2 * Math.PI) / AROUND
        const x = at[0]! - Math.sin(toward) * reach, z = at[2]! - Math.cos(toward) * reach
        // (a little too near the hips: as near as one gets)
        const near = Math.hypot(x - middle[0], z - middle[1])
        const out = near < apart && near > apart - ASIDE ? (apart + CLEAR) / near : 1
        const spot: Spot = [middle[0] + (x - middle[0]) * out, middle[1] + (z - middle[1]) * out]
        if (Math.hypot(spot[0] - from[0], spot[1] - from[1]) > max) continue
        const beside = Math.atan2(Math.sin(toward - yaw), Math.cos(toward - yaw))
        const side = beside >= 0 ? 0 : 1
        frames[side]!.push({ spot, frame: { x: spot[0], y: floor, z: spot[1], yaw: toward - (side === 0 ? faced : -faced) } })
      }
      for (const [side, places] of frames.entries()) {
        if (places.length === 0) continue
        const framesOf = places.map(({ frame }) => frame)
        const low = legs.depths(sides[side]!, true, lying, framesOf, LEG_ROOM)
        const high = legs.depths(contactPose, true, lying, framesOf, LEG_ROOM)
        places.forEach(({ spot, frame }, i) => {
          const inside = Math.max(low[i]!, high[i]!)
          spots.push({ spot, pose: sides[side]!, frame, inside, cost: LEG_COST * inside + Math.hypot(spot[0] - from[0], spot[1] - from[1]) })
        })
        yield
      }
    }
    spots.sort((a, b) => a.cost - b.cost)
    let looked = 0
    for (const { spot, pose, frame, inside } of spots) {
      if (!free(spot)) continue
      if (reaches(spot)) return { spot, clear: inside <= STILL_CLEAR, seen: sees?.(eyeAt(pose, frame)) ?? true }
      if (++looked >= LOOKED) return null
      yield
    }
    return null
  }
  return { search, warm }
}
