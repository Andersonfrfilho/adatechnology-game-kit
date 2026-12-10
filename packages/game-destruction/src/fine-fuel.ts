import type { FineFuel } from './types'

/** Feet in a metre: Rothermel's correlations are fitted in feet and minutes. */
const FT_PER_M = 1 / 0.3048
/** Mineral damping for an effective silica-free mineral content of 0.010, the value Rothermel (1972) uses for every standard fuel model: 0.174 Se^-0.19. */
const MINERAL_DAMPING = 0.174 * 0.01 ** -0.19

export interface FineFuelBurnParams {
  fine: FineFuel
  /** Kilograms of the whole part (its bulk). */
  mass: number
  /** Cubic metres the part takes (its shape). */
  volume: number
  /** Kilograms per cubic metre of the material itself, when `fine.particleKgM3` is not given. */
  density: number
}

/**
 * Fraction of its fuel a bed of thin fuel burns per second: Rothermel's reaction velocity (Rothermel 1972, USDA Forest Service Research Paper INT-115, eqs. 36-39,
 * with the exponent A of Albini 1976, INT-30), times the mineral damping. The fuel elements' surface-to-volume ratio is 2/thickness (a flat blade, a sheet), the packing
 * ratio is the bed's bulk density (the part's mass over its volume) over the density of the elements. A loose bed near the optimum packing burns out in about the flame
 * residence time Anderson (1969, INT-69) measured, 384/sigma minutes (sigma in 1/ft): a crown of 0.3 mm leaves at 0.4 kg/m^3 in about 15 s, leaf litter in 10 s.
 * A packed one (a book, a folded blanket: packing near 1) chokes and gives nearly zero, so it burns by its outer surface only.
 */
export function fineFuelBurnFraction({ fine, mass, volume, density }: FineFuelBurnParams): number {
  const particle = fine.particleKgM3 ?? density
  if (!(fine.thicknessM > 0) || !(volume > 0) || !(mass > 0) || !(particle > 0)) return 0
  const sigma = (2 / fine.thicknessM) / FT_PER_M
  const beta = Math.min(1, mass / volume / particle)
  const betaOp = 3.348 * sigma ** -0.8189
  const gammaMax = sigma ** 1.5 / (495 + 0.0594 * sigma ** 1.5)
  const a = 1 / (4.774 * sigma ** 0.1 - 7.27)
  const ratio = beta / betaOp
  const gamma = gammaMax * ratio ** a * Math.exp(a * (1 - ratio))
  return (gamma * MINERAL_DAMPING) / 60
}
