import { DEFAULT_CATEGORY_POLES } from './categories'
import { DEFAULT_MODULAR_LUMINAIRES } from './luminaires'
import { TRANSMISSION_TOWERS } from './transmission'
import type { ModularSupportSpec } from '../pole-modular'

export { DEFAULT_CATEGORY_POLES } from './categories'
export { composeModularLuminaire, DEFAULT_MODULAR_LUMINAIRES } from './luminaires'
export type { LuminaireComposeOptions } from './luminaires'
export { toTrussStabilityInput, TRANSMISSION_TOWERS } from './transmission'

/** Unified default catalog of modular lighting columns (19 heads), 12 pole categories, portals, and 69–500 kV transmission towers. */
export const DEFAULT_MODULAR_SUPPORTS: readonly ModularSupportSpec[] = [
  ...DEFAULT_MODULAR_LUMINAIRES,
  ...DEFAULT_CATEGORY_POLES,
  ...TRANSMISSION_TOWERS,
]
