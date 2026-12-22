import type { StructurePart, Support } from './types'

/**
 * The bored pile (broca) under each pillar of the lot's wall. The wall is a cantilever in the wind: a ground beam alone does not hold it up.
 *
 * The rows are an estimate by Broms' method (Broms, 1964, lateral resistance of short rigid piles in cohesionless soil) for a medium sand of φ = 30°.
 * They are building practice, not a norm: a real wall takes its pile from the soil of the lot. A wall higher than the last row has no row and is refused
 * by the validator; it never takes the nearest one.
 *
 * The rows name no safety factor. A crater that cuts the pile's embedment (`shaftHolds` of `game-destruction`) takes the global factor of a pile (2, NBR 6122) as the one the
 * rows were sized with: the pile holds while the cube of what is left of its length is at least half the cube of its length (Broms: the moment goes with L³).
 */
export interface LotPileRow {
  /** Highest wall the row serves, metres above the ground. */
  readonly wallHeight: number
  /** Metres. */
  readonly diameter: number
  /** Metres under the ground beam. */
  readonly length: number
  /** Longitudinal bars, continuous up into the pillar; metres. */
  readonly barDiameter: number
}

/** How high the wall a pillar holds stands: the top of the highest bond beam resting on it, the pillar's own top with none. */
export function lotWallHeightAt(pillar: StructurePart, parts: ReadonlyMap<string, StructurePart>, supports: readonly Support[]): number {
  return supports.reduce((height, s) => {
    const beam = s.on === pillar.id ? parts.get(s.part) : undefined
    return beam?.beamKind === 'bond_beam' ? Math.max(height, beam.y1) : height
  }, pillar.y1)
}

export const LOT_PILE_BARS = 4

export const LOT_PILE_TABLE: readonly LotPileRow[] = [
  { wallHeight: 1.8, diameter: 0.25, length: 1.5, barDiameter: 0.01 },
  { wallHeight: 2.2, diameter: 0.25, length: 1.7, barDiameter: 0.01 },
  { wallHeight: 2.8, diameter: 0.3, length: 1.8, barDiameter: 0.0125 },
]

export const lotPileRowFor = (wallHeight: number): LotPileRow | undefined => LOT_PILE_TABLE.find((row) => wallHeight <= row.wallHeight + 0.005)
