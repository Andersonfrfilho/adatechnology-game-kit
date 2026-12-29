import type { Region } from '../types'

/**
 * A pack eating one that lies there: each takes a place by a part of it and tears a piece out of that part a round; a limb eaten through comes off, and one with nothing but bones in its chest never gets up again.
 * Rules and places only: whoever draws it moves the bodies. Design values, no source.
 */

const REGION = { CHEST: 1, ARM_L: 2, ARM_R: 3, LEG_L: 4, LEG_R: 5 } as const satisfies Readonly<Record<string, Region>>

/** Pieces out of a part before it comes off (a limb) or lies open (the chest), and out of the chest before nothing is left to rise. */
export const FEAST = { limb: 2, chest: 2, hollow: 8, ahead: 0.46 } as const
/** A part told as begun with this many is gone: nobody takes a place by it. */
export const GONE = 99
/** Rounds one eats before it has had enough and goes: each its own number, from its identity. */
const APPETITE = { least: 2, span: 3 } as const

type Seat = { readonly region: Region; /** Of the body as it lies: to its left, and from its hips to its head (m). */ readonly left: number; readonly up: number; readonly from: 1 | -1 }
/** The belly first, a side each; then the limbs. Two that face each other are a head's breadth apart along the body, or their heads meet over it. `from`: the side it kneels on. */
const SEATS: readonly Seat[] = [
  { region: REGION.CHEST, left: 0.08, up: 0.28, from: 1 },
  { region: REGION.CHEST, left: -0.08, up: -0.02, from: -1 },
  { region: REGION.LEG_L, left: 0.14, up: -0.42, from: 1 },
  { region: REGION.ARM_R, left: -0.36, up: 0.5, from: -1 },
  { region: REGION.LEG_R, left: -0.14, up: -0.72, from: -1 },
  { region: REGION.ARM_L, left: 0.36, up: 0.56, from: 1 },
]

/** Past its feet and past its head (m from its hips): the ways round it, for one whose place is on the other side. */
const ROUND = { feet: -1.35, head: 1.05, clear: 0.3 } as const

/** The body that is eaten: its hips, and the way from them to its head on the floor (a unit vector); it lies on its back. `partOf`: where that part of it lies now, when it is known (an arm may lie anywhere). */
export type FeastBody = { readonly x: number; readonly z: number; readonly headX: number; readonly headZ: number; readonly partOf?: (region: Region) => { readonly x: number; readonly z: number } | null }
export type FeastPlace = { readonly x: number; readonly z: number; readonly yaw: number; readonly region: Region }
export type FeastTear = { readonly by: number; readonly region: Region; /** Pieces out of that part so far, this one too. */ readonly pieces: number; readonly isOff: boolean; readonly isOpened: boolean }

export type Feast = {
  /** A place for `id`, the nearest that is free to where it is; null when there is none. It keeps it till `leave`. */
  join(id: number, body: FeastBody, at: { readonly x: number; readonly z: number }): FeastPlace | null
  placeOf(id: number, body: FeastBody): FeastPlace | null
  /** Where `id` goes next on its way to its place: the place, or past the feet or the head of the body when that lies between. */
  wayOf(id: number, body: FeastBody, at: { readonly x: number; readonly z: number }): { readonly x: number; readonly z: number } | null
  leave(id: number): void
  /** `id` has torn a piece out of its part. Null: nothing is left there (it goes on to another part of it when one is free). */
  tear(id: number): FeastTear | null
  /** Whether `id` has had enough: it gives its place up and does not come back. */
  isSated(id: number): boolean
  /** Nothing is left of it that could get up. */
  readonly isHollow: boolean
}

