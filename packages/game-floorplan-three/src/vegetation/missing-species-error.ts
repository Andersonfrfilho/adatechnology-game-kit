/** The option that lends the house the species of the vegetation SDK: the renderer's `vegetation.GameVegetationSpecies`, or `furnitureSpec`'s `vegetationSpecies`. */
export type VegetationSpeciesOption = 'vegetation.GameVegetationSpecies' | 'vegetationSpecies'

/**
 * A plant of a plan (or a planter's plants) asked for with no species pack lent: the house draws its plants only from the vegetation SDK, never one of its own, so it
 * stops here instead of leaving the plant out. Pass `defaultVegetationSpecies()` of `game-kit-defaults` (or the game's own pack) in `option`.
 */
export class MissingVegetationSpeciesError extends Error {
  readonly code = 'FLOORPLAN_VEGETATION_SPECIES_MISSING'
  readonly option: VegetationSpeciesOption
  readonly plantType: string

  constructor(option: VegetationSpeciesOption, plantType: string) {
    super(`game-floorplan-three: the plant "${plantType}" is drawn from the species of the vegetation SDK and none was lent; pass ${option} (defaultVegetationSpecies() of @adatechnology/game-kit-defaults, or the game's own species pack)`)
    this.name = 'MissingVegetationSpeciesError'
    this.option = option
    this.plantType = plantType
  }
}
