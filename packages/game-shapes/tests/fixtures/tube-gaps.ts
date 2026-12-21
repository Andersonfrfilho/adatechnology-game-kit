import type { TubeCrater, TubeGaps, TubeHole, TubeShape } from '../../src'

/** A seeded number in [0, 1): the same list for the same seed. */
export const seeded = (seed: number): (() => number) => {
  let s = seed >>> 0
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32
}

/** The street's spun pole (19 to 17.6 cm, 5 cm of wall, 16 sides), the test pole of the renderer (20 cm, 24 sides), and a stump cut off a pole's middle (`offset`). */
export const POLES: readonly TubeShape[] = [
  { radiusTop: 0.176, radiusBottom: 0.188, height: 1.16, segments: 16, wall: 0.05 },
  { radiusTop: 0.2, radiusBottom: 0.2, height: 1.2, segments: 24, wall: 0.05 },
  { radiusTop: 0.18, radiusBottom: 0.19, height: 0.7, segments: 16, wall: 0.05, offset: -0.2 },
]

/** One 7.62 mm round into a pole's wall as the renderer asks it (`craterTubeMesh`, `holeTubeMesh`): its entry, and when it went through, its exit and the block it broke out. */
const round = (rnd: () => number, angle: number, y: number, face: 1 | -1, out: TubeCrater[], holes: TubeHole[], wall: number): void => {
  const penetration = 0.01 + rnd() * 0.05
  const caliber = 0.00762
  out.push({ angle, y, radius: caliber * (3.4 / 1.5), depth: Math.min(wall * 0.42, penetration), face, seed: rnd(), caliber, penetration })
  if (penetration < wall * 0.8) return
  out.push({ angle: angle + (rnd() - 0.5) * 0.02, y: y + (rnd() - 0.5) * 0.01, radius: caliber * (3.4 / 1.5) * 1.8, depth: wall * 0.6, face: face === 1 ? -1 : 1, seed: rnd(), exit: true })
  if (rnd() < 0.5) holes.push({ angle, width: wall * (0.9 + rnd() * 0.4), y0: y - wall / 2, y1: y + wall / 2 })
}

/**
 * The gaps of a burst of `rounds` into a pole, seeded: rounds grouped round an aim (a few into the far wall through the bore), now and then a block a charge blew out
 * with its scab, and bursts aimed by an end of the pole so the stretch reaches it.
 */
export const burstGaps = (seed: number, tube: TubeShape, rounds: number): TubeGaps => {
  const rnd = seeded(seed)
  const { height: h, wall } = tube
  const craters: TubeCrater[] = []
  const holes: TubeHole[] = []
  const aim = rnd() * Math.PI * 2
  const byEnd = rnd() < 0.25
  const aimY = byEnd ? (rnd() < 0.5 ? -1 : 1) * (h / 2 - 0.02 - rnd() * 0.04) : (rnd() - 0.5) * h * 0.6
  const spread = 0.01 + rnd() * 0.05
  for (let i = 0; i < rounds; i++) {
    const far = rnd() < 0.15
    const a = aim + (rnd() - 0.5) * spread * 8 + (far ? Math.PI : 0)
    const y = Math.max(-h / 2, Math.min(h / 2, aimY + (rnd() - 0.5) * spread * 2))
    round(rnd, a, y, far ? -1 : 1, craters, holes, wall)
  }
  if (rnd() < 0.3) {
    const angle = aim + (rnd() - 0.5) * 0.5
    const y = aimY + (rnd() - 0.5) * 0.1
    const width = wall * (1 + rnd())
    holes.push({ angle, width, y0: Math.max(-h / 2, y - wall / 2), y1: Math.min(h / 2, y + wall / 2) })
    craters.push({ angle, y, radius: 1.5 * Math.max(width, wall), depth: wall * 0.35, face: 1, seed: rnd(), exit: true })
  }
  return { holes, craters }
}

/**
 * The gaps a pole is asked as round after round of a burst (`rounds` of them, seeded), as the renderer asks them (`craterTubeMesh`, `holeTubeMesh`: each round's craters
 * and block added to those before): the list after each round, and now and then (`charges`: the share of rounds, 3% by default) a block a charge blew out, with its scab.
 */
export const burstAsks = (seed: number, tube: TubeShape, rounds: number, charges = 0.03): TubeGaps[] => {
  const rnd = seeded(seed)
  const { height: h, wall } = tube
  const craters: TubeCrater[] = []
  const holes: TubeHole[] = []
  const aim = rnd() * Math.PI * 2
  const aimY = (rnd() < 0.25 ? (rnd() < 0.5 ? -1 : 1) * (h / 2 - 0.02 - rnd() * 0.04) : (rnd() - 0.5) * h * 0.6)
  const spread = 0.01 + rnd() * 0.05
  const asks: TubeGaps[] = []
  for (let i = 0; i < rounds; i++) {
    const far = rnd() < 0.15
    const a = aim + (rnd() - 0.5) * spread * 8 + (far ? Math.PI : 0)
    const y = Math.max(-h / 2, Math.min(h / 2, aimY + (rnd() - 0.5) * spread * 2))
    round(rnd, a, y, far ? -1 : 1, craters, holes, wall)
    if (rnd() < charges) {
      const angle = aim + (rnd() - 0.5) * 0.5
      const width = wall * (1 + rnd())
      holes.push({ angle, width, y0: Math.max(-h / 2, y - wall / 2), y1: Math.min(h / 2, y + wall / 2) })
      craters.push({ angle, y, radius: 1.5 * Math.max(width, wall), depth: wall * 0.35, face: 1, seed: rnd(), exit: true })
    }
    asks.push({ holes: [...holes], craters: [...craters] })
  }
  return asks
}
