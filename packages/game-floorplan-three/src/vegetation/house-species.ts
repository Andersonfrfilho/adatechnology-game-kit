import { buildLot, generate, plantBounds, scatter } from '@adatechnology/game-vegetation'
import { createLotObject, createVegetationMaterials } from '@adatechnology/game-vegetation/three'

import type { SpeciesLibrary } from '../adapter-shapes.js'
import type { VegetationLibs } from '../kernel-types-systems.js'
import type { HouseVegetationOptions } from '../types.js'

/** The vegetation SDK the house generates its plants with, unless a game hands its own (`cfg.vegetation.GameVegetation`). The species come only by option. */
export const HOUSE_VEGETATION_GENERATOR: VegetationLibs['G'] = { buildLot, generate, plantBounds, scatter, createLotObject, createVegetationMaterials }

/** The species pack in the vegetation a game lends the house (`{ GameVegetationSpecies }`, or one object with `toSpec`), or null when it lent none. */
export function lentSpeciesOf(vegetation: HouseVegetationOptions | null | undefined): SpeciesLibrary | null {
  const species = vegetation ? (vegetation.GameVegetationSpecies ?? (vegetation.toSpec ? (vegetation as SpeciesLibrary) : null)) : null
  return species && typeof species.toSpec === 'function' ? species : null
}

// The species ids (of the pack lent by option, `game-vegetation-species` by the preset) a house draws for each plant of its plan: the one table the house's vegetation and the catalogue of the house
// (`houseCatalogueCases`) read, so a plant type added here reaches both.

/** The plant tables of the house, as the vegetation bridge puts them on the kernel. */
export interface HouseVegetationMaps {
  readonly VEG_POT: string[]
  readonly VEG_CACTUS: Record<string, string>
  /** Plan item type -> species ids (one picked per plant). */
  readonly VEG_MAP: Record<string, string[]>
  /** Planter type -> species scattered in it. */
  readonly VEG_PLANTER: Record<string, string[]>
}

/** Fresh copies of the house's plant tables, built in the order the team's bridge built them (the pick by seed depends on the order). */
export function houseVegetationMaps(): HouseVegetationMaps {
  const VEG_POT = ['potted_areca', 'potted_snake_plant', 'potted_fern'], VEG_CACTUS: Record<string, string> = { cactus_mandacaru: 'mandacaru', cactus_palm: 'prickly_pear', cactus_crown: 'crown_cactus', cactus_xique: 'xique_xique', cactus_pot: 'potted_cactus' };
  const VEG_MAP: Record<string, string[]> = {
    tree_small: ['guava_tree', 'lemon_tree', 'pitanga_bush_tree'], tree_large: ['mango_tree', 'oak_like'], fruit_tree: ['mango_tree', 'avocado_tree', 'lemon_tree', 'jabuticaba_tree'], palm_tree: ['coconut_palm'],
    shrub: ['generic_round_shrub'], flowering_shrub: ['hibiscus_shrub', 'azalea', 'croton'], floor_plant_tall: VEG_POT, floor_plant: VEG_POT, outdoor_pot: VEG_POT, floor_plant_low: ['potted_succulents', 'potted_cactus'], table_plant: ['potted_succulents', 'potted_cactus'],
    plant_tall: VEG_POT, plant_short: ['potted_fern', 'potted_succulents'], hanging_plant: ['hanging_fern'], tuft: ['lawn_tuft'], clump: ['lawn_tuft'], banana_plant: ['banana_with_bunch'], ipe_tree: ['yellow_ipe', 'pink_ipe'], climber: ['bougainvillea_vine', 'ivy'], hedge: ['boxwood_hedge', 'ixora_hedge'],
  };
  for (const k of Object.keys(VEG_CACTUS)) VEG_MAP[k] = [VEG_CACTUS[k] as string];
  const VEG_PLANTER: Record<string, string[]> = { planter_bed: ['rose_bush_red', 'rose_bush_pink', 'rose_bush_white', 'marigold', 'periwinkle_pink', 'periwinkle_white', 'daisy'], planter_bed_small: ['rose_bush_red', 'marigold', 'periwinkle_pink', 'daisy'], garden_bed: ['lawn_tuft', 'wild_flowers'] };
  return { VEG_POT, VEG_CACTUS, VEG_MAP, VEG_PLANTER }
}