/** `begun`: the pieces already out of each part, of one bitten by them on its feet: never the last of a limb, which comes off in a tear. */
export const createFeast = (begun: ReadonlyMap<Region, number> = new Map()): Feast => {
  const taken = new Map<number, number>()
  const eaten = new Map<Region, number>([...begun].map(([region, pieces]) => [region, region === REGION.CHEST ? Math.min(pieces, FEAST.chest - 1) : pieces >= GONE ? FEAST.limb : Math.min(pieces, FEAST.limb - 1)]))
  const rounds = new Map<number, number>()
  const isSated = (id: number): boolean => (rounds.get(id) ?? 0) >= APPETITE.least + (id % APPETITE.span)
  const piecesOf = (region: Region): number => eaten.get(region) ?? 0
  const isLeft = ({ region }: Seat): boolean => (region === REGION.CHEST ? piecesOf(region) < FEAST.hollow : piecesOf(region) < FEAST.limb)
  const placeAt = ({ region, left: seatLeft, up: seatUp, from }: Seat, { x, z, headX, headZ, partOf }: FeastBody): FeastPlace => {
    // its left, lying on its back
    const [leftX, leftZ] = [-headZ, headX]
    const part = region === REGION.CHEST ? null : partOf?.(region)
    // a leg is eaten where its place says: the two lie side by side
    const isArm = region === REGION.ARM_L || region === REGION.ARM_R
    const up = part && isArm ? (part.x - x) * headX + (part.z - z) * headZ : seatUp
    const left = part ? (part.x - x) * leftX + (part.z - z) * leftZ : seatLeft
    const out = left + from * FEAST.ahead
    return { x: x + headX * up + leftX * out, z: z + headZ * up + leftZ * out, yaw: Math.atan2(-leftX * from, -leftZ * from), region }
  }
  const isFree = (n: number): boolean => ![...taken.values()].includes(n)
  const join = (id: number, body: FeastBody, at: { readonly x: number; readonly z: number }): FeastPlace | null => {
    if (isSated(id)) return null
    let nearest = -1
    let far = Infinity
    SEATS.forEach((seat, n) => {
      if (!isLeft(seat) || !isFree(n)) return
      const place = placeAt(seat, body)
      const distance = Math.hypot(place.x - at.x, place.z - at.z)
      if (distance < far) [nearest, far] = [n, distance]
    })
    if (nearest < 0) return null
    taken.set(id, nearest)
    return placeAt(SEATS[nearest]!, body)
  }
  return {
    join,
    placeOf: (id, body) => (taken.has(id) ? placeAt(SEATS[taken.get(id)!]!, body) : null),
    wayOf(id, body, at) {
      const seat = SEATS[taken.get(id) ?? -1]
      if (!seat) return null
      const { x, z, headX, headZ } = body
      const [dx, dz] = [at.x - x, at.z - z]
      const aside = (dz * headX - dx * headZ) * seat.from
      const up = dx * headX + dz * headZ
      if (aside > 0 || up < ROUND.feet + ROUND.clear || up > ROUND.head - ROUND.clear) {
        const isPastAnEnd = aside < 0
        if (!isPastAnEnd) return placeAt(seat, body)
        // level with an end of it: across to its own side
        const end = up < 0 ? ROUND.feet : ROUND.head
        return { x: x + headX * end - headZ * seat.from * ROUND.clear, z: z + headZ * end + headX * seat.from * ROUND.clear }
      }
      const end = up < (ROUND.feet + ROUND.head) / 2 ? ROUND.feet : ROUND.head
      const side = Math.min(aside, -ROUND.clear) * seat.from
      return { x: x + headX * end - headZ * side, z: z + headZ * end + headX * side }
    },
    leave: (id) => void taken.delete(id),
    tear(id) {
      const seat = SEATS[taken.get(id) ?? -1]
      if (!seat) return null
      rounds.set(id, (rounds.get(id) ?? 0) + 1)
      if (!isLeft(seat)) return null
      const { region } = seat
      const pieces = piecesOf(region) + 1
      eaten.set(region, pieces)
      return { by: id, region, pieces, isOff: region !== REGION.CHEST && pieces === FEAST.limb, isOpened: region === REGION.CHEST && pieces === FEAST.chest }
    },
    isSated,
    get isHollow() {
      return piecesOf(REGION.CHEST) >= FEAST.hollow
    },
  }
}
