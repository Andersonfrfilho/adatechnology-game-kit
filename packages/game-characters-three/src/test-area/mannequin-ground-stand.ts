/**
 * Where the player goes to punch the region it aims at on a body lying, when that body itself is in the way of the straight step to it (owner, 2026-12-23: "deveria ir por região exposta do chão"): swept down,
 * an old man lies away from the player with his hips at its feet, and his head is a step past them. The player goes round the hips, no nearer to them than it already is, to the first place the fist gets there from.
 */

type Spot = readonly [number, number]

/** How far apart the places tried round the body are, metres. */
const TRY = 0.05
/** Going round at a hair more than the distance kept, metres: the rule that holds the player out compares the two. */
const CLEAR = 1e-5

export type RoundStep = {
  /** The player, and the middle of the body on the floor it goes round (its pelvis), world. */
  readonly from: Spot
  readonly middle: Spot
  /** The distance nobody comes nearer than (metres); already nearer, the player keeps the one it is at. */
  readonly apart: number
}

/** Where a step of (`dx`, `dz`) from `from` ends: as asked, or along the circle kept round `middle` when it would go nearer. */
export const stepRoundOf = ({ from, middle, apart }: RoundStep, dx: number, dz: number): Spot => {
  const ox = from[0] - middle[0], oz = from[1] - middle[1]
  const now = Math.hypot(ox, oz)
  const keep = Math.min(now, apart)
  const nx = ox + dx, nz = oz + dz
  if (now < CLEAR || Math.hypot(nx, nz) >= keep) return [from[0] + dx, from[1] + dz]
  const turn = ((Math.sign(ox * dz - oz * dx) || 1) * Math.hypot(dx, dz)) / now
  const c = Math.cos(turn), s = Math.sin(turn)
  const out = (keep + CLEAR) / now
  return [middle[0] + (ox * c - oz * s) * out, middle[1] + (ox * s + oz * c) * out]
}

export type GroundStand = RoundStep & {
  /** How far from the player it may be, metres: a blow's step spends what it comes nearer, not the way round. */
  readonly max: number
  /** This much farther from the middle than the distance kept, metres (0 when left out). */
  readonly wider?: number
  /** Whether the fist gets to its target from a place, and whether the player gets there from the last one looked at on that way (`before`). */
  readonly reaches: (spot: Spot) => boolean
  readonly free: (spot: Spot, before: Spot) => boolean
}

/**
 * The nearest place round the body, to either side, from where the fist gets there with some of its reach to spare: one `TRY` past the first that does (a head still settling after the fall goes down 3 cm by the
 * contact). Null when there is none within `max`.
 */
export const groundStandOf = ({ from, middle, apart, max, wider = 0, reaches, free }: GroundStand): Spot | null => {
  const ox = from[0] - middle[0], oz = from[1] - middle[1]
  const now = Math.hypot(ox, oz)
  if (now < CLEAR) return null
  const keep = Math.min(now, apart) + wider
  const placeAt = (side: number, way: number, before: Spot): Spot | null => {
    const turn = (side * way) / keep
    if (Math.abs(turn) > Math.PI) return null
    const c = Math.cos(turn), s = Math.sin(turn)
    const out = (keep + CLEAR) / now
    const spot: Spot = [middle[0] + (ox * c - oz * s) * out, middle[1] + (ox * s + oz * c) * out]
    return Math.hypot(spot[0] - from[0], spot[1] - from[1]) <= max && free(spot, before) ? spot : null
  }
  const open = new Map<number, Spot>([[1, from], [-1, from]])
  for (let way = TRY; open.size > 0; way += TRY) {
    for (const [side, before] of open) {
      const spot = placeAt(side, way, before)
      // what is in the way is not gone through to a place past it
      if (!spot) {
        open.delete(side)
        continue
      }
      open.set(side, spot)
      if (!reaches(spot)) continue
      const past = placeAt(side, way + TRY, spot)
      if (past && reaches(past)) return past
    }
  }
  return null
}
