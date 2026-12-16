import { builtPartsOf } from './built-parts.js'
import { outbuildingParts } from './structural-stages.js'
import type { Outbuilding, PlanStructure, StructurePart } from '@adatechnology/game-floorplan-structure'

/** The slabs and the beams under them as the frame stage draws them (panels on beams, thick enough to carry their span): where the underside of a ceiling really is before the render. */
export function stagedSlabsOf(rawStructure: PlanStructure | undefined, outbuildings: readonly Outbuilding[] = []): readonly StructurePart[] {
  const outbuildingSlabs = outbuildings.flatMap((building) => outbuildingParts(building).parts.filter((part) => part.role === 'slab'))
  return rawStructure ? [...houseSlabsOf(rawStructure), ...outbuildingSlabs] : outbuildingSlabs
}

const houseSlabsOf = (rawStructure: PlanStructure): readonly StructurePart[] => builtPartsOf(rawStructure).filter((part) => part.role === 'slab' || (part.role === 'beam' && part.id.startsWith('slab_')))
