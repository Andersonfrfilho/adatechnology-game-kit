/** A point or a way over the floor: x and z, metres. */
type Flat = readonly [x: number, z: number]

/** A shield on the floor, seen from over it. */
export type LyingShield = {
  readonly centre: Flat
  /** From its centre to the middle of its top edge, and of the edge at its side. */
  readonly along: Flat
  readonly across: Flat
  /** The middle of its bar. */
  readonly bar: Flat
}
export type StandingSpot = { readonly x: number; readonly z: number; /** The way the body faces, radians about the vertical from +z. */ readonly way: number; readonly far: number }

/** The feet from the body's axis: to each side, behind and ahead, metres; and what is left between them and the shield. */
const FEET = { aside: 0.17, behind: 0.1, ahead: 0.2, clear: 0.02 } as const
/** The places tried: how far apart, metres. */
const EVERY = 0.05
/** What a radian of turning is worth in metres of walking, and a metre the hand has to reach out. CHOSEN. */
const TURN_COST = 0.15, REACH_COST = 3

const isOver = ({ centre, along, across }: LyingShield, x: number, z: number): boolean =>
  [along, across].every(([ax, az]) => {
    const half = Math.hypot(ax, az)
    return half > 0 && Math.abs((x - centre[0]) * ax + (z - centre[1]) * az) / half < half + FEET.clear
  })

/**
 * Where a body at `from` stands to take the shield by its bar, facing one of `ways`: the bar within `reach` of under the shoulder of that hand (`shoulder`: to its left and ahead, metres),
 * its top turned from the way it faces by no more than `turned` allows (to its right, to its left: from any other side the fist does not close on the bar), no foot on the shield, and as few steps and as little turning as that takes. `most`: the longest way there, metres. Null: there is no such place.
 */
export function standByShield({ from, shield, ways, shoulder, reach, turned, most = Infinity }: { readonly from: Flat; readonly shield: LyingShield; readonly ways: readonly number[]; readonly shoulder: Flat; readonly reach: number; readonly turned: Flat; readonly most?: number }): StandingSpot | null {
  let best: StandingSpot | null = null, least = Infinity
  const steps = Math.floor(reach / EVERY)
  const top = Math.atan2(shield.along[0], shield.along[1])
  for (const way of ways) {
    const off = Math.atan2(Math.sin(top - way), Math.cos(top - way))
    if (off < -turned[0] || off > turned[1]) continue
    const sin = Math.sin(way), cos = Math.cos(way)
    /** From the body's own left and ahead to the floor's x and z. */
    const x = (left: number, ahead: number): number => left * cos + ahead * sin
    const z = (left: number, ahead: number): number => ahead * cos - left * sin
    const turn = Math.abs(Math.atan2(Math.sin(way - ways[0]!), Math.cos(way - ways[0]!)))
    for (let i = -steps; i <= steps; i++) for (let j = -steps; j <= steps; j++) {
      const out = Math.hypot(i, j) * EVERY
      if (out > reach) continue
      const left = shoulder[0] + i * EVERY, ahead = shoulder[1] + j * EVERY
      const at = { x: shield.bar[0] - x(left, ahead), z: shield.bar[1] - z(left, ahead) }
      const far = Math.hypot(at.x - from[0], at.z - from[1]), cost = far + turn * TURN_COST + out * REACH_COST
      if (cost >= least || far > most) continue
      let isClear = true
      for (let a = -1; a <= 1 && isClear; a += 0.5) for (let b = 0; b <= 1 && isClear; b += 0.25) {
        const side = a * FEET.aside, front = b * (FEET.ahead + FEET.behind) - FEET.behind
        isClear = !isOver(shield, at.x + x(side, front), at.z + z(side, front))
      }
      if (!isClear) continue
      least = cost
      best = { ...at, way, far }
    }
  }
  return best
}
